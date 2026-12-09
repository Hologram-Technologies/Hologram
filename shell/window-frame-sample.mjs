// Sample data for the window frame's page (window-frame.html): the rows of its machines, the rows of
// its settings and the person's name. None of it is Hologram's state; it stands where the tree's model
// (SideProjects.lex.tex), the machines and the account will be joined. Q's chat and the Work rows are real (agents.html?framed). The frame itself, its regions,
// widths, menus, overlay and focus, is the model's (FrameShell.lex.tex), not this file's.
export const SAMPLE = Object.freeze({
  person: { name: "Ilya", identity: "Prism ID on this device" },
  status: "asks before it writes",
  address: "ui/app/src",
  emptyHint: "Files, the Linux screen, a terminal, the browser or an app open here.",
  splash: "start: undecided, placeholder",
  // What each kind of tab will hold, and what holds it today in Hologram; none is joined to the frame yet.
  tabs: {
    Changes: { address: "Q's branch", hint: "What Q changed on its branch, to keep or undo. Today: the changes card of the home page." },
    Browser: { address: "home", hint: "Your projected home page, then any site. Today: the app's Browser." },
    Files: { address: "ui/app/src", hint: "The open project's files, read only. Today: the File tab beside the chat." },
    Terminal: { address: "prism-code", hint: "The project's own shell. Today: the Terminal tab beside the chat." },
    Linux: { address: "Alpine", hint: "The Linux screen of a machine. Today: the Linux tab of the app." },
    "Side chat": { address: "Q", hint: "A second conversation beside this one." },
  },
  groups: [
    { title: "Machines", rows: [
      { title: "Alpine, awake", mark: "open", count: 2, dot: "unread", children: [{ title: "Desktop", dot: "" }, { title: "npm run dev, port 5173", dot: "" }] },
      { title: "Ubuntu, asleep", dot: "" },
    ] },
  ],
  settings: {
    General: [{ label: "Reduce motion", hint: "The start shows the still mark, with no fade." }],
    "Q and models": [{ label: "Ask before Q writes to your project", hint: "Off: Q may write inside your project without asking, except after it has read a web page or another's text.", on: true }],
    Guard: [{ label: "Ask before every command in a machine", hint: "An agent may run a command in Linux only on your click.", on: true }, { label: "Let agents read the Linux screen", hint: "Off: an agent sees a machine's state, never its picture." }],
    Machines: [{ label: "Size from this device", hint: "Off: a machine keeps the size it has.", on: true }],
    "Prism ID": [{ label: "Device biometrics", hint: "One account, unlocked by this device.", on: true }],
  },
});
