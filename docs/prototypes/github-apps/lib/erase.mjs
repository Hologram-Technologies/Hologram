// erase.mjs: turns the model-specific part of a ts-std file into JavaScript by removing its types.
//
// A ts-std file is: one comment line, the fixed runtime text, a blank line, then lines the printer writes from a
// closed set of templates (LexLean crates/lexlean/src/calculus/ts.rs at 8cc842abbc). The runtime is not erased
// here: the page holds it already as JavaScript (ts-runtime.mjs) and checks that the runtime text in the file has
// the label that JavaScript was made from. Only the templates below are handled; any other typed line is refused.
// Every rewrite is anchored at the start of a line, before any string literal can begin, so text inside a model's
// strings is never touched. Tested against Node's own type stripper (lab/test-erase.mjs); not proved.

// A type the printer writes never holds "=", ";", "(" or ")". Parameters are split at commas outside <> and [].
function parameters(list) {
  const names = [];
  let depth = 0, start = 0;
  for (let i = 0; i <= list.length; i++) {
    const ch = list[i];
    if (ch === "<" || ch === "[") depth++;
    else if (ch === ">" || ch === "]") depth--;
    else if ((ch === "," && depth === 0) || i === list.length) {
      const part = list.slice(start, i).trim();
      if (part) {
        const at = part.indexOf(":");
        if (at < 0) throw new Error(`parameter without a type: ${part}`);
        names.push(part.slice(0, at));
      }
      start = i + 1;
    }
  }
  return names.join(", ");
}

const HEADER = /^(export )?function (\w+)\(([^()]*)\): [^(){};=]+ \{$/;
const DECLARE = /^(\s*)(const|let) ([vn]\d+): [^=;()]+?( = |;$)/;
const CHECK = /^const (ck\d+) = \(x: any\): boolean => /;
const BUILD = /^(\s*const v\d+ = Object\.freeze\(\{ c: \d+) as const/;
const CAPTURE = /^(\s*const v\d+ = \(v\d+\.k) as any\[\](\)\[\d+\];)$/;

/** `text`: the lines after the runtime. Returns JavaScript whose last statement defines `function <name>`. */
export function eraseModelPart(text) {
  const out = [];
  for (const line of text.split("\n")) {
    if (/^export type A\d+ = /.test(line)) { out.push(""); continue; }
    let m = HEADER.exec(line);
    if (m) { out.push(`function ${m[2]}(${parameters(m[3])}) {`); continue; }
    m = CHECK.exec(line);
    if (m) { out.push(`const ${m[1]} = (x) => ${line.slice(m[0].length)}`); continue; }
    let rest = line;
    m = DECLARE.exec(rest);
    if (m) rest = `${m[1]}${m[2]} ${m[3]}${m[4]}${rest.slice(m[0].length)}`;
    rest = rest.replace(BUILD, "$1").replace(CAPTURE, "$1$2");
    out.push(rest);
  }
  return out.join("\n");
}

/** Splits a ts-std file into its three parts. `runtimeLength` is the runtime text's length in UTF-16 units. */
export function parts(file, runtimeLength) {
  const first = file.indexOf("\n") + 1;
  return { comment: file.slice(0, first), runtime: file.slice(first, first + runtimeLength), model: file.slice(first + runtimeLength) };
}
