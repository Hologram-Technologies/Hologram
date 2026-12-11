// Against a real program on this machine, when one runs. Run with:
//   cargo test --release --test real -- --ignored --nocapture        (LOCAL_MODEL names the model; default qwen2.5:0.5b)
use inference_router_host::serve::{serve_with, table, unchunk, Setup};
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};

fn call(address: SocketAddr, body: &str) -> (u16, String, String) { call_at(address, "/api/v1/chat/completions", body) }

fn call_at(address: SocketAddr, path: &str, body: &str) -> (u16, String, String) {
    let mut s = TcpStream::connect(address).expect("connect");
    let method = if body.is_empty() { "GET" } else { "POST" };
    write!(s, "{method} {path} HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}", body.len()).unwrap();
    let mut all = Vec::new();
    s.read_to_end(&mut all).unwrap();
    let split = all.windows(4).position(|w| w == b"\r\n\r\n").expect("a head and a body");
    let head = String::from_utf8_lossy(&all[..split]).to_string();
    let body = if head.to_ascii_lowercase().contains("transfer-encoding: chunked") { unchunk(&all[split + 4..]).expect("chunks") } else { all[split + 4..].to_vec() };
    (head.split_whitespace().nth(1).unwrap().parse().unwrap(), head, String::from_utf8_lossy(&body).to_string())
}

#[test]
#[ignore]
fn a_real_program_on_this_machine_answers_through_the_endpoint() {
    let model = std::env::var("LOCAL_MODEL").unwrap_or("qwen2.5:0.5b".to_string());
    println!("table: {:?}", table().iter().map(|(t, n)| format!("{n} {}", t.port)).collect::<Vec<_>>());
    let address = serve_with(Setup { providers: vec![], added: vec![], table: true });
    let ask = |extra: &str| call(address, &format!(r#"{{"model":"{model}","messages":[{{"role":"user","content":"Answer with one word: what colour is the sky on a clear day?"}}],"max_tokens":20{extra}}}"#));
    let start = std::time::Instant::now();
    let (status, _, body) = ask("");
    println!("whole reply: {status} in {:.1} s: {}", start.elapsed().as_secs_f64(), &body[..body.len().min(400)]);
    assert_eq!(status, 200);
    let reply: serde_json::Value = serde_json::from_str(&body).expect("the program's reply is JSON");
    assert!(!reply["choices"][0]["message"]["content"].as_str().unwrap_or("").is_empty());
    let (status, head, body) = ask(r#","stream":true"#);
    let text: String = body.split("\n\n").filter_map(|l| l.trim().strip_prefix("data: ")).filter(|l| *l != "[DONE]")
        .filter_map(|l| serde_json::from_str::<serde_json::Value>(l).ok()).filter_map(|e| e["choices"][0]["delta"]["content"].as_str().map(str::to_string)).collect();
    println!("streamed reply: {status}, text {text:?}, done line {}", body.contains("[DONE]"));
    assert!(status == 200 && head.to_ascii_lowercase().contains("text/event-stream") && !text.is_empty() && body.contains("[DONE]"));
    let (status, _, _) = ask(r#","provider":{"data_collection":"deny"}"#);
    assert_eq!(status, 200, "a private prompt may go to a program on this device");
    // the request shape Claude Code and other apps of that family use
    let (status, _, body) = call_at(address, "/v1/messages", &format!(r#"{{"model":"{model}","max_tokens":20,"messages":[{{"role":"user","content":"Say hello in one word."}}]}}"#));
    println!("messages shape: {status} {}", &body[..body.len().min(300)]);
    assert!(status == 200 && serde_json::from_str::<serde_json::Value>(&body).unwrap()["content"][0]["text"].is_string());
    let (status, _, body) = call_at(address, "/v1/responses", &format!(r#"{{"model":"{model}","input":"Say hello in one word."}}"#));
    println!("responses shape: {status} {}", &body[..body.len().min(300)]);
    assert_eq!(status, 200);
    let (status, _, body) = call_at(address, "/api/v1/models", "");
    println!("model list: {status} {:?}", serde_json::from_str::<serde_json::Value>(&body).unwrap()["data"].as_array().unwrap().iter().map(|m| m["id"].to_string()).collect::<Vec<_>>());
    let (status, _, body) = call(address, r#"{"model":"no-such-model","messages":[{"role":"user","content":"hi"}]}"#);
    println!("a model no program has: {status} {body}");
    assert_eq!(status, 404);
}
