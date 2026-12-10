// greeting.mjs: the home page's top line as a greeting. Where the model's bar says "Hologram", the page shows
// "Good morning, <name>" and, beside it, one line that changes with what the page knows: the weather now and how many
// stories are new since the last visit. A frame that shows the page may give the person's name (event 19) and a line of
// Q's own (event 20), which then stands in place of the composed one and is marked as Q's. With no frame there is no
// name and the page greets without one. The name is held in memory only: it is not stored and never put in an address.
//
// Nothing of the renderer's is touched: the words are handed to the style sheet as two custom properties on the page's
// own element (home.css draws them in the bar's heading), so they are text and cannot become markup.
const BACK = String.fromCharCode(92);   // a backslash
const quote = (s) => `"${String(s).replace(/[\u0000-\u001f\u007f]/g, " ").split(BACK).join(BACK + BACK).split('"').join(BACK + '"')}"`;
const clean = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** `facts()` answers { fresh, now, sky, place } from what the page holds; `onPress(text)` is told when the line is pressed. */
export function mount(page, facts, onPress) {
  const lab = (window.lab ??= {}), stat = (lab.greeting = { hello: "", line: "", by: "", draws: 0 });
  let name = "", said = "";
  const hello = () => { const h = new Date().getHours(), part = h >= 5 && h < 12 ? "Good morning" : h >= 12 && h < 18 ? "Good afternoon" : "Good evening"; return name ? `${part}, ${name}` : part; };
  const composed = () => {
    const f = facts() ?? {}, parts = [];
    if (f.now && f.sky && f.place) parts.push(`${f.now} and ${String(f.sky).toLowerCase()} in ${f.place}`);
    if (f.fresh > 0) parts.push(`${f.fresh} new ${f.fresh === 1 ? "story" : "stories"} since your last visit`);
    return parts.join(" · ");
  };
  const draw = () => {
    const h = hello(), line = said || composed(), by = said ? "Q" : "";
    if (h === stat.hello && line === stat.line && by === stat.by) return;      // drawn again only when the words change
    stat.hello = h; stat.line = line; stat.by = by; stat.draws++;
    page.style.setProperty("--hello", quote(h)); page.style.setProperty("--hello-line", quote(line));
    page.classList.toggle("from-q", by === "Q"); page.classList.toggle("has-line", line !== ""); page.classList.add("greeted");
  };
  page.addEventListener("click", (e) => { if (e.target.closest?.(".bar h1")) onPress(stat.line || stat.hello); });
  draw();
  return { name(text) { name = clean(text, 40); draw(); }, say(text) { said = clean(text, 140); draw(); }, facts: draw };
}
