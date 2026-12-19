//! holo-scale: the provider upstream's Cluster Autoscaler asks, on a Hologram node.
//!
//! The autoscaler is upstream's binary, unmodified, run with `--cloud-provider=externalgrpc`. It decides
//! that a pool needs one node more or that a node is no longer needed; this program is the other end of
//! that protocol. It creates and removes nothing. It keeps the size each pool should have and writes each
//! request as one line where the host reads it:
//!
//! ```text
//! MARK GROW <pool>
//! MARK SHRINK <pool> <node> <workloads>
//! ```
//!
//! `<workloads>` is the count of the node's Pods that no DaemonSet owns and that have not finished, read
//! from the cluster at that moment. The host puts each line to the fleet kernel's `scale` word
//! (hosts/web/cluster.mjs `grow` and `shrink`) and only then starts or stops a machine. A request the kernel
//! refuses is simply not carried out; the autoscaler sees that the node never came, or never left.
//!
//! A pool is the set of nodes labelled `hologram.pool=<name>`. The pools and their bounds are read from a
//! JSON file the host writes from the cluster record: `[{"id": "work", "min": 1, "max": 3}]`.
//!
//! Usage: `holo-scale <pools.json> [listen address, default 127.0.0.1:8086] [output, default /dev/console]`

use std::collections::BTreeMap;
use std::io::Write;
use std::sync::Mutex;

use tonic::{Request, Response, Status};

pub mod proto {
    tonic::include_proto!("clusterautoscaler.cloudprovider.v1.externalgrpc");
}
use proto::cloud_provider_server::{CloudProvider, CloudProviderServer};
use proto::*;

const LABEL: &str = "hologram.pool";

#[derive(serde::Deserialize, Clone)]
struct Pool {
    id: String,
    min: i32,
    max: i32,
}

struct Provider {
    pools: Vec<Pool>,
    /// The size each pool should have, once it has been read from the cluster.
    target: Mutex<BTreeMap<String, i32>>,
    out: String,
}

/// A name the cluster gave a node or a pool: lower-case letters, digits, `-` and `.` only.
fn plain(s: &str) -> bool {
    !s.is_empty() && s.len() <= 63 && s.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'.')
}

async fn kubectl(args: &[&str]) -> Result<String, Status> {
    let out = tokio::process::Command::new("kubectl")
        .args(args)
        .output()
        .await
        .map_err(|e| Status::unavailable(format!("kubectl: {e}")))?;
    if !out.status.success() {
        return Err(Status::unavailable(format!("kubectl: {}", String::from_utf8_lossy(&out.stderr))));
    }
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
}

impl Provider {
    fn pool(&self, id: &str) -> Result<&Pool, Status> {
        self.pools.iter().find(|p| p.id == id).ok_or_else(|| Status::not_found(format!("no pool {id}")))
    }
    fn group(p: &Pool) -> NodeGroup {
        NodeGroup { id: p.id.clone(), min_size: p.min, max_size: p.max, debug: format!("pool {} ({} to {})", p.id, p.min, p.max) }
    }
    /// The provider ids of the pool's nodes, as the cluster has them now.
    async fn nodes(&self, id: &str) -> Result<Vec<String>, Status> {
        let sel = format!("{LABEL}={id}");
        let out = kubectl(&["get", "nodes", "-l", &sel, "-o", "jsonpath={range .items[*]}{.spec.providerID}{\"\\n\"}{end}"]).await?;
        Ok(out.lines().filter(|l| !l.is_empty()).map(str::to_string).collect())
    }
    /// The pool's wanted size: what was asked for, or its nodes' count the first time.
    async fn size(&self, id: &str) -> Result<i32, Status> {
        if let Some(n) = self.target.lock().unwrap().get(id) {
            return Ok(*n);
        }
        // Counted by name, so a node the cluster has not yet given a provider id is still one of the pool's.
        let sel = format!("{LABEL}={id}");
        let n = kubectl(&["get", "nodes", "-l", &sel, "-o", "name"]).await?.lines().filter(|l| !l.is_empty()).count() as i32;
        Ok(*self.target.lock().unwrap().entry(id.to_string()).or_insert(n))
    }
    fn say(&self, line: &str) {
        if let Ok(mut f) = std::fs::OpenOptions::new().append(true).create(true).open(&self.out) {
            let _ = writeln!(f, "{line}");
        }
    }
}

type R<T> = Result<Response<T>, Status>;

#[tonic::async_trait]
impl CloudProvider for Provider {
    async fn node_groups(&self, _: Request<NodeGroupsRequest>) -> R<NodeGroupsResponse> {
        Ok(Response::new(NodeGroupsResponse { node_groups: self.pools.iter().map(Self::group).collect() }))
    }
    async fn node_group_for_node(&self, req: Request<NodeGroupForNodeRequest>) -> R<NodeGroupForNodeResponse> {
        let node = req.into_inner().node.unwrap_or_default();
        // A node of no pool (the server's default pool is not scaled) is answered with an empty group.
        let group = node.labels.get(LABEL).and_then(|id| self.pools.iter().find(|p| &p.id == id)).map(Self::group).unwrap_or_default();
        Ok(Response::new(NodeGroupForNodeResponse { node_group: Some(group) }))
    }
    async fn pricing_node_price(&self, _: Request<PricingNodePriceRequest>) -> R<PricingNodePriceResponse> {
        Err(Status::unimplemented("a person's own machines have no price"))
    }
    async fn pricing_pod_price(&self, _: Request<PricingPodPriceRequest>) -> R<PricingPodPriceResponse> {
        Err(Status::unimplemented("a person's own machines have no price"))
    }
    async fn gpu_label(&self, _: Request<GpuLabelRequest>) -> R<GpuLabelResponse> {
        Ok(Response::new(GpuLabelResponse { label: String::new() }))
    }
    async fn get_available_gpu_types(&self, _: Request<GetAvailableGpuTypesRequest>) -> R<GetAvailableGpuTypesResponse> {
        Ok(Response::new(GetAvailableGpuTypesResponse::default()))
    }
    async fn cleanup(&self, _: Request<CleanupRequest>) -> R<CleanupResponse> {
        Ok(Response::new(CleanupResponse {}))
    }
    async fn refresh(&self, _: Request<RefreshRequest>) -> R<RefreshResponse> {
        Ok(Response::new(RefreshResponse {}))
    }
    async fn node_group_target_size(&self, req: Request<NodeGroupTargetSizeRequest>) -> R<NodeGroupTargetSizeResponse> {
        let id = req.into_inner().id;
        self.pool(&id)?;
        Ok(Response::new(NodeGroupTargetSizeResponse { target_size: self.size(&id).await? }))
    }
    async fn node_group_increase_size(&self, req: Request<NodeGroupIncreaseSizeRequest>) -> R<NodeGroupIncreaseSizeResponse> {
        let r = req.into_inner();
        let p = self.pool(&r.id)?.clone();
        let now = self.size(&p.id).await?;
        if r.delta <= 0 || now + r.delta > p.max {
            return Err(Status::invalid_argument(format!("pool {} holds {now} of {}; {} more is refused", p.id, p.max, r.delta)));
        }
        self.target.lock().unwrap().insert(p.id.clone(), now + r.delta);
        for _ in 0..r.delta {
            self.say(&format!("MARK GROW {}", p.id));
        }
        Ok(Response::new(NodeGroupIncreaseSizeResponse {}))
    }
    async fn node_group_delete_nodes(&self, req: Request<NodeGroupDeleteNodesRequest>) -> R<NodeGroupDeleteNodesResponse> {
        let r = req.into_inner();
        let p = self.pool(&r.id)?.clone();
        for node in &r.nodes {
            if !plain(&node.name) || node.labels.get(LABEL) != Some(&p.id) {
                return Err(Status::invalid_argument(format!("{} is not a node of pool {}", node.name, p.id)));
            }
        }
        for node in &r.nodes {
            let now = self.size(&p.id).await?;
            if now - 1 < p.min {
                return Err(Status::invalid_argument(format!("pool {} holds {now}, its smallest size is {}", p.id, p.min)));
            }
            let sel = format!("spec.nodeName={}", node.name);
            let pods = kubectl(&["get", "pods", "-A", "--field-selector", &sel, "-o", "jsonpath={range .items[*]}{.status.phase}{\" \"}{.metadata.ownerReferences[0].kind}{\"\\n\"}{end}"]).await?;
            let workloads = pods.lines().filter(|l| {
                let mut w = l.split(' ');
                let (phase, owner) = (w.next().unwrap_or(""), w.next().unwrap_or(""));
                !phase.is_empty() && phase != "Succeeded" && phase != "Failed" && owner != "DaemonSet"
            }).count();
            self.target.lock().unwrap().insert(p.id.clone(), now - 1);
            self.say(&format!("MARK SHRINK {} {} {workloads}", p.id, node.name));
        }
        Ok(Response::new(NodeGroupDeleteNodesResponse {}))
    }
    async fn node_group_decrease_target_size(&self, req: Request<NodeGroupDecreaseTargetSizeRequest>) -> R<NodeGroupDecreaseTargetSizeResponse> {
        let r = req.into_inner();
        let p = self.pool(&r.id)?.clone();
        let (now, have) = (self.size(&p.id).await?, self.nodes(&p.id).await?.len() as i32);
        // Only a size that was asked for and not yet reached can be taken back: never below the nodes there are.
        if r.delta >= 0 || now + r.delta < have {
            return Err(Status::invalid_argument(format!("pool {} wants {now} and has {have}; {} is refused", p.id, r.delta)));
        }
        self.target.lock().unwrap().insert(p.id, now + r.delta);
        Ok(Response::new(NodeGroupDecreaseTargetSizeResponse {}))
    }
    async fn node_group_nodes(&self, req: Request<NodeGroupNodesRequest>) -> R<NodeGroupNodesResponse> {
        let id = req.into_inner().id;
        self.pool(&id)?;
        let running = instance_status::InstanceState::InstanceRunning as i32;
        let instances = self.nodes(&id).await?.into_iter().map(|id| Instance { id, status: Some(InstanceStatus { instance_state: running, error_info: None }) }).collect();
        Ok(Response::new(NodeGroupNodesResponse { instances }))
    }
    async fn node_group_template_node_info(&self, _: Request<NodeGroupTemplateNodeInfoRequest>) -> R<NodeGroupTemplateNodeInfoResponse> {
        Err(Status::unimplemented("a pool is sized from a node it already has"))
    }
    async fn node_group_get_options(&self, _: Request<NodeGroupAutoscalingOptionsRequest>) -> R<NodeGroupAutoscalingOptionsResponse> {
        Err(Status::unimplemented("the autoscaler's own options apply to every pool"))
    }
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut args = std::env::args().skip(1);
    let file = args.next().ok_or("usage: holo-scale <pools.json> [listen address] [output]")?;
    let listen = args.next().unwrap_or_else(|| "127.0.0.1:8086".into());
    let out = args.next().unwrap_or_else(|| "/dev/console".into());
    let pools: Vec<Pool> = serde_json::from_slice(&std::fs::read(&file)?)?;
    for p in &pools {
        if !plain(&p.id) || p.min < 0 || p.max < p.min || p.max > 32 {
            return Err(format!("pool {:?}: a plain name and bounds from 0 to 32", p.id).into());
        }
    }
    let provider = Provider { pools, target: Mutex::new(BTreeMap::new()), out };
    tonic::transport::Server::builder().add_service(CloudProviderServer::new(provider)).serve(listen.parse()?).await?;
    Ok(())
}
