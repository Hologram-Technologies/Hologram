// What a path holds, for the source word (HK-71). Apart from the branch (agent-branch.mjs) so that the IDE's bridge,
// which the host page loads at its first screen, classes paths the same way without loading the branch.
//
// The answers come from the LexLean model SourceKind, projected to certified rust-std and compiled into origin.wasm.
// This file maps the path and the project set to bytes. The handwritten classifier this replaces is in git at origin/main.
import { loadModule } from "./wasm-load.mjs";

const module = await loadModule(new URL("./origin.wasm", import.meta.url), "blake3:84bd5e167e95cd9aa5d1b00242f3e23fbf1dadbbd85d7c7cf71c663c8e6a6896");
const encode = new TextEncoder();
const decode = new TextDecoder();

/**
 * What a path holds, for the source word (HK-71): "derived" under any .prism/ folder (builds, generated clients);
 * "lexlean" for a LexLean module (.lex.tex), the one thing an agent writes; inside a Prism project (a folder that holds
 * prism.toml) "register" for its registers and manifests (prism.toml, lexlean.toml, model/*.toml,
 * features/suites/*.feature) and "page" for its view/ folder; else "other".
 * `projects` is the set of Prism project folders, relative to the workspace ("" for the workspace itself).
 */
export function sourceKind(path, projects) {
  const names = [...projects];
  const listed = names.includes("") ? `\n${names.filter((name) => name !== "").join("\n")}` : names.join("\n");
  const answer = module.call("source_kind", module.put(0, encode.encode(String(path))), module.put(1, encode.encode(listed)));
  return decode.decode(answer);
}
