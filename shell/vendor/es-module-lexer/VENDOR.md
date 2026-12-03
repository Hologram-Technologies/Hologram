# Vendored es-module-lexer

`lexer.minimal.js` is `dist/lexer.minimal.js` of es-module-lexer 3.0.5 (the build with the plain record shape: `n`, `s`, `e`, `ss`, `se`, `d`) from the npm registry, copied byte for byte. The package's
tarball matched the registry's integrity,
`sha512-RNq2lKJw53c7z9QRHeiKeA6Ez0oikOqiBGdmxQhKDxEiOX1g5QJR4IoFVwicn8uCZcRWNrXC3NZaJihgK7aEbg==`, before the copy.
The file is `blake3:7b8a28d11bc52ef91444225b89b7b2714e0ebcbac62cabf13590126ffee74b8b`, 17677 bytes, and
`test/esm.test.mjs` holds it to that label. `LICENSE` is the package's (MIT, Guy Bedford).

It finds a module's import and export statements and dynamic imports (with their positions), so the in-tab Node
runtime (`node/esm.mjs`) can point each import at the module the runtime kernel let it resolve to. It decides
nothing: where an import may resolve is HK-20's. Vendored on 2026-12-01 at the owner's choice. Nothing here is edited.
