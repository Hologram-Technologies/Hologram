fn main() -> Result<(), Box<dyn std::error::Error>> {
    // The protocol file is upstream's, unmodified: kubernetes/autoscaler, tag cluster-autoscaler-1.37.0,
    // cluster-autoscaler/cloudprovider/externalgrpc/protos/externalgrpc.proto.
    tonic_prost_build::configure()
        .build_client(false)
        .compile_protos(&["proto/externalgrpc.proto"], &["proto"])?;
    Ok(())
}
