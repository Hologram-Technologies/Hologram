// The Phase 3 starter suite: twenty-one projects, each the smallest app its framework's own starter makes, run as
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
    // express.static answers through send, whose stream is made the older way (Stream.call(this) under util.inherits).
    name: "express-static",
    files: {
      "package.json": pkg("express-static-app", { scripts: { dev: "node index.js" }, dependencies: { express: "^5.1.0" } }),
      "index.js": `import express from "express";\nconst app = express();\napp.use(express.static("public"));\napp.listen(3000, () => console.log("listening on 3000"));\n`,
      "public/index.html": "<!doctype html><h1>Hello from a static file</h1>\n",
      "public/style.css": "h1 { color: teal; }\n",
    },
    run: ["npm", "run", "dev"], path: "/", expect: /Hello from a static file/, then: [["/style.css", /color: teal/]],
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
  // ---- meta-frameworks: a page rendered on the server ----
  {
    name: "astro",
    files: {
      "package.json": pkg("astro-app", { scripts: { dev: "astro dev --port 4321" }, dependencies: { astro: "^5.0.0" } }),
      "astro.config.mjs": `import { defineConfig } from "astro/config";\nexport default defineConfig({ telemetry: false });\n`,
      "src/pages/index.astro": `---\nconst name = "Astro";\n---\n<html><body><h1>Hello from {name}</h1></body></html>\n`,
    },
    run: ["npm", "run", "dev"], path: "/", expect: /Hello from Astro/,
  },
  {
    name: "sveltekit",
    files: {
      "package.json": pkg("sveltekit-app", { scripts: { dev: "vite dev --port 5173" }, devDependencies: { "@sveltejs/kit": "^2.0.0", "@sveltejs/adapter-auto": "^6.0.0", "@sveltejs/vite-plugin-svelte": "^6.0.0", svelte: "^5.0.0", vite: "^7.1.0" } }),
      "svelte.config.js": `import adapter from "@sveltejs/adapter-auto";\nexport default { kit: { adapter: adapter() } };\n`,
      "vite.config.js": `import { sveltekit } from "@sveltejs/kit/vite";\nimport { defineConfig } from "vite";\nexport default defineConfig({ plugins: [sveltekit()] });\n`,
      "src/app.html": `<!doctype html><html><head>%sveltekit.head%</head><body><div>%sveltekit.body%</div></body></html>\n`,
      "src/routes/+page.svelte": `<script>let count = $state(0);</script>\n<h1>Hello from SvelteKit</h1><button onclick={() => count++}>{count}</button>\n`,
    },
    run: ["npm", "run", "dev"], path: "/", expect: /Hello from SvelteKit/,
  },
  {
    name: "react-router",
    files: {
      "package.json": pkg("rr-app", { scripts: { dev: "react-router dev --port 5173" }, dependencies: { "@react-router/node": "^7.0.0", "@react-router/serve": "^7.0.0", isbot: "^5.1.0", react: "^19.2.0", "react-dom": "^19.2.0", "react-router": "^7.0.0" }, devDependencies: { "@react-router/dev": "^7.0.0", vite: "^7.1.0" } }),
      "react-router.config.js": `export default { ssr: true };\n`,
      "vite.config.js": `import { reactRouter } from "@react-router/dev/vite";\nimport { defineConfig } from "vite";\nexport default defineConfig({ plugins: [reactRouter()] });\n`,
      "app/root.jsx": `import { Links, Meta, Outlet, Scripts } from "react-router";\nexport default function App() { return <html lang="en"><head><Meta /><Links /></head><body><Outlet /><Scripts /></body></html>; }\n`,
      "app/routes.js": `import { index } from "@react-router/dev/routes";\nexport default [index("routes/home.jsx")];\n`,
      "app/routes/home.jsx": `export default function Home() { return <h1>Hello from React Router</h1>; }\n`,
    },
    run: ["npm", "run", "dev"], path: "/", expect: /Hello from React Router/,
  },
  {
    name: "nuxt",
    files: {
      "package.json": pkg("nuxt-app", { scripts: { dev: "nuxt dev --port 3000" }, dependencies: { nuxt: "^4.0.0", vue: "^3.5.0" } }),
      "nuxt.config.js": `export default defineNuxtConfig({ devtools: { enabled: false }, telemetry: false });\n`,
      "app/app.vue": `<template><h1>Hello from Nuxt</h1></template>\n`,
    },
    run: ["npm", "run", "dev"], path: "/", expect: /Hello from Nuxt/,
  },
  {
    name: "nextjs",
    files: {
      "package.json": pkg("next-app", { scripts: { dev: "next dev --port 3000" }, dependencies: { next: "^15.0.0", react: "^19.2.0", "react-dom": "^19.2.0" } }),
      "next.config.mjs": `export default {};\n`,
      "app/layout.jsx": `export default function RootLayout({ children }) { return <html lang="en"><body>{children}</body></html>; }\n`,
      "app/page.jsx": `export default function Page() { return <h1>Hello from Next.js</h1>; }\n`,
    },
    run: ["npm", "run", "dev"], path: "/", expect: /Hello from Next\.js/,
  },
  {
    name: "qwik",
    files: {
      "package.json": pkg("qwik-app", { scripts: { dev: "vite --port 5173 --mode ssr" }, devDependencies: { "@builder.io/qwik": "^1.9.0", "@builder.io/qwik-city": "^1.9.0", vite: "^5.4.0" } }),
      "vite.config.js": `import { defineConfig } from "vite";\nimport { qwikVite } from "@builder.io/qwik/optimizer";\nimport { qwikCity } from "@builder.io/qwik-city/vite";\nexport default defineConfig({ plugins: [qwikCity(), qwikVite()] });\n`,
      "src/root.jsx": `import { component$ } from "@builder.io/qwik";\nimport { QwikCityProvider, RouterOutlet } from "@builder.io/qwik-city";\nexport default component$(() => <QwikCityProvider><head><meta charset="utf-8" /></head><body><RouterOutlet /></body></QwikCityProvider>);\n`,
      "src/entry.ssr.jsx": `import { renderToStream } from "@builder.io/qwik/server";\nimport { manifest } from "@qwik-client-manifest";\nimport Root from "./root";\nexport default function (opts) { return renderToStream(<Root />, { manifest, ...opts }); }\n`,
      "src/routes/index.jsx": `import { component$ } from "@builder.io/qwik";\nexport default component$(() => <h1>Hello from Qwik</h1>);\n`,
    },
    run: ["npm", "run", "dev"], path: "/", expect: /Hello from Qwik/,
  },
  {
    name: "angular",
    // Angular's starter as the CLI makes it (ng new --minimal --standalone), served by its dev server.
    files: {
      "package.json": pkg("ng-app", { scripts: { dev: "ng serve --port 4200" }, dependencies: { "@angular/common": "^20.0.0", "@angular/compiler": "^20.0.0", "@angular/core": "^20.0.0", "@angular/platform-browser": "^20.0.0", rxjs: "^7.8.1", tslib: "^2.6.0", "zone.js": "^0.15.0" }, devDependencies: { "@angular/build": "^20.0.0", "@angular/cli": "^20.0.0", "@angular/compiler-cli": "^20.0.0", typescript: "~5.8.0" } }),
      "angular.json": JSON.stringify({ version: 1, newProjectRoot: "projects", cli: { analytics: false }, projects: { app: { projectType: "application", root: "", sourceRoot: "src", architect: { build: { builder: "@angular/build:application", options: { browser: "src/main.ts", index: "src/index.html", tsConfig: "tsconfig.json", polyfills: ["zone.js"] } }, serve: { builder: "@angular/build:dev-server", options: { buildTarget: "app:build" } } } } } }, null, 2),
      "tsconfig.json": JSON.stringify({ compilerOptions: { strict: true, target: "ES2022", module: "ES2022", moduleResolution: "bundler", experimentalDecorators: true, skipLibCheck: true } }, null, 2),
      "src/index.html": `<!doctype html><html><head><title>Angular</title><base href="/"></head><body><app-root></app-root></body></html>\n`,
      "src/main.ts": `import { Component } from "@angular/core";\nimport { bootstrapApplication } from "@angular/platform-browser";\n@Component({ selector: "app-root", template: "<h1>Hello from Angular</h1>" })\nclass App {}\nbootstrapApplication(App);\n`,
    },
    run: ["npm", "run", "dev"], path: "/", expect: /<app-root>/, then: [["/main.js", /Hello from Angular/]],
  },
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
