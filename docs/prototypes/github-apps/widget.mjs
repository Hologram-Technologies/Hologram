// The GitHub card mounted alone, for the test: the home page mounts it the same way, under its Games card.
import { mount } from "/github/github.mjs";
await mount(document.getElementById("frame"), null, { origin: `${location.protocol}//${location.hostname}:${Number(location.port) + 1}`, engine: `${location.protocol}//${location.hostname}:${Number(location.port) + 2}` });
document.documentElement.dataset.ready = "1";
