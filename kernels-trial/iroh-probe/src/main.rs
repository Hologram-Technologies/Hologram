//! One process, two iroh endpoints. The sender holds one block; the receiver fetches it by its hash alone.
//! Checks: the hash iroh-blobs gives the block is blake3(bytes), which is the digest a κ names; the fetched
//! bytes equal the sent ones. Prints the time to the first verified byte range and the throughput.
use iroh::{endpoint::presets, protocol::Router, Endpoint};
use iroh_blobs::{store::mem::MemStore, BlobsProtocol};
use std::time::Instant;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    // A directory argument: every file in it is a containers block named by the hex of its κ digest.
    if let Some(dir) = std::env::args().nth(1).filter(|a| std::path::Path::new(a).is_dir()) {
        return blocks(&dir).await;
    }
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

/// Real blocks: the sender holds each file of `dir`; the receiver fetches each by the hash in its file name alone.
/// Checks, per block: the name is blake3(bytes), the iroh hash is that same digest, and the fetched bytes are equal.
async fn blocks(dir: &str) -> anyhow::Result<()> {
    let mut held_blocks = Vec::new();
    for entry in std::fs::read_dir(dir)? {
        let path = entry?.path();
        let name = path.file_stem().and_then(|s| s.to_str()).unwrap_or_default().to_string();
        held_blocks.push((name, std::fs::read(&path)?));
    }
    held_blocks.sort();
    anyhow::ensure!(!held_blocks.is_empty(), "no blocks in {dir}");
    let sender = Endpoint::bind(presets::N0).await?;
    let held = MemStore::new();
    let mut hashes = Vec::new();
    for (name, bytes) in &held_blocks {
        let kappa = blake3::hash(bytes);
        anyhow::ensure!(kappa.to_hex().as_str() == name, "block {name}: its bytes are not this kappa");
        let tag = held.add_slice(bytes).await?;
        anyhow::ensure!(tag.hash.as_bytes() == kappa.as_bytes(), "block {name}: the iroh hash is not the kappa digest");
        hashes.push(tag.hash);
    }
    let router = Router::builder(sender.clone()).accept(iroh_blobs::ALPN, BlobsProtocol::new(&held, None)).spawn();
    let _ = sender.online().await;
    let receiver = Endpoint::bind(presets::N0).await?;
    let _ = receiver.online().await;
    let got = MemStore::new();
    let start = Instant::now();
    let mut total = 0usize;
    for (hash, (name, bytes)) in hashes.iter().zip(&held_blocks) {
        got.downloader(&receiver).download(*hash, Some(sender.id())).await?;
        let back = got.get_bytes(*hash).await?;
        anyhow::ensure!(back.as_ref() == bytes.as_slice(), "block {name}: the fetched bytes differ");
        total += bytes.len();
    }
    let secs = start.elapsed().as_secs_f64();
    println!("{{\"blocks\":{},\"bytes\":{total},\"seconds\":{secs:.3},\"nameIsKappa\":true,\"irohHashIsKappa\":true,\"bytesEqual\":true}}", held_blocks.len());
    router.shutdown().await?;
    receiver.close().await;
    Ok(())
}
