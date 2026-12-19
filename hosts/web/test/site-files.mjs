// The shell's own files the site publishes into _site/, as hosts/web/site-files.txt lists them (pages.yml copies each):
// one name per line, a file or a folder under hosts/web/; lines starting with # are comments.
import { readFileSync } from "node:fs";

export const siteFiles = () => readFileSync(new URL("../site-files.txt", import.meta.url), "utf8").split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
