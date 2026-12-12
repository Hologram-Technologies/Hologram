// Runs the checked dashboard app off the page's main thread, so the page never freezes while it answers.
import { load } from "./vendor/prism-code/src/browser.mjs";

const ready = load(new URL("./dashboard.holo", self.location.href).href).then((app) => {
  if (!app.identities?.verified) throw new Error("unverified");
  return app;
});
self.onmessage = async ({ data: { id, request } }) => {
  try {
    const app = await ready;
    const answer = await app.dispatch(request);
    self.postMessage({ id, answer });
  } catch {
    self.postMessage({ id, failed: true });
  }
};
