# Licensing

Hologram is open source under the [GNU Affero General Public License, version 3 only](LICENSE) (AGPL-3.0). Copyright (c) 2026 The UOR Foundation and Hologram Technologies.

## What that means

- Anyone may use, study, change, share and sell Hologram.
- If you share a changed version, or let people use one over a network, you must offer them its source under the same licence.
- To keep changes closed, ask [Hologram Technologies Inc.](https://icis.corp.delaware.gov/ecorp/entitysearch/NameSearch.aspx) (Delaware file number 10300281) for a commercial licence.

This is a summary. The licence text decides.

## What you make is yours

The licence covers Hologram, not the projects you make with it. As an additional permission, the starting files Hologram places in your project may be used under MIT or Apache-2.0, at your option.

## Earlier versions

Versions published before this change stay available under MIT or Apache-2.0, at your option.

## Parts with their own licence

These keep the licence they came with, and AGPL-3.0 does not replace it:

- `model/foundation/ui-kit` and `kernels-trial`: MIT or Apache-2.0
- The frame that every Prism app opens in, from [UOR-Foundation/template](https://github.com/UOR-Foundation/template): MIT or Apache-2.0. It is in `hosts/web/frame`, and in `bootstrap`, `frame`, `identity`, `site` and `lighthouserc.json` under `holohub`. An app you make with Hologram carries this frame
- `vendor` folders, `hosts/web/lean-kernel` and `hosts/web/messenger`: the licences named beside them
- `hosts/web/page/games`: Hologram's own code there stays under MIT or Apache-2.0, because it runs together with game engines under GPL-2.0, and code under GPL-2.0 alone cannot be joined with code under AGPL-3.0 in one program. The seven GPL-2.0 engines are in `hosts/web/page/games/kappa`, and `NOTICES.txt` names them and their sources. They run in a worker of their own, and the rest of Hologram only exchanges messages with it
- `services/holohub/spaces`: example apps whose built files carry code by others, under MIT and the other licences stated in them
- Fonts in `hosts/web/media`, `services/holohub/web/fonts` and `services/holohub/site/fonts`: the SIL Open Font License, beside them
- Style sheets copied from the Hologram brand kit, such as `hosts/web/brand/hologram-warm.css`: MPL-2.0
- `hosts/web/plymouth/circle_hud`: GPL-3.0. The other start screens are listed in `hosts/web/plymouth/themes.json` with their licences and fetched from their authors
- Operating systems and other software that Hologram opens, Linux (GPL-2.0) among them: their own publishers' licences. They run inside an emulated machine, as separate programs

LexLean, PrismPM and `prism-code` are separate projects of the UOR Foundation with their own licences.
