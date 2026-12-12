
// ---- Added by inference-router/bridge/patch.py --device: the generated engine as a device on 127.0.0.1.
// ---- One position at a time through the function generated from Model.Cached::tokenStep; nothing here
// ---- computes any part of the model. A test program: one model, one conversation, loopback only.
pub mod device {
    use super::*;
    use std::io::{Read, Write};
    use std::time::Instant;

    fn nats(v: &[u64]) -> List<u64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    fn numbers(line: &str) -> Vec<u64> { line.split_whitespace().map(|n| n.parse().unwrap()).collect() }
    fn quoted(bytes: &[u8]) -> String {
        let mut out = String::from("\"");
        for c in String::from_utf8_lossy(bytes).chars() {
            match c { '"' => out.push_str("\\\""), '\\' => out.push_str("\\\\"), c if (c as u32) < 32 => out.push_str(&format!("\\u{:04x}", c as u32)), c => out.push(c) }
        }
        out.push('"'); out
    }
    fn unhex(line: &str) -> Vec<u8> { (0..line.len() / 2).map(|i| u8::from_str_radix(&line[2 * i..2 * i + 2], 16).unwrap()).collect() }

    /// dir holds model.safetensors, layout.txt, prompt.txt and tokens.txt (the last three from bridge/prompt.py).
    pub fn main(dir: String, port: u16) {
        std::thread::Builder::new().stack_size(8 << 30).spawn(move || serve(&dir, port)).unwrap().join().unwrap();
    }

    fn serve(dir: &str, port: u16) {
        let t = Instant::now();
        let layout: Vec<String> = std::fs::read_to_string(format!("{dir}/layout.txt")).unwrap().lines().map(String::from).collect();
        let start = numbers(&layout[0])[0];
        let mut file = std::fs::File::open(format!("{dir}/model.safetensors")).unwrap();
        let size = file.metadata().unwrap().len() - start;
        let mut bytes: Rc<[u8]> = std::iter::repeat(0u8).take(size as usize).collect();
        std::io::Seek::seek(&mut file, std::io::SeekFrom::Start(start)).unwrap();
        file.read_exact(Rc::get_mut(&mut bytes).unwrap()).unwrap();
        let w = Bytes(bytes);
        let (embed, norm) = (numbers(&layout[1])[0], numbers(&layout[1])[1]);
        let dims = nats(&numbers(&layout[2]));
        let c: Vec<i64> = layout[3].split_whitespace().map(|n| n.parse().unwrap()).collect();
        let layers = layout[5..].iter().rev().fold(List::nil(), |l, x| List::cons(nats(&numbers(x)), l));
        let prompt = std::fs::read_to_string(format!("{dir}/prompt.txt")).unwrap();
        let prompt: Vec<&str> = prompt.lines().collect();
        let words: Vec<Vec<u8>> = std::fs::read_to_string(format!("{dir}/tokens.txt")).unwrap().lines().map(unhex).collect();
        let read_ms = t.elapsed().as_millis();
        let mut cache: List<List<List<i64>>> = List::nil();
        let mut position: i64 = 0;
        let listener = std::net::TcpListener::bind(("127.0.0.1", port)).unwrap();
        println!("device: {size} weight bytes read in {read_ms} ms; listening on 127.0.0.1:{port}");
        for stream in listener.incoming() {
            let Ok(mut stream) = stream else { continue };
            let mut buffer = [0u8; 2048];
            let n = stream.read(&mut buffer).unwrap_or(0);
            let request = String::from_utf8_lossy(&buffer[..n]).to_string();
            let path = request.split_whitespace().nth(1).unwrap_or("/").to_string();
            let (kind, body) = if path == "/" {
                ("text/html; charset=utf-8", include_str!("PAGE").to_string())
            } else if path == "/prompt" {
                ("application/json", format!("{{\"ids\":[{}],\"text\":{},\"read_ms\":{read_ms},\"end\":{}}}", prompt[0].split_whitespace().collect::<Vec<_>>().join(","), quoted(prompt[1].as_bytes()), prompt[2]))
            } else if path == "/reset" {
                cache = List::nil(); position = 0;
                ("application/json", "{\"position\":0}".to_string())
            } else if let Some(id) = path.strip_prefix("/feed/").and_then(|t| t.parse::<u64>().ok()).filter(|id| (*id as usize) < words.len()) {
                let t = Instant::now();
                match TOKENSTEP(w.clone(), embed, norm, layers.clone(), dims.clone(), c[0], c[1], c[2], id, position, cache.clone()) {
                    Ok((next, grown)) => {
                        cache = grown; position += 1;
                        let text = words.get(next as usize).map(|b| quoted(b)).unwrap_or_else(|| "\"\"".into());
                        ("application/json", format!("{{\"position\":{position},\"fed\":{id},\"next\":{next},\"text\":{text},\"ms\":{:.1}}}", t.elapsed().as_secs_f64() * 1e3))
                    }
                    Err(_) => ("application/json", "{\"error\":\"the engine refused: a number did not fit\"}".to_string()),
                }
            } else {
                ("application/json", "{\"error\":\"unknown path\"}".to_string())
            };
            let _ = write!(stream, "HTTP/1.1 200 OK\r\nContent-Type: {kind}\r\nContent-Length: {}\r\nAccess-Control-Allow-Origin: *\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n", body.len());
            let _ = stream.write_all(body.as_bytes());
        }
    }
}
