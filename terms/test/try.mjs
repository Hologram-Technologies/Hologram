// TEST ONLY: the Inference router's call site, as the router session is asked to wire it: check, then send or refuse.
import { check } from "/terms/terms.mjs";

const rows = (await (await fetch("/providers", { cache: "no-store" })).json()).filter((p) => p.kind === "infer");
const sel = document.getElementById("provider");
for (const p of rows) sel.append(new Option(p.label, p.name));
const out = document.getElementById("out");
async function got() {
  const list = await (await fetch("/providers/received", { cache: "no-store" })).json();
  document.getElementById("got").textContent = `Requests the providers actually received: ${list.length ? list.map((r) => r.provider).join(", ") : "none"}.`;
}
document.getElementById("run").onclick = async () => {
  const fresh = (await (await fetch("/providers", { cache: "no-store" })).json()).find((p) => p.name === sel.value);
  const r = await check({ kind: "infer", party: fresh });
  out.className = `out ${r.go ? "ok" : "no"}`;
  if (!r.go) { out.textContent = r.reason; await got(); return; }
  const answer = await (await fetch(`/providers/${fresh.name}/run`, { method: "POST", body: JSON.stringify({ prompt: document.getElementById("prompt").value }) })).json();
  out.textContent = `${r.reason}\n\n${answer.reply}`;
  out.style.whiteSpace = "pre-wrap";
  await got();
};
await got();
