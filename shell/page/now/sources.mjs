// sources.mjs: the Now card's list of publishers, read once and checked against the address named here.
// Used by the card (now.mjs) and by the page's outlet marks (logos.mjs).
import { recordAddress } from "../kappa.mjs";
export const BRANDS = "blake3:e7caff234f1a87073834b8acf709463bb1a457a681e8f65cf780d69dd1a8028c";
let asked = null;
export const sources = () => (asked ??= fetch(new URL("./brands.json", import.meta.url), { credentials: "omit" }).then(async (answer) => {
  if (!answer.ok) throw new Error(`the source list answered ${answer.status}`);
  const record = await answer.json(); if (recordAddress(record) !== BRANDS) throw new Error("the source list is not the one this page names");
  return record.brands;
}));
