// The homepage's top bar, as a Linux desktop's: Applications on the left, the clock and its calendar in the middle,
// the system tray on the right. Every control does what it says, with what the browser can tell: the network from
// navigator.onLine and navigator.connection, the battery from navigator.getBattery where the browser has it, full
// screen from the Fullscreen API, and Lock, Restart and Shut down on the page itself. Menus are native popovers, so Esc
// and a click outside close them as a system menu does.

const $ = (id) => document.getElementById(id);

/** Rows of [term, value, class] into a <dl>. */
export function facts(list, rows) {
  list.replaceChildren(...rows.flatMap(([term, value, cls]) => [
    Object.assign(document.createElement("dt"), { textContent: term }),
    Object.assign(document.createElement("dd"), { textContent: value, className: cls ?? "" }),
  ]));
}

/** The weeks of a month: Monday first, each day { date, other } where other marks a neighbouring month's day. */
export function monthGrid(year, month) {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = [];
  for (let i = 0; i < 42; i += 1) {
    const date = new Date(year, month, 1 - lead + i);
    days.push({ date, other: date.getMonth() !== month });
  }
  return days;
}

/** Applications whose name, description or terms contain every word of the query. */
export const matches = (text, query) => String(query).toLowerCase().split(/\s+/).filter(Boolean).every((word) => text.toLowerCase().includes(word));

export function startDesktop({ status = () => [], showLog = () => {} } = {}) {
  const close = (id) => { try { $(id).hidePopover(); } catch { /* already closed */ } };
  const openPop = (id) => { try { $(id).showPopover(); } catch { /* already open */ } };

  // The bar's menus drop down under their own titles.
  for (const title of document.querySelectorAll(".panel [popovertarget]")) {
    const menu = $(title.getAttribute("popovertarget"));
    if (!menu?.classList.contains("pop-menu")) continue;
    menu.addEventListener("beforetoggle", (event) => {
      if (event.newState !== "open") return;
      const left = Math.max(6, Math.min(title.getBoundingClientRect().left, innerWidth - 240));
      menu.style.left = `${left}px`;
    });
  }
  // What the menus' plain items do: each is the same as the control it names elsewhere on the desktop.
  const actions = {
    "about-computer": () => openPop("system"),
    wallpaper: () => openPop("wallpaper"),
    // Boot style: the animation Hologram starts with, chosen on its own screen (plymouth/style.mjs), read when first asked for.
    "boot-style": () => import("./plymouth/style.mjs").then((style) => style.open()),
    lock: () => $("lock-btn").click(),
    restart: () => $("restart-btn").click(),
    shutdown: () => $("off-btn").click(),
    "boot-log": () => showLog(),
    fullscreen: () => {}, // the item's own listener (below) does it; the menu only closes
  };
  document.addEventListener("click", (event) => {
    const item = event.target.closest("[data-do]");
    if (!item || !actions[item.dataset.do]) return;
    for (const menu of document.querySelectorAll(".pop-menu:popover-open")) menu.hidePopover();
    actions[item.dataset.do]();
  });

  // Applications: type to filter, Enter opens the first match.
  const search = $("app-search");
  const items = [...$("app-list").querySelectorAll("a")];
  const filter = () => {
    let shown = 0;
    for (const a of items) {
      const hit = matches(`${a.textContent} ${a.dataset.terms ?? ""}`, search.value);
      a.parentElement.hidden = !hit;
      a.classList.toggle("hit", hit && shown === 0 && search.value !== "");
      if (hit) shown += 1;
    }
    $("app-none").hidden = shown > 0;
  };
  search.addEventListener("input", filter);
  search.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const first = items.find((a) => !a.parentElement.hidden);
    if (first) first.click();
  });
  $("apps").addEventListener("toggle", (event) => {
    if (event.newState === "open") { search.value = ""; filter(); search.focus(); }
  });

  // Clock and calendar.
  const clock = $("clock");
  // The bar shows the day and the time, as a desktop's does; the calendar gives the date.
  const short = new Intl.DateTimeFormat(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" });
  const tick = () => { clock.textContent = short.format(new Date()).replace(",", ""); };
  tick();
  setInterval(tick, 15_000);
  let shownMonth = null;
  const dayName = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const monthName = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });
  const weekday = new Intl.DateTimeFormat(undefined, { weekday: "narrow" });
  const drawMonth = () => {
    const today = new Date();
    $("cal-day").textContent = dayName.format(today);
    $("cal-month").textContent = monthName.format(shownMonth);
    const heads = Array.from({ length: 7 }, (_, i) => Object.assign(document.createElement("span"), { className: "dow", textContent: weekday.format(new Date(2024, 0, 1 + i)) }));
    const cells = monthGrid(shownMonth.getFullYear(), shownMonth.getMonth()).map(({ date, other }) => {
      const same = date.toDateString() === today.toDateString();
      return Object.assign(document.createElement("span"), { textContent: String(date.getDate()), className: `${other ? "other" : ""}${same ? " today" : ""}`.trim() });
    });
    $("cal-grid").replaceChildren(...heads, ...cells);
  };
  const moveMonth = (by) => { shownMonth = new Date(shownMonth.getFullYear(), shownMonth.getMonth() + by, 1); drawMonth(); };
  $("calendar").addEventListener("toggle", (event) => {
    if (event.newState === "open") { const now = new Date(); shownMonth = new Date(now.getFullYear(), now.getMonth(), 1); drawMonth(); }
  });
  $("cal-prev").addEventListener("click", () => moveMonth(-1));
  $("cal-next").addEventListener("click", () => moveMonth(1));
  $("cal-today").addEventListener("click", () => { const now = new Date(); shownMonth = new Date(now.getFullYear(), now.getMonth(), 1); drawMonth(); });

  // System status: what the boot found, filled when opened.
  $("system").addEventListener("toggle", (event) => { if (event.newState === "open") facts($("status-list"), status()); });

  // Network.
  const net = () => {
    const on = navigator.onLine;
    $("net-icon").querySelector("use").setAttribute("href", on ? "#i-wifi" : "#i-offline");
    $("net-btn").setAttribute("aria-label", on ? "Network: online" : "Network: offline");
    $("sys-btn").title = on ? "System: online" : "System: offline";
    const c = navigator.connection;
    facts($("net-list"), [
      ["Status", on ? "Online" : "Offline", on ? "ok" : "fail"],
      ...(c?.effectiveType ? [["Connection", c.effectiveType.toUpperCase()]] : []),
      ...(c?.downlink ? [["Downlink", `${c.downlink} Mb/s`]] : []),
      ...(c?.rtt !== undefined && c?.rtt !== null ? [["Round trip", `${c.rtt} ms`]] : []),
      ...(c?.saveData ? [["Data saver", "On"]] : []),
      ["Address", location.host || "local file"],
    ]);
  };
  addEventListener("online", net);
  addEventListener("offline", net);
  navigator.connection?.addEventListener?.("change", net);
  net();

  // Battery, where the browser reports it.
  navigator.getBattery?.().then((battery) => {
    const minutes = (s) => (Number.isFinite(s) && s > 0 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : null);
    const show = () => {
      const pct = Math.round(battery.level * 100);
      $("bat-btn").hidden = false;
      $("bat-section").hidden = false;
      $("bat-pct").textContent = `${pct}%`;
      $("bat-fill").setAttribute("width", String(Math.max(0.6, 8.5 * battery.level)));
      $("bat-btn").setAttribute("aria-label", `Battery ${pct}%${battery.charging ? ", charging" : ""}`);
      facts($("bat-list"), [
        ["Level", `${pct}%`],
        ["State", battery.charging ? (battery.level >= 1 ? "Fully charged" : "Charging") : "On battery"],
        ...(minutes(battery.charging ? battery.chargingTime : battery.dischargingTime) ? [[battery.charging ? "Until full" : "Remaining", minutes(battery.charging ? battery.chargingTime : battery.dischargingTime)]] : []),
      ]);
    };
    for (const type of ["levelchange", "chargingchange", "chargingtimechange", "dischargingtimechange"]) battery.addEventListener(type, show);
    show();
  }).catch(() => { /* no battery to show */ });

  // Full screen.
  const full = $("full-btn");
  if (!document.fullscreenEnabled) full.hidden = true;
  full.addEventListener("click", () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}));
  document.addEventListener("fullscreenchange", () => full.setAttribute("aria-label", document.fullscreenElement ? "Exit full screen" : "Full screen"));

  // Power: Lock, the boot log, Restart (boots again in full) and Shut down.
  const lock = $("lock");
  const lockTime = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
  const lockDate = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" });
  let lockTimer = 0;
  const unlock = () => {
    lock.hidden = true;
    clearInterval(lockTimer);
    removeEventListener("keydown", unlock, true);
    document.dispatchEvent(new Event("desktop:unlocked"));
  };
  $("lock-btn").addEventListener("click", () => {
    close("me");
    const draw = () => { $("lock-time").textContent = lockTime.format(new Date()); $("lock-date").textContent = lockDate.format(new Date()); };
    draw();
    lockTimer = setInterval(draw, 5000);
    lock.hidden = false;
    // The click that locked must not unlock: listen from the next turn.
    setTimeout(() => addEventListener("keydown", unlock, { capture: true, once: true }), 0);
  });
  lock.addEventListener("click", unlock);

  const fresh = () => { try { sessionStorage.removeItem("holo.booted"); } catch { /* boots in full anyway */ } };
  $("restart-btn").addEventListener("click", () => { fresh(); location.replace(location.pathname + location.search); });
  $("off-btn").addEventListener("click", () => {
    close("me");
    fresh();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    $("off").hidden = false;
  });
  $("on-btn").addEventListener("click", () => location.replace(location.pathname + location.search));
}
