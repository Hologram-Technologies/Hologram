// What a computer shows once the person is in, before the desktop: a moment of Welcome.

/** The clock's words: "21:50" and "Friday, 4 December", in the visitor's own locale. */
export function clockText(now = new Date(), locale = undefined) {
  return {
    time: now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }),
    date: now.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" }),
  };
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
