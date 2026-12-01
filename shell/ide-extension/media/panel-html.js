// The Agent panel's document: a strict policy (nothing but its own stylesheet and its one script, by nonce), and the
// skeleton panel.js fills. No content is written as markup anywhere: panel.js builds every node.
function panelHtml({ nonce, cspSource, css, js }) {
  const policy = `default-src 'none'; style-src ${cspSource}; script-src 'nonce-${nonce}'; img-src ${cspSource} data:; font-src ${cspSource};`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${css}">
<title>Agent</title>
</head>
<body>
<div id="app" class="app"></div>
<script nonce="${nonce}" src="${js}"></script>
</body>
</html>`;
}
module.exports = { panelHtml };
