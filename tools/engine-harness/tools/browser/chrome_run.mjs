// Opens the engine's test page in a headless browser (Playwright) at 1280x800 and prints what the program prints, and how
// long it ran from its weights being in memory to its end: the program itself takes no time.
// Usage: node chrome_run.mjs <url> <minutes> [chromium|firefox|webkit] [threads]
// webkit is Playwright's build of Safari's engine, not Safari. threads is how many workers a threaded program gets;
// left out, the page takes one for each processor.
import playwright from "playwright";
const [url, minutes = "30", kind = "chromium", threads = ""] = process.argv.slice(2);
if (!["chromium", "firefox", "webkit"].includes(kind)) throw new Error(`no browser named ${kind}`);
const browser = await playwright[kind].launch();
console.log(`browser: ${kind} ${browser.version()}`);
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
// The worker that hosts the program takes the number of threads in its first message (worker.js, data.threads).
if (threads) await page.addInitScript((n) => {
  const post = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (data, ...more) { return post.call(this, data?.program && data?.args ? { ...data, threads: n } : data, ...more); };
}, Number(threads));
let finished, loaded = 0;
const done = new Promise((r) => (finished = r));
page.on("console", (m) => { const t = m.text(); console.log(t); if (/^wasm: weights read into memory/.test(t)) loaded = performance.now(); if (/^wasm: done in the tab/.test(t) && loaded) console.log(`outside: ${((performance.now() - loaded) / 1000).toFixed(2)} s from the weights in memory to the end`); if (/^wasm: (done in the tab|stopped)/.test(t)) finished(); });
page.on("pageerror", (e) => { console.log("page error: " + e.message); finished(); });
page.on("crash", () => { console.log("wasm: stopped: the tab crashed"); finished(); });
await page.goto(url);
const timer = setTimeout(() => { console.log("wasm: stopped: timed out"); finished(); }, Number(minutes) * 60000);
await done;
clearTimeout(timer);
await browser.close();
process.exit(0);
