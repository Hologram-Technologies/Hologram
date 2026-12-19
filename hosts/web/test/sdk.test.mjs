// @holospace/sdk's parts that need no browser: the page's URL with StackBlitz's options as its parameters, a project
// carried in a URL's fragment, and what is refused before anything opens. test/sdk.browser.test.mjs runs the rest.
import assert from "node:assert/strict";
import test from "node:test";
import sdk, { decodeProject, DEFAULT_ORIGIN, embedProjectId, encodeProject, openProjectId, projectUrl } from "../sdk.mjs";

test("the page's URL: the SDK's own holospace or `origin`, and each option as StackBlitz names it", () => {
  assert.equal(projectUrl(), new URL("project.html", DEFAULT_ORIGIN).href);
  const url = new URL(projectUrl({ github: "owner/repo/tree/main/app" }, { origin: "https://example.test/hs", openFile: ["a.js,b.js", "c.js"], view: "preview", theme: "light", hideExplorer: true, showSidebar: false, startScript: "build,serve", terminalHeight: 140, sidebarView: "ports", view2: "x" }, { embed: true }));
  assert.equal(`${url.origin}${url.pathname}`, "https://example.test/hs/project.html");
  assert.deepEqual([...url.searchParams], [["embed", "1"], ["github", "owner/repo/tree/main/app"], ["file", "a.js,b.js"], ["file", "c.js"], ["view", "preview"], ["theme", "light"], ["sidebarView", "ports"], ["hideExplorer", "1"], ["showSidebar", "0"], ["startScript", "build,serve"], ["terminalHeight", "100"]]);
  assert.equal(new URL(projectUrl({}, { view: "nonsense", theme: "blue" })).search, "", "a value it does not know is left out");
});

test("a project in a URL's fragment comes back whole, text of any script included", () => {
  const project = { title: "Ünïcode ✓", template: "node", files: { "index.js": "console.log('✓');\n".repeat(200), "a/b.json": "{}" }, dependencies: {}, settings: {}, description: "" };
  const text = encodeProject(project);
  assert.match(text, /^[A-Za-z0-9_-]+$/, "URL-safe");
  assert.deepEqual(decodeProject(text), project);
});

test("a project id is refused: Holospace keeps no projects on a server", async () => {
  await assert.rejects(embedProjectId("x", "abc"), { code: "sdk.projectid" });
  assert.throws(() => openProjectId("abc"), { code: "sdk.projectid" });
  await assert.rejects(sdk.embedProject("x", { title: "t", template: "rails", files: {} }), { code: "sdk.project" });
  await assert.rejects(sdk.embedProject("x", { title: "t", template: "node", files: { "a.js": 1 } }), { code: "sdk.project" });
  assert.deepEqual(Object.keys(sdk).sort(), ["connect", "embedGithubProject", "embedProject", "embedProjectId", "openGithubProject", "openProject", "openProjectId"]);
});
