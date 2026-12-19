# hosts/web/messenger

A messenger page carried from the holo-messenger client and its pinned engine, assembled by `assemble.mjs`.
Source here: `assemble.mjs`, this file, `model/` and `trial/`. The assembled page (`view/`) is an output and is not committed.

    node hosts/web/frame/build.mjs
    node hosts/web/messenger/assemble.mjs                          # from the parts carried here, no network
    node hosts/web/messenger/assemble.mjs <holo-messenger checkout>  # refresh the carried parts first

## Carried parts

| Part | From | Pin | Licence |
|---|---|---|---|
| `model/compute/engine/` | UOR-Foundation/uor-comms | version c83aa00f..., commit 2d28037 | MIT OR Apache-2.0 |
| `model/compute/engine/.../vendor/noble/` | @noble/post-quantum 0.7.1, curves 2.4.0, hashes 2.4.0 | as the engine carries them | MIT |
| `app.holo` (rules) | holo-messenger's published archive | blake3 7d6a0e96..., sha256 651f3d1b... | MIT OR Apache-2.0 |
| `worker-runtime/` | prism-code 0.11.14 from npm: the 33 files `browser.mjs` and `index.mjs` import when they load, unchanged | npm integrity sha512-m5lDKgOt... | MIT |
| `carried/client.html` | Hologram-Technologies/holo-messenger `client/index.html`, with nine comment lines edited | commit 7ccd3b2 | MIT OR Apache-2.0 |
| `carried/emoji/v17.0.3/` | the emoji graphics as holo-messenger packs them (62 files) | commit 7ccd3b2 | CC-BY 4.0 (graphics) |

- Everything the page is built from is in this folder: the first command needs no network and no second checkout.
- `carried/client.html` differs from its source in nine lines, all comments, no code: mentions that do not belong in this repository were taken out. The replacements are kept outside the repository; a refresh needs them (`CARRIED_EDITS`). The check counts the differing lines against the recorded nine.
- Emoji graphics: Twemoji 17.0.3 (jdecked/twemoji), copyright 2022 to present Jason Sofonia and Justine De Caires, and 2014 to 2021 Twitter, licensed under CC-BY 4.0 (https://creativecommons.org/licenses/by/4.0/). The graphics are unchanged, packed into shards by holo-messenger. The licence text is `licences/emoji-graphics-LICENSE-CC-BY-4.0`; the page shows the same credit under Help and about. This credit is the notice the licence asks for, nothing more.
- A build from the carried parts and a build from the checkout gave the same three page files (same SHA-256), once.
- The page runs under prism-code 0.11.14, the version the app in this repository pins. Its runtime files are copied unchanged from that npm release; the modules those files load only on demand (Node, registry and proving code) are not carried, and nothing in the page asks for them.
- `carried-files.json` records the source and the SHA-256 of every carried engine and runtime file. `node hosts/web/messenger/check-carried.mjs` fails if a carried file differs from its record or from `worker-runtime/packaging.json`, is missing or is extra; given `--engine` (a checkout) it compares each engine file with its source at the recorded commit, and given `--runtime-tarball` (the npm tarball as the registry serves it) it fails unless the tarball's SHA-512 is the npm integrity `carried.json` pins, then compares each runtime file byte for byte with `package/src/` inside it. The 33 runtime files are committed here, not fetched by the build; a planted changed byte and a wrong tarball were each caught.
- Run once against both sources: 44 of 46 engine files (the sealing library among them) are byte-equal to their source, and 33 of 34 runtime files to the npm package (the 34th is the receipt). The engine's manifest and room kernel archive are release files with no source file. One planted changed byte was caught.

## What the assembly changes

- Engine, rules archive and runtime are fetched once, checked against their pins, and served from this folder.
- The relay and the address server are the ones the device link already uses.
- The assistant chat and its remote host are off.
- The identity frame is the one built from `hosts/web/frame`.
- Signed in on this origin (`holo.account`): no welcome step, no name step, no notification step. The account's name is used only when the identities match (see Account binding).
- The limits are shown once as a note, not as a screen to press through.
- Opening a link starts the chat with no dialog. No prompt to name the other person. No prompt to pass messages on (stays off; a setting).
- In a direct chat the other person has not joined, text is held and sent when they join.
- The look is the window frame's tokens. Themes dark, light, immersive arrive by the frame's theme message or `?theme=`.

## The page's policy

The page carries a policy in the shape of the shell's as the first element of its head. It differs where the page needs it:
`blob:` and `data:` pictures it makes itself, style attributes in its markup, no frames, the relay as the one outside host,
and the policy names `messenger-parse prism-frame prism-panels`. `MESSENGER_TRIAL_CONNECT` adds one host for a two-origin trial
on one computer and is not for any published build.

Third run, under this policy with Trusted Types enforced: no console errors, a message crossed between two origins, and a
held first message survived a reload and arrived once after Join.

## Markup, and another person's text

Two changes replace the earlier pass-through policy. Neither is the full rewrite to built nodes.

- One parse, nodes moved. A string set as markup is parsed once into an inert document, cut to an allowlist, and the nodes themselves are moved into the page. Nothing is written back to a string and parsed a second time, so a string cannot change meaning between two parses. The setters for `innerHTML`, `outerHTML` and `insertAdjacentHTML` do this; the browser's own setters are no longer called with a string. The one policy left is `messenger-parse`, a pass-through that hands the string to the inert parser, which runs nothing.
- The allowlist: 47 element names; a fixed list of attributes plus `aria-*` and `data-*`; `href` to this origin, https or mailto; `src` and `poster` to this origin, blob or a base64 picture; an svg holds shapes only. Everything else is dropped and listed in `globalThis.__ttDropped`.
- Text slots. Where the carried page puts escaped text straight into a template (150 places), the text now goes into a table and a marker goes into the string. The parser sees only the marker. After the parse the marker is replaced by the text, set as a text node or an attribute value, never parsed. A link or picture address filled this way is checked again, and a filled style is dropped. The same text gets the same marker, so two draws of the same thing compare equal. A marker typed by a person is removed by the page's escaping before it can be read as one.
- Tried once in the browser. The page's own markup lost nothing and showed no marker (start, column, a direct chat, a group and its info, the access record, both rail tabs; icons intact). A room name, a person's name and a topic set to markup with a picture handler, a script and a `javascript:` link made no element, ran nothing, reached the filter not at all (nothing dropped), and showed as text. A message holding a forged marker showed as typed and was not replaced by another slot's text.
- The message body. The formatter (bold, italic, code, strike, hidden text, quote and list lines, links, mentions, room names) still decides the formatting on escaped text, but its finished string is then split at its own tags and every run of a person's text between them becomes a slot. The parser is given the formatter's tags and markers only. A raw less-than sign in that string is always the formatter's, because the person's were escaped before the formatter saw them. An address typed in a message reaches the link as a slot and is checked after it is filled.
- Tried once in the browser, one message sent through the engine: bold, strong, code, strike, a quote line and a list line were drawn; an https address and a labelled link kept their targets (the address with its ampersand intact); an http address showed with no target; an emoji was drawn as its picture; a picture tag with a handler and a script tag in the body showed as typed, made no element and ran nothing; no marker was visible.
- One door. One marked block at the top of `messenger.js` is the only code that turns a string into elements, and it hands every string to the sanitiser. The page's own code sets markup only with `pageMarkup` and `addPageMarkup`, which go through that block; the build rewrites the carried page's 66 markup assignments and 7 inserts to them. The browser's own setters (used by the identity frame, which runs in the page) go to the same block; a range's contextual fragment and the unsafe setters go there too; whole-document parsing and `document.write` are refused. `check-carried.mjs` fails if anything outside the block names one of those ways (tried by planting one: caught). The places that work on escaped text before it becomes markup (search snippets with their highlight, the chat list, the reply bar, names joined into sentences) now end in that one call.
- The browser keeps the door. The page runs under Trusted Types with one policy name allowed, `messenger-parse`, which the door makes first and keeps inside a closure with the sanitiser; its createHTML passes a string only while the sanitiser is parsing it and throws at any other time. Any string sent to a markup sink by other means is refused by the browser, including from code in another realm: tried in the browser (2026-12-10) with the native `innerHTML` setter, `insertAdjacentHTML`, a range's contextual fragment and `DOMParser` from a same-origin frame, on its elements and on the page's; each threw. A second policy, and the identity frame's own policy names, are refused. The setters patched above are now a second layer.
- The identity frame. Its policy refused, it hands plain strings to the setters, so its markup (a shadow root included) now passes through the sanitiser. Inside a shadow root the sanitiser's rule against ids that shadow the document is off, because there they cannot. Attributes added to the list for it: `autofocus`, `popover`, `popovertarget`, `popovertargetaction`, `method`, `action` (checked as a link), `pattern`, `autocapitalize`, `autocorrect`, `enterkeyhint`, `focusable`, `fill-opacity`; element `slot`. Tried: a new Prism ID made at the page origin; the frame drew 372 elements and every account view, and the sanitiser removed nothing through sign-in, Account and Devices.
- Tried once in the browser (2026-12-10), one message through the engine: a picture with a handler, an svg with a load handler, a script, escaped entities typed as text and a bold tag showed as typed, in the message, its search snippet (also with queries cut across escaped characters, which kept their highlight on the typed characters), the reply bar, the quoted copy in the reply, and a group name holding the same in the sentence that names the change, the chat list and the header. Nothing ran and no handler was made. Not tried: a thread, an edited message, the edit history, a mention of a real member, a notification.
- Tried also (2026-12-10): a group name, a message mentioning a member (drawn as the mention), a thread reply, an edited message and its edit history (the word comparison), and a new-message notice with the system notification recorded: hostile text showed as typed in each, nothing ran, no element or link was made. The system notification is given plain text. Not tried: a notification from another device, an edit made on another device.
- The cut is now made by a carried sanitiser, kept as its release file `dompurify/purify.min.js`. The build stops if the file's SHA-256 is not the one `assemble.mjs` pins, `check-carried.mjs` fails on the same, and the page stops if it did not load. The page's element and attribute lists above are its configuration; the page's address rule and style rule run as hooks that only remove more. It returns nodes, so the one-parse rule holds. It uses the page's own content-policy name.
- Tried once in the browser (2026-12-10): the page's own markup lost nothing; 16 hostile strings, six of them known parser-confusion tricks (math, svg and noscript nesting, a form inside math, a style holding a closing tag), made no handler, no script address and no foreign element, and ran nothing.
- Limits: the slots, the hooks and the wiring are my own code, not reviewed; views not opened in that run may lose parts; markers that reach a sink other than markup are filled as plain text by a net over `textContent`, `innerText`, `setAttribute`, the document title, files the page writes and the clipboard, and a notification's text is not covered.

## Tried (one computer, two origins, 2026-12-09)

- Page boots with no console errors. No request leaves the origin except to the relay.
- Second person opened the first person's link, started a chat, the first person joined, a message arrived.
- Second run, after the changes below: a message sent before the other person joined arrived once they joined.

## Not done

- The chat identity is made by the frame in the browser. It is not yet shown to be the account's Prism ID.
- Markup is still set from strings (about 75 places); the rewrite to built nodes is not done. What stands in for it is described under "The markup filter".
- Not opened inside the shell's tab, only on its own under its own policy.
- Still asked of the person: Join on an invitation. It stays: it is the consent to admit a sender.
- Held text is kept in this browser's storage, unsealed, until it is sent. A held reply, file or card is not kept across a reload.
- Invitation links are reusable and carry no expiry. No verify code step.
- The page's rules are mostly hand copies; few are asked of the proved archive.
- No timing or size measured. Two networks not tried. Relay-off not tried. Installed app not tried. Upstream tests not run.

## The relay, as read in the engine's transport

- No message goes through the relay. It carries hello, offer and answer for connection setup, as plain JSON.
- So the relay sees network addresses, session ids and timing. It does not see message text or who is in a chat by name; topics are hashes.
- Messages travel device to device, sealed. The page's first-run note says this.

## The left column and its model

- `model/` holds a small LexLean model, `Messenger.Column`, with only what this page decides: the section of a conversation (Invitations, Favourites, Groups, People), that every conversation is in exactly one section, and how a section's unread count adds.
- It says nothing about what a member or an agent may do. Those rules are the agent kernel's and the shared-space model's; nothing proved here is a guarantee about an agent.
- Checked by the LexLean engine as a draft, and its verification task returned "verified" for the six theorems (2026-12-09). The engine gave the state only, no per-theorem detail.
- The page orders its column by that rule and draws a heading per section, one-line rows, a mark for a group and a picture for a person. The page's copy of the rule is by hand until it asks a built archive.
- `model/` has no lock or Lean workspace files yet.

## People and agents

- Every control has a role and a name; the page was driven end to end through its accessibility tree in the trials above.
- No agent is a member of any conversation, and none is built here.

## Framed (built)

- `?framed` marks the page as inside the window frame. `?framed=rows` also hides the page's own rail and column, so the frame's column is the only one.
- When framed, the page tells its parent (same origin only) the conversations on each change: `{ hologramFrame: 1, type: "rooms", total, rooms: [{ id, name, section, unread, muted }] }`, at most 50, names cut to 80 characters, section 1 to 4.
- It opens a conversation when the parent sends `{ hologramFrame: 1, type: "open", id }`.
- `trial/host.html` is a stand-in for the frame, for a local look only. Tried once: the list arrived, pressing a row opened that conversation, no console errors. In the stand-in the conversation pane stayed narrow; not looked into.
- The frame's side (a Messenger heading with one row per conversation) is on another branch. The frame has no tab kind that loads this page yet, so the two have not been tried together.

## Account binding (checked, not made)

- The page compares the account record's Prism ID with the engine's identity. Only when they are equal does it take the account's name. When an account is present and they differ, it says so once and uses no account name.
- Nothing here makes them equal. That is the account's work.

## Access record (built)

- The room menu has "Access record": who is in the room with their standing, what is in the path, and every decision about who may be in the room, in the room's own order, each with the device that signed it.
- It is read from the room's signed events. It decides nothing; the room kernel decided, and refused events are not kept, so none are shown.
- Which events count as a decision is `model/src/Messenger/Record.lex.tex`; the page's function is a hand copy of it.
- Tried once in a two-person chat: two members, two decisions, no console errors.
- The model (seven theorems) was verified by the LexLean engine as a draft on 2026-12-09, after two runs that failed on form. The engine reports the state only.

### The runtime (prism-code 0.11.14), what is known

- The page's archives are opened and checked by 0.11.14. A label or "verified" shown by this page speaks for that reader.
- Tried here once with 0.11.14 in Node: the room kernel archive and the rules archive unchanged were accepted ("verified"); each with one bit flipped was refused by `loadArchive` (digest_mismatch). Both archives were built under 0.11.5 and were not rebuilt. In the browser, once: a new identity, a group, a message sent, the rules archive accepted. `parseArchive` on its own does not refuse an altered body; `loadArchive` is what refuses.
- In those words: an altered archive is refused by `loadArchive`, and is not refused by `parseArchive` and `resolveArchive`. So the page must never use those two. Traced: the engine and the page name neither; the page opens its two archives through `loadArchive` only (the room kernel directly, the rules archive since this change). `check-carried.mjs` fails if either name appears in the engine, the assembled page, the carried client or `assemble.mjs`. Inside the runtime itself other modules do call them (inspect, provenance, replay, verify, attestations); whether the page reaches any of those was not traced.
- Wrong label, tried once in the browser: the page now checks the rules archive's SHA-256 against its pin before opening it. With the room kernel archive (valid, but not the pinned one) put in its place, the page refused it ("not the one this page pins") and fell back to its built-in copies of the rules, as the carried client does for any failed load. With the right archive it reported "the verified holo", 205 answers asked, none differing from the built-in copies. Before this change the page opened whatever valid archive was at that path.
- The rules archive's pin is a SHA-256 of the file. It is not a BLAKE3 label and must not be compared with one.
- Wrong room kernel, tried once: with the rules archive (valid, not the room kernel) in its place, the engine did not start and no conversation was shown. The page showed its empty state; no message saying why was seen in that run.
- A rules archive that is refused or cannot be read stops the page. It shows "Messenger has stopped", the reason, and one button to try again; everything else on the page is made inert, including what the page adds afterwards. It no longer runs on its built-in copies of the rules in that case. Tried once each way in the browser: with a wrong archive the page stopped with "the rules holo is not the one this page pins" and nothing else was reachable; with the right one it ran as before (verified, 205 answers, none differing, both conversations listed).
- Not stopped by this: an engine that had already started keeps receiving in the background until the page is closed or reloaded. Nothing can be sent or opened from the stopped page.
- The built-in copies are still in the page and still answer before the archive has loaded, in the first moments of every start.
- Not tried: the same vectors run under 0.11.5 and 0.11.14 and compared; a second device.

### The three carried files with no source file

- `model/compute/engine/.../manifest.json`: written by the engine's release build. It names the version, the source commit and a BLAKE3 for each of the 45 other engine files. The check compares every one. What the version string itself is a hash of was not established here.
- `model/compute/engine/.../room-kernel.holo`: the proved room kernel, built upstream from the model text under `app/` at the recorded commit, inside a locked SDK container image that the engine's repository names by digest in its `prismpm.lock`. Its BLAKE3, 49314054eca4766616655455137a7c02b07a9febd16e96940ba555e246e83195, is the one the manifest names; checked. It was NOT rebuilt from the model text here: that needs the container image and was not tried. So this archive is trusted by its hash in the release manifest, not by a rebuild.
- `worker-runtime/packaging.json`: the receipt naming each runtime file, its path in the package and its SHA-256, with the version and the npm integrity.

- The licence texts of the carried parts are in `licences/`, copied unchanged from the repositories they came from.

### What the page draws differently from the carried client

All of it is in `assemble.mjs`: style appended to the page's own, and the changes listed in PATCHES. Each was tried once in a browser on one computer, with one test identity.

- Colours, corners and typeface are the shell's (`hosts/web/shell.css`): corners 6, 8, 10, 12 and 14; panels are cards on a darker ground. Only the dark theme was looked at.
- The first message of a run carries one line with its author and the time, for your own messages too. The open conversation's row is filled; rows are 34 high.
- The message box is one card: the text on top, its signs under it, send inside at the right.
- While the pointer is on a message a bar shows react, reply, reply in thread and more. The thread opens in the side panel the client already had. Never shown on touch.
- Ctrl+K opens the client's finder as one wide overlay with the keys that work in it. Chats with something unread are listed first; that ordering was not tried with an unread chat.
- An Activity row lists the conversations that wait on you (an invitation, unread messages, new replies in a thread), from counts the page already keeps. It was seen only when empty.
- The settings list is grouped under three headings: what the people in your chats see (your name and picture), your Prism ID on each of your devices (account, devices), and what is kept in this browser (privacy, chats, notifications, storage, keys). Each settings screen opens with one line saying where its settings are kept and who sees them; the lines say what the page's code does with each (this browser's storage; a chat's own pin and level also go to your other devices). Looked at once in the browser, before an identity was made.
- Each message keeps the address of the device that signed it, read from the engine's event. In a room's access record you can mark one of your own devices as your agent. Its messages then keep your name and carry the tag "your note: agent device", and are never joined to a run of your own. The tag is your note about your own device, not a fact anyone else can see or rely on. Tried by marking and unmarking the one device of the test identity.

- When framed, the page speaks only to its parent window, and only at frame origins fixed when it is built: a release build names hologram://localhost and http://hologram.localhost; `MESSENGER_DEV_FRAMES` (comma-separated) adds origins to a development build. It no longer uses its own origin for this. Tried once in a browser with a development build: a theme message from a sibling window at the right origin was refused, the same from the parent was taken; with a release build the parent at a development origin was refused. Chromium refuses hologram://localhost as a target for a post, so that post is skipped there; whether a webview that serves that scheme accepts it was not tried. The conversation-list post and the open message were not tried (no identity in that run).

- `view/` is whole: the engine, the rules archive, the runtime and the identity frame's published files are copied into it, and the page names them there, because at an origin of its own only `view/` is served. Each is checked when loaded as before. Tried once with only `view/` served at http://page.<κ>.localhost on a spare port: the page started with no console errors and fetched its engine and frame from its own origin.
- The identity frame in `view/frame/` is built for this page alone, from the shell's frame sources, with the host `./frame/`; the frame now reads its host against the page (`hosts/web/frame/source/frame/frame.mjs` and `panels.mjs`), so it finds its panels and Prism ID beside the page at any origin. The page pins the frame's SHA-256, the frame pins its panels' and the panels pin Prism ID's. Tried once with only `view/` served at http://page.<κ>.localhost on a spare port: a Prism ID was made, and every part came from the page's own origin. With one byte added to the served panels file the page stopped with "the panels module is not the one this frame names"; restored, it ran again.
- That frame change alters the bytes, and so the SHA-256, of the frame every holospace loads, even where its host stays absolute.

- The light theme: the page saves the theme the window frame chose (not the system one) for the identity frame, so the root is never marked light and dark at once; the browser's own controls follow the theme (`color-scheme`); the thread's opening message is marked in the shell's muted tone; text fields and the thread's reply box use the shell's control corner. Looked at once in each theme with a one-person test group: thread pane, reply box, chat list and message box.

- The page calls itself "Messenger" everywhere it names itself (tab title, welcome, lock screen, notices, the identity frame's name for it), as the window frame's entry does. The licence entry keeps the carried work's name. The page's check for a newer copy of itself looked for the old title, so it never matched; it now looks for this one.

- Inside the window frame (`?framed=rows`): the conversation takes the width the page's rail and list left; Activity sits in the conversation's header; Ctrl+K (Cmd+K) posts `{ hologramFrame: 1, type: "palette" }` to the parent for the frame's Search and opens nothing of the page's own; the frame's `tones` (eight `#rrggbb` values) are taken for the dark and immersive themes only, each checked as a colour, and dropped for light. Tried once in a browser with a test host at a trusted origin: the rooms list reached the host, a palette post arrived on Ctrl+K and the page's finder stayed closed, tones applied and malformed ones were dropped, light cleared them. With the host at an origin the page does not trust, every message was refused. In a frame at another origin the browser keeps the page's storage apart, so the page there has its own identity and chats.

Not done, and not to be read into the above:

- The agent mark is kept in this browser only and covers only your own devices. The engine carries no such mark, so other people see that device's messages under your name, and you cannot tell another person's agent from that person.
- Nothing here checks what an agent may read.
- Who sent a message is not checked. Every message reads as its person's own, including one an agent wrote from a device nobody marked; the room's access record says so.
- The rules the page follows for these (one author line per run, an agent's message never shown as sent personally) are hand copies. The page does not ask a built archive for them.
- No link to a single message, no mention or format signs in the message box, no record of mentions or reactions for Activity.

## Dependencies

- DOMPurify 3.5.1, (c) Cure53 and other contributors, MPL-2.0 OR Apache-2.0 (used under Apache-2.0); licence texts in `licences/`.

## Fewer steps

- The limits (device to device, both online, the relay sees the network address) are no longer a notice to dismiss on first open; the same words stand under the empty view.
- The empty view holds one button, New chat, which already offers a new group, an invite and opening an invite. The empty chat list no longer repeats those, and the empty view does not repeat "No chats yet."
- A message's menu is reached one way: More in the bar over it, or a long press. The second arrow inside the bubble is gone.
- A new group shows one line, that it was created; the line that its name changed as it was made is not shown.
- Enter in a thread sends, by the same rule as in the chat (Shift+Enter for a new line; on a touch screen the button sends).
- A dialog opens with the cursor in the field it asks for first, not on its Close button.
- Tried once in the browser (2026-12-10) from a fresh profile: Prism ID, name, empty view, New chat, New group typed and made with Enter, a message, its bar, a thread reply sent with Enter.

## Talking to the window frame when an origin reads "null"

- Decided at run time. Where both origins are real (Windows, Android, development), a post names the frame's exact origin and a message is taken only from the parent window at a listed origin. Inside the app's own scheme (`hologram:`), where an engine may report an origin as "null", a post goes to "*" but only to the parent window, and a message is taken from the parent window whatever its origin reads. Outside that scheme a "null" origin is always refused. What is sent is names, counts and fixed words.
- The frame's side (the iframe kept on the page's address, sandboxed with no top navigation, and the same window check) is the window frame's to build and test.
- `check-carried.mjs` runs the page's own prefix against stand-in windows: nine cases, both paths (tried by planting a weaker rule: caught). Not tried in an engine that reports "null"; whether the page keeps its own storage there is not known.

## Search

- The search dialog takes typed filters: `from:` (`me` or part of a name), `in:` (part of a chat's name), `during:` (`today` or a number of days such as `7d`), `before:`, `after:` and `on:` (`today`, `yesterday` or a date such as `2026-12-10`), words in quotes, and `-word` to leave a word out. All are worked out on this device; nothing is sent. A filter it does not understand is named, not guessed. With nothing typed it lists the filters; pressing one adds it.
- Beside the results, a preview shows the message found with the two messages before and after it in its chat. It follows the pointer and the keyboard focus, and starts on the newest result.
- Each message is kept or not by one decision over five facts the page reads off it: in the time window, sent by the person asked for, in the chat asked for, every word present, a left-out word present. The decision is the search rule in `search-rule/`: a model (`src/App.lex.tex`), its ledger (`model/ids.toml`) and scenarios (`features/app.feature`), built by prism-code 0.11.14 from its canonical template into `search-rule.holo`. Lean's kernel proved its eight theorems (a left-out word always drops a message; outside the window, another sender, another chat or a missing word drops it; every fact holding keeps it; an empty request and one over 32 bytes are refused), and the build replayed its 34 acceptance vectors.
- The page fetches `search-rule.holo` from its own folder, refuses it unless its BLAKE3 is the pinned `aa56282b...`, opens it with the carried runtime (which refuses it unless it verifies) and asks it once for each of the 32 cases; a request of n bytes asks case n - 1. Search reads that table. The page holds no second copy of the rule: until the table is read, search waits, and if the rule is refused, search says why and finds nothing.
- `check-carried.mjs` holds the carried holo to its pin, checks that it verifies, and compares its 32 answers with the model's definition of keep, transcribed into the check. It fails if `search-typed.js` decides without the table. A planted changed byte in the holo was caught.
- Measured once in the browser pane: fetching, checking and verifying the rule about 30 ms, its 32 answers 2 ms, done once soon after the page starts.
- Measured once in the browser pane, in memory, 50,000 messages over 20 chats: 2 to 8 ms for a search with few results; 17 ms for one word found in 43,750 messages (most of that is the sort). The page searches at most 5,000 events per chat, as before.
