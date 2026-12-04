// The homepage as a computer's own screens: first the lock screen (the wallpaper, the time and the date, nothing
// else), which any click, key, swipe or scroll lifts; under it the sign-in screen (the wallpaper blurred, the account
// picture, the name and one way in); and once in, a moment of Welcome before the desktop. Esc on the sign-in screen
// goes back to the lock screen, as it does on a computer.

/** The clock's words: "21:50" and "Friday, 4 December", in the visitor's own locale. */
export function clockText(now = new Date(), locale = undefined) {
  return {
    time: now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }),
    date: now.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" }),
  };
}

export function startLockScreen() {
  const $ = (id) => document.getElementById(id);
  const body = document.body;
  const lockedNow = () => body.classList.contains("locked");
  const inSession = () => body.classList.contains("in-session");

  const tick = () => { const { time, date } = clockText(); $("ls-time").textContent = time; $("ls-date").textContent = date; };
  tick();
  setInterval(tick, 5000);

  const lock = () => { if (!inSession()) { body.classList.add("locked"); $("lockscreen").hidden = false; } };
  const wake = () => {
    if (!lockedNow() || !body.classList.contains("up")) return;
    body.classList.remove("locked");
    setTimeout(() => { if (!lockedNow()) $("lockscreen").hidden = true; }, 600);
    setTimeout(() => $("cta-login")?.focus({ preventScroll: true }), 450);
  };
  // Any sign of a person lifts it: a click, a key, a touch, a scroll.
  for (const kind of ["pointerdown", "wheel", "touchstart"]) addEventListener(kind, (e) => { if (lockedNow()) { e.preventDefault?.(); wake(); } }, { passive: false, capture: true });
  addEventListener("keydown", (e) => {
    if (lockedNow()) { if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) { e.preventDefault(); wake(); } return; }
    // Esc on the sign-in screen, with nothing open over it, goes back to the lock screen.
    if (e.key === "Escape" && !inSession() && body.classList.contains("up") && $("login").hidden && $("details")?.hidden !== false) lock();
  }, true);
  // Leaving the desktop (Lock, or signing out) comes back to the lock screen.
  let was = inSession();
  new MutationObserver(() => { const now = inSession(); if (was && !now) lock(); was = now; }).observe(body, { attributes: true, attributeFilter: ["class"] });

  // The tray at the bottom right: the network, the battery, and power.
  const net = () => { $("pt-net").classList.toggle("off", !navigator.onLine); };
  addEventListener("online", net); addEventListener("offline", net); net();
  navigator.getBattery?.().then((b) => {
    const paint = () => { $("pt-bat").hidden = false; $("pt-bat-pct").textContent = `${Math.round(b.level * 100)}%`; };
    b.addEventListener("levelchange", paint); paint();
  }).catch(() => {});
  $("pt-power").addEventListener("click", () => $("off-btn")?.click());

  return { lock, wake, locked: lockedNow };
}

/** A moment of Welcome, as a computer shows once the person is in: their picture and name, then the desktop. */
export function welcome({ name, paint }) {
  const screen = document.getElementById("welcome");
  if (!screen) return;
  paint(document.getElementById("welcome-avatar"));
  document.getElementById("welcome-name").textContent = name;
  screen.hidden = false;
  screen.classList.remove("leaving");
  setTimeout(() => { screen.classList.add("leaving"); setTimeout(() => { screen.hidden = true; }, 600); }, 1400);
}
