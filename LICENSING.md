# Licensing

Hologram is open source under the [Apache License, version 2.0](LICENSE) (`Apache-2.0`). Copyright (c) 2026 The UOR Foundation and Hologram Technologies.

## What that means

- Anyone may use, study, change, share and sell Hologram, and run it for others.
- You may keep your changes closed. No commercial licence is needed.
- Keep the copyright and licence notices with what you share, and say which files you changed.
- The licence carries a patent licence from each contributor. It ends for anyone who sues over a patent in Hologram.

This is a summary. The licence text decides.

## What you make is yours

The licence covers Hologram, not the projects you make with it. As an additional permission, the starting files Hologram places in your project may be used under MIT or Apache-2.0, at your option.

## Earlier versions

Versions published under the GNU Affero General Public License, version 3 only (AGPL-3.0), stay available under it. Versions published before those stay available under MIT or Apache-2.0, at your option.

## Parts with their own licence

These keep the licence they came with, and Apache-2.0 does not replace it:

- `model/foundation/ui-kit` and `tools/engine-harness`: MIT or Apache-2.0
- The frame that every Prism app opens in, from [UOR-Foundation/template](https://github.com/UOR-Foundation/template): MIT or Apache-2.0, by its own authors. It is in `hosts/web/frame`, and in `bootstrap`, `frame`, `identity`, `site` and `lighthouserc.json` under `services/holohub`. An app you make with Hologram carries this frame
- `vendor` folders, `hosts/web/lean-kernel` and `hosts/web/messenger`: the licences named beside them
- `hosts/web/page/games`: Hologram's own code there stays under MIT or Apache-2.0, at your option, because it runs together with game engines under GPL-2.0, and code under Apache-2.0 alone cannot be joined with code under GPL-2.0 in one program. The seven GPL-2.0 engines are in `hosts/web/page/games/kappa`, and `NOTICES.txt` names them and their sources. They run in a worker of their own, and the rest of Hologram only exchanges messages with it
- `services/holohub/spaces`: example apps whose built files carry code by others, under MIT and the other licences stated in them
- Fonts in `hosts/web/media`, `services/holohub/web/fonts` and `services/holohub/site/fonts`: the SIL Open Font License, beside them
- Style sheets copied from the Hologram brand kit, such as `hosts/web/brand/hologram-warm.css`: MPL-2.0
- The nine photos behind the theme chooser: the [Unsplash License](https://unsplash.com/license), by Jeremy Thomas, Aldebaran S, Bryan Goff, NASA, ActionVance, Dns Dgn, Condor Wei, Sean Sinclair and Pawel Czerwinski. Each photo's page is named in `hosts/web/frame/source/frame/panels.mjs`
- Start screens by others are listed in `hosts/web/plymouth/themes.json` with their licences and fetched from their authors
- Operating systems and other software that Hologram opens, Linux (GPL-2.0) among them: their own publishers' licences. They run inside an emulated machine, as separate programs

LexLean, PrismPM and `prism-code` are separate projects of the UOR Foundation with their own licences.
