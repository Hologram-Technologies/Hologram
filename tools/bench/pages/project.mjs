// The project every engine is measured on: the smallest Vite app, with Vite pinned so runs compare.
export const VITE = "7.2.4";

export const PROJECT = {
  "package.json": { file: { contents: JSON.stringify({ name: "bench", private: true, type: "module", scripts: { dev: "vite --port 5173", build: "vite build" }, devDependencies: { vite: VITE } }, null, 2) } },
  "index.html": { file: { contents: '<!doctype html><html><head><meta charset="utf-8"><title>bench</title></head><body><div id="app"></div><script type="module" src="/main.js"></script></body></html>\n' } },
  "main.js": { file: { contents: 'document.querySelector("#app").textContent = "hello from the bench";\n' } },
};

export const FILES_FOR_FS = Array.from({ length: 1000 }, (_, i) => [`${i}.txt`, `file ${i}\n`.repeat(8)]);
