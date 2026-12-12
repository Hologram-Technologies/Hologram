/// Test stage, hand-written edge: the device. It takes over from a provider's saved state (State.Saved) through
/// Quant.Resume's generated steps (read the state, feed the provider's last token at the saved position, pick the
/// next), then continues one position at a time. Sockets and HTTP are the edge; every number is the model's.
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

    /// dir holds qwen.gguf, layout.txt (gguf_layout.py), tokens.txt and, when a provider hands over, state.bin.
    pub fn main(dir: String, port: u16, name: String) {
        std::thread::Builder::new().stack_size(8 << 30).spawn(move || serve(&dir, port, &name)).unwrap().join().unwrap();
    }

    fn serve(dir: &str, port: u16, name: &str) {
        let t = Instant::now();
        let name: Vec<u64> = (0..32).map(|i| u64::from_str_radix(&name[2 * i..2 * i + 2], 16).unwrap()).collect();
        let layout: Vec<String> = std::fs::read_to_string(format!("{dir}/layout.txt")).unwrap().lines().map(String::from).collect();
        let start = numbers(&layout[0])[0] as usize;
        let file = std::fs::read(format!("{dir}/qwen.gguf")).unwrap();
        let w = Bytes(Rc::from(&file[start..]));
        drop(file);
        let (embed, norm) = (numbers(&layout[1])[0], numbers(&layout[1])[1]);
        let dims = nats(&numbers(&layout[2]));
        let c: Vec<i64> = layout[3].split_whitespace().map(|n| n.parse().unwrap()).collect();
        let layers: List<List<u64>> = layout[5..].iter().rev().fold(List::nil(), |l, x| List::cons(nats(&numbers(x)), l));
        let words: Vec<Vec<u8>> = std::fs::read_to_string(format!("{dir}/tokens.txt")).unwrap().lines().map(unhex).collect();
        let read_ms = t.elapsed().as_millis();
        let mut cache: List<List<List<i64>>> = List::nil();
        let (mut position, mut next): (i64, u64) = (0, 0);
        let listener = std::net::TcpListener::bind(("127.0.0.1", port)).unwrap();
        println!("device (8-bit): weights read in {read_ms} ms; listening on 127.0.0.1:{port}");
        let answer = |next: u64, position: i64, t: Instant, extra: &str| format!("{{\"position\":{position},\"next\":{next},\"text\":{},\"ms\":{:.1}{extra}}}",
            words.get(next as usize).map(|b| quoted(b)).unwrap_or_else(|| "\"\"".into()), t.elapsed().as_secs_f64() * 1e3);
        for stream in listener.incoming() {
            let Ok(mut stream) = stream else { continue };
            let mut buffer = [0u8; 2048];
            let n = stream.read(&mut buffer).unwrap_or(0);
            let request = String::from_utf8_lossy(&buffer[..n]).to_string();
            let path = request.split_whitespace().nth(1).unwrap_or("/").to_string();
            let t = Instant::now();
            let body = if let Some(last) = path.strip_prefix("/resume/").and_then(|x| x.parse::<u64>().ok()) {
                let step = || -> Result<(u64, i64, List<List<List<i64>>>, f64), &'static str> {
                    let bytes = std::fs::read(format!("{dir}/state.bin")).map_err(|_| "no state")?;
                    let state = Bytes(Rc::from(&bytes[..]));
                    // Quant.Resume's own check: the state names this model and has this model's shape.
                    let fits = f1(state.clone(), nats(&name), f2(layers.clone()).map_err(|_| "overflow")?, f3(dims.clone(), 2), f3(dims.clone(), 3)).map_err(|_| "overflow")?;
                    if !fits { return Err("the state is not for this model"); }
                    let at = f5(f6(state.clone()).map_err(|_| "overflow")?, 64).map_err(|_| "overflow")?;
                    let read = f15(f16(state).map_err(|_| "overflow")?);
                    let load_ms = t.elapsed().as_secs_f64() * 1e3;
                    let fed = f14(w.clone(), embed, norm, layers.clone(), dims.clone(), c[0], c[1], c[2], nats(&[last]), at, read).map_err(|_| "overflow")?;
                    let (n, grown) = f13(w.clone(), embed, norm, dims.clone(), c[2], fed).map_err(|_| "overflow")?;
                    Ok((n, at + 1, grown, load_ms))
                };
                match step() {
                    Ok((n, p, grown, load_ms)) => { next = n; position = p; cache = grown; answer(next, position, t, &format!(",\"load_ms\":{load_ms:.1}")) }
                    Err(why) => format!("{{\"error\":\"{why}\"}}"),
                }
            } else if path == "/next" {
                match f21(w.clone(), embed, norm, layers.clone(), dims.clone(), c[0], c[1], c[2], next, position, cache.clone()) {
                    Ok((n, grown)) => { next = n; cache = grown; position += 1; answer(next, position, t, "") }
                    Err(_) => "{\"error\":\"the engine refused: a number did not fit\"}".to_string(),
                }
            } else {
                "{\"error\":\"unknown path\"}".to_string()
            };
            let _ = write!(stream, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n", body.len());
            let _ = stream.write_all(body.as_bytes());
        }
    }
}
