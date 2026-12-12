// The endpoint against the operations of OpenRouter's published API, and against programs on this machine.
use inference_router_host::provider::{spawn, Conduct};
use inference_router_host::serve::{serve, serve_with, table, Setup, Tool};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};

fn call(address: SocketAddr, method: &str, path: &str, body: &str) -> (u16, String) {
    let mut s = TcpStream::connect(address).expect("connect");
    write!(s, "{method} {path} HTTP/1.1\r\nHost: localhost\r\nAuthorization: Bearer any\r\nContent-Length: {}\r\n\r\n{body}", body.len()).unwrap();
    let mut all = String::new();
    s.read_to_string(&mut all).unwrap();
    let (head, body) = all.split_once("\r\n\r\n").expect("a head and a body");
    (head.split_whitespace().nth(1).unwrap().parse().unwrap(), body.to_string())
}

fn route(method: u8, path: &str) -> u8 {
    uor_surface_route::run(uor_surface_route::Bytes::lit(&[&[method][..], path.as_bytes()].concat())).unwrap().octets()[0]
}

#[test]
fn every_operation_of_the_published_api_is_served_or_plainly_not_offered() {
    let file: serde_json::Value = serde_json::from_str(include_str!("openrouter_ops.json")).unwrap();
    let ops = file["operations"].as_array().unwrap();
    assert_eq!(ops.len(), 202);
    let mut served = 0;
    for op in ops {
        let (method, path) = (op[0].as_str().unwrap(), op[1].as_str().unwrap());
        let code = ["", "GET", "POST", "PUT", "PATCH", "DELETE"].iter().position(|m| *m == method).unwrap() as u8;
        // a path with a named part is asked with something in its place
        let asked: String = path.split('/').map(|p| if p.starts_with('{') { "x-1.b" } else { p }).collect::<Vec<_>>().join("/");
        let expected = match (method, path) {
            ("POST", "/chat/completions") => 1, ("GET", "/models") => 2, ("POST", "/messages") => 5, ("POST", "/responses") => 6, ("POST", "/embeddings") => 7,
            ("GET", "/models/{author}/{slug}/endpoints") => 8, ("GET", "/providers") => 9, ("GET", "/key") => 10, ("GET", "/credits") => 11,
            ("GET", "/keys") | ("POST", "/keys") => 12, ("GET", "/keys/{hash}") | ("PATCH", "/keys/{hash}") | ("DELETE", "/keys/{hash}") => 13, _ => 3 };
        served += (expected != 3) as usize;
        for prefix in ["/api/v1", "/v1"] { assert_eq!(route(code, &format!("{prefix}{asked}")), expected, "{method} {prefix}{asked}"); }
    }
    assert_eq!(served, 14);
    // a path of the API asked with a method it does not take
    assert_eq!(route(1, "/api/v1/chat/completions"), 4);
    assert_eq!(route(5, "/v1/models"), 4);
    assert_eq!(route(2, "/api/v1/models/qwen/qwen3-32b/endpoints"), 4);
    assert_eq!(route(1, "/api/v1/models/qwen/qwen3-32b/endpoints"), 8);
    // a named part is never empty and never holds a slash; a fixed path is never taken for a named one
    for unknown in ["/api/v1/models//x/endpoints", "/api/v1/models/a/b/c/endpoints", "/api/v1/models/a/endpoints", "/api/v1/nothing", "/api/v1/modelsx", "/api/v1/models/", "/models", "/api/v2/models", "/", "", "/api/v1"] {
        assert_eq!(route(1, unknown), 0, "{unknown}");
    }
    assert_eq!(route(1, "/api/v1/models/count"), 3);
    assert_eq!(route(1, "/api/v1/credits/purchases/setup"), 3);
}

#[test]
fn the_endpoint_answers_each_kind_in_the_api_s_error_shape() {
    let address = serve(vec![spawn(81, Conduct::Honest)]);
    let code = |body: &str| serde_json::from_str::<serde_json::Value>(body).unwrap()["error"]["code"].as_u64().unwrap();
    for (method, path, status) in [("POST", "/api/v1/rerank", 501), ("POST", "/api/v1/embeddings", 400), ("GET", "/api/v1/credits", 200), ("GET", "/api/v1/key", 200), ("GET", "/api/v1/providers", 200), ("GET", "/api/v1/models/no/such/endpoints", 404), ("DELETE", "/api/v1/key", 405), ("GET", "/api/v1/models/count", 501),
                                   ("GET", "/api/v1/chat/completions", 405), ("GET", "/api/v1/nothing", 404), ("GET", "/api/v1/models?limit=5", 200)] {
        let (got, body) = call(address, method, path, "");
        assert_eq!(got, status, "{method} {path}");
        if status != 200 { assert_eq!(code(&body), status as u64); }
    }
    let (status, body) = call(address, "GET", "/api/v1/models", "");
    let list: serde_json::Value = serde_json::from_str(&body).unwrap();
    assert_eq!(status, 200);
    for k in ["id", "canonical_slug", "name", "created", "pricing", "context_length", "architecture", "top_provider", "per_request_limits",
              "supported_parameters", "default_parameters", "supported_voices", "links", "endpoints"] {
        assert!(list["data"][0].get(k).is_some(), "a model has {k}");
    }
    assert_eq!(list["total_count"], 1);
}

#[test]
fn a_prompt_that_may_not_be_collected_reaches_no_provider() {
    let providers = vec![spawn(82, Conduct::Honest)];
    let connections = providers[0].connections.clone();
    let address = serve(providers);
    let (status, body) = call(address, "POST", "/api/v1/chat/completions", r#"{"messages":[{"role":"user","content":"secret"}],"provider":{"data_collection":"deny"}}"#);
    assert_eq!(status, 503, "{body}");
    assert_eq!(connections.load(std::sync::atomic::Ordering::SeqCst), 0, "no provider was contacted");
}

/// A stand-in for a program such as Ollama: a model list and a chat reply in the common shape. `list` false makes it an unrelated server.
fn program(model: &'static str, list: bool) -> u16 {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    std::thread::spawn(move || for mut s in listener.incoming().flatten() {
        let mut reader = BufReader::new(s.try_clone().unwrap());
        let (mut first, mut length) = (String::new(), 0usize);
        reader.read_line(&mut first).unwrap();
        loop {
            let mut line = String::new();
            if reader.read_line(&mut line).unwrap() == 0 || line.trim().is_empty() { break; }
            if let Some(v) = line.to_ascii_lowercase().strip_prefix("content-length:") { length = v.trim().parse().unwrap(); }
        }
        let mut body = vec![0u8; length];
        reader.read_exact(&mut body).unwrap();
        let out = if !list { "<!doctype html><html></html>".to_string() }
            else if first.starts_with("GET /v1/models") { format!(r#"{{"object":"list","data":[{{"id":"{model}","object":"model"}}]}}"#) }
            else if first.starts_with("POST /v1/messages") { format!(r#"{{"id":"msg-1","type":"message","role":"assistant","model":"{model}","content":[{{"type":"text","text":"messages from {model}"}}]}}"#) }
            else { format!(r#"{{"id":"local-1","object":"chat.completion","model":"{model}","choices":[{{"index":0,"message":{{"role":"assistant","content":"from {model}, {} bytes asked"}},"finish_reason":"stop"}}]}}"#, body.len()) };
        write!(s, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{out}", out.len()).unwrap();
    });
    port
}

#[test]
fn a_program_on_this_machine_is_found_and_used_with_nothing_set_up() {
    let other = program("page", false);
    let llama = program("llama3.2", true);
    let setup = |stays| Setup { providers: vec![], added: vec![Tool { port: other, base: 0, stays: 0 }, Tool { port: llama, base: 0, stays }], table: false };
    let address = serve_with(setup(0));
    let ask = |address, model: &str, private: bool| call(address, "POST", "/v1/chat/completions", &format!(
        r#"{{"model":"{model}","messages":[{{"role":"user","content":"hi"}}]{}}}"#, if private { r#","provider":{"data_collection":"deny"}"# } else { "" }));
    let (status, body) = ask(address, "llama3.2", false);
    assert_eq!(status, 200, "{body}");
    assert!(body.contains("from llama3.2"), "the program's own reply is passed on: {body}");
    assert_eq!(ask(address, "llama3.2", true).0, 200, "a private prompt may go to a program on this device");
    assert_eq!(ask(address, "mistral", false).0, 404, "a model no program has is not served");
    // the same program reached over machines shared with others takes an open prompt and never a private one
    let shared = serve_with(setup(2));
    assert_eq!(ask(shared, "llama3.2", false).0, 200);
    assert_eq!(ask(shared, "llama3.2", true).0, 404);
    // a server that is not such a program is never sent a prompt, though it answers 200 to anything
    let only_other = serve_with(Setup { providers: vec![], added: vec![Tool { port: other, base: 0, stays: 0 }], table: false });
    assert_eq!(ask(only_other, "llama3.2", false).0, 404);
    // the other request shapes apps use go to the program too, and nowhere when no program has the model
    let (status, body) = call(address, "POST", "/v1/messages", r#"{"model":"llama3.2","max_tokens":8,"messages":[{"role":"user","content":"hi"}]}"#);
    assert!(status == 200 && body.contains("messages from llama3.2"), "{status} {body}");
    assert_eq!(call(address, "POST", "/v1/messages", r#"{"model":"mistral","max_tokens":8,"messages":[]}"#).0, 404);
    // the model list names the program's model beside the endpoint's own
    let (status, body) = call(address, "GET", "/v1/models", "");
    let list: serde_json::Value = serde_json::from_str(&body).unwrap();
    let ids: Vec<&str> = list["data"].as_array().unwrap().iter().map(|m| m["id"].as_str().unwrap()).collect();
    assert_eq!((status, ids, list["total_count"].as_u64()), (200, vec!["stand-in", "llama3.2"], Some(2)));
    assert!(list["data"][1].get("pricing").is_some() && list["data"][1].get("architecture").is_some());
}

#[test]
fn the_table_names_the_programs_and_their_ports() {
    let rows = table();
    let port = |name: &str| rows.iter().find(|(_, n)| n == name).map(|(t, _)| t.port);
    assert_eq!(rows.len(), 12);
    assert_eq!((port("Ollama"), port("LM Studio"), port("EXO"), port("Docker Model Runner")), (Some(11434), Some(1234), Some(52415), Some(12434)));
    assert_eq!(rows.iter().find(|(_, n)| n == "Mesh LLM").unwrap().0.stays, 2);
}
