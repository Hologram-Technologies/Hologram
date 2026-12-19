// What a phone's webview gives Hologram's page, asked from outside the app (mobile.yml, the emulator and simulator
// jobs). Android: the debug APK is installed on a running emulator or phone with adb and started; the webview of a debug
// build answers Chrome's DevTools protocol on a local socket (webview_devtools_remote_<pid>), which adb forwards here.
// iOS: the debug simulator app is installed and started with simctl; its WKWebView (inspectable in a debug build)
// answers WebKit's inspector protocol through ios_webkit_debug_proxy. Every question is then one expression evaluated
// in the page the app itself opened. Nothing in the app is changed or built for this.
//
// An answer is either measured, with its value, or "not measured" with the reason. Nothing is guessed. The run fails
// only when the page the app shows is not the release's own, or cannot be reached at all.
//
//   node hosts/desktop/phone-probe.mjs --apk <file or folder> [--gradle <folder>] [--out <folder>]
//   node hosts/desktop/phone-probe.mjs --ios --app <Hologram.app> [--udid <simulator>] [--proxy <http://127.0.0.1:9222>]
//   node hosts/desktop/phone-probe.mjs [--ios] --planted --expect <a wrong address>    must fail the load check; exits 0 only then
//   node hosts/desktop/phone-probe.mjs --cdp <http://127.0.0.1:port> --expect <address>    no device: a browser's DevTools port
//
// Real phones (Firebase Test Lab, mobile.yml's android-phones job): no debugger reaches a phone in Test Lab, so the same
// questions are put by the page itself. --emit-page writes them as one script, added to a probe build's agents.html only
// (never to the release); the page writes each answer to the console, which the phone's log keeps, and --logcat reads
// them back from that log into the same table.
//   node hosts/desktop/phone-probe.mjs --emit-page <file.js>
//   node hosts/desktop/phone-probe.mjs --logcat <logcat file> --device <"Pixel 8, Android 14"> [--apk <file>] [--out <folder>]
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { blake3Hex } from "../web/hash.mjs";

const arg = (name, otherwise = null) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? otherwise : process.argv[i + 1] ?? otherwise; };
const flag = (name) => process.argv.includes(`--${name}`);
const PACKAGE = arg("package", "ai.gethologram.desktop");
const IOS = flag("ios");
const UDID = arg("udid", "booted");
const PROXY = arg("proxy", "http://127.0.0.1:9222");
const EXPECT = arg("expect", IOS ? "hologram://localhost/" : "http://hologram.localhost/");
const OUT = arg("out", IOS ? "ios-probe" : "android-probe");
const PORT = Number(arg("port", "9222"));
const PLANTED = flag("planted");
const CDP_ONLY = arg("cdp");
const WAIT = Number(arg("wait", PLANTED ? "15" : "120")) * 1000;
const EMIT = arg("emit-page");
const LOGCAT = arg("logcat");
const EMULATOR = LOGCAT ? "a real phone's answer" : IOS ? "a simulator's answer, not a phone's" : "an emulator's answer, not a phone's";

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const measured = (value, note) => ({ measured: true, value, ...(note ? { note } : {}) });
const notMeasured = (reason) => ({ measured: false, reason: String(reason).slice(0, 600) });
const adb = (args, { binary = false, timeout = 60000 } = {}) => {
  if (CDP_ONLY) throw new Error("no device in this run");
  const out = execFileSync("adb", args, { timeout, maxBuffer: 256 << 20, stdio: ["ignore", "pipe", "pipe"] });
  return binary ? out : out.toString("utf8").trim();
};
const attempt = (ask) => { try { return measured(ask()); } catch (e) { return notMeasured(e.stderr?.toString().trim() || e.message); } };

// --- Chrome's DevTools protocol, over a WebSocket written out here: no Origin header is sent (the webview refuses a
// --- socket from an origin it was not told to allow), and nothing is installed on the runner for it.
const getJson = (path, base = IOS ? PROXY : CDP_ONLY ?? `http://127.0.0.1:${PORT}`) => new Promise((done, fail) => {
  const req = http.get(`${base}${path}`, { timeout: 5000 }, (res) => {
    let text = "";
    res.setEncoding("utf8").on("data", (d) => (text += d)).on("end", () => { try { done(JSON.parse(text)); } catch { fail(new Error(`not JSON from ${path}: ${text.slice(0, 120)}`)); } });
  });
  req.on("timeout", () => req.destroy(new Error(`no answer from ${path}`))).on("error", fail);
});

function connect(wsUrl) {
  return new Promise((done, fail) => {
    const u = new URL(wsUrl);
    const req = http.request({ host: u.hostname, port: u.port, path: u.pathname + u.search, headers: { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": randomBytes(16).toString("base64") } });
    req.on("error", fail);
    req.on("response", (res) => fail(new Error(`the DevTools socket answered ${res.statusCode}, not an upgrade`)));
    req.on("upgrade", (_res, socket, head) => {
      let buffer = head, parts = [], id = 0;
      const waiting = new Map(), listeners = [];
      const frame = (opcode, payload) => {
        const n = payload.length, mask = randomBytes(4);
        const header = n < 126 ? Buffer.from([0x80 | opcode, 0x80 | n]) : n < 65536 ? Buffer.from([0x80 | opcode, 0x80 | 126, n >> 8, n & 255]) : Buffer.concat([Buffer.from([0x80 | opcode, 0x80 | 127]), (() => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(n)); return b; })()]);
        const body = Buffer.from(payload);
        for (let i = 0; i < n; i++) body[i] ^= mask[i & 3];
        socket.write(Buffer.concat([header, mask, body]));
      };
      const message = (text) => {
        const m = JSON.parse(text);
        if (m.id && waiting.has(m.id)) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.fail(new Error(`${w.method}: ${m.error.message}`)) : w.done(m.result); }
        else if (m.method) for (const l of listeners) l(m);
      };
      socket.on("data", (d) => {
        buffer = Buffer.concat([buffer, d]);
        for (;;) {
          if (buffer.length < 2) return;
          let n = buffer[1] & 127, at = 2;
          if (n === 126) { if (buffer.length < 4) return; n = buffer.readUInt16BE(2); at = 4; } else if (n === 127) { if (buffer.length < 10) return; n = Number(buffer.readBigUInt64BE(2)); at = 10; }
          if (buffer.length < at + n) return;
          const opcode = buffer[0] & 15, fin = buffer[0] & 0x80, payload = buffer.subarray(at, at + n);
          buffer = buffer.subarray(at + n);
          if (opcode === 9) frame(10, payload);
          else if (opcode === 8) socket.end();
          else if (opcode <= 2) { parts.push(payload); if (fin) { const text = Buffer.concat(parts).toString("utf8"); parts = []; message(text); } }
        }
      });
      const gone = () => { for (const w of waiting.values()) w.fail(new Error(`${w.method}: the DevTools socket closed`)); waiting.clear(); };
      socket.on("close", gone).on("error", gone);
      done({
        on: (l) => listeners.push(l),
        close: () => socket.destroy(),
        send: (method, params = {}, timeout = 30000) => new Promise((done, fail) => {
          const mine = ++id;
          const timer = setTimeout(() => { waiting.delete(mine); fail(new Error(`${method}: no answer in ${timeout / 1000} s`)); }, timeout);
          waiting.set(mine, { method, done: (v) => { clearTimeout(timer); done(v); }, fail: (e) => { clearTimeout(timer); fail(e); } });
          frame(1, Buffer.from(JSON.stringify({ id: mine, method, params })));
        }),
      });
    });
    req.end();
  });
}

/**
 * WebKit's inspector (iOS): the socket speaks for the page only through Target.sendMessageToTarget, and answers as
 * Target.dispatchMessageFromTarget events. Returned with the same `send` and `on` as a CDP page.
 */
async function webkitPage(wsUrl) {
  const outer = await connect(wsUrl);
  let target = null, id = 0;
  const waiting = new Map(), listeners = [];
  const ready = new Promise((done) => outer.on((m) => {
    if (m.method === "Target.targetCreated" && m.params.targetInfo?.type === "page") { target = m.params.targetInfo.targetId; done(); }
    if (m.method === "Target.dispatchMessageFromTarget" && m.params.targetId === target) {
      const inner = JSON.parse(m.params.message);
      if (inner.id && waiting.has(inner.id)) { const w = waiting.get(inner.id); waiting.delete(inner.id); inner.error ? w.fail(new Error(`${w.method}: ${inner.error.message}`)) : w.done(inner.result); }
      else if (inner.method) for (const l of listeners) l(inner);
    }
  }));
  await Promise.race([ready, sleep(10000).then(() => { throw new Error("WebKit's inspector named no page target in 10 s"); })]);
  return {
    webkit: true,
    on: (l) => listeners.push(l),
    close: () => outer.close(),
    send: (method, params = {}, timeout = 30000) => new Promise((done, fail) => {
      const mine = ++id;
      const timer = setTimeout(() => { waiting.delete(mine); fail(new Error(`${method}: no answer in ${timeout / 1000} s`)); }, timeout);
      waiting.set(mine, { method, done: (v) => { clearTimeout(timer); done(v); }, fail: (e) => { clearTimeout(timer); fail(e); } });
      outer.send("Target.sendMessageToTarget", { targetId: target, message: JSON.stringify({ id: mine, method, params }) }, timeout).catch((e) => { clearTimeout(timer); waiting.delete(mine); fail(e); });
    }),
  };
}

/** One question to the page: an expression, awaited, its value by copy. A thrown error is the answer's reason. */
async function ask(page, expression, timeout = 30000) {
  if (page.webkit) {
    // WebKit has no awaitPromise on evaluate: the value is made a promise, then awaited by its object id.
    try {
      const r = await page.send("Runtime.evaluate", { expression: `Promise.resolve(${expression})`, returnByValue: false, emulateUserGesture: true }, timeout);
      if (r.wasThrown) return notMeasured(`the page threw: ${r.result?.description}`);
      const a = await page.send("Runtime.awaitPromise", { promiseObjectId: r.result.objectId, returnByValue: true }, timeout);
      if (a.wasThrown) return notMeasured(`the page threw: ${a.result?.description ?? JSON.stringify(a.result?.value)}`);
      return measured(a.result.value);
    } catch (e) { return notMeasured(e.message); }
  }
  try {
    const r = await page.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true }, timeout);
    if (r.exceptionDetails) return notMeasured(`the page threw: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`);
    return measured(r.result.value);
  } catch (e) { return notMeasured(e.message); }
}

// --- The questions, each a script the page runs. `within` bounds a promise so a call that never answers is named.
const WITHIN = `const within = (p, ms, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(what + " did not answer in " + ms / 1000 + " s")), ms))]);`;

const Q_PAGE = `(() => ({
  url: location.href, origin: location.origin, title: document.title, ready: document.readyState,
  booted: !!document.getElementById("new-chat"),
  shows: (document.body?.innerText ?? "").replace(/\\s+/g, " ").trim().slice(0, 400),
  viewport: { width: innerWidth, height: innerHeight, ratio: devicePixelRatio },
  secure: isSecureContext, serviceWorker: "serviceWorker" in navigator,
  cores: navigator.hardwareConcurrency ?? null, deviceMemory: navigator.deviceMemory ?? null,
  tauri: typeof window.__TAURI_INTERNALS__,
}))()`;

const Q_ISOLATION = `(() => ({ crossOriginIsolated: self.crossOriginIsolated, SharedArrayBuffer: typeof SharedArrayBuffer, Atomics: typeof Atomics, secure: isSecureContext }))()`;

const Q_AGENT = `(async () => ({ userAgent: navigator.userAgent, brands: navigator.userAgentData?.brands ?? null, mobile: navigator.userAgentData?.mobile ?? null, platform: navigator.userAgentData?.platform ?? navigator.platform }))()`;

const Q_GPU = `(async () => { ${WITHIN}
  const gl = (() => { try { const g = document.createElement("canvas").getContext("webgl2"); if (!g) return null; const x = g.getExtension("WEBGL_debug_renderer_info"); return { vendor: x ? g.getParameter(x.UNMASKED_VENDOR_WEBGL) : g.getParameter(g.VENDOR), renderer: x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER) }; } catch (e) { return { error: String(e) }; } })();
  if (!("gpu" in navigator) || !navigator.gpu) return { gpu: false, adapter: null, webgl2: gl };
  let adapter = null, why = null, fallback = null;
  try { const a = await within(navigator.gpu.requestAdapter(), 15000, "requestAdapter"); if (a) { const i = a.info ?? (a.requestAdapterInfo ? await a.requestAdapterInfo() : {}); adapter = { vendor: i.vendor ?? "", architecture: i.architecture ?? "", device: i.device ?? "", description: i.description ?? "", fallback: a.isFallbackAdapter ?? i.isFallbackAdapter ?? null, features: [...a.features].sort(), maxBufferSize: a.limits?.maxBufferSize ?? null, maxTextureDimension2D: a.limits?.maxTextureDimension2D ?? null }; } } catch (e) { why = String(e); }
  try { const f = await within(navigator.gpu.requestAdapter({ forceFallbackAdapter: true }), 15000, "requestAdapter, fallback"); fallback = f ? true : false; } catch (e) { fallback = String(e); }
  return { gpu: true, adapter, why, softwareAdapter: fallback, format: navigator.gpu.getPreferredCanvasFormat?.() ?? null, webgl2: gl };
})()`;

// Grown only: address space asked for, a 64 MiB step at a time, to the first refusal or wasm's own 4 GiB ceiling.
const Q_MEMORY = `(() => {
  const grow = (described) => { let m; try { m = new WebAssembly.Memory(described); } catch (e) { return { error: String(e) }; }
    let pages = described.initial, stopped = null;
    for (;;) { const step = Math.min(1024, 65536 - pages); if (step <= 0) { stopped = "wasm's own ceiling, 65536 pages"; break; } try { m.grow(step); pages += step; } catch (e) { stopped = String(e); break; } }
    return { pages, MiB: pages / 16, bytes: m.buffer.byteLength, stopped }; };
  const out = { noMaximum: grow({ initial: 1 }), maximumDeclared: grow({ initial: 1, maximum: 65536 }) };
  out.shared = typeof SharedArrayBuffer === "function" ? grow({ initial: 1, maximum: 65536, shared: true }) : { error: "no SharedArrayBuffer here" };
  return out;
})()`;

// Grown and written: one byte in every 4 KiB of each new 64 MiB, so the memory is really the page's. The page may be
// killed for it; each step is said on the console first, so the last step reached is known from outside.
const Q_MEMORY_TOUCHED = `(() => { let m = new WebAssembly.Memory({ initial: 1 }), pages = 1, stopped = null;
  for (;;) { const step = Math.min(1024, 65536 - pages); if (step <= 0) { stopped = "wasm's own ceiling, 65536 pages"; break; }
    try { m.grow(step); } catch (e) { stopped = String(e); break; }
    const b = new Uint8Array(m.buffer); for (let i = pages * 65536; i < (pages + step) * 65536; i += 4096) b[i] = 1;
    pages += step; console.log("hologram-probe touched " + pages / 16); }
  return { MiB: pages / 16, stopped }; })()`;

const Q_RTC = `(async () => { ${WITHIN}
  if (typeof RTCPeerConnection !== "function") return { RTCPeerConnection: typeof RTCPeerConnection, channel: null };
  const a = new RTCPeerConnection(), b = new RTCPeerConnection(), began = performance.now(), kinds = new Set();
  try {
    a.onicecandidate = (e) => { if (e.candidate) { kinds.add(e.candidate.type + (/\\.local/.test(e.candidate.address ?? e.candidate.candidate) ? " (mDNS name)" : "")); b.addIceCandidate(e.candidate); } };
    b.onicecandidate = (e) => { if (e.candidate) a.addIceCandidate(e.candidate); };
    const said = new Promise((done, no) => { b.ondatachannel = (e) => { e.channel.onmessage = (m) => done(m.data); e.channel.onerror = () => no(new Error("the channel failed")); }; });
    const channel = a.createDataChannel("probe");
    channel.onopen = () => channel.send("hologram");
    await a.setLocalDescription(await a.createOffer()); await b.setRemoteDescription(a.localDescription);
    await b.setLocalDescription(await b.createAnswer()); await a.setRemoteDescription(b.localDescription);
    const got = await within(said, 20000, "the data channel");
    return { RTCPeerConnection: "function", channel: got === "hologram", ms: Math.round(performance.now() - began), candidates: [...kinds].sort() };
  } catch (e) { return { RTCPeerConnection: "function", channel: false, why: String(e), ice: a.iceConnectionState, candidates: [...kinds].sort() }; }
  finally { a.close(); b.close(); }
})()`;

const Q_PASSKEY = `(async () => { ${WITHIN}
  if (typeof PublicKeyCredential !== "function") return { PublicKeyCredential: typeof PublicKeyCredential, credentials: typeof navigator.credentials };
  const call = async (name) => { const f = PublicKeyCredential[name]; if (typeof f !== "function") return "no such call"; try { return await within(f.call(PublicKeyCredential), 15000, name); } catch (e) { return "refused: " + e; } };
  return { PublicKeyCredential: "function", credentials: typeof navigator.credentials, userVerifyingPlatformAuthenticator: await call("isUserVerifyingPlatformAuthenticatorAvailable"), conditionalMediation: await call("isConditionalMediationAvailable"), clientCapabilities: await call("getClientCapabilities") };
})()`;

// Where a machine would be: the bridge the desktop app gives its page, and the command itself asked of the core.
const Q_MACHINE = `(async () => { ${WITHIN}
  const out = { url: location.href, bridge: typeof window.hologramMachine, linuxEntry: (() => { const l = document.getElementById("linux-entry"); return l ? { hidden: l.hidden, text: l.innerText.trim().slice(0, 200) } : null; })(), entryState: (() => { try { return JSON.parse(JSON.stringify(window.hologramLinuxEntry?.state ?? null)); } catch { return null; } })() };
  if (window.hologramMachine) { try { const l = await within(window.hologramMachine.list(), 10000, "hologramMachine.list"); out.list = { backend: l.backend, available: l.available, engine: l.engine, why: l.why }; } catch (e) { out.list = "refused: " + (e.code ?? "") + " " + (e.message ?? e); } }
  const t = window.__TAURI_INTERNALS__;
  if (typeof t?.invoke !== "function") out.command = "no way to ask: the page has no __TAURI_INTERNALS__.invoke";
  else { try { const l = await within(t.invoke("machine_list", { body: {} }), 10000, "machine_list"); out.command = { answered: { backend: l?.backend, available: l?.available, engine: l?.engine, why: l?.why } }; } catch (e) { out.command = { refused: typeof e === "string" ? e : (e?.message ?? JSON.stringify(e)) }; } }
  return out;
})()`;

// --- κ: every input and every record named by BLAKE3 of its bytes, as the release and the store name theirs.
const HERE = dirname(fileURLToPath(import.meta.url));
const kappa = (bytes) => `blake3:${blake3Hex(bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(bytes))}`;
/** A folder (an iOS .app) as one κ: its files' paths and κs, sorted, in one canonical text. */
const kappaOfTree = (dir) => kappa(readdirSync(dir, { recursive: true }).map(String).filter((f) => statSync(join(dir, f)).isFile()).sort().map((f) => `${f.replaceAll("\\", "/")} ${kappa(readFileSync(join(dir, f)))}`).join("\n"));

// --- The front door's proved word on this device. `door` is a LexLean model (model/foundation/agent/app/src/HolospaceDoor.lex.tex),
// proved for every input; hosts/web/test/door-table.json is its whole table, named by the model's κ (`holo`). The page's
// five facts are read here, the table says what the word answers for them, and the page must have done that.
const DOOR_TABLE = join(HERE, "..", "shell", "test", "door-table.json");
const Q_DOOR_FACTS = `(() => { const e = window.hologramLinuxEntry, l = document.getElementById("linux-entry");
  let later = null; try { later = sessionStorage.getItem("holo.linux-later") === "1"; } catch {}
  return { bridge: typeof window.hologramMachine === "object" && window.hologramMachine !== null, later, entry: e ? { phase: e.state?.phase, can: e.can } : null, shown: l ? !l.hidden : null }; })()`;
function doorCheck(facts, who) {
  if (!facts.measured) return notMeasured(`the page's facts: ${facts.reason}`);
  if (!existsSync(DOOR_TABLE)) return notMeasured(`the word's table is not in this checkout (${DOOR_TABLE})`);
  const bytes = readFileSync(DOOR_TABLE), table = JSON.parse(bytes.toString("utf8"));
  const f = facts.value;
  if (f.later === null) return notMeasured("the page's sessionStorage could not be read, so the fact `later` is unknown");
  // peer and wasm: the page has no such fact yet (linux-entry.mjs: "never true yet: not built"), so they are absent.
  const request = [who === "in" ? 1 : 0, f.later ? 1 : 0, f.bridge ? 1 : 0, 0, 0].join("");
  const row = table.rows.find((r) => r.request === request);
  if (!row) return notMeasured(`the table has no row ${request}`);
  const here = f.shown === true || Boolean(f.entry && f.entry.phase !== "idle");
  const did = here ? "here" : "not here";
  const agrees = (row.answer === "here") === here && (who !== "in" || f.entry === null || (f.entry.can === true) === (row.answer === "here"));
  return measured({ model: table.holo, table: kappa(bytes), request, facts: { who, later: f.later, bridge: f.bridge, peer: "none (not built)", wasm: "absent (not built)" }, proved: row.answer, did, can: f.entry?.can ?? null, agrees });
}

// --- The device and the APK.
function findApk(where) {
  if (!where || !existsSync(where)) throw new Error(`no APK at ${where}`);
  if (statSync(where).isFile()) return where;
  const all = readdirSync(where, { recursive: true }).map((f) => join(where, String(f))).filter((f) => f.endsWith(".apk"));
  const pick = all.find((f) => /x86_64/.test(f)) ?? all.find((f) => /universal/.test(f)) ?? all[0];
  if (!pick) throw new Error(`no APK under ${where}`);
  return pick;
}

function gradleFacts(dir) {
  if (!dir || !existsSync(dir)) return notMeasured(`the generated Gradle project was not handed to this run (${dir ?? "no --gradle"})`);
  const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => /build\.gradle(\.kts)?$/.test(f));
  const out = { files: files.map((f) => f.replaceAll("\\", "/")) };
  for (const f of files) {
    const text = readFileSync(join(dir, f), "utf8");
    for (const key of ["minSdk", "targetSdk", "compileSdk"]) { const m = text.match(new RegExp(`\\b${key}(?:Version)?\\s*(?:=\\s*|\\()(\\d+)`)); if (m && out[key] === undefined) out[key] = Number(m[1]); }
    const id = text.match(/applicationId\s*=\s*"([^"]+)"/); if (id) out.applicationId = id[1];
  }
  return out.minSdk === undefined && out.targetSdk === undefined ? notMeasured(`no minSdk or targetSdk line in ${out.files.join(", ") || "any build.gradle file"}`) : measured(out);
}

function apkFacts(apk) {
  const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
  const tools = sdk && existsSync(join(sdk, "build-tools")) ? readdirSync(join(sdk, "build-tools")).sort((a, b) => a.localeCompare(b, "en", { numeric: true })) : [];
  if (!tools.length) return notMeasured("no aapt2 on this computer (no Android build-tools)");
  return attempt(() => {
    const text = execFileSync(join(sdk, "build-tools", tools.at(-1), "aapt2"), ["dump", "badging", apk], { maxBuffer: 64 << 20 }).toString("utf8");
    const one = (re) => text.match(re)?.[1] ?? null;
    return { package: one(/package: name='([^']+)'/), versionName: one(/versionName='([^']+)'/), minSdk: Number(one(/^(?:sdkVersion|minSdkVersion):'(\d+)'/m)), targetSdk: Number(one(/^targetSdkVersion:'(\d+)'/m)), nativeCode: one(/^native-code: (.+)$/m), debuggable: /application-debuggable/.test(text) };
  });
}

// A system dialog left from boot (seen: "Pixel Launcher isn't responding") would cover the app: closed first, and the
// window in front recorded with each screenshot, so a picture of something else is visible as such.
const clearDialogs = () => { try { adb(["shell", "am", "broadcast", "-a", "android.intent.action.CLOSE_SYSTEM_DIALOGS"]); } catch { /* recorded by the focus line */ } };
// The activity on top, as the activity manager names it (window focus can name the launcher while the app is shown).
const focus = () => { try { const text = adb(["shell", "dumpsys", "activity", "activities"]); return (text.match(/topResumedActivity=(.*)/) ?? text.match(/mResumedActivity: ?(.*)/))?.[1]?.trim() ?? null; } catch { return null; } };
const shot = (name) => { clearDialogs(); return screenshot(name); };
const screenshot = (name) => attempt(() => { const png = adb(["exec-out", "screencap", "-p"], { binary: true }); if (png.length < 1000 || png.readUInt32BE(0) !== 0x89504e47) throw new Error("screencap gave no PNG"); writeFileSync(join(OUT, name), png); return { file: name, bytes: png.length, width: png.readUInt32BE(16), height: png.readUInt32BE(20), inFront: focus() }; });

async function startAndFindPage(answers) {
  if (!CDP_ONLY) {
    const launcher = attempt(() => adb(["shell", "cmd", "package", "resolve-activity", "--brief", "-c", "android.intent.category.LAUNCHER", PACKAGE]).split(/\r?\n/).at(-1).trim());
    const started = launcher.measured && launcher.value.includes("/")
      ? attempt(() => adb(["shell", "am", "start", "-W", "-n", launcher.value]))
      : attempt(() => adb(["shell", "monkey", "-p", PACKAGE, "-c", "android.intent.category.LAUNCHER", "1"]));
    answers.start = { activity: launcher, said: started.measured ? measured(Object.fromEntries(started.value.split(/\r?\n/).map((l) => l.split(": ")).filter((p) => p.length === 2 && /^(Status|LaunchState|TotalTime|WaitTime)$/.test(p[0])))) : started };
    if (!started.measured) throw new Error(`the app did not start: ${started.reason}`);
  }
  const began = Date.now();
  let seen = [], socket = null, last = "nothing yet";
  while (Date.now() - began < WAIT) {
    try {
      if (!CDP_ONLY) {
        const pid = adb(["shell", "pidof", PACKAGE]).split(/\s+/)[0];
        if (!pid) throw new Error(`${PACKAGE} is not running`);
        const sockets = [...adb(["shell", "cat", "/proc/net/unix"]).matchAll(/@(webview_devtools_remote_\d+)/g)].map((m) => m[1]);
        const mine = sockets.find((s) => s.endsWith(`_${pid}`));
        if (!mine) throw new Error(`the app (pid ${pid}) has opened no DevTools socket; sockets here: ${[...new Set(sockets)].join(", ") || "none"}`);
        if (socket !== mine) { adb(["forward", `tcp:${PORT}`, `localabstract:${mine}`]); socket = mine; }
      }
      const targets = await getJson("/json/list");
      seen = targets.map((t) => `${t.type} ${t.url}`);
      const page = targets.find((t) => t.type === "page" && t.url.startsWith(EXPECT));
      if (page) return { page, socket, ms: Date.now() - began, seen };
      last = `no page at ${EXPECT}; the webview shows: ${seen.join(" | ") || "nothing"}`;
    } catch (e) { last = e.stderr?.toString().trim() || e.message; }
    await sleep(1000);
  }
  throw new Error(last);
}

// --- Real phones: the questions as the page's own script, and its answers read back from the phone's log.
// Each answer is sent as soon as it is known, as base64 in parts short enough for one log line, so an answer the page
// gave before the system closed it (the memory question may) is still read.
function emitPage(file) {
  const questions = { isolation: Q_ISOLATION, agent: Q_AGENT, gpu: Q_GPU, rtc: Q_RTC, passkey: Q_PASSKEY, machine: Q_MACHINE, memory: Q_MEMORY, memoryTouched: Q_MEMORY_TOUCHED };
  writeFileSync(file, `// Made by hosts/desktop/phone-probe.mjs --emit-page, for a probe build only (mobile.yml, real phones); never in a release.
(async () => {
  const say = (key, value) => {
    const text = btoa(unescape(encodeURIComponent(JSON.stringify(value)))), size = 700, n = Math.max(1, Math.ceil(text.length / size));
    for (let i = 0; i < n; i++) console.log("hologram-probe-answer " + key + " " + (i + 1) + "/" + n + " " + text.slice(i * size, (i + 1) * size));
  };
  const ask = async (key, question) => {
    try { say(key, { measured: true, value: await question() }); } catch (e) { say(key, { measured: false, reason: String((e && e.message) || e).slice(0, 600) }); }
  };
  const began = Math.round(performance.now());
  for (let i = 0; i < 120 && !document.getElementById("new-chat"); i++) await new Promise((done) => setTimeout(done, 500));
  await ask("page", async () => Object.assign(${Q_PAGE}, { msToScript: began, msToBooted: Math.round(performance.now()) }));
  ${Object.entries(questions).map(([key, q]) => `await ask(${JSON.stringify(key)}, () => ${q});`).join("\n  ")}
  say("done", { measured: true, value: true });
})();
`);
  console.log(`the questions, as a page script: ${file}`);
}

function fromLogcat(file) {
  const parts = {};
  for (const m of readFileSync(file, "utf8").matchAll(/hologram-probe-answer (\w+) (\d+)\/(\d+) ([A-Za-z0-9+/=]+)/g)) (parts[m[1]] ??= { n: Number(m[3]), got: {} }).got[m[2]] = m[4];
  const read = (key, otherwise) => {
    const p = parts[key];
    if (!p) return notMeasured(otherwise);
    const all = Array.from({ length: p.n }, (_, i) => p.got[i + 1]);
    if (all.some((x) => x === undefined)) return notMeasured(`only ${all.filter(Boolean).length} of ${p.n} parts of the answer are in the log`);
    try { return JSON.parse(Buffer.from(all.join(""), "base64").toString("utf8")); } catch (e) { return notMeasured(`the answer in the log does not read: ${e.message}`); }
  };
  answers.device = measured({ named: arg("device", "a phone in Firebase Test Lab"), where: "Firebase Test Lab, a real phone" });
  const apk = arg("apk");
  if (apk) answers.apk = { file: apk.replaceAll("\\", "/"), bytes: statSync(apk).size, kappa: kappa(readFileSync(apk)), sha256: createHash("sha256").update(readFileSync(apk)).digest("hex"), manifest: apkFacts(apk) };
  const never = "the page wrote no answers to the phone's log: the probe page never ran";
  answers.page = read("page", never);
  if (!answers.page.measured) throw new Error(answers.page.reason);
  const p = answers.page.value;
  answers.load = measured({ url: p.url, msToPage: p.msToScript });
  for (const key of ["isolation", "agent", "gpu", "rtc", "passkey", "machine", "memory"]) answers[key] = read(key, "not in the phone's log: the page stopped before it answered");
  answers.memoryTouched = read("memoryTouched", "not in the phone's log: the page stopped while writing memory (the system may have closed it)");
  answers.memoryTouchedSystem = notMeasured("not counted on a Test Lab phone");
  answers.finished = Boolean(parts.done);
  const chrome = answers.agent.measured ? answers.agent.value.userAgent.match(/Chrome\/[\d.]+/)?.[0] : null;
  answers.webview = chrome ? measured({ browser: chrome, package: null }) : notMeasured("no Chrome version in the user agent");
  const notAsked = notMeasured("not asked on a Test Lab phone: Test Lab's robot drives the app there, not this probe");
  answers.door = { went: notAsked };
  answers.machinePlace = { guest: notAsked };
  if (!p.url.startsWith(EXPECT)) throw new Error(`the page is not the release's: ${p.url}`);
}

// --- The run.
const answers = { schema: "hologram/phone-probe/1", platform: IOS ? "ios" : "android", at: new Date().toISOString(), package: PACKAGE, expected: EXPECT };
let failure = null;

async function run() {
  mkdirSync(OUT, { recursive: true });
  if (PLANTED) {
    // The planted defect (AGENTS.md, gate quality): the same check, told to expect another address, must refuse.
    try { await startAndFindPage({}); } catch (e) { console.log(`planted defect caught: ${e.message}`); return; }
    throw new Error(`the load check passed for ${EXPECT}: it cannot fail`);
  }
  if (!CDP_ONLY) {
    const prop = (name) => adb(["shell", "getprop", name]);
    answers.device = attempt(() => ({ android: prop("ro.build.version.release"), sdk: Number(prop("ro.build.version.sdk")), abi: prop("ro.product.cpu.abi"), model: prop("ro.product.model"), build: prop("ro.build.fingerprint"), emulator: prop("ro.kernel.qemu") === "1" || prop("ro.boot.qemu") === "1", screen: adb(["shell", "wm", "size"]).replace(/\s+/g, " "), density: adb(["shell", "wm", "density"]).replace(/\s+/g, " "), memory: adb(["shell", "cat", "/proc/meminfo"]).match(/MemTotal:\s+(\d+ kB)/)?.[1] }));
    const apk = findApk(arg("apk"));
    answers.apk = { file: apk.replaceAll("\\", "/"), bytes: statSync(apk).size, kappa: kappa(readFileSync(apk)), sha256: createHash("sha256").update(readFileSync(apk)).digest("hex"), manifest: apkFacts(apk) };
    answers.gradle = gradleFacts(arg("gradle"));
    // Crash and not-responding dialogs off, for the emulator's own apps settling after boot (a system setting of the
    // emulator, not of the app).
    answers.dialogsOff = attempt(() => adb(["shell", "settings", "put", "global", "hide_error_dialogs", "1"]) || "hide_error_dialogs 1");
    clearDialogs();
    const installed = attempt(() => adb(["install", "-r", apk], { timeout: 300000 }));
    answers.install = installed;
    if (!installed.measured) throw new Error(`adb install refused the APK: ${installed.reason}`);
    answers.installed = attempt(() => { const text = adb(["shell", "dumpsys", "package", PACKAGE]); return { minSdk: Number(text.match(/minSdk=(\d+)/)?.[1]), targetSdk: Number(text.match(/targetSdk=(\d+)/)?.[1]), versionName: text.match(/versionName=(\S+)/)?.[1], abi: text.match(/primaryCpuAbi=(\S+)/)?.[1], flags: text.match(/^\s*flags=\[(.*)\]/m)?.[1] }; });
    answers.webviewPackage = attempt(() => { const text = adb(["shell", "dumpsys", "webviewupdate"]); return { current: text.match(/Current WebView package \(name, version\): \(([^)]+)\)/)?.[1] ?? null, lines: text.split(/\r?\n/).filter((l) => /Current WebView|Valid package/.test(l)).map((l) => l.trim()).slice(0, 6) }; });
  } else answers.gradle = gradleFacts(arg("gradle"));

  const found = await startAndFindPage(answers);
  answers.load = measured({ url: found.page.url, title: found.page.title, socket: found.socket, msToPage: found.ms, targets: found.seen });
  answers.webview = await getJson("/json/version").then((v) => measured({ browser: v.Browser, protocol: v["Protocol-Version"], userAgent: v["User-Agent"], package: v["Android-Package"] ?? null, v8: v["V8-Version"] ?? null }), (e) => notMeasured(e.message));

  const page = await connect(found.page.webSocketDebuggerUrl);
  let touched = 0, crashed = false;
  page.on((m) => {
    if (m.method === "Runtime.consoleAPICalled") { const t = String(m.params.args?.[0]?.value ?? "").match(/^hologram-probe touched ([\d.]+)$/); if (t) touched = Number(t[1]); }
    if (m.method === "Inspector.targetCrashed") crashed = true;
  });
  await page.send("Runtime.enable"); await page.send("Page.enable"); await page.send("Inspector.enable").catch(() => {});

  // 1. The page: wait for the document, then for the shell's own script to draw (as the desktop's exit test does).
  let first = notMeasured("the page never answered");
  for (const began = Date.now(); Date.now() - began < 60000; await sleep(500)) { first = await ask(page, Q_PAGE); if (first.measured && first.value.ready === "complete" && first.value.booted) break; }
  answers.page = first;
  await sleep(1500);
  answers.screenshotFirst = shot("first.png");
  // A webview too old for the shell's script shows the shell's update page (old-webview.js) and nothing else: that page
  // is the answer for such a device, checked here, and the rest is not asked of it. The question is ES5, as the page's
  // other questions are not: an old engine refuses them as it refuses the shell.
  answers.oldWebview = await ask(page, `(function () { var box = document.querySelector('[role="alert"]'); return { shown: document.documentElement.getAttribute("data-old-webview"), guard: typeof window.hologramOldWebviewGuard, modern: typeof window.hologramModernSyntax, url: location.href, says: box ? box.innerText.replace(/\\s+/g, " ").trim() : "" }; })()`);
  if (answers.oldWebview.measured && answers.oldWebview.value.shown && answers.oldWebview.value.url.startsWith(EXPECT)) { page.close(); return; }
  if (!first.measured || !first.value.url.startsWith(EXPECT)) throw new Error(`the page is not the release's: ${first.measured ? first.value.url : first.reason}`);

  answers.isolation = await ask(page, Q_ISOLATION);
  answers.agent = await ask(page, Q_AGENT);
  answers.gpu = await ask(page, Q_GPU, 60000);
  answers.rtc = await ask(page, Q_RTC, 45000);
  answers.passkey = await ask(page, Q_PASSKEY, 60000);
  answers.machine = await ask(page, Q_MACHINE, 45000);
  answers.memory = await ask(page, Q_MEMORY, 120000);

  // 8. Where a machine would be: the front door (index.html), where the desktop app puts the machine's screen.
  const door = new URL("index.html", EXPECT).href;
  const went = await page.send("Page.navigate", { url: door }).then((r) => (r.errorText ? notMeasured(`the webview refused ${door}: ${r.errorText}`) : measured(door)), (e) => notMeasured(e.message));
  let there = notMeasured("the front door never answered");
  if (went.measured) for (const began = Date.now(); Date.now() - began < 30000; await sleep(500)) { there = await ask(page, `({ url: location.href, ready: document.readyState, entry: typeof window.hologramLinuxEntry })`); if (there.measured && there.value.url === door && there.value.ready === "complete" && there.value.entry !== "undefined") break; }
  await sleep(4000);
  const text = `(document.body?.innerText ?? "").replace(/\\s+/g, " ").trim().slice(0, 400)`;
  answers.door = { went, there, shows: went.measured ? await ask(page, text) : notMeasured("not asked"), screenshot: went.measured ? shot("door.png") : notMeasured("not taken: the front door did not open"), word: went.measured ? doorCheck(await ask(page, Q_DOOR_FACTS), "out") : notMeasured("not asked") };
  // The machine's place is shown only to someone who is in: come in as a guest, the way a person would, by the
  // welcome's own "Continue as guest" (#login-guest), then look.
  const guest = went.measured ? await ask(page, `(() => { const b = document.getElementById("login-guest"); if (!b) return "no #login-guest on this page"; b.click(); return "clicked"; })()`) : notMeasured("not asked: the front door did not open");
  await sleep(6000);
  answers.machinePlace = { guest, url: await ask(page, "location.href"), machine: went.measured ? await ask(page, Q_MACHINE, 45000) : notMeasured("not asked: the front door did not open"), shows: went.measured ? await ask(page, text) : notMeasured("not asked"), screenshot: went.measured ? shot("machine-place.png") : notMeasured("not taken: the front door did not open"), word: guest.measured && guest.value === "clicked" ? doorCheck(await ask(page, Q_DOOR_FACTS), "in") : notMeasured("not asked: the probe did not come in") };

  // 4, second half, last because the page may not survive it. The system's low-memory kills while it runs are counted
  // from logcat, so a figure reached only by the system emptying itself is seen as that.
  try { writeFileSync(join(OUT, "logcat-before-memory.txt"), adb(["logcat", "-d", "-t", "4000"])); adb(["logcat", "-c"]); } catch { /* counted as unknown below */ }
  const grown = await ask(page, Q_MEMORY_TOUCHED, 180000);
  answers.memoryTouched = grown.measured ? grown : notMeasured(`${grown.reason}; the last step the page reported was ${touched} MiB written${crashed ? "; the webview reported its page crashed" : ""}`);
  answers.memoryTouchedLastStepMiB = touched;
  answers.memoryTouchedSystem = attempt(() => { const log = adb(["logcat", "-d", "-s", "lowmemorykiller:I", "ActivityManager:I"]); const kills = [...log.matchAll(/lowmemorykiller: Kill '([^']+)'/g)].map((m) => m[1]); return { lowMemoryKills: kills.length, killed: [...new Set(kills)].slice(0, 20), appKilled: kills.includes(PACKAGE) || new RegExp(`Process ${PACKAGE.replaceAll(".", "\\.")} .*(died|has died)`).test(log), swap: adb(["shell", "cat", "/proc/meminfo"]).match(/SwapTotal:\s+(\d+ kB)/)?.[1] ?? null }; });
  answers.memoryTouchedAppAlive = attempt(() => Boolean(adb(["shell", "pidof", PACKAGE])));
  page.close();
}

// --- iOS: the simulator, simctl and the inspector proxy.
const simctl = (args, { timeout = 120000 } = {}) => execFileSync("xcrun", ["simctl", ...args], { timeout, maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "pipe"] }).toString("utf8").trim();
const plist = (file, key) => execFileSync("plutil", ["-extract", key, "raw", "-o", "-", file]).toString("utf8").trim();
const shotIos = (name) => attempt(() => { const file = join(OUT, name); simctl(["io", UDID, "screenshot", "--type=png", file]); const png = readFileSync(file); return { file: name, bytes: png.length, width: png.readUInt32BE(16), height: png.readUInt32BE(20), inFront: "not read on iOS (simctl names no front app)" }; });

async function findIosPage() {
  const began = Date.now();
  let last = "nothing yet";
  while (Date.now() - began < WAIT) {
    try {
      const pages = await getJson("/json");
      const page = pages.find((p) => String(p.url).startsWith(EXPECT));
      if (page) return { page, ms: Date.now() - began, seen: pages.map((p) => p.url) };
      last = `no page at ${EXPECT}; the inspector lists: ${pages.map((p) => p.url).join(" | ") || "nothing (is the webview inspectable?)"}`;
    } catch (e) { last = `the inspector proxy at ${PROXY}: ${e.message}`; }
    await sleep(1000);
  }
  throw new Error(last);
}

async function runIos() {
  mkdirSync(OUT, { recursive: true });
  if (PLANTED) {
    try { await findIosPage(); } catch (e) { console.log(`planted defect caught: ${e.message}`); return; }
    throw new Error(`the load check passed for ${EXPECT}: it cannot fail`);
  }
  answers.device = attempt(() => {
    const all = JSON.parse(simctl(["list", "devices", "booted", "-j"])).devices;
    const [runtime, devices] = Object.entries(all).find(([, d]) => d.length) ?? [];
    const d = devices?.find((x) => UDID === "booted" || x.udid === UDID) ?? devices?.[0];
    return { model: d?.name, udid: d?.udid, runtime: runtime?.replace(/^com\.apple\.CoreSimulator\.SimRuntime\./, ""), simulator: true };
  });
  const app = arg("app");
  if (!app || !existsSync(app)) throw new Error(`no simulator app at ${app}`);
  const info = join(app, "Info.plist");
  answers.bundle = attempt(() => ({ file: app.replaceAll("\\", "/"), id: plist(info, "CFBundleIdentifier"), version: plist(info, "CFBundleShortVersionString"), minimumOS: plist(info, "MinimumOSVersion"), platforms: (() => { try { return plist(info, "CFBundleSupportedPlatforms.0"); } catch { return null; } })(), sdk: (() => { try { return plist(info, "DTPlatformVersion"); } catch { return null; } })() }));
  answers.appKappa = attempt(() => kappaOfTree(app));
  const id = answers.bundle.measured ? answers.bundle.value.id : PACKAGE;
  answers.install = attempt(() => simctl(["install", UDID, app], { timeout: 300000 }) || "installed");
  if (!answers.install.measured) throw new Error(`simctl install refused the app: ${answers.install.reason}`);
  // A simulator's first launch after install can outlast two minutes on a hosted Mac (xcrun ETIMEDOUT failed the
  // newest iPhone and iPad 2 runs in 5): up to three launches, four minutes each, and only a timeout is tried again.
  for (let tries = 1; ; tries++) {
    let timedOut = false;
    answers.start = attempt(() => {
      try { return simctl(["launch", UDID, id], { timeout: 240000 }); } catch (e) { timedOut = e.code === "ETIMEDOUT"; throw e; }
    });
    if (answers.start.measured || !timedOut || tries === 3) break;
    console.error(`launch timed out (try ${tries} of 3); trying again`);
  }
  if (!answers.start.measured) throw new Error(`the app did not start: ${answers.start.reason}`);

  const found = await findIosPage();
  answers.load = measured({ url: found.page.url, title: found.page.title, msToPage: found.ms, targets: found.seen });
  const page = await webkitPage(found.page.webSocketDebuggerUrl);
  await page.send("Runtime.enable").catch(() => {});

  let first = notMeasured("the page never answered");
  for (const began = Date.now(); Date.now() - began < 60000; await sleep(500)) { first = await ask(page, Q_PAGE); if (first.measured && first.value.ready === "complete" && first.value.booted) break; }
  answers.page = first;
  await sleep(1500);
  answers.screenshotFirst = shotIos("first.png");
  if (!first.measured || !first.value.url.startsWith(EXPECT)) throw new Error(`the page is not the release's: ${first.measured ? first.value.url : first.reason}`);

  answers.isolation = await ask(page, Q_ISOLATION);
  answers.agent = await ask(page, Q_AGENT);
  answers.webview = answers.agent.measured ? measured({ browser: `WebKit of ${answers.device.measured ? answers.device.value.runtime : "this simulator"} (${answers.agent.value.userAgent.match(/AppleWebKit\/[\d.]+/)?.[0] ?? "no WebKit version in the agent"})` }) : answers.agent;
  answers.gpu = await ask(page, Q_GPU, 60000);
  answers.rtc = await ask(page, Q_RTC, 45000);
  answers.passkey = await ask(page, Q_PASSKEY, 60000);
  answers.machine = await ask(page, Q_MACHINE, 45000);
  answers.memory = await ask(page, Q_MEMORY, 120000);

  // 8. As on Android: the front door, then in as a guest. Navigation is the page's own (location), and the page target
  // stays the same across it in WebKit's inspector.
  const door = new URL("index.html", EXPECT).href;
  // Deferred a moment, so the answer to this call comes back before the page leaves (else WebKit loses the promise).
  const went = await ask(page, `(setTimeout(() => { location.href = ${JSON.stringify(door)}; }, 100), "asked")`).then((r) => (r.measured ? measured(door) : r));
  await sleep(2000);
  let there = notMeasured("the front door never answered");
  let reader = page;
  if (went.measured) for (const began = Date.now(); Date.now() - began < 30000; await sleep(1000)) {
    there = await ask(reader, `({ url: location.href, ready: document.readyState, entry: typeof window.hologramLinuxEntry })`);
    if (there.measured && there.value.url === door && there.value.ready === "complete" && there.value.entry !== "undefined") break;
    // A navigation may give the page a new inspector target: find it again by address.
    try { const again = (await getJson("/json")).find((p) => p.url === door); if (again && !there.measured) { reader.close(); reader = await webkitPage(again.webSocketDebuggerUrl); } } catch { /* asked again next round */ }
  }
  await sleep(4000);
  const text = `(document.body?.innerText ?? "").replace(/\\s+/g, " ").trim().slice(0, 400)`;
  answers.door = { went, there, shows: went.measured ? await ask(reader, text) : notMeasured("not asked"), screenshot: went.measured ? shotIos("door.png") : notMeasured("not taken: the front door did not open"), word: went.measured ? doorCheck(await ask(reader, Q_DOOR_FACTS), "out") : notMeasured("not asked") };
  const guest = went.measured ? await ask(reader, `(() => { const b = document.getElementById("login-guest"); if (!b) return "no #login-guest on this page"; b.click(); return "clicked"; })()`) : notMeasured("not asked: the front door did not open");
  await sleep(6000);
  answers.machinePlace = { guest, url: await ask(reader, "location.href"), machine: went.measured ? await ask(reader, Q_MACHINE, 45000) : notMeasured("not asked"), shows: went.measured ? await ask(reader, text) : notMeasured("not asked"), screenshot: went.measured ? shotIos("machine-place.png") : notMeasured("not taken"), word: guest.measured && guest.value === "clicked" ? doorCheck(await ask(reader, Q_DOOR_FACTS), "in") : notMeasured("not asked: the probe did not come in") };

  const grown = await ask(reader, Q_MEMORY_TOUCHED, 180000);
  answers.memoryTouched = grown;
  answers.memoryTouchedSystem = notMeasured("the simulator has no low-memory killer log like Android's; its memory is the Mac's");
  answers.memoryTouchedAppAlive = attempt(() => simctl(["spawn", UDID, "launchctl", "list"]).includes(`UIKitApplication:${id}`));
  reader.close();
}

// --- The summary: the eight answers, each "not measured" said as such.
const cell = (v) => String(v).replaceAll("|", "\\|").replace(/\s+/g, " ");
const say = (a, words) => (!a ? "not measured: not reached" : a.measured ? cell(words(a.value)) : `not measured: ${cell(a.reason)}`);
function summary() {
  const a = answers, rows = [];
  const mem = (m) => (m?.error ? `refused (${m.error})` : `${m.MiB} MiB (stopped by: ${m.stopped})`);
  rows.push([`1. The page loads at \`${EXPECT}\``, say(a.load, (v) => `yes: ${v.url}, ${v.msToPage} ms from start to a page in the webview`)]);
  rows.push(["1. What it shows first", say(a.page, (v) => `title "${v.title}"; the shell's script ${v.booted ? "drew the agents page" : "did not draw the agents page within 60 s"}; viewport ${v.viewport.width}x${v.viewport.height} at ${v.viewport.ratio}; text: "${v.shows.slice(0, 160)}"`) + `; screenshot: ${say(a.screenshotFirst, (v) => `${v.file}, in front: ${v.inFront}`)}`]);
  if (a.oldWebview?.measured && a.oldWebview.value.shown) rows.push(["1. A webview too old for the shell", cell(`the update page (old-webview.js), for Chrome ${a.oldWebview.value.shown}: "${a.oldWebview.value.says}"; nothing else asked`)]);
  rows.push(["2. `crossOriginIsolated`", say(a.isolation, (v) => v.crossOriginIsolated)]);
  rows.push(["2. `typeof SharedArrayBuffer`", say(a.isolation, (v) => v.SharedArrayBuffer)]);
  rows.push([`3. \`navigator.gpu\` (${EMULATOR})`, say(a.gpu, (v) => (v.gpu ? `present; requestAdapter() ${v.adapter ? `answered: ${JSON.stringify({ vendor: v.adapter.vendor, architecture: v.adapter.architecture, description: v.adapter.description, fallback: v.adapter.fallback })}` : `gave no adapter${v.why ? ` (${v.why})` : ""}`}; a software adapter: ${v.softwareAdapter}` : "absent, so requestAdapter() cannot be asked") + `; WebGL 2: ${v.webgl2 ? v.webgl2.renderer ?? v.webgl2.error : "none"}`)]);
  rows.push([`4. Largest \`WebAssembly.Memory\`, grown (${EMULATOR})`, say(a.memory, (v) => `no maximum: ${mem(v.noMaximum)}; maximum declared: ${mem(v.maximumDeclared)}; shared: ${mem(v.shared)}`)]);
  rows.push([`4. The same, every page written (${EMULATOR})`, say(a.memoryTouched, (v) => mem(v)) + `; meanwhile the system ${say(a.memoryTouchedSystem, (v) => `made ${v.lowMemoryKills} low-memory kills${v.killed.length ? ` (${v.killed.slice(0, 6).join(", ")}${v.killed.length > 6 ? ", ..." : ""})` : ""}, Hologram itself ${v.appKilled ? "among them" : "not among them"}; swap ${v.swap}`)}; the app ${say(a.memoryTouchedAppAlive, (v) => (v ? "still running after" : "not running after"))}`]);
  rows.push(["5. `RTCPeerConnection`, a data channel between two local peers", say(a.rtc, (v) => (v.RTCPeerConnection !== "function" ? `RTCPeerConnection is ${v.RTCPeerConnection}` : v.channel ? `present; a message crossed in ${v.ms} ms; candidates: ${v.candidates.join(", ")}` : `present; no message crossed (${v.why}; ice ${v.ice}; candidates: ${v.candidates.join(", ") || "none"})`))]);
  rows.push(["6. `PublicKeyCredential`", say(a.passkey, (v) => (v.PublicKeyCredential === "function" ? `present; isUserVerifyingPlatformAuthenticatorAvailable(): ${v.userVerifyingPlatformAuthenticator} (${EMULATOR}: no screen lock or fingerprint is enrolled on it); conditional mediation: ${v.conditionalMediation}` : `absent (typeof ${v.PublicKeyCredential}); navigator.credentials is ${v.credentials}`))]);
  rows.push(["7. The webview", say(a.webview, (v) => `${v.browser}${v.package ? `, package ${v.package}` : ""}`) + (a.webviewPackage?.measured && a.webviewPackage.value.current ? `; the system's: ${cell(a.webviewPackage.value.current)}` : "")]);
  rows.push(["7. User agent", say(a.agent, (v) => v.userAgent)]);
  if (IOS) rows.push(["7. Minimum iOS and the SDK built with, the app's Info.plist", say(a.bundle, (v) => `minimum iOS ${v.minimumOS}; built with the ${v.platforms ?? "?"} SDK ${v.sdk ?? "not stated"}; ${v.id} ${v.version}`)]);
  else {
    rows.push(["7. minSdk / targetSdk, the generated Gradle project", say(a.gradle, (v) => `${v.minSdk} / ${v.targetSdk} (compileSdk ${v.compileSdk ?? "not stated"}; ${v.files.join(", ")})`)]);
    rows.push(["7. minSdk / targetSdk, the APK and the installed package", `${say(a.apk?.manifest, (v) => `${v.minSdk} / ${v.targetSdk}, debuggable ${v.debuggable}, native code ${v.nativeCode}`)}; installed: ${say(a.installed, (v) => `${v.minSdk} / ${v.targetSdk}, ${v.abi}`)}`]);
  }
  rows.push(["8. Where a machine would be: the bridge", say(a.machine, (v) => `window.hologramMachine is ${v.bridge}; machine_list asked of the core: ${JSON.stringify(v.command)}`)]);
  const pic = (s) => say(s, (v) => `${v.file}, ${v.width}x${v.height}, in front: ${v.inFront}`);
  rows.push(["8. The front door before coming in", say(a.door?.went, (v) => v) + `; shows "${say(a.door?.shows, (v) => v.slice(0, 120))}"; screenshot: ${pic(a.door?.screenshot)}`]);
  rows.push(["8. Where a machine would be: in, as a guest", `guest: ${say(a.machinePlace?.guest, (v) => v)}; at ${say(a.machinePlace?.url, (v) => v)}; ${say(a.machinePlace?.machine, (v) => `#linux-entry ${v.linuxEntry ? (v.linuxEntry.hidden ? "hidden" : `shown: "${v.linuxEntry.text}"`) : "absent"}; entry state ${JSON.stringify(v.entryState)}`)}; shows "${say(a.machinePlace?.shows, (v) => v.slice(0, 120))}"; screenshot: ${pic(a.machinePlace?.screenshot)}`]);
  const word = (w) => say(w, (v) => `${v.agrees ? "agrees" : "DISAGREES"}: facts ${JSON.stringify(v.facts)} (request ${v.request}); the proved word answers "${v.proved}"; the page did "${v.did}"; table ${v.table}, model ${v.model}`);
  rows.push(["8. The door word (LexLean, proved), before coming in", word(a.door?.word)]);
  rows.push(["8. The door word (LexLean, proved), in as a guest", word(a.machinePlace?.word)]);
  const d = a.device?.measured ? a.device.value : null;
  return [
    LOGCAT ? "### android, the app on a real phone (Firebase Test Lab)" : IOS ? "### ios, the app on a simulator" : "### android, the app on an emulator",
    "",
    LOGCAT ? `Device: ${d ? d.named : "not named"}, a real phone in Firebase Test Lab. The answers were written by the page itself to the phone's log (a probe build: agents.html with --emit-page's script).` : IOS ? (d ? `Device: ${d.model}, ${d.runtime}, a simulator on this Mac (${d.udid}).` : "Device: not measured.") : d ? `Device: ${d.model}, Android ${d.android} (API ${d.sdk}), ${d.abi}, ${d.screen}, ${d.density}, ${d.memory}; ${d.emulator ? "an emulator" : "not an emulator"}. System image: ${process.env.HOLOGRAM_SYSTEM_IMAGE ?? "not stated"}.` : "Device: not measured.",
    IOS && a.bundle?.measured ? `App: ${a.bundle.value.file.split("/").at(-1)}, a debug build for the simulator, signed by no team.` : "",
    a.apk ? `APK: ${a.apk.file.split("/").at(-1)}, ${a.apk.bytes} bytes, sha256 ${a.apk.sha256}. Debug build, unsigned by any release key.` : "",
    `Record: inputs κ ${a.inputsKappa}; app κ ${a.inputs?.app}; probe κ ${a.inputs?.probe}.`,
    failure ? `\n**Failed: ${cell(failure)}**` : "",
    "",
    "| Question | Answer |",
    "|---|---|",
    ...rows.map(([q, v]) => `| ${q} | ${v} |`),
    "",
    `Screenshots kept in this run's artifact: ${[a.screenshotFirst, a.door?.screenshot, a.machinePlace?.screenshot].filter((s) => s?.measured).map((s) => s.value.file).join(", ") || "none"}.`,
    "",
  ].join("\n");
}

if (EMIT) { emitPage(EMIT); process.exit(0); }
try { await (LOGCAT ? fromLogcat(LOGCAT) : IOS ? runIos() : run()); } catch (e) { failure = e.message; }
// The proved word is a gate: a page that did other than the table says, on any device, fails the run.
// A word that could not be checked is no pass: the run says why and fails.
const updatePage = answers.oldWebview?.measured && answers.oldWebview.value.shown;
// A device that should show the update page (UPDATE_PAGE set in the matrix) must show it; any other must not.
if (!failure && !PLANTED && Boolean(process.env.HOLOGRAM_UPDATE_PAGE) !== Boolean(updatePage)) {
  failure = updatePage ? `the update page was shown where the shell should run: ${answers.oldWebview.value.says}` : "the update page was not shown on a webview too old for the shell";
}
for (const [where, w] of [["before coming in", answers.door?.word], ["in as a guest", answers.machinePlace?.word]]) {
  if (failure || PLANTED || updatePage || LOGCAT) break;
  if (!w?.measured) failure = `the door word was not checked ${where}: ${w?.reason ?? "not reached"}`;
  else if (!w.value.agrees) failure = `the page did "${w.value.did}" ${where} where the proved door word answers "${w.value.proved}" for request ${w.value.request}`;
}
// The record, named by κ: what was measured, of which app, by which probe, under which word.
const inputs = { platform: IOS ? "ios" : "android", app: answers.apk?.kappa ?? answers.appKappa?.value ?? null, probe: kappa(readFileSync(fileURLToPath(import.meta.url))), word: answers.machinePlace?.word?.value?.model ?? null, device: answers.device?.measured ? answers.device.value : null };
answers.inputs = inputs;
answers.inputsKappa = kappa(JSON.stringify(inputs));
if (PLANTED) { if (failure) console.error(failure); process.exit(failure ? 1 : 0); }
if (failure) answers.failed = failure;
if (!CDP_ONLY && !IOS && !LOGCAT) { try { writeFileSync(join(OUT, "logcat.txt"), adb(["logcat", "-d", "-t", "4000"])); } catch { /* the device is gone */ } }
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, IOS ? "ios-probe.json" : "android-probe.json"), JSON.stringify(answers, null, 2) + "\n");
writeFileSync(join(OUT, "summary.md"), summary());
console.log(summary());
if (failure) { console.error(`${IOS ? "ios" : "android"} probe failed: ${failure}`); process.exit(1); }
process.exit(0);
