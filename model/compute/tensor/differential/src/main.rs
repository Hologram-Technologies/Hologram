use std::io::Read;
fn main() {
    let mut input = Vec::new();
    std::io::stdin().read_to_end(&mut input).unwrap();
    let k = hologram_compute_head_kappa::run(hologram_compute_head_kappa::Bytes::lit(&input)).unwrap();
    let c = hologram_compute_chunk_kappa::run(hologram_compute_chunk_kappa::Bytes::lit(&input)).unwrap();
    let s = hologram_compute_holo_sealed::run(hologram_compute_holo_sealed::Bytes::lit(&input)).unwrap();
    println!("{} {} {}", String::from_utf8_lossy(k.octets()), String::from_utf8_lossy(c.octets()), s);
}
