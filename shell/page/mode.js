// mode.js: the home page's mode is known before the first paint, so the page does not move when app.mjs sets it.
if (new URLSearchParams(location.search).has("home")) document.body.classList.add("viewonly", "homeonly");
