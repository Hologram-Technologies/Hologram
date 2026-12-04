// Enterprise requests (enterprise.mjs): sealed to the team's key, opened only with its private half, never readable
// in the GitHub issue that carries them.
import assert from "node:assert/strict";
import test from "node:test";
import { issueAddress, open, requestText, seal, TEAM_KEY } from "../enterprise.mjs";

const pair = async () => {
  const keys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const { x, y, d } = await crypto.subtle.exportKey("jwk", keys.privateKey);
  return { public: { kty: "EC", crv: "P-256", x, y }, private: { kty: "EC", crv: "P-256", x, y, d } };
};

test("a sealed request opens with the team's private key, and only with it", async () => {
  const team = await pair(), other = await pair();
  const text = requestText({ organisation: "Acme", name: "Ada", contact: "ada@acme.example", size: "200", needs: "Private deployment.", github: "ada" });
  const sealed = await seal(text, team.public);
  assert.match(sealed, /^hologram-sealed:1:[\w-]+$/);
  assert.ok(!sealed.includes("Acme") && !sealed.includes("ada@"), "nothing readable");
  assert.equal(await open(`some issue text\n\`\`\`\n${sealed}\n\`\`\``, team.private), text);
  await assert.rejects(open(sealed, other.private));
  // One character changed: refused.
  const i = sealed.length - 5;
  await assert.rejects(open(sealed.slice(0, i) + (sealed[i] === "A" ? "B" : "A") + sealed.slice(i + 1), team.private));
  assert.notEqual(await seal(text, team.public), sealed, "each seal is fresh");
});

test("the issue GitHub opens holds the sealed text and nothing readable", async () => {
  const sealed = await seal(requestText({ organisation: "Acme", name: "Ada", contact: "secret@acme.example", needs: "x" }));
  const url = new URL(issueAddress(sealed));
  assert.equal(url.origin + url.pathname, "https://github.com/Hologram-Technologies/holospace/issues/new");
  assert.ok(url.searchParams.get("body").includes(sealed));
  assert.ok(!url.href.includes("secret"), "the request's contents never appear");
  assert.ok(url.href.length < 8000, "short enough for GitHub to open");
  assert.deepEqual(Object.keys(TEAM_KEY).sort(), ["crv", "kty", "x", "y"], "only a public key is in the page");
});
