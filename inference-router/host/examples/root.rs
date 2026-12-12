// Prints the BLAKE3 piece-tree root of a file, as hex: the model's name in the loopback test.
fn main() {
    let mut f = std::fs::File::open(std::env::args().nth(1).unwrap()).unwrap();
    println!("{}", inference_router_host::wire::hex(&inference_router_host::fill::table_of(&mut f).unwrap().root()));
}
