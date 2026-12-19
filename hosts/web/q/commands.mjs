// What Q is asked to do on the desktop, from the words a person says or types: "open the code editor", "put it on the
// left", "show the desktop", "change the wallpaper to the ocean", "new folder called Work", "what time is it". Each is
// read here into one act, { do, ...what }, and the desktop does it; what Q says back is `say`. Anything that is not an
// act on the desktop is work for Q's own window, { do: "ask", text }: the whole conversation, where Q answers, builds and
// puts agents to work.
//
// Plain words only, no model: the same sentence always means the same act, at once, offline, on any device.

/** The apps by the names people call them. */
export const APP_NAMES = Object.freeze([
  ["assistant", /\b(q|assistant|agents?|chat|ai|workspace)\b/],
  ["editor", /\b(code editor|editor|ide|code|coding)\b/],
  ["projects", /\b(projects?|files?|file manager)\b/],
  ["console", /\b(system console|console|terminal|shell|command line)\b/],
]);
export const APP_TITLES = Object.freeze({ assistant: "my window", editor: "the Code Editor", projects: "Projects", console: "the System Console" });

/** Where a window can go, by the words for it. Order matters: corners before sides. */
const PLACES = [
  ["top-left", /\btop[ -]?left\b|\bupper left\b/],
  ["top-right", /\btop[ -]?right\b|\bupper right\b/],
  ["bottom-left", /\bbottom[ -]?left\b|\blower left\b/],
  ["bottom-right", /\bbottom[ -]?right\b|\blower right\b/],
  ["left-third", /\bleft third\b/],
  ["middle-third", /\b(middle|centre|center) third\b/],
  ["right-third", /\bright third\b/],
  ["left", /\bleft\b/],
  ["right", /\bright\b/],
  ["full", /\b(full ?screen|whole screen|maximi[sz]e|bigger|full)\b/],
];

const FILLER = /^(?:(?:hey|hi|ok(?:ay)?|so|um+|uh+|q|queue|cue|kyu|please|could you|can you|would you|will you|i want you to|i'd like you to|i would like you to|let's|lets|go ahead and|just)\b[\s,]*)+/;

/**
 * "Hey Q", as a transcriber writes it: "Hey Q", "Hey, Q.", "Hey queue", "Hi Q", "Okay Q". Gives what was said after it
 * ("" for the wake words alone), or null when the words do not begin with it.
 */
export function wake(text) {
  const m = /^\s*(?:hey|hi|hay|heyy|okay|ok|a)[\s,.!-]*(?:q|queue|cue|kyu|kew|que)\b[\s,.!?:-]*(.*)$/is.exec(String(text ?? ""));
  return m ? m[1].trim() : null;
}

/** The words as said: lower case, punctuation gone, "Hey Q, please" and the like taken off the front. */
export function plain(text) {
  return String(text ?? "").toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' -]+/g, " ").replace(/\s+/g, " ").trim().replace(FILLER, "").replace(/\s*\bplease\b$/, "").trim();
}

const appIn = (words) => APP_NAMES.find(([, re]) => re.test(words))?.[0] ?? null;
const placeIn = (words) => PLACES.find(([, re]) => re.test(words))?.[0] ?? null;
const nameAfter = (words, re) => { const m = re.exec(words); return m ? m[1].trim().replace(/^(the|a|an)\s+/, "") : ""; };
const title = (words) => words.replace(/\b[a-z]/g, (c) => c.toUpperCase());

/**
 * One act from what was said. `now` is the clock (tests give their own); `names` the desktop's own folder and item
 * names, lower case, so "open work" finds the folder called Work.
 */
export function understand(text, { now = new Date(), names = [] } = {}) {
  const raw = String(text ?? "").trim();
  const w = plain(raw);
  if (!w) return { do: "none", say: "" };

  // Ending the conversation.
  if (/^(stop|cancel|never ?mind|nothing|that's all|that is all|thanks?|thank you|bye|goodbye|go away|be quiet|quiet|shush|close q|dismiss)( q)?( thanks?| thank you)?$/.test(w)) {
    return { do: "dismiss", say: /thank/.test(w) ? "You're welcome." : "" };
  }
  if (/^(what can you do|help|what do you do|how do i use you|commands)$/.test(w)) {
    return { do: "help", say: "I can open any app, folder or window, arrange windows side by side, change the wallpaper to anything, make folders, lock the screen, and tell you what's open, the time, or about this computer. Ask me anything else and I'll work on it in my window, with agents when it needs them." };
  }

  // The clock and the machine.
  if (/\bwhat('s| is)? (the )?time\b|\bwhat time is it\b|^time$/.test(w)) {
    return { do: "say", say: `It's ${now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.` };
  }
  if (/\bwhat('s| is)? (the |today's )?(date|day)\b|\bwhat day is (it|today)\b|^(date|today)$/.test(w)) {
    return { do: "say", say: `It's ${now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}.` };
  }
  if (/\bbattery\b/.test(w)) return { do: "battery" };
  if (/\bwhat('s| is| are)? (open|running)\b|\bwhich (windows|apps) are open\b|\bwhat windows\b/.test(w)) return { do: "whats-open" };
  if (/\b(how (fast|powerful|good) is (this|my) (computer|device|machine)|what (computer|device|machine) is this|what('s| is) (this|my) (computer|device|machine)|graphics|gpu|screen resolution|what can this (computer|device) do)\b/.test(w)) return { do: "device" };

  // The screen and the session.
  if (/\b(lock)( the| my)? (screen|computer|desktop|it)\b|^lock$/.test(w)) return { do: "lock", say: "Locking." };
  if (/\b(restart|reboot)\b/.test(w)) return { do: "restart", say: "Restarting." };
  if (/\b(shut ?down|power off|turn off( the computer)?)\b/.test(w)) return { do: "shutdown", say: "Shutting down." };
  if (/\b(exit|leave|quit) full ?screen\b/.test(w)) return { do: "fullscreen", on: false, say: "Done." };
  if (/^(go |make it |enter |switch to )?full ?screen$/.test(w)) return { do: "fullscreen", on: true, say: "Done." };

  // Windows.
  if (/\b(show|go to|back to|see)( me)?( the)? desktop\b|\bminimi[sz]e (everything|all)\b|\bhide (everything|all)( windows)?\b|\bclear the screen\b/.test(w)) {
    return { do: "desktop", say: "Here's your desktop." };
  }
  if (/\bclose (everything|all( the)?( windows| apps)?)\b/.test(w)) return { do: "close-all", say: "Closed everything." };
  if (/\b(side by side|split ?screen|split (the )?screen|next to each other)\b/.test(w)) return { do: "side-by-side", say: "Side by side." };
  const verb = /^(close|quit|exit)\b/.test(w) ? "close" : /^(minimi[sz]e|hide)\b/.test(w) ? "minimise" : /^(maximi[sz]e|make (it|this) (bigger|full))\b/.test(w) ? "maximise" : /^(snap|move|put|send|place|dock)\b/.test(w) ? "snap" : null;
  if (verb) {
    const app = appIn(w.replace(/^\S+/, ""));
    if (verb === "snap") {
      const place = placeIn(w);
      if (place) return { do: "snap", app, place, say: "Done." };
    } else return { do: verb, app, say: "Done." };
  }

  // The theme.
  const theme = /\b(dark|light|immersive)( mode| theme)?\b/.exec(w);
  if (theme && /\b(mode|theme|switch|turn|go|make|use|set)\b/.test(w)) return { do: "theme", theme: theme[1], say: theme[1] === "immersive" ? "Back to your photo." : `${theme[1][0].toUpperCase()}${theme[1].slice(1)} mode.` };

  // The wallpaper.
  if (/\b(wallpaper|background|backdrop|theme)\b/.test(w)) {
    const topic = nameAfter(w, /\b(?:to|of|with|into|showing|a picture of|a photo of)\s+(?:a |an |some |the )?(.+)$/);
    if (topic && !/^(something else|another( one)?|a new one|different)$/.test(topic)) return { do: "wallpaper", topic, say: `Finding ${topic}.` };
    return { do: "wallpaper", topic: "", say: "Here are some wallpapers." };
  }

  // Folders.
  const folder = /\b(?:new|make an?|create an?|add an?) folder(?: (?:called|named|for))? ?(.*)$/.exec(w);
  if (folder) return { do: "new-folder", name: folder[1] ? title(folder[1].replace(/^(the|a|an)\s+/, "")) : "", say: folder[1] ? `Made ${title(folder[1])}.` : "Made a new folder." };
  if (/\b(empty|clear) (the )?(trash|bin|recycle bin)\b/.test(w)) return { do: "empty-trash", say: "Emptied the Trash." };

  // Pages of the desktop.
  if (/\bpric(e|es|ing)\b|\bhow much\b|\bcost\b/.test(w) && !/\bcode\b/.test(w)) return { do: "pricing", say: "Here's pricing." };
  if (/^(about|about hologram|what is hologram|what's hologram)$/.test(w)) return { do: "about", say: "Here's what Hologram is." };
  if (/\b(feedback|report (a |an )?(bug|problem|issue))\b/.test(w)) return { do: "feedback", say: "Tell me, or type it here." };
  if (/\b(boot log|startup log)\b/.test(w)) return { do: "boot-log", say: "Here's the boot log." };
  if (/\b(enterprise|contact sales|talk to sales|sales team)\b/.test(w)) return { do: "enterprise", say: "Here's Enterprise." };
  if (/\b(system|this computer|device) (info|information|details|status)\b|\babout this computer\b/.test(w)) return { do: "system", say: "Here's this computer." };

  // Opening: an app, a folder or item of the desktop by its name.
  const opening = /^(?:open|launch|start|run|show(?: me)?|go to|switch to|bring up|take me to)\s+(?:the |my |a |an )?(.+)$/.exec(w);
  if (opening) {
    const what = opening[1].replace(/\s+(app|application|window|folder)$/, "");
    const named = names.find((n) => n === what);
    if (named) return { do: "open-item", name: named, say: "Opening." };
    const app = appIn(what);
    if (app) return { do: "open", app, url: app === "editor" && /\bnew\b/.test(what) ? "./space.html#new" : null, say: `Opening ${APP_TITLES[app]}.` };
    if (/^(trash|bin|recycle bin)$/.test(what)) return { do: "open-item", name: "trash", say: "Opening the Trash." };
  }
  // "Code editor", "terminal" on their own.
  const alone = APP_NAMES.find(([, re]) => new RegExp(`^(?:the )?${re.source}$`).test(w))?.[0];
  if (alone) return { do: "open", app: alone, url: null, say: `Opening ${APP_TITLES[alone]}.` };

  return { do: "ask", text: raw, say: "On it." };
}
