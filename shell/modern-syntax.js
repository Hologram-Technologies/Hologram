// The other half of old-webview.js: a plain script in the syntax the shell's modules use (optional chaining and ??,
// Chrome 80 and Safari 13.1 on). An engine that can parse the shell runs it and marks the page; an older one refuses
// it, the mark is never made, and old-webview.js shows the update page once the document is read.
window.hologramModernSyntax = ({}).shell?.engine ?? true;
