# Documents

## True now

- [README.md](../README.md): what Hologram is, how to try it, how it is checked
- [hosts/web/README.md](../hosts/web/README.md): the browser code, and its known limits
- [What is proved](../model/foundation/sandbox/CONFORMANCE.md): the rules for opening an app, one line a claim. Most folders under `model/` have their own
- [TEMPLATE-CONTRACT.md](TEMPLATE-CONTRACT.md): the rules this repository inherits from its template
- [TEMPLATE-VERIFICATION.md](TEMPLATE-VERIFICATION.md): what each check was shown to reject
- [CI.md](CI.md): how the checks run and what they cost
- [GOVERNANCE.md](../GOVERNANCE.md): who decides
- [LICENSING.md](../LICENSING.md): which licence covers which part

## Written on a date

Each of these records one piece of work on the day it was done. Read the date and status at the top before relying on it.

### Kernels and proofs

- [KERNELS.md](KERNELS.md): what is proved, and how the kernels came to be split
- [KERNEL-WORDS.md](KERNEL-WORDS.md): which kernel answers which question
- [NET-KERNEL.md](NET-KERNEL.md): the kernel that links a person's tabs and devices
- [STRUCTURAL-ADDRESS.md](STRUCTURAL-ADDRESS.md): naming content by its structure
- [GUARANTEES.md](GUARANTEES.md): the guarantees first proposed for proof

### The development environment

- [HOLO-BUILD-PLAN.md](HOLO-BUILD-PLAN.md): the work order for the editor
- [CURSOR-PARITY.md](CURSOR-PARITY.md) and [CURSOR-CAPABILITY-MAP.md](CURSOR-CAPABILITY-MAP.md): comparison with Cursor
- [WEBCONTAINERS-PARITY.md](WEBCONTAINERS-PARITY.md) and [WEBCONTAINERS-BRIEF.md](WEBCONTAINERS-BRIEF.md): comparison with StackBlitz WebContainers
- [NODE-DECISION.md](NODE-DECISION.md): why Node.js runs on the browser's own engine
- [LEXLEAN-IDE-TEST.md](LEXLEAN-IDE-TEST.md): a test that agents write only the model
- [SELF-EDIT-STRESS.md](SELF-EDIT-STRESS.md): editing Hologram from inside Hologram
- [RAG-ANYTHING.md](RAG-ANYTHING.md): questions answered from a person's documents
- [GROK-BUILD-OBSERVED.md](GROK-BUILD-OBSERVED.md) and [OPENING-SEQUENCE.md](OPENING-SEQUENCE.md): observations of Grok Build

### Agents, and Q, Hologram's own agent

- [AGENTS-MCP.md](AGENTS-MCP.md): how outside agents connect, over MCP (Model Context Protocol)
- [AGENTS-INSIDE.md](AGENTS-INSIDE.md): agents working inside Hologram
- [TOGETHER.md](TOGETHER.md): more than one person or agent in one thing, a design; its rules and a stress trial are in [prototypes/together](prototypes/together/README.md)
- [ONE-Q.md](ONE-Q.md): making Q one agent everywhere
- [Q-HARNESS.md](Q-HARNESS.md): Q's plugins, skills and helpers
- [Q-COMPUTE.md](Q-COMPUTE.md): Q's speed and reuse of results
- [Q-BOT-PHASE0.md](Q-BOT-PHASE0.md) and [Q-BOT-PHASE1.md](Q-BOT-PHASE1.md): Linux measurements, then Q's desk
- [Q-HOLOHUB.md](Q-HOLOHUB.md): Q on holohub.io
- [SPEECH-TO-SPEECH.md](SPEECH-TO-SPEECH.md) and [its test report](SPEECH-TO-SPEECH-TEST.md): talking with an agent

### Linux, desktop and compute

- [NATIVE-MACHINE.md](NATIVE-MACHINE.md): Linux on the computer's own hypervisor
- [LINUX-DESKTOP-EXPLORATION.md](LINUX-DESKTOP-EXPLORATION.md): options for a full Linux desktop
- [ELECTRON.md](ELECTRON.md): Electron apps in a tab
- [TAURI-GPUI.md](TAURI-GPUI.md): desktop app measurements
- [COMPUTE.md](COMPUTE.md): the compute engine as one LexLean model
- Compute and Kubernetes: phases [A](COMPUTE-KUBERNETES-PHASE-A.md), [B](COMPUTE-KUBERNETES-PHASE-B.md) and [C](COMPUTE-KUBERNETES-PHASE-C.md)
- [HCI-SOCKETS.md](HCI-SOCKETS.md): how Hologram HCI is to connect to other infrastructure
- [OCI-IMAGES-AS-MODELS.md](OCI-IMAGES-AS-MODELS.md): container images as models

### Network, identity and language

- [OBJECT-INTERNET.md](OBJECT-INTERNET.md): objects shared over today's internet
- [PRISM-ID-SEALED-AT-REST.md](PRISM-ID-SEALED-AT-REST.md): a proposal to protect stored identity keys
- [HOLOHUB-WORDS.md](HOLOHUB-WORDS.md): holohub.io in the reader's language

### Project and background

- [ARCHITECTURE.md](ARCHITECTURE.md) and [FEATURE-MAP.md](FEATURE-MAP.md): the first design and the study behind it
- [VERDANT-NETWORKING-STUDY.md](VERDANT-NETWORKING-STUDY.md) and [VERDANT-SELF-BUILD-STUDY.md](VERDANT-SELF-BUILD-STUDY.md): studies of VerdantUI
- `prompts/`: the briefs behind the work above

# Architecture owner register

This repository's architecture-owner map. Link accepted decisions and
revision-bound contracts here, never grant approvals through index prose.

## Architecture owner register

No owner pages are registered yet. Coverage is NOT_ESTABLISHED until
scoped owners are added and their design accepted.
