// The sign-in screen and the account menu: what a person sees of account.mjs. After the boot, someone this browser
// knows sees their name and one Unlock button; someone new types a name and makes an account with the device's own
// unlock; someone with an account on another of their devices picks its passkey; anyone may continue as a guest.
// Lock (the power menu or the account menu) locks for real: coming back asks for the device's unlock again.
import * as account from "./account.mjs";

const $ = (id) => document.getElementById(id);
const GUEST = "holo.guest";

/** Fill an avatar element for an account (or a guest). */
export function paintAvatar(element, record) {
  element.textContent = record ? account.initials(record.name) : "";
  element.classList.toggle("guest", !record);
  element.style.setProperty("--hue", String(record?.hue ?? 220));
  if (!record) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "ic person");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#i-user");
    svg.append(use);
    element.append(svg);
  }
}

/** What a failed ceremony means, in a sentence a person can act on. */
export function reasonOf(error) {
  const name = error?.name ?? "";
  if (error?.code?.startsWith?.("account.")) return error.message;
  if (name === "NotAllowedError" || name === "AbortError") return "That didn't go through. Try again when you're ready.";
  if (name === "InvalidStateError") return "This device already has an account here. Unlock it instead.";
  if (name === "SecurityError") return "Sign-in needs a secure page (https).";
  if (name === "NotSupportedError") return "This browser can't make passkeys. You can continue as a guest.";
  return "Something went wrong. Try again, or continue as a guest.";
}

export function startLogin({ onChange = () => {} } = {}) {
  const screen = $("login");
  const unlockWord = account.unlockName();
  let busy = false;
  let state = { account: account.saved(), signedIn: account.unlockedHere() };

  const say = (text) => { $("login-error").hidden = !text; $("login-error").textContent = text ?? ""; };
  const menu = () => {
    const me = state.signedIn ? state.account : null;
    paintAvatar($("me-avatar"), me);
    paintAvatar($("me-big"), me);
    $("me-name").textContent = me ? me.name : "Guest";
    $("me-kind").textContent = me ? (me.synced ? "On all your devices with this passkey" : "On this device") : "Not signed in";
    $("me-lock").parentElement.hidden = !me;
    $("me-out").parentElement.hidden = !me;
    $("me-in").hidden = Boolean(me);
    $("me-btn").setAttribute("aria-label", me ? `Account: ${me.name}` : "Account: guest");
    onChange(state);
  };

  const show = (mode) => {
    say("");
    const known = account.saved();
    const returning = mode === "unlock" && known;
    paintAvatar($("login-avatar"), returning ? known : null);
    $("login-title").textContent = returning ? known.name : "Welcome";
    $("login-sub").textContent = returning ? `Use ${unlockWord} to unlock.` : `Make an account with ${unlockWord}. No email, no password.`;
    $("login-new").hidden = Boolean(returning);
    $("login-unlock").hidden = !returning;
    $("login-unlock").textContent = `Unlock with ${unlockWord}`;
    $("login-create").textContent = "Create account";
    $("login-other").textContent = returning ? "Not you?" : "I have an account";
    screen.hidden = false;
    screen.classList.remove("leaving");
    document.body.classList.add("signing");
    (returning ? $("login-unlock") : $("login-name")).focus();
  };
  const hide = () => {
    screen.classList.add("leaving");
    document.body.classList.remove("signing");
    setTimeout(() => { screen.hidden = true; screen.classList.remove("leaving"); }, 450);
  };
  const done = (result) => {
    state = { account: result.account, signedIn: true, keys: result.keys };
    try { sessionStorage.removeItem(GUEST); } catch { /* fine */ }
    menu();
    hide();
  };
  const run = async (ceremony) => {
    if (busy) return;
    busy = true;
    say("");
    screen.setAttribute("aria-busy", "true");
    try { done(await ceremony()); } catch (error) { say(reasonOf(error)); } finally { busy = false; screen.removeAttribute("aria-busy"); }
  };

  $("login-new").addEventListener("submit", (event) => { event.preventDefault(); run(() => account.create($("login-name").value)); });
  $("login-unlock").addEventListener("click", () => run(() => account.unlock()));
  $("login-other").addEventListener("click", () => {
    if (!$("login-unlock").hidden) { show("new"); return; }
    run(() => account.unlock({ any: true }));
  });
  $("login-guest").addEventListener("click", () => {
    try { sessionStorage.setItem(GUEST, "1"); } catch { /* asks again next time */ }
    state = { account: account.saved(), signedIn: false };
    menu();
    hide();
  });

  const lockNow = () => {
    account.lock();
    state = { ...state, signedIn: false, keys: null };
    menu();
  };
  $("me-lock").addEventListener("click", () => { $("me").hidePopover(); lockNow(); document.getElementById("lock-btn").click(); });
  $("lock-btn").addEventListener("click", () => { if (state.signedIn) lockNow(); });
  // The clock screen gone, a locked account asks for its unlock.
  document.addEventListener("desktop:unlocked", () => { if (account.saved() && !state.signedIn) show("unlock"); });
  $("me-out").addEventListener("click", () => { $("me").hidePopover(); account.signOut(); state = { account: null, signedIn: false }; menu(); show("new"); });
  $("me-in").addEventListener("click", () => { $("me").hidePopover(); show(account.saved() ? "unlock" : "new"); });

  menu();
  return {
    /** After the boot: ask, unless this tab is signed in or chose to be a guest. */
    greet() {
      let guest = false;
      try { guest = sessionStorage.getItem(GUEST) === "1"; } catch { /* ask */ }
      if (state.signedIn || guest) return;
      show(account.saved() ? "unlock" : "new");
    },
    state: () => state,
  };
}
