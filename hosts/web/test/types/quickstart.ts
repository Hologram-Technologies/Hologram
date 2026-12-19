// The webcontainers.io quickstart (guides/quickstart and the tutorial's first steps), typed, with its import changed
// to @holospace/api and nothing else.
import { WebContainer, type FileSystemTree } from "../../api.js";

const files: FileSystemTree = {
  "index.js": { file: { contents: "import express from 'express';\nconst app = express();\n" } },
  "package.json": { file: { contents: JSON.stringify({ name: "example-app", type: "module", dependencies: { express: "latest" } }) } },
};
let webcontainerInstance: WebContainer;

async function installDependencies(): Promise<number> {
  const installProcess = await webcontainerInstance.spawn("npm", ["install"]);
  installProcess.output.pipeTo(new WritableStream({ write(data) { console.log(data); } }));
  return installProcess.exit;
}
async function startDevServer(iframeEl: HTMLIFrameElement): Promise<void> {
  await webcontainerInstance.spawn("npm", ["run", "start"]);
  webcontainerInstance.on("server-ready", (port, url) => { iframeEl.src = url; });
}
async function writeIndexJS(content: string): Promise<void> {
  await webcontainerInstance.fs.writeFile("/index.js", content);
}
export async function main(iframeEl: HTMLIFrameElement, textareaEl: HTMLTextAreaElement): Promise<void> {
  textareaEl.value = files["index.js"] && "file" in files["index.js"] && "contents" in files["index.js"].file ? String(files["index.js"].file.contents) : "";
  textareaEl.addEventListener("input", (e) => { writeIndexJS((e.currentTarget as HTMLTextAreaElement).value); });
  webcontainerInstance = await WebContainer.boot();
  await webcontainerInstance.mount(files);
  const packageJSON = await webcontainerInstance.fs.readFile("package.json", "utf-8");
  console.log(packageJSON);
  const exitCode = await installDependencies();
  if (exitCode !== 0) throw new Error("Installation failed");
  startDevServer(iframeEl);
}
