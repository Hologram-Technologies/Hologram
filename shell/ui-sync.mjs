// Hologram's own interface, projected from its LexLean model (docs/AGENTS-INSIDE.md section 8; the helpers' roles,
// docs/Q-HARNESS.md): every surface module
// of ui/app/src (a module whose definition is `surface`) is read (surface.mjs readSurface: the writer's form, or
// refused) and written into ui-surfaces.mjs as its elements, so every page and bundle of the shell draws Hologram's
// screens from the model, as plain JavaScript data. ui-surfaces.mjs is derived: never edit it; change the model
// (by hand, or Q by surface.patch) and run this again.
//
//   node ui-sync.mjs           write ui-surfaces.mjs
//   node ui-sync.mjs --check   exit 1 when ui-surfaces.mjs is not the projection of the model as it is
import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { isSurface, readSurface } from "./surface.mjs";
import { isRoles, readRoles } from "./helper-roles.mjs";
import { isDesk, readDesk } from "./desk-words.mjs";
import { isWindowDesk, readWindowDesk } from "./window-desk-read.mjs";
import { isAgentPanel, readAgentPanel } from "./agent-panel-read.mjs";
import { isSideProjects, readSideProjects } from "./side-projects-read.mjs";
import { isAgentCard, readAgentCard } from "./agent-card-read.mjs";
import { isBootPage, readBootPage } from "./boot-page-read.mjs";
import { isRunPage, readRunPage } from "./run-page-read.mjs";
import { isVoicePage, readVoicePage } from "./voice-page-read.mjs";
import { isProjectPage, readProjectPage } from "./project-page-read.mjs";
import { isConsolePage, readConsolePage } from "./console-page-read.mjs";

const model = new URL("../ui/app/src/", import.meta.url);
const out = new URL("./ui-surfaces.mjs", import.meta.url);

/** The projection's text, from the model's surface modules, in the order of their names. */
export async function projection() {
  const surfaces = [];
  let roles = [];
  let desk = [];
  let windows = { apps: [], snaps: [], layouts: [], codes: {} };
  let panel = { says: [], codes: {} };
  let side = { says: [], codes: {} };
  let card = { says: [], codes: {} };
  let boot = { says: [], codes: {} };
  let runWords = { says: [], codes: {} };
  let talkWords = { says: [], codes: {} };
  let projectWords = { says: [], codes: {} };
  let consoleWords = { says: [], codes: {} };
  for (const name of (await readdir(model)).filter((n) => n.endsWith(".lex.tex")).sort()) {
    const text = await readFile(new URL(name, model), "utf8");
    // The roles Q may start helpers in (HelperRoles.lex.tex), read in the writer's form only.
    if (isRoles(text)) { roles = readRoles(text); continue; }
    // The words of Q's desk (AgentDesk.lex.tex), read the same way.
    if (isDesk(text)) { desk = readDesk(text); continue; }
    // The desk's windows (WindowDesk.lex.tex): its apps, its snaps' names and its layouts; its step and view are asked.
    if (isWindowDesk(text)) { windows = readWindowDesk(text); continue; }
    // The AI settings panel (AgentPanel.lex.tex): what it may say and its codes; its step and view are asked.
    if (isAgentPanel(text)) { panel = readAgentPanel(text); continue; }
    // The home sidebar (SideProjects.lex.tex): its words and codes; its step and view are asked.
    if (isSideProjects(text)) { side = readSideProjects(text); continue; }
    // The agents list's card (AgentCard.lex.tex): its words, keys of DESK, and codes; its step and view are asked.
    if (isAgentCard(text)) { card = readAgentCard(text); continue; }
    // The boot page (BootPage.lex.tex): its words and codes; its step and view are asked.
    if (isBootPage(text)) { boot = readBootPage(text); continue; }
    // The run page (RunPage.lex.tex): its words and codes; its step and view are asked.
    if (isRunPage(text)) { runWords = readRunPage(text); continue; }
    // The voice test page (VoicePage.lex.tex): its words and codes; its step and view are asked.
    if (isVoicePage(text)) { talkWords = readVoicePage(text); continue; }
    // The project page (ProjectPage.lex.tex): its words and codes; its step and view are asked.
    if (isProjectPage(text)) { projectWords = readProjectPage(text); continue; }
    // The System Console (ConsolePage.lex.tex): its words and codes; its step and view are asked.
    if (isConsolePage(text)) { consoleWords = readConsolePage(text); continue; }
    if (!isSurface(text)) continue;
    const { module, elements } = readSurface(text);
    if (`${module}.lex.tex` !== name) throw new Error(`${name} declares ${module}`);
    surfaces.push([module, elements]);
  }
  const body = surfaces.map(([module, elements]) => `  ${module}: Object.freeze([\n${elements.map((e) => `    Object.freeze(${JSON.stringify(e)}),`).join("\n")}\n  ]),`).join("\n");
  return `// Derived from ui/app/src (Hologram's interface model, LexLean) by ui-sync.mjs. Never edit this file: change the
// model and run \`node ui-sync.mjs\` again. test/ui-surfaces.test.mjs holds it equal to the model.
export const SURFACES = Object.freeze({
${body}
});
export const ROLES = Object.freeze([
${roles.map((r) => `  Object.freeze(${JSON.stringify(r)}),`).join("\n")}
]);
export const DESK = Object.freeze({
${desk.map((w) => `  ${JSON.stringify(w.key)}: ${JSON.stringify(w.text)},`).join("\n")}
});
export const APPS = Object.freeze([
${windows.apps.map((a) => `  Object.freeze(${JSON.stringify(a)}),`).join("\n")}
]);
export const SNAP_NAMES = Object.freeze(${JSON.stringify(windows.snaps)});
export const DESK_CODES = Object.freeze(${JSON.stringify(windows.codes)});
export const LAYOUTS = Object.freeze([
${windows.layouts.map((row) => `  Object.freeze(${JSON.stringify(row)}),`).join("\n")}
]);
export const PANEL_SAYS = Object.freeze([
${panel.says.map((t) => `  ${JSON.stringify(t)},`).join("\n")}
]);
export const PANEL_CODES = Object.freeze(${JSON.stringify(panel.codes)});
export const SIDE_SAYS = Object.freeze([
${side.says.map((t) => `  ${JSON.stringify(t)},`).join("\n")}
]);
export const SIDE_CODES = Object.freeze(${JSON.stringify(side.codes)});
export const CARD_SAYS = Object.freeze(${JSON.stringify(card.says)});
export const CARD_CODES = Object.freeze(${JSON.stringify(card.codes)});
export const BOOT_SAYS = Object.freeze(${JSON.stringify(boot.says)});
export const BOOT_CODES = Object.freeze(${JSON.stringify(boot.codes)});
export const RUN_SAYS = Object.freeze(${JSON.stringify(runWords.says)});
export const RUN_CODES = Object.freeze(${JSON.stringify(runWords.codes)});
export const TALK_SAYS = Object.freeze(${JSON.stringify(talkWords.says)});
export const TALK_CODES = Object.freeze(${JSON.stringify(talkWords.codes)});
export const PROJECT_SAYS = Object.freeze(${JSON.stringify(projectWords.says)});
export const PROJECT_CODES = Object.freeze(${JSON.stringify(projectWords.codes)});
export const CONSOLE_SAYS = Object.freeze(${JSON.stringify(consoleWords.says)});
export const CONSOLE_CODES = Object.freeze(${JSON.stringify(consoleWords.codes)});
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const want = await projection();
  if (process.argv.includes("--check")) {
    const have = await readFile(out, "utf8").catch(() => "");
    if (have !== want) { console.error("ui-surfaces.mjs is not the projection of ui/app/src: run node ui-sync.mjs"); process.exit(1); }
    console.log("ui-surfaces.mjs is the projection of ui/app/src");
  } else {
    await writeFile(out, want);
    console.log(`ui-surfaces.mjs written from ui/app/src`);
  }
}
