# What stops real GitHub web apps building in the shell's container (2026-12-08)

From the GitHub-apps session, for whoever owns the Hologram shell. A report, not a request anyone must act on; the owner decides. Measured at shell commit 5b6725ba, Node 22, with holo-apps/build-lane.mjs. Each line is one repository's first failure; later failures behind it are not known.

1. Rollup below 4 is swapped for @rollup/wasm-node, which has no matching version ("no version of @rollup/wasm-node satisfies ^3.15.0", "3.20.0"). Rollup 1 to 3 is plain JavaScript. Seen in sveltejs/template, solidjs/solid-todomvc.
2. esbuild 0.16.17 (Vite 4) installed as esbuild-wasm: "failed to load config ... The service was stopped". Seen in adrianhajdin/project_3D_developer_portfolio.
3. util.parseEnv is missing ("does not provide an export named 'parseEnv'"). Seen in mdn/todo-vue.
4. process.binding("natives") is not provided. Seen in chvin/react-tetris (webpack 3).
5. A built-in answers ERR_NOT_PROVIDED during a create-react-app build; which one was cut from my log. Seen in ahfarmer/calculator.
6. A dependency given as a GitHub address (live-server@tapio/live-server#master) is refused by the runtime kernel. Seen in michalsnik/aos.
7. pnpm "catalog:" versions are not understood. Seen in antfu/vitesse-lite.
8. From an earlier round: express.static answers 500 because `Stream` is a class and the package `send` calls it without `new` (hosts/web/node/stream.mjs line 22).
   Fix: PR #223 (claude/callable-streams, format-word session). Stream, Readable, Writable, Duplex, Transform and PassThrough are functions as in Node; a node.test program held to real Node and an express-static starter both fail on main and pass with it. Awaiting the owner's word to merge.

What works: Vite 7 with TypeScript (fixture), and mdn/todo-react (React with Vite), installed and built in Node and in a browser tab.

## Added after the embedded-browser stress test of 24 build-step apps (2026-12-08)

9. Vite 8: `vite build` ends with code 0, prints nothing and writes nothing (mdn/todo-vue, gothinkster/vue-realworld-example-app, mutoe/vue3-realworld-example-app, coreui/coreui-free-react-admin-template); reduxjs/redux-essentials-example-app ends with 1. A silent code 0 is the worse half: nothing tells the caller the build did not happen.
10. Vite 6 with `tsc && vite build`: code 0 after about 4 s, nothing written (maciekt07/TodoApp, minimal-ui-kit/material-kit-react). Cause not known.
11. Rollup 1 to 3 kept as itself (one-line change in my copy, install.mjs where the "wasm" answer is applied): install then passes, and `rollup -c` gives no end in 90 s (sveltejs/template, solidjs/solid-todomvc). solidjs/solid-realworld (Rollup 2.52) builds in 1 s.
12. "react is needed as ^16.0.0-0 and as 17.0.2 at node_modules/react" (jgudo/ecommerce-react): npm would nest or warn.
13. Angular 21: `new WorkerPool` fails (worker threads).
14. Install of a lerna monorepo gives no end in 75 s in a hidden tab (lukasbach/react-complex-tree).

## Cause of item 9, found 2026-12-08 (not yet sent to anyone)

Vite 8 builds with rolldown, which is a native program with one package per platform (`@rolldown/binding-*`). The installer's log for mdn/todo-vue lists every such package as skipped, and install.mjs has no rule for rolldown (it has one for esbuild and one for rollup). So Vite 8 starts with no rolldown at all, and `vite build` ends with code 0 in 628 ms having printed nothing. Two separate things: (a) no rolldown for this platform; rolldown publishes `@rolldown/binding-wasm32-wasi`, which needs threads and shared memory, so the page that runs it must be cross-origin isolated; (b) a program whose main promise never settles ends with code 0 here, where Node ends with 13 and a warning. (b) alone would turn six silent failures into six plain ones. lightningcss is in the same position as rolldown.

## Found 2026-12-08, second round (not yet sent to anyone)

15. With a package-lock.json the installer takes every package as the lock names it, so esbuild and rollup stay native and the substitute word is never asked; `vite build` then ends with code 0 and no output. This is the cause of item 10. My copy keeps the lock and swaps those two for their WebAssembly builds at the same version when the kernel answers "wasm" (install.mjs, marked "holo-apps copy"). maciekt07/TodoApp then builds.
16. In a page that is not cross-origin isolated, Rollup 1 to 3 builds give no end (item 11) and Angular fails on WorkerPool (item 13). Isolated, sveltejs/template and solidjs/solid-todomvc build in under 2 s. Item 11 is not a shell fault; it was my builder page.
17. `fs.realpath.native` is missing on the callback form; fs-extra reads it at load ("Cannot read properties of undefined (reading 'name')"). One line in my copy (node/builtins.mjs).
18. `child_process.spawnSync` is refused; react-scripts' launcher uses it, so every create-react-app build stops there. With 17 fixed and the build script run directly, lynn/hello-wordl builds in 8.2 s and runs.
19. Native parts with a `wasm32-wasi` build and no substitute: rolldown (Vite 8), lightningcss, @tailwindcss/oxide, @swc/core. Six of 24 apps.
20. esbuild 0.16 and 0.17 as esbuild-wasm at the same version: "The service was stopped" (item 2, still open; two apps).
21. webpack 4 (react-scripts 4 and earlier) asks createHash for md4; refused. Added in my copy (RFC 1320 values pass).
22. The hash object has no stream form (`hash.end(text); hash.read()`), used by loader-fs-cache. Added in my copy.
23. `process.binding("constants")` (old `tmp`) and `process.binding("natives")` (item 4) are refused. "constants" answered in my copy.
24. fs has no chown, lchown, lchmod; old fs-extra reads them at load. No-ops in my copy.
25. v8.serialize and deserialize are refused; webpack 5 builds under react-scripts 5 call them. My copy writes a format of its own (not V8's), which is enough inside one runtime. Your refusal was deliberate; this is for you to judge.
26. The installer refuses two wanted versions of one peer package where npm installs with a warning (four apps today).

27. Peer version conflicts are refused (`install.version`); npm 6 and `--legacy-peer-deps` leave the peer unmet. Stopped 5 of 40 apps at install. My copy skips the peer.
28. `/tmp` is named by `os.tmpdir()`; esbuild-wasm fails with "open /tmp/esbuild-<hash>: No such file or directory" even after `mkdir -p /tmp`. Cause not found.
29. `cross-env VAR=x react-scripts build`: the command cross-env starts is not found in `node_modules/.bin`.
30. `child_process.execFileSync` refused (as `spawnSync`, item above).
