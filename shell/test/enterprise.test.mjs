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
  assert.notEqual(await seal(text, team.public), sealed, "each seal is fresh");
});

// The sealed text is base64url of { epk, iv, ct }, each itself base64url. Changing a character of the text does not
// always change a byte: the last character of a base64 string carries unused low bits, so a few changes decode to the
// same bytes and open to the same request (2 to 3 in 100 at a fixed position, which once made a check of one character
// flaky). What must hold is about bytes, so it is checked on bytes, deterministically.
const b64u = (bytes) => Buffer.from(bytes).toString("base64url");
const unb64u = (text) => new Uint8Array(Buffer.from(text, "base64url"));
const PREFIX = "hologram-sealed:1:";
const parts = (sealed) => JSON.parse(Buffer.from(sealed.slice(PREFIX.length), "base64url").toString("utf8"));
const sealedOf = (body) => PREFIX + b64u(Buffer.from(JSON.stringify(body)));

test("any byte of the ciphertext, its tag, the nonce or the sender's key changed: refused", async () => {
  const team = await pair();
  const text = requestText({ organisation: "Acme", name: "Ada", contact: "ada@acme.example", size: "200", needs: "Private deployment.", github: "ada" });
  const body = parts(await seal(text, team.public));
  assert.equal(await open(sealedOf(body), team.private), text, "taken apart and put back, it opens");
  const ct = unb64u(body.ct), iv = unb64u(body.iv);
  // Every byte of the ciphertext and of its 16-byte tag (the last 16), and every byte of the nonce, one bit flipped.
  for (let i = 0; i < ct.length; i++) {
    const changed = ct.slice(); changed[i] ^= 1;
    await assert.rejects(open(sealedOf({ ...body, ct: b64u(changed) }), team.private), `ciphertext byte ${i}`);
  }
  for (let i = 0; i < iv.length; i++) {
    const changed = iv.slice(); changed[i] ^= 1;
    await assert.rejects(open(sealedOf({ ...body, iv: b64u(changed) }), team.private), `nonce byte ${i}`);
  }
  // The sender's key: another valid key, and a point not on the curve.
  const stranger = await pair();
  await assert.rejects(open(sealedOf({ ...body, epk: { x: stranger.public.x, y: stranger.public.y } }), team.private), "another sender's key");
  const x = unb64u(body.epk.x); x[0] ^= 1;
  await assert.rejects(open(sealedOf({ ...body, epk: { ...body.epk, x: b64u(x) } }), team.private), "a key off the curve");
});

test("no change of one character of the sealed text opens to a different request", async () => {
  const team = await pair();
  const text = requestText({ organisation: "Acme", name: "Ada", contact: "ada@acme.example", size: "200", needs: "Private deployment.", github: "ada" });
  const sealed = await seal(text, team.public);
  let refused = 0, same = 0;
  for (let i = PREFIX.length; i < sealed.length; i++) {
    const changed = sealed.slice(0, i) + (sealed[i] === "A" ? "B" : "A") + sealed.slice(i + 1);
    try {
      assert.equal(await open(changed, team.private), text, `character ${i} changed, and it opened to other text`);
      same++; // only where the change fell in a base64 string's unused bits, so no byte changed
    } catch (error) {
      if (error?.code === "ERR_ASSERTION") throw error;
      refused++;
    }
  }
  assert.ok(refused > 0.9 * (refused + same), `most changes are refused (${refused} refused, ${same} the same bytes)`);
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
