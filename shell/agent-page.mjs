// The page's agent, loaded when the IDE first opens (as agent-panel.mjs is when the AI settings open): a visit that
// never edits pays nothing for it. bundle.mjs makes it one file, agent-page.bundle.mjs.
export { pageAgent, sessionOn } from "./agent-host.mjs";
export { prismExec } from "./agent-prism.mjs";
export { editorCheck } from "./agent-lexlean.mjs";
export { withDriveTools } from "./agent-drive.mjs";
export { machineDriver } from "./machine-driver.mjs";
export { linuxBridge } from "./linux-bridge.mjs";
export { agentInbox } from "./agent-inbox.mjs";
export { effectiveSettings } from "./agent-policy.mjs";
// The network's side of the page's agent (docs/NET-KERNEL.md): they build on the agent's own modules (branches, signed
// objects), which the site publishes only inside this bundle, so they are loaded from it and from nowhere else.
export { projectLinks } from "./open-elsewhere.mjs";
export { shareProject, openShare } from "./share-link.mjs";
export { withNetTools } from "./agent-net.mjs";
export { netKernel } from "./net-kernel.mjs";
export { stunOf } from "./relay.mjs";
