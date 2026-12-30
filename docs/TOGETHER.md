# Together: Hologram's multiplayer mode

30 December 2026. Status: design for after Preview 3, published on the owner's word of that day. **Nothing here is in the product, and nothing works across the internet.** Two things exist beside the design: the room's rules written in LexLean and proved ([prototypes/together](prototypes/together/README.md)), and a stress trial in a drawing between up to seven windows on one PC, whose result is kept there. This page approves no file, download or release.

Other design pages this one names (STREAM, VISION, PHASE-1, Q, MEDIA, PROCESS, LOOK, Q-BUILDS, BROWSER, ENGINE) are working pages that are not in this repository yet; they are named without a link.

Owner's words, 30 December: "users can work on the same projects, share screens, watch video and play music together or ask each other for help / make it seamless, fast and secure"; "If I get stuck on game level or coding task, just pass it on to another user (human or agent) as k addressable object to finish for me"; "make sure its fully integrated with Q and makes use of hologram native QR codes"; and: "objective is to deliver seamless multi player mode in Hologram".

## The objective

One mode, not six features: **any thing in Hologram can have more than one person or agent in it, and it behaves the same as when you are alone.** Joining, working on one project, showing a screen, watching and listening in time, asking for help and passing a task on are the same act seen from different sides.

## The question, turned round

We don't ask how to send screens to each other. We ask **what two people already hold in common.** They hold Hologram itself, the app, the film, the base Linux: the same pieces under the same κ. So joining is a list of names, and only what is new and theirs travels, once. A person who joins late fetches what they lack and nothing else.

That makes multiplayer a use of the four forms in VISION.md, with no fifth:

| Form | Alone | Together |
|---|---|---|
| Piece | Content under its κ | The same piece, held by both; it travels once at most |
| Point | Your workspace, an app, a level, a sleeping Linux | A **room**: a point more than one holds a pass to |
| Pointer | "This is the newest" | The newest of the room, signed by whoever changed it |
| Pass | Planned for passing on | Who is in the room, what each may do, until when |

A room is not a new kind of thing. Your whole workspace, one window, one film or one stuck level becomes a room the moment a second pass exists for it.

## What we learned from Wabi

Studied on 30 December 2026 from its public pages and its desktop app, looking only. Ideas are taken; no code, picture or wording. This is our reading on that day; Wabi may have changed since. The notes and pictures of the study are private and not published. Two people in one space, a call and a shared screen were **not seen**: that needs a second person, so those are known from Wabi's own notices only.

| What makes Wabi feel seamless | Hologram does the same |
|---|---|
| Every subject is a place of its own, one press away, and keeps its talk, its app and its people | A room is a point. Opening it is one step by its κ |
| Sharing is one button, always in the same spot, beside the call button | One "Together" press on Q's orb, the same on every tab |
| Joining is a link or a QR code with the maker's mark in its middle | Hologram's own code (`codes.mjs`), with the H in its middle |
| The assistant is a member of every space and every call | Q is in every room, with exactly the rights of whoever asked it |
| A small app appears beside the talk, never instead of it | Already Hologram's way: widgets and apps as objects beside what you do |
| Next steps are offered as chips and numbered answers | Q's offers after a step (Q.md, Habit) |
| Calm: panels push the content, they don't cover it | LOOK.md; nothing pulses |

| What Wabi's own notices say (privacy notice updated 14 December 2026, read 30 December) | Hologram's design |
|---|---|
| Joining needs the app and an account | A person joins in any browser window through the stream; Prism ID is the only way in |
| Content is processed by the service and by outside AI providers | What is personal is sealed before it leaves the PC; the relay can't read it. No AI in any decision |
| What you posted in a group can stay visible to it after you leave | Leaving ends access to everything that comes after; a pass has an end and can be withdrawn |
| No way is described for a member to check what they receive | Every piece is named by the one who receives it; a wrong one is never shown |
| How two people's changes to one app meet is not published | One stated rule, proved in the Stream model, and an open question said plainly below |

Timings in Wabi's app could not be measured exactly: each space, tab and panel was complete within about a second of the press, unknown how far under. Hologram's own line is its "under one second" rule.

## One act: invite, knock, pass

**What the person does.** Presses Q's orb and says or presses "Together", on the thing they are in. A Hologram code and a short link appear. The other person scans the code or opens the link, signs in with Prism ID, and is in. To invite an agent, the person names it to Q.

**What travels.**
1. The **invitation** is in the code: its κ, where to knock, and a key that stays in the part of the link a server never sees. It works once and for a short time.
2. The **knock**: the joiner's Prism ID, signed.
3. The **pass**: this room, for this person, Read, Write or Own, until when, and how often it may be handed on. Signed by the inviter. Made with one press on "Mira wants to join. Read / Write"; for a code scanned in the same room within its two minutes, the inviter can choose beforehand that the first knock is let in at Read.
4. Then the room: the list of names, and the pieces the joiner doesn't hold.

A code never is the pass. A pass always names its receiver, so a photographed code is worth one knock, not a way in.

**What is checked.** The invitation's κ, its one use and its time. The knock's signature. The pass by the proved pass rule (below). Every piece by its name.

**Test.** From scanning to the same picture on both screens in under one second on one network, with Hologram already open; a second knock on a used invitation refused 1,000 of 1,000; an invitation older than its time refused.

**Figures.** In the drawing (STREAM.md, measured 30 December, two windows, one PC): the whole Hologram for a new window was 21 pieces, 2.9 KB.

**Tried in the drawing, 30 December, signed and sealed** (the stress trial described under "Tried, and only design"; one PC, made-up data):

| Trial | Result |
|---|---|
| Three windows joined one after another by the invitation's link | In, half within 19.8 ms, the slowest 24.5 ms, from opening the link to holding the room's key. The windows were already open |
| The link | 179 characters: the room, a secret, and the invitation's name. The secret is in the part of a link that is never sent to a server |
| A used invitation opened again | Turned away |
| An invitation after its time | Turned away |
| A knock that is not signed | Turned away |
| A link with a wrong secret | The invitation can't even be opened |
| A knock while nobody has pressed | Waits. After the press "let them look": in, at Read |
| An invitation made beforehand as "the first knock may look" | In, at Read, without a press. Never more than Read |

What a knock gets is not written in the drawing: it is read from the model's table of 32 cases (`prototypes/together`). The press was given by the test, not by a hand. No camera read a code: each window opened the link the code says.

## Working on the same project

**What the person does.** Nothing new. They work; the other's changes appear. Agents work in the same room through the same door, `see()` and `do()` by κ.

**What travels.** For each change, the list "part → κ" and the pieces the others lack, without their names (STREAM.md). With it, the changer's pass, so each receiver can check that this hand may change this part.

**What is checked.** The four proved answers of `model/src/Stream.lex.tex`: refused, asked again, waits, shown. A part that is the same for everybody (start, sign-in, power, undo) is never changed from outside. A change by a pass at Read is refused by every receiver.

**Several people, one part.** Every change says which change it follows. Where lines of changes part, **the longer line stays**; of two equally long, the one whose last change has the smaller name. That choice depends only on which changes a window holds, never on the order they arrived in, so every window that holds the same changes shows the same thing. One late change can't undo a longer line of later work. This replaces "the later stays", which needed a shared clock that two PCs don't have.

**The owner settles.** When somebody comes in, or comes back after a cut line, the room's owner signs one piece that names the present change of every part. The newcomer starts from it and needs none of the history. A change that doesn't follow from it has given way for good.

What stays true from before:
- Parts are small. Two people on one project are almost always in different parts, and different parts never collide.
- Nothing is lost: a change that gave way is a point, and undo brings it back.

This is right for a moved box, a switch, a level. It is wrong for two people typing in one text: there both should stay. A rule that joins two changes to one text is **not designed**; see the open questions.

**Test.** Two people and one agent, 10,000 changes over ten minutes, on different and on the same parts: all three end at the same κ; no change by a Read pass is ever shown; every overwritten change can be brought back.

**Figures.** In the drawing (STREAM.md, one PC, unsigned): one change 145 bytes; 600 changes at 60 a second each way, half on the screen within 10.5 ms.

**Tried in the drawing, 30 December, signed and sealed** (one PC, made-up data, one run of each line):

| Trial | Result |
|---|---|
| Seven windows in one room; six change 16 parts at the same moment, 300 times: 1,800 changes | The same in all seven. 390 changes a second |
| How many of the 1,800 stayed | 1,527. The other 273 gave way to a change made at the same moment on the same part |
| One change, signed and sealed, with its line | 563 bytes alone, 622 on average in that run. The signature and the names are most of it |
| The same with one bit wrong in every third piece on its way out of the relay (2,399 pieces damaged) | The same in all seven. No damaged piece was placed; 1,799 times a piece was asked for again. 140 changes a second. 1,106 gave way: slower windows collide more |
| The seventh window, let in to look only, changes something | Refused in all six others; nothing changed |
| The room already holds 16, 160, 1,600 changes | One more change costs 563 bytes each time, and the other window has it within about 5 to 7 ms. A newcomer needs 4.5 KB, 6.0 KB, 6.0 KB |
| A member's line is cut for 600 changes, then it comes back | The same as the others after 14 ms and 2.5 KB: it gets the settled state, not the 600 changes |
| The owner's line is cut for 600 changes, then it comes back | The same as the others after 1.7 s: it fetches what it missed, one piece at a time. Slow, and said so |

The parts in this trial are sixteen numbers, not Hologram's real objects.

## Showing a screen or one window

Hologram's own windows need no screen sharing: the other person draws them from the same pieces, sharp at any size. This section is for what is a picture by nature: Linux's screen and web pages.

**What the person does.** "Show this window" or "show my Linux" to Q, or dragging the window onto a person on the orb. Read lets the other look. Write lets them use mouse and keys in that window only; it is given by one press and ends by one press.

**What travels.** The screen cut into tiles, each under its name. A frame is a short list of names. A tile the other side has seen before costs a name and no pixels.

**Step back.** Because a frame is a list of names, the last frames are kept as lists, and the viewer can go back frame by frame, hold a screen, and reopen it later. This is how "can play back frame by frame" and "the same workspace from anywhere" come from one mechanism.

**What is checked.** Each tile against its name before it is drawn. Each record's number, so an old frame can't be replayed as new. Outside the app, each record must also carry a mark made with the room's key, so a record from somebody else is refused (PROCESS.md).

**Figures from "Scene of names".** The page is `shell/test/pages/kappa-scene.html` with `kappa-scene.page.mjs`, on branch `claude/kappa-scene` of this repository (commit 6aec2396). Read, not run. **Its figures below are from the owner's picture; no recorded run was found** (PROCESS.md says the same). In that page the sender and the receiver are in one tab, the screen is a drawn stand-in, and nothing travels over a line.

| From the owner's picture | Figure |
|---|---|
| Screen | 1440 × 810 in 23 × 13 tiles |
| Frames a second | 90.1 of 179 |
| Tiles changed a frame | 21.6: 19.8 sent with pixels, 1.8 as a name only |
| Bytes a frame | 325,111 of 4,665,600 |
| Tiles kept | 4,096 |
| Naming / finding what changed | 0.398 ms / 2.22 ms a frame |
| Step back | A slider, with Live, Keep this screen, Reopen it; the page's code keeps the last 300 frames |

**What these figures mean for a real line, worked out here, not measured:** 325,111 bytes 90 times a second is about 29 MB a second, some 230 megabits. The tiles are raw pixels. That is fine inside one PC and far too much for the internet. So before tiles cross a line they are packed without loss, and the name is the name of the packed bytes. How much that saves on a real desktop is **unknown**; it is the first thing to measure. A film inside a shared screen is never sent as tiles: it goes through the media door below.

**A person's screen is personal.** Its tiles get keyed names and are sealed (see Security). Two people never learn from a name what is on the other's screen.

**Test.** A real Debian desktop shown to a second PC: typing visible within 100 ms for 95 of 100 keys; the megabits a second printed for typing, scrolling and dragging; one bit wrong in every third tile, none drawn; 300 frames stepped back with none missing.

## Watching and listening together

**What the person does.** In a room: "play this for us", or dropping a film or song into the room. Anyone with Write can pause, jump or change the song. Each person keeps their own volume.

**What travels.** Not the film. Its κ, and one small part, the **play state**: which container, which place, playing or paused, and at which moment of the room's shared clock. Each person fetches the pieces themselves, from wherever they may read them (MEDIA.md): the same κ is the same film, bit for bit. A play state is about the size of any other change, some 150 bytes; that figure is estimated from STREAM.md's 145, not measured.

**In time.** Each window works out the difference between its clock and the room's by a few round trips, then plays "place P at moment T". A late joiner starts at the right place in one step, because a place in a film is one number in its list (MEDIA.md, M2). How close two screens stay is **untried**; the aim is under 40 ms apart, so that a laugh in a call lands on the same picture.

**One sound at a time, per person.** The rule of MEDIA.md stays whole. Joining "play this for us" is asking, so it takes your sound (O2). What somebody else starts in a room you only sit in never takes your sound by itself (O3): the film runs silent with "Press for sound", a song waits.

**What is checked.** Each piece before it plays, as alone. The play state by the pass of whoever changed it.

**Limits, said plainly.** A κ doesn't give anybody the right to a film. Each person plays their own copy or one its maker gives freely; a person's own film is passed on like any personal object, sealed, by their own decision. YouTube plays in its own player on each side; only the link and the place are shared, and its sound can't be checked.

**Test.** Two PCs, one film by κ: pause, jump and play 100 times, both pictures within the aim 95 of 100 times; a late joiner at the right place in under one second; a song in the room never interrupts a film a member asked for later.

## Stuck? Pass it on

**What the person does.** At the point where they are stuck, in a level, a coding task or any app: "pass this on to Mira", or "to an agent". They choose Read (look and advise) or Write (finish it), and until when. They can go on meanwhile. When it comes back, Q says "It came back, finished, in 5 steps. Take it?" **What comes back counts only if they take it**, and undo brings their own steps back.

**What travels.** One κ: the point. With it the pass. The receiver needs no history to go on, only the state at that point and the pieces of the app they don't hold. Back come only the new states since that point, each naming the one before, and one line that says which pass it answers.

**What is checked, by the one who gets it back.** Every piece by its name. Every step by the app's own rule, from the point that was passed on to the point that came back: a result that jumps is refused. The passes, hand by hand, up to one the person gave. The time and whether it was withdrawn.

**The pass rule.** A right passed on never grows. Proved in LexLean in `blood/pass` (PS-01 to PS-09): nothing wider in level, end or thing; fewer hands at each step, so every chain ends; a withdrawn hand stops every later one; only a named receiver and a signed pass. Read, Write and Own are Q's own three levels, counted 1, 2, 3 as everywhere. An agent never holds more than the human who let it in.

**Which things can be passed on.**

| Thing | Its point | State |
|---|---|---|
| An app or game made from the model | Its state under one κ | Fits today's objects in the drawing |
| A coding task | The project folder as a point (Q-BUILDS.md), and the words of the task | Design. An agent works on it in a Linux of its own |
| A program inside Linux | The sleeping Linux, as a point | Untried. It is gigabytes; only what differs from the base both hold would travel. Its speed and size are unknown |
| A web page | The link and what the person typed | Sign-ins never travel (BROWSER.md) |

**Test.** 1,000 passes on and back between two PCs: every return checked and offered; each of the wrong returns below refused; a taken result undone exactly.

**Tried in the drawing, 30 December, signed and sealed.** A small level of nine lights; the other window stands in for an agent and finishes it. Made-up data, one PC, one run of each line. Every pass and every step is signed by its writer's own key, and what comes back is judged by the model's own table of 64 cases (`prototypes/together`).

| Trial | Result |
|---|---|
| 300 levels passed on, finished, passed back, checked and taken | 300 of 300 finished, the same at both ends |
| Size passed on (the level, the pass, one line) | 1,230 bytes, every time |
| Size passed back (each step signed, one line) | 2,661 bytes in the middle, 5,089 at most |
| A whole round, on to taken | Half within 10.9 ms, 95 in 100 within 15 ms, the slowest 30.2 ms |
| The same with one bit wrong in every third piece (980 pieces damaged) | 300 of 300 finished, the same at both ends; no wrong piece placed; half within 29.7 ms |
| Back under a pass to look only | Refused |
| A step the level doesn't allow | Refused |
| Back after the pass's time; on a withdrawn pass | Refused; refused |
| Handed on within what was given, finished by the third window | Offered, then taken |
| Asked to hand on wider, longer, with as many hands, or with no hands left | Not made: the sender's own window says why, four of four |
| The same four made anyway, and the work sent back on them | Refused by the owner, four of four, each for its own reason |
| A pass the sender wrote for itself; a pass with a false signature; somebody else's pass | Refused; refused; refused |
| Back from something other than what was passed on | Refused |
| Back with a piece held back | Asked again, not offered. Sent whole: offered |
| The same return sent again after it was taken | Nothing happens |

Times are to "checked and placed in the window's memory", not to a painted frame. In the first, unsigned trial of this page the same round took 583 bytes on and 1,610 back: signing and sealing roughly doubled the size.

## Q, in every act

Owner, 30 December: "integrate with Q and Read, Write, Own modes"; "make sure Q is always master orchestrator and coordinator for all users"; "Omnipotence, Omniscience, and Omnipresence".

**One door, one rule.** Whatever a hand, Q or an agent does in a room goes through one door and is judged by one rule from five facts: the mode the person gave Q (Off, Read, Write, Own), the level the person holds in this room, the level the act needs, whether it can be undone, and whether the person said yes. Three answers: not allowed, Q asks first, done. A person's own hand counts as mode Own; its level in the room still binds it.

| Act | Needs | Can't be undone |
|---|---|---|
| Look, read a kept answer | Read | |
| Change, add or press a block, ask a model, pass a task on, take what came back | Write | |
| Ask a model in the cloud | Write | yes: the words leave the PC |
| Invite, let in | Own | |
| Remove someone | Own | yes |
| Leave | Read | yes |

**What the three words mean here, and what they don't.** Q does everything its person may do in the room, sees everything its person may see, and is in every room its person is in. It never does or sees more than that. A Q that could act beyond its person would break the pass rule for everyone else in the room, so the model proves the limit: Q works with the smaller of the two levels, never the larger. Q ruled on 30 December that this reading is right: one Q for each person, each bound by that person's level, one rule for all.

**One count, not two.** The smaller of the two is Reach's own rule `pass` (the shared model's Reach, proved there). The room's model can't read that folder, so it carries `pass` copied word for word, and Lean proved that Q's level in a room is that rule for every input.

**The same count alone and in a room** (owner, 30 December: "make these modes compatible with both single and multiplayer mode, all coordinated by Q"). The drawing has one count for Read, Write and Own, in its desk: `may(act, level in the room, Q's mode)`. Alone the level is Own, so the mode alone decides. The room's trial sends every judgement through it and adds only "Q asks first". Before a window starts, all 256 cases are compared with the model's proved table; a difference stops the window.

**Q coordinates, nobody is in charge.** Every window carries the same rule, so every window gives the same answer without asking a central one.
- **Who helps.** A stuck task passed on "to whoever is free" goes to the member with Write who has least of yours on their hands, never to one who may only look.
- **Who answers.** A question to a model is answered by one holder of that model, picked from the question's own name, so all windows pick the same one.
- **Nobody trusts another window's Q.** Every receiver checks the signature and the pass of every change itself. A window that goes round its own Q gains nothing.

**Tried in the drawing.** Three people (Own, Write, Read), Q's four modes, fourteen acts, with and without a yes, started by Q, an agent and a hand: 1,008 judgements through the desk's count in the last run (936 before a fourteenth act was added), none different from the rule, none done beyond a level, none that can't be undone done without a yes. Carried out and compared with the room's state in all twelve pairings of level and mode. Removing someone without a yes: Q asks first. A member asking Q to remove someone: not allowed. A looker signing a change round its Q: refused by both others, room unchanged. Four stuck levels went to the two members with Write, two each, none to the looker. A judgement is a table look-up: millions a second.

**State.** The rule, fourteen claims about it and its table of 256 answers are in the LexLean model, with four claims on blocks. Lean proved all of them on 30 December (below). The drawing reads the 256 answers from the model. Q in the drawing knows six fixed sentences; the real Q (Q.md), its words, voice and learning are not wired in.

## An app, built and used together

Owner, 30 December: "integrate with playground capabilities so that users can work together to render and stream hologram applications in real time". Playground's idea is taken, none of its code (owner, 27 December): an interface is a tree of small blocks in a shared document, and an edit to a block shows at once for everyone.

**The same thing, on the room's own rules.** An app in a room is a tree of blocks. A block is one piece under its own name: its kind, its text, the names of the blocks inside it, and for a button one known step. A block is data. It never carries code, and its text is only ever drawn as text. An edit is a signed change that places a new block under a part's name, so only the block that changed travels, and it is judged like any other change.

| Rule | What it prevents |
|---|---|
| Only known kinds are shown (box, text, count, button) | A block that would be read as a script or a frame |
| A block that is too large, or holds too many blocks, is not shown | A tree that stalls every window |
| The newest block that may be shown stays on the screen | A bad edit blanking the app for everyone |
| A button names a step; the window approves it (a known step, on a value of the same app) | A button that says Cancel and deletes |
| A count is one tally for each person, written only by that person; the count is their sum | Presses at the same moment being lost or counted twice |

**Tried in the drawing.** Four windows, one of them a looker.

| | 11 blocks | 104 blocks | 1,032 blocks |
|---|---|---|---|
| Same tree in every window | yes | yes | yes |
| One edit, bytes | 906 | 777 | 778 |
| One edit until all four hold it, ms | 7.5 | 7.1 | 7.5 |
| Drawing the whole tree again, ms | 0.1 | 0.5 | 5.4 |

A newcomer to the room with all three apps was in after 21 ms and 107 KB and showed the same 1,032 blocks. A block of an unknown kind, one of 4,000 characters, and a button with an unknown step: the last good block stayed in four of four. A block by the looker: refused by three of three. A text block holding an image tag and a script: no element was made of it and nothing ran. Three people pressing one button 100 times each at the same moment: the count was 300 in all four windows, at about 300 presses a second. In the first version of this trial a press that gave way was taken again, and the count came to 311; the tally for each person replaced it. One member writing another's tally: refused by three of three.

**What this is not yet.** Four kinds of block and two steps, which is enough for a counter or a list and not for a game. The whole tree is drawn again on every change. The pixels of an app that only has pixels travel as tiles (above), not as blocks, and tiles were not in this trial. Blocks are not generated from an app's LexLean model yet; that is the step that makes it a Hologram application and not a drawing.

## Models, local and in the cloud, asked together

Owner, 30 December: "users and agents can use their local or cloud LLMs to work together / all coordinated by Q / everything is an object addressed by self verifying κ".

**Four pieces, each with its own name.** A model is a piece (ENGINE.md gives a real model the κ of its weights, graph and words). A question is a piece naming five facts, as ENGINE.md's proved rule `sameQuestion` has them: the model, the graph (which computation is run on the weights), the input, the sampler (every setting that changes the output, the seed included) and the device. A change in any one is another question. The same question has the same name in every window. An ask is a signed piece naming the question. An answer is a signed piece naming the question and the model.

**Worked out once.** The answer is kept in the room under the name of its question. Whoever asks the same again reads it and nothing runs. That is ENGINE.md's rule, "an answer is kept under the κ of its exact question", with the room as the place it is kept.

**Weights and keys never move.** The member whose PC holds the model, or the provider's key, works the answer out and signs it. Others get the answer, never the model or the key.

**Words that leave a PC need a yes** (ENGINE.md, test 24: 0 bytes of a prompt leave the PC without one). A question to a model on your own PC needs none. A question to a model on another member's PC, or in the cloud, sends your words off your PC: Q asks first, and the ask carries the yes, signed. A holder refuses an ask from someone else that doesn't carry it. Going on to a provider needs the holder's own yes to that provider as well; in the trial, offering a cloud model stands for it.

**A model that states no licence is never used** (owner, 30 December). A holder doesn't offer it, and nobody answers a question to it.

**What a room supplies to the engine's rule.** Of the seven facts of ENGINE.md's `answer`, a room supplies two: whether the asker has the right (their level here) and whether a kept answer exists (the room is one place to look). The other five are measured on the PC that holds the model, and a room never asserts them for a member. The right is looked at first, as that rule has it. In a room, reading a kept answer needs Read and asking needs Write (Q's ruling, question 11 below). An answer can show the question behind it, so the room's owner may switch kept answers off for those who may only look. That switch is kept by each window's own Q. A looker's window that goes round its Q still holds the room's key and can open the pieces; keeping answers from it for certain needs a second key for those with Write, which is not built.

**What a name proves, and what it doesn't.** The name proves the bytes. The signature proves who gave the answer. Neither proves that the answer is what the model says. That is checked by working it out again, which a second holder of the same model can do when the model always gives the same answer. For a cloud model, or one that doesn't, there is no such check, and the page must say whose answer it is.

**Tried in the drawing, with stand-in models.** The models were two fixed rules (words backwards, letters counted), one marked local and held by two windows, one marked cloud. No real model ran, nothing was downloaded, no provider was called.

| Trial | Result |
|---|---|
| 50 questions asked through Q, with a yes | 50 right answers, each worked out once: 26 by one holder, 24 by the other. 4.7 ms and 811 bytes an ask |
| A question to a model on another PC, without a yes | Q asks first. Going round Q: refused by the holder |
| A question to a model on your own PC | Answered here, no yes needed, nothing asked of anyone |
| A model with no licence | Not offered; a question to one is not asked |
| The same 50 asked again by three windows | 150 of 150 read from the room, none worked out again, 0.08 ms each |
| A looker asks | Not allowed by its own Q. Going round it: refused by the holder. It reads a kept answer |
| A newcomer | Reads a kept answer |
| The owner switches kept answers off for Read | The looker's Q refuses to read; a member with Write still reads; the looker switching it back: refused by three of three |
| Cloud model without a yes | Q asks first. Going round Q: refused by the holder. With a yes: answered |
| An answer signed by someone without the model | Not accepted |
| A holder who lies | Name and signature good; a second holder worked it out again: differs |

**State.** Stand-ins only: one graph, no sampler, exact. The real path is ENGINE.md's one call. Not settled there either: how a member who didn't work the answer out finds it when the device is part of its name, and anything about providers, which that model doesn't cover yet. The engine's rules above are as its own working page and model state them on 30 December.

## A room as a stream, in real time

The owner asked on 30 December that multiplayer streams in real time, makes the most of names by κ, and spends time, energy and compute on the difference only. This is the measurement. It is the room's own stream of changes, as a moving thing or a playing picture makes them; the pixels of a screen as tiles (section "Showing a screen or one window") are a separate trial and were not in this one.

**What a frame is.** One signed change, named by the BLAKE3 κ of its bytes, sealed for the room. Every receiver names the piece again before it counts; a piece whose name does not fit is dropped and asked for again. A frame carries only what changed, so its cost does not depend on how much the room holds.

**Tried on one PC, six windows in the built-in browser, a steady 60 frames a second:**

| Check | Reached | Arrived | Delay, send to standing in a window | Later than 50 ms | One frame |
|---|---|---|---|---|---|
| One sender, 300 frames | 60.1 a second | 1,500 of 1,500, in order | 3.8 ms typical, 5.3 ms for 95 of 100, 9.6 ms at most | 0 | 574 bytes |
| Three senders at once, 900 frames | 59.8 a second each | 4,500 of 4,500, in order | 5.5 ms, 9.3 ms, 24.6 ms | 0 | 622 bytes |
| The relay damages every third piece | 60.1 a second | 1,500 of 1,500, in order | 8.8 ms, 92.8 ms, 277 ms | 172 of 1,500 | 575 bytes |
| A picture of ten frames that repeat, 200 frames | 60.1 a second | 1,000 of 1,000 | 4.7 ms, 6.9 ms, 13.6 ms | 0 | see below |
| The room holds 1,000 things | 60.4 a second | all | 4.3 ms, 6.2 ms, 11.5 ms | 0 | 575 bytes |
| The room holds 10,000 things | 60.0 a second | all | 3.2 ms, 4.8 ms, 6.8 ms | 0 | 575 bytes |

**Only the difference.** One frame costs 575 bytes in a nearly empty room, with 1,000 things and with 10,000, and the delay does not grow. That is the "ten times bigger" test, passed twice over.

**Worked out once, by name.** A picture of 1,200 bytes cost 1,954 bytes the first time it was sent and 637 bytes every time after: the frame then carries the picture's name only, and no window fetches or checks the picture again. The same holds for a model's answer (50 worked out, 150 read from the room). This is what "compute by proof" means here: an answer travels with its name, the name is checked by whoever receives it, and what is already held is never worked out twice. It is not a proof that the answer is right, only that it is the same bytes.

**A damaged line stays whole, and is late.** With every third piece damaged nothing was lost and the order held, but 172 of 1,500 arrivals came later than 50 ms, the worst after 277 ms. Real time on a bad line needs frames that may be skipped when a newer one is already there; that is not built.

**A fault found by this run, and repaired.** Repeating the damaged-relay check showed windows disagreeing for good in 2 of 6 runs: a window that could not fetch a piece after seven tries gave up on it. Earlier runs had passed by luck. Now a change that could not be fetched is owed and asked for again with whatever comes next; ten runs in a row then agreed, and the whole trial after it. That is a count of runs, not a proof.

**What this is not.** One PC, one browser, a relay on the same machine: no network delay, loss or reordering beyond the planted damage. Sixty a second is the rate asked for, not a limit found. Energy was not measured. Every frame is signed and checked, and what that costs by itself was not measured; a film at full size would travel as tiles, not as signed changes.

## People: rooms as a list, talks as lines

The owner asked on 30 December for social features in the menu, as familiar as the messenger everyone knows. Only the idea is taken: no code, pictures or wording. The menu's shell is drawn elsewhere and is not in this repository; this section is what stands behind it. A talk is not a new thing: it is a room, and a line is one more change in it.

**A person's list.** One entry for each room the person is in: the room's name, the latest line and who wrote it, when, how many lines are unread, whether it is muted, the person's level in it (Read, Write, Own), and how many people are in it. The entry is an object with its own address, so the list is drawn again only when an entry's address changes. It is the person's own: their level and their unread count are in it, and it never leaves their window. Newest first.

**A talk's lines.** Every person has a line of their own in the room that only they may write, as with the counting in a shared app. So lines sent at the same moment never meet and none is lost. Each line carries a number one higher than the highest its writer had seen; the talk is all lines by that number, then by writer. That needs no clock and gives every window the same order. A line's address is the address of its signed change, so nobody can alter a line or write one in another's name.

**Sending is judged like every act.** Saying needs Write. A hand that may only look sees "You can read here. Only looking is open to you in this room", and the box to write in is not offered. Q or an agent that may only look gets the desk's own sentence, "Q and agents may only look here. That is your level in this room". A window that goes round its own Q is refused by every other window.

**What a familiar messenger does, and where each part stands.**

| Behaviour | How | Stands |
|---|---|---|
| Starting a room, inviting, letting in | The room's first acts | Proved rules, tried |
| Leaving; removing someone | The key is changed; Q asks first | Proved rules, tried |
| Sending; who may write | Q's rule, need Write | Proved rule, tried |
| Lines at the same moment, one order | One line per person, a number on each | Proved rule (never both ways, always an order, it carries on, an answer comes after what it answers), tried |
| Delivered and read marks | Each person's own tally of the highest number they got and read; a mark is a count of others at or past the line | Tried; the mark made from them is a proved rule |
| Typing sign | A sealed note that is not kept; fades after four seconds or with the line | Tried; no rule, and needs Write |
| Muting | The person's own switch; nothing travels | Tried; no rule needed |
| Unread count | The person's own; lines past the last they read | Tried |
| A looker's marks | None travel: looking stays silent, and others never learn what a looker has read | Tried; Q's ruling, question 13 |
| Older lines for a newcomer | The latest line of each writer arrives; more come when asked for, so many for each writer, by walking back from line to line | Tried; proved only that nothing sealed before the newcomer's first key is reopened and that an older line never counts as unread |
| One mark on a line | "sent", then "got" when all others who may write have it, then "read" when all of them read it; lookers are not counted | Proved rule, tried |
| Starting a room from the panel | A name gives a room and one invitation, good for one person | Proved rules, tried |
| Pictures, voice notes, search, calls, a face picture, notices on the PC | | Neither designed here nor tried |

**Tried on one PC, made-up people, in the built-in browser.** Three people wrote 300 lines at the same moment while a fourth looked: 300 lines in every window, the same order in all four, none lost, about 190 lines a second. One more line reached all in about 12 ms and cost about 900 bytes. Delivered: two of two who may write. Read: none before, one after one person read. The looker writing: not allowed, with the sentence above; going round its Q: refused by three of three. Writing a line or a mark in another's name: refused by three of three. Typing: shown to three of three, gone with the line; a looker's typing shown to nobody. After a member left, the key changed and the one who left opened nothing that followed. The relay held none of a talk's words (0 of 27,015 pieces). The whole run with everything earlier: 54 seconds, no fault.

**Later the same day, on Q's order of work.** Starting a room by name: it stood in the starter's list at Own, a friend came in by the one invitation at Write and saw the first line, and the same invitation used again was turned away. Older lines: a newcomer had 3 of 332 lines; asking for 30 more of each writer brought 90 in about 0.3 s, the same lines in the same order as the others had, and the unread count did not move; five more asks brought all 332. One mark: "got" with two of two who may write, "read" after both read; the looker was not counted. Whole run: 80 seconds, no fault (the PC was short of memory; the run before took 54).

**Limits of these three.** A starter's yes is given ahead of time for the one invitation. Older lines are fetched one after another for each writer, about 3 ms a line here, since each line names only the one before it. Lines sealed before a key change stay closed to a newcomer who never had that key, and nothing earlier is reopened (Q's ruling, 30 December). In a room of many, "read by all" may never come; a count beside the mark is in the data.

**Proved since, the same day.** The talk's rules are now in the model, 21 more claims, and Lean proved all of them: the order of two lines (4 claims), who may write a line (4), that looking stays silent (1), the one mark on a line (4), what counts as unread (3), that nothing sealed earlier is reopened (1), that a line comes after all its writer saw (1), and three tables of every answer over small numbers. The trial's code for the order, the mark and the unread count is compared with those tables before each window starts. Who may write a line, the silence of a looker and the closed earlier lines are followed by the trial's code by hand; no table ties them to it. A copy in which two lines with the same number both come before each other fails the gate, as intended: 77 of 79 proved, 2 left open; Lean's kernel did not confirm the input the gate names, so the fault is caught, not proved false.

**For a drawing without a relay.** A file of the drawing (not in this repository) gives a person's list and a talk's lines from these rooms, and carries the same blind relay in the page's memory, so a drawing can load it without a server. Every piece is still signed, sealed and checked; only the line between two machines is missing. In the trial three made-up people each started a room and let one person in, one of them only to look: the list came out newest first with four unread, a line to the first arrived, and Q writing into the third was refused.

**What this is not.** Nothing crossed a network, there is one PC and no second person. A talk between two people is a room of two; whether a contact list exists, and how people find each other without the relay learning who talks to whom, is not designed. The whole talk is sorted again on each read, which the "ten times bigger" rule forbids for a long talk.

## Who is here: Q's orb

Presence is shown by the one body Hologram already has. In a room the orb takes one more form: a small round for each person and agent in it, and it is still unless somebody arrives, leaves or acts. Pressing a round shows what that person holds (Read, Write, Own, until when) and offers three things: show them something, pass something on, or end their pass. A person who speaks is the round that swells, once, without pulsing.

**What travels.** Presence is one more part: who, in which room, at which object. It is small, it isn't kept in the history, and it goes only to those in the room.

**Q in the room.** Q is one and the same in every window (Q.md). In a room it answers each person with that person's rights, and it never acts for one member with another member's rights. What Q learned from a person stays with that person unless they pass it on.

**Test.** A person who leaves is gone from every orb within one second; an agent is always drawn so it can't be taken for a person; Q asked by a Read member changes nothing, 1,000 of 1,000.

**State.** The orb's forms exist in the drawing (`orb.mjs`, `presence.mjs`); a form for people in a room is not drawn yet. The trial shows presence as a plain dot.

## The same workspace from another device

This is the room with yourself in it twice. Your phone or second PC knocks with your own Prism ID; your own devices need no yes from another person. It gets the list of names and what it lacks, and from then on only what changes. Hologram's own windows are drawn there from the pieces; Linux's screen comes as tiles. Closing it there closes nothing here.

**Test.** A workspace opened on a second device shows the same κ; a change on either appears on the other in under one second; a lost device's pass is withdrawn from any other device, and it gets nothing after that.

**State.** Tried only between two windows on one PC (STREAM.md). A phone, a second PC and a real network are untried.

## Security, from the first step

| Question | Answer |
|---|---|
| Who gets in | Only a holder of a signed pass that names them. Prism ID is the only way in, for people and agents |
| Who may change what | The pass says Read, Write or Own, for this room only. Every receiver checks it for every change; nobody relies on the sender or on the relay |
| Can a right grow | No. PS-01 to PS-09, proved |
| What is never shown | A damaged or wrong piece: it gets another name, so it is never the one a part asks for (proved in the Stream model; tried in both drawings) |
| What never gets a shared public name | Anything personal: a screen, typing, files, a person's film, a level's state with their name in it. It gets a keyed name and is sealed. Public things (Hologram's own pieces, a published app, a freely given film) keep one name everywhere |
| What can't be changed from outside | Start, sign-in, lock, questions that need a yes, power, undo. And the rights themselves: only a person's own press changes them |
| Leaving | The pass ends. The room gets a new key, so the one who left reads nothing that comes after. What they already opened can't be taken back, and the page says so before anything is shown |
| A member who is an agent | Has at most the rights of the human who let it in, is drawn as an agent, and asks for a yes exactly where a person's yes is needed |

**What a relay can learn, and can't.** A relay passes sealed pieces on. It can see that some address is in some room, when, and how much travels. It can hold things back or slow them. It can't read a piece, can't make one that is accepted, and can't change who may do what.

**Tried in the drawing.** The trial's relay gets only sealed bytes, each under a tag that is worked out from the piece's name with the room's key. After the whole stress trial it was asked whether four plain words that are in almost every piece occur anywhere in what it had been given: found in 0 of 20,263 sealed pieces and messages (6.9 MB). A window without the key sent bytes into a room: opened by none of four. A member sent other bytes under the tag of a known piece: refused by its name in three of three. What the relay does see there: the room's number, the sizes, the times, and which tag is asked for again.

**Tried: somebody leaves.** Four in a room, one leaves. The owner makes the next key and gives it to each who stays, sealed for that one alone. Of the 200 changes that followed, the one who left opened none (401 sealed pieces and messages reached its window, none opened). A change it then signed with its old pass was refused by all three who stayed.

**What needs end-to-end encryption.** Everything personal that leaves the PC: every room's pieces and changes, every screen tile, presence, and voice. Encrypted by the sender, opened only by the holders of the room's key. The key reaches a member sealed to their Prism ID, inside their pass.

**Not designed yet.**
- The key for one named person, which governance (G3) has to name first. The trial uses keys that live in one window's memory and are gone when it closes: a stand-in, not Prism ID.
- A change sent in the moment the key changes can still be read by the one who is leaving. The trial doesn't close that gap.
- "After its time" is judged by each window's own clock. Two clocks that disagree can judge one change differently at the very end of a pass.
- A room whose owner is away: nobody else can settle the state or let anybody in.
- A lost device, and a member who is offline for days.
- Hiding who is in which room from the relay.
- Voice and video. Wabi has calls; Hologram has no design for them. It needs sound and picture in real time, which are lossy and can't be checked piece by piece as a film can.
- Blocking and reporting a person, and consent before anything in a room is recorded or kept.
- The relay itself: who runs it, where, and what it costs.

## Tried, and only design

| | State |
|---|---|
| The stream between two windows | Tried in the drawing, one PC (STREAM.md) |
| The rules of a room: hand on, knock, change, leave, what comes back | Written in LexLean in `docs/prototypes/together/model`, a folder of its own; the canonical model is untouched. Lean proved 79 of 79 through the gate on 30 December, κ `blake3:426ec19bf008f95c8f2c98262dc3ce5522c98558f5cd10da6da046878175dc53` (the form before talks, 58 of 58, was κ `blake3:461ef90f5249dc1a678503b46dbc6984180b7342dcb3a3530625a8249be095ef`; the first form, 40 of 40, was κ `blake3:16ff4ef10095bf22e1e9e004cd816050476ad5db81443a686b38efa448c51f9c`). Nothing in the product reads them; the drawing reads six of their tables |
| Rooms with signed passes and sealed pieces, up to seven windows | Tried in the drawing, one PC, made-up data: the stress trial of 30 December, every check passed in the last run. The keys are stand-ins |
| The pass rule | Proved in LexLean in `blood/pass`. Not in the product |
| Tiles with step back | A test page on a side branch, sender and receiver in one tab. Figures from the owner's picture |
| Films and songs through one door, one sound at a time | In the drawing, one person (MEDIA.md) |
| Q's orb as one body | In the drawing, one person |
| Q's rule for every act; an app as a tree of blocks | In the same LexLean model, proved. Tried in the drawing: 1,008 judgements, apps of up to 1,032 blocks in four windows |
| Models asked through the room | Tried in the drawing with stand-in models only. No real model, no provider |
| Everything else on this page | Design. Prism ID in the way in, a relay beyond this PC, two PCs, a phone, play state in time, presence on the orb, tiles over a line, passing a Linux on, voice |

**What Lean proved, in plain words.** Each line is a claim about the rule as written in `prototypes/together/model/src/Together.lex.tex`, for every input.

- **Handing a pass on** (7 claims, 12 examples): a right never grows; a pass never lasts longer than the one it came from; every hand-over has fewer hands left, so every chain ends; never for another thing; only by its holder; only Read, Write or Own; and whatever stays within what was given is always given.
- **A knock** (6 claims, a table of 32 cases): an invitation works once; not after its time; only a signed knock; nobody gets in without a press or an invitation made open beforehand; without a press at most Read; never more than Own.
- **A change** (3 claims): looking never changes anything; nothing after the pass ends; nothing on what its writer had not seen.
- **Leaving** (2 claims): what is sealed under the next key is not for a holder of the one before; whoever stayed reads on.
- **What comes back on a pass** (8 claims, a table of 64 cases): it counts only if taken; never with a gap, never forged, never after its end, never from one who may only look, never with a step the task forbids; asked again only for a gap; and a sound return is always offered.

- **Q in a room** (14 claims, a table of 256 cases): Q never acts beyond the person's level, never beyond what it was allowed, does nothing when Off, nothing at an unknown level; what can't be undone needs a yes; Q asks only for what the person may do; what is allowed is done; Q never gives more than the person holds or than it was allowed; Q sees nothing outside the person's rooms, nothing when Off, and all the person may see; and Q's level is Reach's `pass`.
- **A block** (4 claims): never one of an unknown kind, never one too large, never one without the right; a sound block is shown.
- **A talk** (18 claims, three tables of 256, 64 and 64 cases): two lines are never both before each other, two different lines always have an order, the order carries on, and an answer comes after what it answers; a line is never taken from one who may only look, never in another's name, never too long; looking leaves no mark; a line is never marked read before all who may write have read it; one's own lines, older lines and read lines never count as unread; nothing sealed before a newcomer's first key is reopened.

**With a planted fault** (the line that refuses a wider right taken out, in a scratch copy): Lean said "a right never grows" fails, and where: a holder of nothing handing on Read was given. It proved two of the twelve examples false. The other 37 claims still held.

**What these proofs don't say.** They are about numbers and yes-or-no facts. That a signature can't be forged and a key can't be guessed are properties of the ciphers, taken as given. The rule that the longer line stays, the owner settling the state, and the sealing are in the drawing only, not in the model. And the model's "nothing on what its writer had not seen" is used in the drawing as "nothing that doesn't follow from the settled state".

**The stress trial, plainly.** Seven windows at most, all in the app's built-in browser on one PC, each with its own keys and its own line to a relay in a small server on the same PC. About 49 seconds for the first form; 70, 42 and 52 seconds once Q, apps and models were added (the third after the engine's rules went in, the fourth with every judgement through the desk's one count). Each later form ran every earlier check again without a fault, with the pane on screen; the earlier sections keep the first form's figures, the sections on Q and apps the second's, the section on models the third's. At the end of the third the relay was asked for six plain words, among them a question's words and a block's text: found in 0 of 25,192 sealed pieces and messages (8.3 MB). It was run several times while it was being written; the figures on this page are from the last run, on the finished files, and each line was run once. Nothing crossed a network. Nobody pressed anything by hand. Windows that share one browser are not two PCs: timings between real machines will be slower, and losses, delays and two different clocks were not there.

## The order to build it in

After Preview 3, and never holding it. Each step ships when its test passes. It fits PHASE-1.md: the pass rule belongs to Preview 5, the stream to Preview 6.

| Step | What | Test |
|---|---|---|
| 1 | The pass and the room as rules in the model: invitation, knock, pass, hand on, withdraw, take back | Lean proves them; each planted fault (wider, longer, unnamed, used twice, withdrawn) is caught. **State: written, `prototypes/together`. Lean proved 79 of 79. Three faults planted, each in its own scratch copy, and each makes the model fail: a wider right no longer refused, Q taking the larger level, two lines both before each other. Longer, unnamed, used twice and withdrawn are not planted yet** |
| 2 | Signed passes and sealed pieces with Prism ID, still between two windows on one PC | 1,000 forged passes and 1,000 pieces under a wrong key: none accepted, none shown. **State: tried in the drawing with stand-in keys; every kind of forgery refused, each tried once or a few times, not 1,000. Prism ID and the generated code are still to come** |
| 3 | Two PCs on one network, Hologram's own windows only | The figures of STREAM.md measured again over a real line; both end at the same κ |
| 4 | Pass on and back for apps made from the model | 1,000 round trips; every wrong return refused; a taken result undone exactly |
| 5 | People on Q's orb; Q with each member's own rights | The presence tests above. **State: Q's one rule is proved and tried in the drawing; the real Q is not wired in** |
| 5a | An app's blocks generated from its LexLean model; real models through ENGINE.md's one call | The app and model trials above, with a generated app and a real local model |
| 6 | Play state in time | The media tests above |
| 7 | Tiles for Linux's screen and web pages, packed, keyed, with step back | The megabits measured; the screen tests above |
| 8 | Another device of your own, then a relay beyond the home network | The device tests; what the relay saw, printed and compared with the table above |
| 9 | Passing a Linux on; voice | Their own trials first: both are untried |

Nothing crosses a line between two PCs before step 2 has passed.

## For Q to rule on

1. **Two people in one text.** Keep "the longer line stays, undo brings the other back" for the first version, or wait for a rule that joins both?
2. **Does a link without the app let a guest in at Read,** drawn from the stream in their browser, or is Prism ID needed even to look?
3. **Voices over a film.** Does a person's voice only lower the sound, as Q's voice does, or is a call a second sound that the one-sound rule forbids?
4. **Who may invite.** Only Own, or also Write within what they hold (the pass rule allows it if hands are left)?
5. **A default end for a pass.** The trial used ten minutes for a task. One for tasks, one for rooms?
6. **Where the first relay runs,** and whether a room on one home network needs one at all.
7. **Tiles or nothing for a shared Linux before packing is measured:** is 230 megabits on a home network acceptable for a first trial?
8. **A pass's end without a shared clock.** Each window judges "after its time" by its own clock. Should the end be the owner's signed word instead?
9. **A room without its owner.** May a second member with Own settle the state and let people in?
10. **What "Q as master" means.** Ruled by Q on 30 December: one Q for each person, bound by that person's level, one rule for all; no Q sees or does more than its person.
11. **May a looker read kept answers?** Ruled by Q on 30 December: yes. A member with Read may read an answer already kept in the room, asking needs Write, and a room's owner may switch kept answers off for Read. The cost is stated: a kept answer can show the question behind it, so Read on answers is Read on other members' questions. A member with no right gets nothing. ENGINE.md's model is to gain the second fact (may read, may ask).
12. **Who pays for a cloud answer** that a whole room then reads, and may a holder say no to answering for others?
13. **Should a looker's reading be seen?** Ruled by Q on 30 December: no. A person at Read leaves no delivered mark, no read mark and no typing sign; looking stays silent and no narrow right is added.
14. **The owner's decisions:** the key for one named person (G3); whether "Scene of names" is taken from its side branch; any second PC or phone for step 3.

## Where the files are

In this repository, under `docs/prototypes/together`: the LexLean model (`model/src/Together.lex.tex`), what Lean said about it and about the planted faults (`VERDICTS.md`), and the stress trial's results as they came out (seven files: the first form, the second with Q, apps and models, the third with the engine's rules, the fourth with one count for Read, Write and Own, the fifth with talks, the sixth with older lines and marks, the seventh with the stream).

**The trial's own files are not here.** They are hand-written JavaScript (a small server with a relay, the window, and the trial's driver), and rule G1 of GOVERNANCE.md refuses a new hand-written running-code file. They stay on the author's PC. So the trial can't be run again from this repository, and its figures stand on the recorded runs. The way to make it repeatable is the one G1 names: generate the window's code from the model.

**Hand-written, and meant to go.** In that drawing three rules read their answers from the model's tables (a knock, what comes back, Q's answer), and the hand-over rule is compared with the model's twelve examples before a window starts. The rest (who signed what, the longer line, the sealing, drawing a block) is not in the model yet.

## Sources

Wabi, read or looked at on 30 December 2026:
- https://wabi.ai/ , https://wabi.ai/download , https://wabi.ai/privacy (updated 14 December 2026), https://wabi.ai/terms (read, nothing accepted), and the group invitation page linked from the home page (looked at, not joined)
- https://apps.apple.com/us/app/wabi/id6747768928
- https://techcrunch.com/2025/11/05/replika-founder-raises-20m-pre-seed-for-wabi-the-youtube-of-apps
- https://runtimewire.com/article/wabi-2-agentic-messenger (first paragraphs only; the rest is behind a reading limit)
- The Wabi desktop app, its own window, on the owner's word. Nothing connected, sent, called or changed
- The study's notes and pictures are private and not published

Hologram:
- The working design pages STREAM, VISION, PHASE-1, Q, MEDIA, PROCESS and ENGINE; Q-BUILDS and BROWSER in part
- The Stream model (`Stream.lex.tex`) and the pass rule's proofs (`blood/pass`, PS-01 to PS-09), both in working folders not in this repository yet; `docs/prototypes/together/model/src/Together.lex.tex`, here
- The stress trial's results: `docs/prototypes/together/stress-result-2026-12-30.json`, `stress-result-2-with-q-apps-models-2026-12-30.json`, `stress-result-3-engine-rules-2026-12-30.json`, `stress-result-4-one-count-2026-12-30.json`, `stress-result-5-talks-2026-12-30.json`, `stress-result-6-older-lines-marks-2026-12-30.json` and `stress-result-7-stream-2026-12-30.json`
- The playground proposal of 27 December (a working page, not in this repository): its ideas, none of its code
- The drawing the trial was made in: its stream, relay, codes and objects
- "Scene of names": `shell/test/pages/kappa-scene.html` and `kappa-scene.page.mjs`, branch `claude/kappa-scene`, commit 6aec2396; the files it loads were not read. Its figures: the owner's picture
