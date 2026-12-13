// The slice in the running page (skill/web/evolve.html), without a reload. In the page's console, or by a browser
// driver: (await import("/skill/test/evolve-live.test.mjs")).run()  gives { passed, failed: [...], results }.
// It drives the page's own buttons' actions and reads only what the page shows.
export async function run() {
  const { act, live, index } = window.evolve;
  const results = [];
  const text = (id) => document.getElementById(id).textContent;
  const expect = (name, ok, detail) => results.push({ name, ok: Boolean(ok), detail });
  const loadedAt = performance.timeOrigin, entries = performance.getEntriesByType("navigation").length;

  const genesis = text("model");
  expect("R1: opened by the κ in the address, checker replayed", genesis === location.hash.slice(1) && Number.parseInt(text("vectors"), 10) > 0, genesis);

  expect("planted: Q writing its own exam record is refused", (await act("recordByQ")) === "refused: Q never signs a rule step");
  await act("tasks");
  expect("two tasks the person confirmed are recorded into the exam", /recorded runs in the exam: 2/.test(text("view")), text("view"));
  const beforeSkill = text("model");

  expect("planted: a skill that fails the exam is refused", (await act("failExam")) === "refused: the skill fails the exam of recorded runs");
  expect("refused step leaves the model's κ", text("model") === beforeSkill);
  expect("planted: Q signing as the person is refused", (await act("forged")) === "refused: the step is not signed");

  expect("Q's learned skill passes the pinned checker and the exam", (await act("propose")) === "accepted");
  expect("R3: the view re-projects live", /admitted skills: 1/.test(text("view")), text("view"));
  const withSkill = text("model");

  expect("planted: a step from an older κ is refused", (await act("stale")) === "refused: the step does not chain from the running model");

  const fetches = performance.getEntriesByType("resource").length;
  const outcome = await act("run");
  expect("the skill runs with no AI call and no network", outcome === "3 1 1 23" && performance.getEntriesByType("resource").length === fetches && text("ai") === "0", outcome);

  expect("planted: Q signs a rule step, refused", (await act("ruleByQ")) === "refused: Q never signs a rule step");
  const beforeRule = text("model");
  expect("the person signs the rule step, accepted", (await act("ruleByPerson")) === "accepted");
  expect("R3: the stricter rule shows at once", /at least 3 of them fitting/.test(text("view")), text("view"));
  expect("Q cannot undo a rule step", (await act("undoQ")) === "refused: Q never signs a rule step");
  expect("the person's undo is instant and returns the exact earlier κ", (await act("undoByPerson")) === "accepted" && text("model") === beforeRule && /at least 2 of them fitting/.test(text("view")), text("model"));

  expect("no reload happened", performance.timeOrigin === loadedAt && performance.getEntriesByType("navigation").length === entries && live.opened > 5, live.opened);

  const bad = await window.evolve.show(index.tampered).then(() => "opened", (e) => e.code);
  expect("planted: a tampered model κ is refused", bad === "blocks.kappa", bad);
  await window.evolve.show(withSkill);

  // Autonomy, from a fresh first model: no person signs anything.
  await window.evolve.show(index.genesis);
  const auto = await act("auto");
  expect("autonomous: three tasks recorded by the verifier, one skill learned and admitted, a duplicate refused, and the model tightens the exam itself", auto === "refused: the pinned checker does not admit the skill | accepted | refused: the pinned checker does not admit the skill" && /admitted skills: 1/.test(text("view")) && /recorded runs in the exam: 3/.test(text("view")) && /at least 3 of them fitting/.test(text("view")), auto);
  expect("the model, not a button, decides how far to tighten: asking again changes nothing", (await act("tightenByVerifier")) === "refused: the recorded runs allow no tighter exam");
  const beforeQRun = text("model");
  expect("planted: Q records its own run; same outcome, the exam is left as it was", (await act("runByQ")) === "3 1 1 23" && text("model") === beforeQRun);
  expect("planted: the verifier loosening the exam is refused", (await act("loosenByVerifier")) === "refused: the verifier only tightens the rules");

  // R4: the page is drawn by the code generated from skill/view; its buttons reach the host only by an act's name.
  const drawn = document.querySelector("#app > main");
  expect("R4: the page is drawn by the generated view, with no hand-written markup", drawn !== null && document.querySelectorAll("body > :not(#app):not(script)").length === 0 && drawn.querySelectorAll("button[data-act]").length === 15);
  const beforeClick = text("model");
  document.querySelector('#app button[data-act="ruleByQ"]').click();
  const until = async (ok) => { for (let i = 0; i < 60 && !ok(); i++) await new Promise((r) => setTimeout(r, 50)); return ok(); };
  expect("R4: a click on the generated button runs the act; the planted Q rule step is refused", await until(() => text("log").startsWith("refused: Q never signs a rule step")) && text("model") === beforeClick, text("log").split("\n")[0]);

  const failed = results.filter((r) => !r.ok).map((r) => r.name);
  return { passed: results.length - failed.length, failed, results };
}
