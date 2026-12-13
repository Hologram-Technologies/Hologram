// Turns vectors/blocks.json into one line per case for the Rust tests of LexLean's generated block code:
//   block <payload hex or -> <next digest hex or -> <expected block hex>
//   chain <payload lengths, comma separated> <1 accepted | 0 refused>
import { readFileSync } from "node:fs";
const v = JSON.parse(readFileSync(new URL("../vectors/blocks.json", import.meta.url), "utf8"));
const out = [];
for (const o of v.objects) if (o.first?.block !== undefined) out.push(`block ${o.payload || "-"} - ${o.first.block}`);
out.push(`block 78 ${v.cid.digest} ${v.next.blockWithNext}`);
out.push(`block ${v.wrap.valueCbor} - ${v.wrap.block}`);
for (const c of v.chainsAccepted) out.push(`chain ${c.payloadLengths.join(",")} 1`);
for (const c of v.chainsRefused) out.push(`chain ${c.payloadLengths.join(",")} 0`);
console.log(out.join("\n"));
