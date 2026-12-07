// A project: one object that holds what a piece of work is made of, named by a κ.
//
//   files         the κ of the project's files as one snapshot (kind blake3-bytes), or null before there are any
//   capabilities  what the project uses: an app, a machine, a kernel. Apps are capabilities, not places to go.
//   windows       the windows it had open and where, as the window manager keeps them (wm.mjs); each belongs to a
//                 capability of this project
//   grants        what each capability may do; a grant names a capability of this project and nothing outside it
//   record        the κ of each observation about it (kind sha256-canonical-json; observer.mjs)
//
// The project's own κ is the structural address of this record (structure.mjs): SHA-256 of its canonical JSON, kind
// sha256-canonical-json. Change anything and it is another κ; the list then names the new one and what it replaced.
// κ has kinds and the kind is always written; addresses of different kinds are never compared.
//
// Opening a project restores its windows: the window manager already keeps and restores a layout under a key, so
// opening writes the project's windows under that key and asks it to restore. Nothing here draws a window.
import { structureOf } from "./structure.mjs";

export const PROJECT_SCHEMA = "hologram/project/1";
export const LIST_SCHEMA = "hologram/project-list/1";
export const KIND_BYTES = "blake3-bytes";
export const KIND_STRUCTURE = "sha256-canonical-json";
/** Where the list and its records are kept, and where the window manager keeps the open project's windows. */
export const LIST_KEY = "hologram.projects";
export const WINDOWS_KEY = "hologram.project.windows";
export const NAME_MAXIMUM = 80;

const encoder = new TextEncoder();
const refuse = (reason, message) => { throw Object.assign(new Error(message), { code: `project.${reason}`, reason }); };
const isKappa = (k, kind) => k !== null && typeof k === "object" && k.kind === kind && typeof k.value === "string" && k.value.length > 0;
const number = (n) => Number.isFinite(n) ? Math.round(n) : 0;

/** A project record from its parts, in one fixed shape, with nothing else carried along. */
export function makeProject({ name, files = null, capabilities = [], windows = [], grants = [], record = [], replaces = null }) {
  return sound({
    schema: PROJECT_SCHEMA,
    name: String(name ?? "").trim(),
    files: files === null ? null : { kind: files.kind, value: files.value },
    capabilities: capabilities.map((c) => ({ id: String(c.id), kappa: c.kappa ? { kind: c.kappa.kind, value: c.kappa.value } : null })),
    windows: windows.map((w) => ({ id: String(w.id), x: number(w.x), y: number(w.y), w: number(w.w), h: number(w.h), max: w.max === true, min: w.min === true, snap: typeof w.snap === "string" ? w.snap : null })),
    grants: grants.map((g) => ({ capability: String(g.capability), allows: String(g.allows) })),
    record: record.map((k) => ({ kind: k.kind, value: k.value })),
    replaces: replaces === null ? null : { kind: replaces.kind, value: replaces.value },
  });
}

/** The record, or a named refusal: what makes a record a project and not just JSON. */
export function sound(project) {
  if (project?.schema !== PROJECT_SCHEMA) refuse("schema", `not a ${PROJECT_SCHEMA} record`);
  if (typeof project.name !== "string" || project.name === "" || project.name.length > NAME_MAXIMUM) refuse("name", `a project has a name of 1 to ${NAME_MAXIMUM} characters`);
  if (project.files !== null && !isKappa(project.files, KIND_BYTES)) refuse("files", `a project's files are named by a ${KIND_BYTES} κ, or null`);
  const ids = project.capabilities.map((c) => c.id);
  if (ids.some((id) => id === "") || new Set(ids).size !== ids.length) refuse("capabilities", "each capability is named once");
  if (project.capabilities.some((c) => c.kappa !== null && !isKappa(c.kappa, KIND_BYTES) && !isKappa(c.kappa, KIND_STRUCTURE))) refuse("capabilities", "a capability's κ has its kind written");
  if (project.windows.some((w) => !ids.includes(w.id))) refuse("windows", "a window belongs to a capability of its project");
  if (new Set(project.windows.map((w) => w.id)).size !== project.windows.length) refuse("windows", "a capability has one window");
  if (project.grants.some((g) => !ids.includes(g.capability) || g.allows === "")) refuse("grants", "a grant names a capability of its project and what it allows");
  if (project.record.some((k) => !isKappa(k, KIND_STRUCTURE))) refuse("record", `an observation is named by a ${KIND_STRUCTURE} κ`);
  if (project.replaces !== null && !isKappa(project.replaces, KIND_STRUCTURE)) refuse("replaces", `the project it replaces is named by a ${KIND_STRUCTURE} κ`);
  return project;
}

/** The project's κ: the structural address of its record, with the kind written. */
export async function projectKappa(project) {
  const found = await structureOf(encoder.encode(JSON.stringify(sound(project))));
  return { kind: KIND_STRUCTURE, profile: found.profile, value: found.sha256 };
}

/**
 * The list of projects on this device. `storage` keeps text by key (localStorage's three calls); `windows` is the
 * window manager, or null where there is no screen; `apps` are the capabilities a new project starts with.
 */
export function openProjects({ storage, windows = null, apps = [], windowsKey = WINDOWS_KEY, listKey = LIST_KEY }) {
  const recordKey = (value) => `${listKey}:${value}`;
  const readList = () => {
    try { const kept = JSON.parse(storage.getItem(listKey) ?? "null"); return kept?.schema === LIST_SCHEMA && Array.isArray(kept.projects) ? kept.projects : []; } catch { return []; }
  };
  const writeList = (projects) => storage.setItem(listKey, JSON.stringify({ schema: LIST_SCHEMA, projects }));
  let current = null; // the name of the open project, or null while none is open or one is being opened

  /** Keep a record under its κ and name it in the list; the record it replaces leaves the store. */
  const keep = async (project) => {
    const kappa = await projectKappa(project);
    storage.setItem(recordKey(kappa.value), JSON.stringify(project));
    const list = readList(), at = list.findIndex((entry) => entry.name === project.name);
    const was = at < 0 ? null : list[at].kappa.value;
    if (at < 0) list.push({ name: project.name, kappa }); else list[at] = { name: project.name, kappa };
    writeList(list);
    if (was !== null && was !== kappa.value) storage.removeItem(recordKey(was));
    return kappa;
  };

  /** A record by the κ the list names, held to that κ by computing it again; anything else is refused. */
  const get = async (name) => {
    const entry = readList().find((e) => e.name === name);
    if (!entry) refuse("absent", `no project named ${name}`);
    let project;
    try { project = sound(JSON.parse(storage.getItem(recordKey(entry.kappa.value)))); } catch (error) { if (String(error?.code).startsWith("project.")) throw error; refuse("absent", `the record of ${name} is not kept`); }
    if ((await projectKappa(project)).value !== entry.kappa.value) refuse("mismatch", `the record of ${name} is not the one its κ names`);
    return { project, kappa: entry.kappa };
  };

  const kept = () => { try { const w = JSON.parse(storage.getItem(windowsKey) ?? "[]"); return Array.isArray(w) ? w : []; } catch { return []; } };

  /** Keep the open project's windows as they are now. A layout that is the same keeps the same κ. */
  const keepWindows = async () => {
    if (current === null) return null;
    const name = current, { project, kappa } = await get(name);
    const next = makeProject({ ...project, windows: kept().filter((w) => project.capabilities.some((c) => c.id === w?.id)) });
    const same = (await projectKappa(next)).value === kappa.value;
    return same || current !== name ? kappa : keep(makeProject({ ...next, replaces: kappa }));
  };

  return Object.freeze({
    list: () => readList().map((entry) => ({ name: entry.name, kappa: { ...entry.kappa } })),
    get,
    keepWindows,
    get current() { return current; },
    /** A new project with the apps as its capabilities and nothing open. Refused when the name is taken. */
    async create(name) {
      const project = makeProject({ name, capabilities: apps.map((id) => ({ id })) });
      if (readList().some((entry) => entry.name === project.name)) refuse("taken", `a project named ${project.name} is already here`);
      return keep(project);
    },
    /** Open a project: keep the open one's windows, close them, then have the window manager restore this one's. */
    async open(name) {
      await get(name);
      await keepWindows();
      current = null;
      for (const win of windows?.list() ?? []) windows.close(win.id);
      const { project, kappa } = await get(name);
      storage.setItem(windowsKey, JSON.stringify(project.windows));
      windows?.restore();
      current = project.name;
      return { project, kappa };
    },
    async remove(name) {
      const list = readList(), entry = list.find((e) => e.name === name);
      if (!entry) return false;
      storage.removeItem(recordKey(entry.kappa.value));
      writeList(list.filter((e) => e.name !== name));
      if (current === name) current = null;
      return true;
    },
  });
}
