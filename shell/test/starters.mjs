// The Phase 3 starter suite: twenty projects, each the smallest app its framework's own starter makes, run as
// WebContainers runs them: `npm install`, then its dev command, until server-ready; then the page or module it serves is
// fetched and held to what that framework must produce. Shared by test/starters.test.mjs (Node) and
// test/starters.browser.test.mjs (three engines). Each starter: { name, files (path -> text), run (argv), path,
// expect (a pattern the served text matches), then (optional: further paths and patterns) }.
const pkg = (name, extra) => JSON.stringify({ name, version: "0.0.0", private: true, type: "module", ...extra }, null, 2);

export const STARTERS = [
  // ---- servers ----
  {
    name: "express",
    files: {
      "package.json": pkg("express-app", { scripts: { dev: "node index.js" }, dependencies: { express: "^5.1.0" } }),
      "index.js": `import express from "express";\nconst app = express();\napp.get("/", (req, res) => res.send("<h1>Hello from Express</h1>"));\napp.listen(3000, () => console.log("listening on 3000"));\n`,
    },
    run: ["npm", "run", "dev"], path: "/", expect: /Hello from Express/,
  },
  {
    name: "fastify",
    files: {
      "package.json": pkg("fastify-app", { scripts: { dev: "node server.js" }, dependencies: { fastify: "^5.0.0" } }),
      "server.js": `import Fastify from "fastify";\nconst app = Fastify({ logger: true });\napp.get("/", async () => ({ hello: "fastify" }));\nawait app.listen({ port: 3000, host: "0.0.0.0" });\n`,
    },
    run: ["npm", "run", "dev"], path: "/", expect: /"hello":"fastify"/,
  },
  {
    name: "hono",
    files: {
      "package.json": pkg("hono-app", { scripts: { dev: "node index.js" }, dependencies: { hono: "^4.6.0", "@hono/node-server": "^1.13.0" } }),
      "index.js": `import { serve } from "@hono/node-server";\nimport { Hono } from "hono";\nconst app = new Hono();\napp.get("/", (c) => c.text("Hello Hono!"));\nserve({ fetch: app.fetch, port: 3000 }, (info) => console.log("listening on", info.port));\n`,
    },
    run: ["npm", "run", "dev"], path: "/", expect: /^Hello Hono!$/,
  },
  {
    name: "koa",
    files: {
      "package.json": pkg("koa-app", { scripts: { dev: "node app.js" }, dependencies: { koa: "^3.0.0" } }),
      "app.js": `import Koa from "koa";\nconst app = new Koa();\napp.use(async (ctx) => { ctx.body = "Hello Koa"; });\napp.listen(3000);\n`,
    },
    run: ["npm", "run", "dev"], path: "/", expect: /^Hello Koa$/,
  },
  {
    name: "nestjs",
    // Nest's starter is TypeScript run by the Nest CLI; this is the same app with its decorators applied by hand,
    // as Nest's JavaScript starter does, so it runs on node itself.
    files: {
      "package.json": pkg("nest-app", { type: "commonjs", scripts: { dev: "node main.js" }, dependencies: { "@nestjs/common": "^11.0.0", "@nestjs/core": "^11.0.0", "@nestjs/platform-express": "^11.0.0", "reflect-metadata": "^0.2.2", rxjs: "^7.8.1" } }),
      "main.js": `require("reflect-metadata");
const { Module, Controller, Get } = require("@nestjs/common");
const { NestFactory } = require("@nestjs/core");
class AppController { getHello() { return "Hello World from Nest!"; } }
Reflect.decorate([Get()], AppController.prototype, "getHello", Object.getOwnPropertyDescriptor(AppController.prototype, "getHello"));
Reflect.decorate([Controller()], AppController);
class AppModule {}
Reflect.decorate([Module({ controllers: [AppController] })], AppModule);
NestFactory.create(AppModule).then((app) => app.listen(3000));
`,
    },
    run: ["npm", "run", "dev"], path: "/", expect: /^Hello World from Nest!$/,
  },
  // ---- the Vite family, as create-vite's templates make them ----
  ...viteStarters(),
];

/** create-vite's templates, trimmed to what runs: each serves its index and compiles its entry and component. */
function viteStarters() {
  const vite = "^7.1.0";
  const html = (entry) => `<!doctype html><html lang="en"><head><meta charset="UTF-8" /><title>Vite App</title></head><body><div id="app"></div><div id="root"></div><script type="module" src="${entry}"></script></body></html>\n`;
  const dev = { dev: "vite --port 5173" };
  const make = (name, deps, devDeps, files, then) => ({
    name,
    files: { "package.json": pkg(`vite-${name}`, { scripts: dev, dependencies: deps, devDependencies: { vite, ...devDeps } }), ...files },
    run: ["npm", "run", "dev"], path: "/", expect: /<div id="app">/, then,
  });
  return [
    make("vite-vanilla", {}, { typescript: "^5.6.0" }, {
      "index.html": html("/src/main.ts"),
      "src/main.ts": `const count: number = 1;\ndocument.querySelector<HTMLDivElement>("#app")!.innerHTML = \`<h1>Vite + TypeScript \${count}</h1>\`;\n`,
    }, [["/src/main.ts", /Vite \+ TypeScript/]]),
    make("vite-react", { react: "^19.2.0", "react-dom": "^19.2.0" }, { "@vitejs/plugin-react": "^5.1.0" }, {
      "vite.config.js": `import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\nexport default defineConfig({ plugins: [react()] });\n`,
      "index.html": html("/src/main.jsx"),
      "src/main.jsx": `import { createRoot } from "react-dom/client";\nimport App from "./App.jsx";\ncreateRoot(document.getElementById("root")).render(<App />);\n`,
      "src/App.jsx": `import { useState } from "react";\nexport default function App() { const [n, setN] = useState(0); return <button onClick={() => setN(n + 1)}>count is {n}</button>; }\n`,
    }, [["/src/App.jsx", /jsxDEV|jsx\(/]]),
    make("vite-vue", { vue: "^3.5.0" }, { "@vitejs/plugin-vue": "^6.0.0" }, {
      "vite.config.js": `import { defineConfig } from "vite";\nimport vue from "@vitejs/plugin-vue";\nexport default defineConfig({ plugins: [vue()] });\n`,
      "index.html": html("/src/main.js"),
      "src/main.js": `import { createApp } from "vue";\nimport App from "./App.vue";\ncreateApp(App).mount("#app");\n`,
      "src/App.vue": `<script setup>\nimport { ref } from "vue";\nconst count = ref(0);\n</script>\n<template><button @click="count++">count is {{ count }}</button></template>\n`,
    }, [["/src/App.vue", /_sfc_main|_createElementBlock|createElementBlock/]]),
    make("vite-svelte", { }, { svelte: "^5.0.0", "@sveltejs/vite-plugin-svelte": "^6.0.0" }, {
      "vite.config.js": `import { defineConfig } from "vite";\nimport { svelte } from "@sveltejs/vite-plugin-svelte";\nexport default defineConfig({ plugins: [svelte()] });\n`,
      "index.html": html("/src/main.js"),
      "src/main.js": `import { mount } from "svelte";\nimport App from "./App.svelte";\nmount(App, { target: document.getElementById("app") });\n`,
      "src/App.svelte": `<script>\nlet count = $state(0);\n</script>\n<button onclick={() => count++}>count is {count}</button>\n`,
    }, [["/src/App.svelte", /svelte\/internal|\$\.template|\$\.from_html/]]),
    make("vite-preact", { preact: "^10.24.0" }, { "@preact/preset-vite": "^2.9.0" }, {
      "vite.config.js": `import { defineConfig } from "vite";\nimport preact from "@preact/preset-vite";\nexport default defineConfig({ plugins: [preact()] });\n`,
      "index.html": html("/src/main.jsx"),
      "src/main.jsx": `import { render } from "preact";\nimport { useState } from "preact/hooks";\nfunction App() { const [n, setN] = useState(0); return <button onClick={() => setN(n + 1)}>count is {n}</button>; }\nrender(<App />, document.getElementById("app"));\n`,
    }, [["/src/main.jsx", /jsxDEV|jsx\(|h\(/]]),
    make("vite-solid", { "solid-js": "^1.9.0" }, { "vite-plugin-solid": "^2.11.0" }, {
      "vite.config.js": `import { defineConfig } from "vite";\nimport solid from "vite-plugin-solid";\nexport default defineConfig({ plugins: [solid()] });\n`,
      "index.html": html("/src/main.jsx"),
      "src/main.jsx": `import { render } from "solid-js/web";\nimport { createSignal } from "solid-js";\nfunction App() { const [n, setN] = createSignal(0); return <button onClick={() => setN(n() + 1)}>count is {n()}</button>; }\nrender(() => <App />, document.getElementById("app"));\n`,
    }, [["/src/main.jsx", /template\(|_\$template|createComponent/]]),
    make("vite-lit", { lit: "^3.2.0" }, {}, {
      "index.html": html("/src/my-element.js"),
      "src/my-element.js": `import { LitElement, html } from "lit";\nclass MyElement extends LitElement { static properties = { count: { type: Number } }; constructor() { super(); this.count = 0; } render() { return html\`<button @click=\${() => this.count++}>count is \${this.count}</button>\`; } }\ncustomElements.define("my-element", MyElement);\ndocument.getElementById("app").append(document.createElement("my-element"));\n`,
    }, [["/src/my-element.js", /LitElement/], ["/node_modules/.vite/deps/lit.js", /LitElement|ReactiveElement/]]),
  ];
}

/** A FileSystemTree from a starter's flat files. */
export function treeOf(files) {
  const tree = {};
  for (const [path, contents] of Object.entries(files)) {
    const parts = path.split("/");
    let at = tree;
    for (const p of parts.slice(0, -1)) { at[p] ??= { directory: {} }; at = at[p].directory; }
    at[parts.at(-1)] = { file: { contents } };
  }
  return tree;
}
