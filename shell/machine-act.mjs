// The judge of each act an agent takes in a Linux machine: MachineAct's `machineAct`, rule for rule, as the Browser
// mirrors BrowserAct in browser-act.mjs. test/machine-act.test.mjs holds each of the model's twelve proved rules over
// every input in range, so a change to this side that makes it differ fails.
//
// A request is five numbers: who (0 the person, 1 an agent); the verb (0 look, 1 point, 2 type, 3 key, 4 run; 5 or
// more unknown); the role of what the act lands on (0 unknown, 1 text, 2 button, 3 password, 4 terminal, 5 link; 6 or
// more unknown); where a run writes (0 unknown, 1 only the home folder, 2 outside it); and whether the screen the agent
// aims by is still the current one (1 current; any other value is not). The answer: 0 go, 1 ask the person,
// 2 refused, 3 look again first.
export const VERBS = Object.freeze(["look", "point", "type", "key", "run"]);
export const ROLES = Object.freeze(["unknown", "text", "button", "password", "terminal", "link"]);
export const ANSWERS = Object.freeze(["go", "ask", "refuse", "look again"]);

/** What an agent's point, type or key may do, by what it lands on and whether its look is current. */
const aimed = (verb, role, fresh) => (role === 3 ? 2 : fresh !== 1 ? 3 : role === 0 || role >= 6 ? 1 : role === 4 && verb !== 1 ? 1 : 0);
/** What an agent's run may do, by where it writes. */
const ran = (path) => (path === 1 ? 0 : 1);

/** The model's machineAct on its five numbers. */
export function machineAct(who, verb, role, path, fresh) {
  if (verb >= 5) return 2;
  if (who === 0) return 0;
  if (verb === 0) return 0;
  if (verb === 4) return ran(path);
  return aimed(verb, role, fresh);
}

/** AT-SPI's role names, as the guest's screen reader gives them, to the judge's numbers; every other role is 0. */
const ATSPI = new Map([["text", 1], ["entry", 1], ["paragraph", 1], ["document text", 1], ["push button", 2], ["toggle button", 2], ["menu item", 2], ["check box", 2], ["radio button", 2], ["password text", 3], ["terminal", 4], ["link", 5]]);
export const roleOf = (atspiRole) => ATSPI.get(String(atspiRole ?? "").toLowerCase()) ?? 0;

/** The same, in words: { who: "person"|"agent", verb, role (an AT-SPI role name), path, fresh } → one of ANSWERS. */
export function judgeAct({ who = "agent", verb, role, path = 0, fresh = false }) {
  const n = VERBS.indexOf(verb);
  return ANSWERS[machineAct(who === "person" ? 0 : 1, n < 0 ? 5 : n, roleOf(role), path, fresh === true ? 1 : 0)];
}
