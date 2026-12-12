
/// Test stage, hand-written edge: the chat device. One conversation's cache is kept between turns, so a new turn
/// costs only its own tokens; a saved state (State.Saved, from a bucket) restores a conversation without
/// recomputing it. Every number is computed by Quant.Resume's generated steps; sockets and HTTP are the edge.
/// Paths: /begin, /load/<file in dir/bucket/states>, /feed/<ids, comma separated>, /next.
pub mod chat {
    use super::*;
    use std::io::{Read, Write};
    use std::time::Instant;
    fn nats(v: &[u64]) -> List<u64> { v.iter().rev().fold(List::nil(), |l, &x| List::cons(x, l)) }
    fn numbers(line: &str) -> Vec<u64> { line.split_whitespace().map(|n| n.parse().unwrap()).collect() }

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
        let mut cache: List<List<List<i64>>> = List::nil();
        let (mut position, mut next): (i64, u64) = (0, 0);
        let listener = std::net::TcpListener::bind(("127.0.0.1", port)).unwrap();
        println!("chat device (8-bit): weights read in {} ms; listening on 127.0.0.1:{port}", t.elapsed().as_millis());
        for stream in listener.incoming() {
            let Ok(mut stream) = stream else { continue };
            let mut request = Vec::new();
            let mut buffer = [0u8; 8192];
            while !request.windows(4).any(|w| w == b"\r\n\r\n") {
                match stream.read(&mut buffer) { Ok(0) | Err(_) => break, Ok(n) => request.extend_from_slice(&buffer[..n]) }
                if request.len() > 1 << 20 { break; }
            }
            let request = String::from_utf8_lossy(&request).to_string();
            let path = request.split_whitespace().nth(1).unwrap_or("/").to_string();
            let t = Instant::now();
            let body: String = if path == "/begin" {
                cache = List::nil(); position = 0;
                "{\"position\":0}".into()
            } else if let Some(file) = path.strip_prefix("/load/").filter(|f| f.chars().all(|c| c.is_ascii_hexdigit())) {
                let load = || -> Result<(i64, List<List<List<i64>>>), &'static str> {
                    let bytes = std::fs::read(format!("{dir}/bucket/states/{file}.bin")).map_err(|_| "no such state")?;
                    let state = Bytes(Rc::from(&bytes[..]));
                    let fits = f1(state.clone(), nats(&name), f2(layers.clone()).map_err(|_| "overflow")?, f3(dims.clone(), 2), f3(dims.clone(), 3)).map_err(|_| "overflow")?;
                    if !fits { return Err("the state is not for this model"); }
                    Ok((f5(f6(state.clone()).map_err(|_| "overflow")?, 64).map_err(|_| "overflow")?, f16(state).map_err(|_| "overflow")?))
                };
                match load() {
                    Ok((p, read)) => { position = p; cache = read; format!("{{\"position\":{position},\"ms\":{:.1}}}", t.elapsed().as_secs_f64() * 1e3) }
                    Err(why) => format!("{{\"error\":\"{why}\"}}"),
                }
            } else if let Some(list) = path.strip_prefix("/feed/") {
                let ids: Vec<u64> = list.split(',').filter_map(|x| x.parse().ok()).collect();
                if ids.is_empty() { "{\"error\":\"no tokens\"}".into() } else {
                    let fed = f14(w.clone(), embed, norm, layers.clone(), dims.clone(), c[0], c[1], c[2], nats(&ids), position, f15(cache.clone()));
                    match fed.and_then(|h| f13(w.clone(), embed, norm, dims.clone(), c[2], h)) {
                        Ok((n, grown)) => { next = n; cache = grown; position += ids.len() as i64;
                            format!("{{\"position\":{position},\"next\":{next},\"ms\":{:.1}}}", t.elapsed().as_secs_f64() * 1e3) }
                        Err(_) => "{\"error\":\"the engine refused: a number did not fit\"}".into(),
                    }
                }
            } else if path == "/next" {
                match f21(w.clone(), embed, norm, layers.clone(), dims.clone(), c[0], c[1], c[2], next, position, cache.clone()) {
                    Ok((n, grown)) => { next = n; cache = grown; position += 1; format!("{{\"position\":{position},\"next\":{next},\"ms\":{:.1}}}", t.elapsed().as_secs_f64() * 1e3) }
                    Err(_) => "{\"error\":\"the engine refused: a number did not fit\"}".into(),
                }
            } else { "{\"error\":\"unknown path\"}".into() };
            let _ = write!(stream, "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n", body.len());
            let _ = stream.write_all(body.as_bytes());
        }
    }
}
