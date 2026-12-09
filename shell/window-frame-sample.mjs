// Sample data for the window frame's page (window-frame.html): the rows of its tree, the messages of its chats, the rows of
// its settings and the person's name. None of it is Hologram's state; it stands where the tree's model
// (SideProjects.lex.tex), Q's chat (agents-panel.html) and the account will be joined. The frame itself, its regions,
// widths, menus, overlay and focus, is the model's (FrameShell.lex.tex), not this file's.
export const SAMPLE = Object.freeze({
  person: { name: "Ilya", place: "this device", identity: "Prism ID on this device" },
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
  firstChat: 1,
  groups: [
    { title: "Work", rows: [
      { title: "Interface model", chat: 5, mark: "merged", dot: "", children: [
        { title: "Rename the Agents heading", chat: 1, mark: "open", count: 2, dot: "unread" },
        { title: "Prove the door word", chat: 6, mark: "open", count: 11, dot: "unread", children: [
          { title: "Helper: reads the kernel's theorems", chat: 2, mark: "open", count: 9, dot: "unread" },
          { title: "Helper: runs the check, asks to run a command", chat: 3, mark: "draft", count: 1, dot: "wait" },
        ] },
      ] },
      { title: "Tic-tac-toe, a first app", chat: 7, mark: "draft", count: 5, dot: "wait", children: [{ title: "State the win as a theorem", chat: 4, mark: "draft", dot: "" }] },
      { title: "Notes", chat: 8 },
    ] },
    { title: "Machines", rows: [
      { title: "Alpine, awake", chat: 9, mark: "open", count: 2, dot: "unread", children: [{ title: "Desktop", chat: 10, dot: "" }, { title: "npm run dev, port 5173", chat: 11, dot: "" }] },
      { title: "Ubuntu, asleep", chat: 12, dot: "" },
    ] },
  ],
  chats: {
    1: { title: "Rename the Agents heading", messages: [
      { me: true, text: "Rename the Agents heading of the settings screen to \"Helpers\"." },
      { work: true, text: "Read a file, edited a file, ran a check" },
      { text: "The heading now reads Helpers. The change is on my branch; nothing has reached your project yet." },
      { text: "One file changed, a LexLean module. Lean's kernel proved every theorem of the model with the change in it." },
    ] },
    2: { title: "Helper: reads the kernel's theorems", messages: [{ work: true, text: "Read 4 files" }, { text: "The door word has six theorems; none speaks of a refused origin." }] },
    3: { title: "Helper: runs the check, asks to run a command", messages: [{ text: "I need your click to run the check in the machine." }] },
    5: { title: "Interface model", messages: [{ text: "Hologram's own interface, as a LexLean model. Ask for a change and I will make it on my branch." }] },
    6: { title: "Prove the door word", messages: [{ work: true, text: "Started two helpers" }, { text: "Two helpers are working; one is waiting on you." }] },
    7: { title: "Tic-tac-toe, a first app", messages: [{ text: "A first app: a board, two players, and the win stated as a theorem." }] },
    8: { title: "Notes", messages: [] },
    9: { title: "Alpine, awake", messages: [{ text: "Alpine is awake. Its desktop and one command are running." }] },
    10: { title: "Desktop", messages: [] },
    11: { title: "npm run dev, port 5173", messages: [{ work: true, text: "Ran a command" }] },
    12: { title: "Ubuntu, asleep", messages: [{ text: "Ubuntu is asleep. Open it to wake it." }] },
    4: { title: "State the win as a theorem", messages: [{ me: true, text: "State that three in a row wins." }, { text: "Stated as a theorem over the nine cells; the kernel proves it by cases." }] },
  },
  settings: {
    General: [{ label: "Reduce motion", hint: "The start shows the still mark, with no fade." }],
    "Q and models": [{ label: "Ask before Q writes to your project", hint: "Q works on its branch; you keep or undo each change.", on: true }],
    Guard: [{ label: "Ask before every command in a machine", hint: "An agent may run a command in Linux only on your click.", on: true }, { label: "Let agents read the Linux screen", hint: "Off: an agent sees a machine's state, never its picture." }],
    Machines: [{ label: "Size from this device", hint: "Processors and memory follow the computer.", on: true }],
    "Prism ID": [{ label: "Device biometrics", hint: "One account, unlocked by this device.", on: true }],
  },
});
