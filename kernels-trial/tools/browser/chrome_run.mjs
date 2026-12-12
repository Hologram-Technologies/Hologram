// Opens the engine's test page in headless Chromium (Playwright) at 1280x800 and prints what the program prints.
// Usage: node chrome_run.mjs <url> <minutes>
import { chromium } from "playwright";
const [url, minutes = "30"] = process.argv.slice(2);
const browser = await chromium.launch();
console.log("browser: " + browser.version());
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
let finished;
const done = new Promise((r) => (finished = r));
page.on("console", (m) => { const t = m.text(); console.log(t); if (/^wasm: (done in the tab|stopped)/.test(t)) finished(); });
page.on("pageerror", (e) => { console.log("page error: " + e.message); finished(); });
page.on("crash", () => { console.log("wasm: stopped: the tab crashed"); finished(); });
await page.goto(url);
const timer = setTimeout(() => { console.log("wasm: stopped: timed out"); finished(); }, Number(minutes) * 60000);
await done;
clearTimeout(timer);
await browser.close();
process.exit(0);
