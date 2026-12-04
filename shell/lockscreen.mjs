// What a computer shows before the desktop, on the homepage's one sign-in page: the tray at the bottom right (the
// network, the battery and power) and, once the person is in, a moment of Welcome before the desktop.

/** The clock's words: "21:50" and "Friday, 4 December", in the visitor's own locale. */
export function clockText(now = new Date(), locale = undefined) {
  return {
    time: now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }),
    date: now.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" }),
  };
}

/** The tray before the desktop: the network, the battery, and power. */
export function startTray() {
  const $ = (id) => document.getElementById(id);
  const net = () => { $("pt-net").classList.toggle("off", !navigator.onLine); };
  addEventListener("online", net); addEventListener("offline", net); net();
  navigator.getBattery?.().then((b) => {
    const paint = () => { $("pt-bat").hidden = false; $("pt-bat-pct").textContent = `${Math.round(b.level * 100)}%`; };
    b.addEventListener("levelchange", paint); paint();
  }).catch(() => {});
  $("pt-power").addEventListener("click", () => $("off-btn")?.click());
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
