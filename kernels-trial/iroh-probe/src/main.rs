//! One process, two iroh endpoints. The sender holds one block; the receiver fetches it by its hash alone.
//! Checks: the hash iroh-blobs gives the block is blake3(bytes), which is the digest a κ names; the fetched
//! bytes equal the sent ones. Prints the time to the first verified byte range and the throughput.
use iroh::{endpoint::presets, protocol::Router, Endpoint};
use iroh_blobs::{store::mem::MemStore, BlobsProtocol};
use std::time::Instant;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let mb: usize = std::env::args().nth(1).and_then(|s| s.parse().ok()).unwrap_or(64);
    // Deterministic bytes (xorshift32), so the κ is the same on every run.
    let mut x: u32 = 0x9e37_79b9;
    let bytes: Vec<u8> = (0..mb << 20).map(|_| { x ^= x << 13; x ^= x >> 17; x ^= x << 5; x as u8 }).collect();
    let kappa = blake3::hash(&bytes);

    let sender = Endpoint::bind(presets::N0).await?;
    let held = MemStore::new();
    let tag = held.add_slice(&bytes).await?;
    let same = tag.hash.as_bytes() == kappa.as_bytes();
    println!("kappa blake3:{} iroh {} same={same}", kappa.to_hex(), tag.hash);
    let router = Router::builder(sender.clone()).accept(iroh_blobs::ALPN, BlobsProtocol::new(&held, None)).spawn();
    let _ = sender.online().await;

    let receiver = Endpoint::bind(presets::N0).await?;
    let _ = receiver.online().await;
    let got = MemStore::new();
    let start = Instant::now();
    got.downloader(&receiver).download(tag.hash, Some(sender.id())).await?;
    let secs = start.elapsed().as_secs_f64();
    let back = got.get_bytes(tag.hash).await?;
    let equal = back.as_ref() == bytes.as_slice();
    println!("{{\"megabytes\":{mb},\"seconds\":{secs:.3},\"megabytesPerSecond\":{:.0},\"hashIsKappa\":{same},\"bytesEqual\":{equal}}}", mb as f64 / secs);
    router.shutdown().await?;
    receiver.close().await;
    anyhow::ensure!(same && equal, "the iroh hash is not the κ digest, or the bytes differ");
    Ok(())
}
