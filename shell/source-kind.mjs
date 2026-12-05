// What a path holds, for the source word (HK-71). Apart from the branch (agent-branch.mjs) so that the IDE's bridge,
// which the host page loads at its first screen, classes paths the same way without loading the branch.
/**
 * What a path holds, for the source word (HK-71): "derived" under any .prism/ folder (builds, generated clients);
 * "lexlean" for a LexLean module (.lex.tex), the one thing an agent writes; inside a Prism project (a folder that holds
 * prism.toml) "register" for its registers and manifests (prism.toml, lexlean.toml, model/*.toml,
 * features/suites/*.feature) and "page" for its view/ folder; else "other".
 * `projects` is the set of Prism project folders, relative to the workspace ("" for the workspace itself).
 */
export function sourceKind(path, projects) {
  const parts = path.split("/");
  const name = parts[parts.length - 1];
  if (parts.includes(".prism")) return "derived";
  // A LexLean module is one wherever it lies; whether an agent may write it is the mode's to say (HK-71).
  if (name.endsWith(".lex.tex")) return "lexlean";
  // A prism.toml declares a project: it is that project's manifest from the first write.
  if (name === "prism.toml") return "register";
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    if (!projects.has(parts.slice(0, i).join("/"))) continue;
    const inside = parts.slice(i);
    // The app's page: a view/ folder of the project (the template's app/view/), HTML, JavaScript and styles.
    if (inside.slice(0, -1).includes("view")) return "page";
    // The registers and manifests a build reads beside the model.
    if (name === "lexlean.toml") return "register";
    if (inside.length === 2 && inside[0] === "model" && name.endsWith(".toml")) return "register";
    if (inside.length === 3 && inside[0] === "features" && inside[1] === "suites" && name.endsWith(".feature")) return "register";
    return "other";
  }
  return "other";
}
