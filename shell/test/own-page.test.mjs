// own-page.mjs: one of Hologram's own pages opens here in the app and in a new tab in a browser, and nothing else is opened.
import assert from "node:assert/strict";
import test from "node:test";
import { isOwnPage, openOwnPage, ownPageLink } from "../own-page.mjs";

/** A window that records what was asked of it. `app` puts the core's own mark on it. */
function fakeWindow({ app = false, at = "http://hologram.localhost/agents.html" } = {}) {
  const asked = [];
  const win = {
    location: { href: at, origin: new URL(at).origin, assign: (url) => asked.push(["assign", url]) },
    open: (url, target, features) => asked.push(["open", url, target, features]),
  };
  if (app) win.hologramBrowser = {};
  return { win, asked };
}

test("in the app, Hologram's own page is opened here, by the page's own navigation", () => {
  const { win, asked } = fakeWindow({ app: true });
  assert.equal(openOwnPage("./space.html#new=p1", win), "here");
  assert.deepEqual(asked, [["assign", "http://hologram.localhost/space.html#new=p1"]]);
});

test("in a browser tab, it opens in a new tab with no opener, as before", () => {
  const { win, asked } = fakeWindow({ at: "https://gethologram.ai/agents.html" });
  assert.equal(openOwnPage("./space.html#new", win), "tab");
  assert.deepEqual(asked, [["open", "./space.html#new", "_blank", "noopener"]]);
});

test("an address of another origin, or no address, is refused in both hosts and nothing is opened", () => {
  for (const app of [true, false]) {
    for (const href of ["https://example.com/space.html", "//example.com/x", "javascript:alert(1)", "http://hologram.localhost.example.com/", "http://[bad"]) {
      const { win, asked } = fakeWindow({ app });
      assert.equal(isOwnPage(href, win), false, href);
      assert.equal(openOwnPage(href, win), "refused", href);
      assert.deepEqual(asked, [], href);
    }
  }
});

test("the link: in the app a click goes through openOwnPage and the new window is not asked for; in a browser the link is left alone", () => {
  const press = (win, href) => {
    let onClick;
    const link = { href, addEventListener: (type, fn) => { assert.equal(type, "click"); onClick = fn; } };
    ownPageLink(link, win);
    const event = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    onClick(event);
    return event.defaultPrevented;
  };
  const inApp = fakeWindow({ app: true });
  assert.equal(press(inApp.win, "http://hologram.localhost/space.html#new"), true);
  assert.deepEqual(inApp.asked, [["assign", "http://hologram.localhost/space.html#new"]]);

  const inTab = fakeWindow({ at: "https://gethologram.ai/agents.html" });
  assert.equal(press(inTab.win, "https://gethologram.ai/space.html#new"), false, "the browser follows the link itself");
  assert.deepEqual(inTab.asked, []);

  const elsewhere = fakeWindow({ app: true });
  assert.equal(press(elsewhere.win, "https://example.com/"), false, "a link elsewhere is the window model's to judge, not this function's");
  assert.deepEqual(elsewhere.asked, []);
});

test("planted defect: a host that asks for a new window in the app is caught", () => {
  const planted = (href, win) => { win.open(href, "_blank", "noopener"); return "tab"; };
  const { win, asked } = fakeWindow({ app: true });
  planted("./space.html#new", win);
  assert.notDeepEqual(asked, [["assign", "http://hologram.localhost/space.html#new"]], "the planted host does not navigate here");
  assert.equal(asked[0][0], "open");
});
