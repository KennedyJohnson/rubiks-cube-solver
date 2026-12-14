# Third-party notices

This project is MIT licensed (see [LICENSE](LICENSE)). The work below is
third-party material with its own terms.

## min2phase — two-phase algorithm

The solver in `index.html` implements the two-phase algorithm; its move set,
coordinates, pruning tables and turn conventions are adapted from the
min2phase reference implementations by Chen Shuang (Shuang Chen, cs0x7f).
No source file from either project is vendored here — the code is this
project's own, written against their published conventions.

### Java min2phase — dual-licensed, MIT option used

<https://github.com/cs0x7f/min2phase>

> Copyright (c) 2023 Chen Shuang

The upstream README publishes both a GPLv3 section and an MIT section, so
the project is dual-licensed. **This project uses the MIT option** for the
algorithm and conventions it adapts (phase-2 move set, coordinate layout,
pruning-table idea, notation), and is therefore MIT licensed as a whole.
Reproduce the MIT notice above with any substantial copy of the adapted
solver code.

### min2phase.js — GPL-3.0, reference only

<https://github.com/cs0x7f/min2phase.js>

> Copyright (C) 2023 Shuang Chen

This JavaScript port is licensed under the **GNU General Public License v3.0
only** (its `LICENSE` file is the GPLv3 text and its README says "License
GPLv3"). It is credited as the second reference for the same phase-2 move
ordering. Its GPLv3 code is not copied into this repository; if you do copy
code from min2phase.js, that code stays under GPL-3.0 and the usual copyleft
terms apply. The GPLv3 text is at <https://www.gnu.org/licenses/gpl-3.0.txt>.

## Playwright — Apache-2.0, tests and table generation only

<https://github.com/microsoft/playwright>

> Copyright (c) Microsoft Corporation

The scripts under `tests/` and `tools/gen-tables.js` drive a headless
Chromium through Playwright to check the page and to generate the move
tables. Playwright is licensed under the Apache License, Version 2.0
(<https://www.apache.org/licenses/LICENSE-2.0>). It is a development and
testing dependency only — no Playwright code ships in the page or the
published site.
