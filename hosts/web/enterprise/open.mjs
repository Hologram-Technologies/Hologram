#!/usr/bin/env node
// Open a sealed enterprise request (enterprise.mjs) with the team's private key.
//
//   node hosts/web/enterprise/open.mjs <private key .jwk> <issue text file | sealed text | ->
//
// `-` reads the issue's text from standard input (paste it, then end with Ctrl+Z Enter on Windows, Ctrl+D elsewhere).
// The private key never belongs in this repository; keep it where only the team can read it.
import { readFileSync, existsSync } from "node:fs";
import { open } from "../enterprise.mjs";

const [keyFile, input] = process.argv.slice(2);
if (!keyFile || !input) {
  console.error("usage: node hosts/web/enterprise/open.mjs <private key .jwk> <issue text file | sealed text | ->");
  process.exit(64);
}
const key = JSON.parse(readFileSync(keyFile, "utf8"));
const text = input === "-" ? readFileSync(0, "utf8") : existsSync(input) ? readFileSync(input, "utf8") : input;
try {
  console.log(await open(text, key));
} catch (error) {
  console.error(`not opened: ${error.message === "no sealed request in that text" ? error.message : "it was not sealed to this key, or it was changed"}`);
  process.exit(1);
}
