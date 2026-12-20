# After Hours arcade

Enter `arcade` in the terminal or use `/arcade/`. The page is public but excluded from navigation and marked noindex. Select a cartridge to boot it, or press Play to start the previewed cartridge. Game audio is opt-in. A hash such as `/arcade/#tobu` preselects a game.

## Build

The site serves precompiled cores. The source archives alongside the bridge are git archives of [Gambatte](https://github.com/libretro/gambatte-libretro/tree/c0d68b5558324305da54bd5d1a31af66c4b0bf5a) and [QuickNES](https://github.com/libretro/QuickNES_Core/tree/26bb785c9deddb66a17717b21bb4e328f03ade32). Use GNU make and Emscripten 7.0.1 with Binaryen, then run `sh static-site/arcade/source/build.sh`. The script links each core separately and includes the bundled libretro-common for Gambatte. Keep the source, GPL notices and build script with every binary release. Bump the storage key when changing save formats.

The arcade document needs the last response rule in `cloudflare-transform-rules.json` (arcade_page_rule). Other pages do not need WebAssembly. If compilation is disallowed, Game Boy and NES use their wasm2js compatibility builds. Virtual Jaguar requires WebAssembly. No external JS, BIOS, ROM fetch proxy or user uploads are required.

## Cartridges

- [Falling NES v1.1](https://retretos.com/downloads/roms/falling-v1.1.zip) includes its MIT notice.
- [gbdev release snapshot](https://github.com/gbdev/database/tree/d345ef2a03a97ede6977c7130e7055e065afa87d/entries) contains tobutobugirl/tobu.gb, postbot/PostBot.gb and flooder/flooder.gb. The respective MIT notices are in roms. The art and music of Tobu Tobu Girl are CC BY 4.0, credited in the cabinet. All thumbnails are in-emulator frame captures.
- Keep the shelf, license links and command preview count in sync.

## Virtual Jaguar

The firmware-free [Virtual Jaguar v3.10.0](https://github.com/libretro/virtualjaguar-libretro/tree/ffea7893a59dd9b9e6f9b85c51627810338b0778) snapshot in `source/j64.tar.gz` contains the build inputs, GPL v3 license and bundled dependencies. The Emulator Content Server BIOS-free preparation replaces boot ROMs with zero-filled stubs and disables BIOS boot. Makefile.common includes libretro-common for static linking. The shared bridge builds with `-DJAGUAR` for larger frames. Leave the sanitized archive in place when rebuilding. Jaguar snapshots use IndexedDB because one raw state takes 2.5 MiB.

- [240p Test Suite v1.3.1](https://github.com/JoeMatt/atari_jaguar_240p_test_suite/releases/tag/v1.3.1) at `#240p` uses the released J64 image, SHA-256 `f9359af0b89d166309a5cc9c52617e85b4a16a4d47c291a285160436e61fbc0b`. The source archive is from that tag. Browser scaling and timing make this a preview for exploring patterns.
- [42Bastian’s JaguarDemos](https://github.com/42Bastian/JaguarDemos) supplies `waves/waves.cof` at `#waves` and `jag_ball/jag_ball.j64` at `#ball`. Both run directly from unmodified binaries. See roms/JaguarDemos.txt.
- X, Z and C map to A, B and C. Enter maps to Option, Shift to Jaguar Pause and P pauses the emulator. The top-row digits 0–6 use the core’s default RetroPad shortcuts. The full numeric keypad is not emulated.

- [jag2048](https://github.com/toarnold/jag2048/tree/00a703c94fb06876bccf95f85fd4f25970278520) at `#2048` uses toarnold’s unmodified binary, MIT notice and a title capture from the browser core.

## Jaguar homebrew games

[Helge Sverre’s jagkit games](https://github.com/HelgeSverre/jaguar/tree/7d3e913b9d5c39aa2b76205dad4265a9f94a05b1/demos) are unmodified binaries from the upstream demos directory. The four games have objectives and scoring or progression. The MIT notice is in `roms/jagkit.txt`. The thumbnails are browser captures. Retain the notice with the games.

| Link | File | Objective |
| --- | --- | --- |
| #ghostgrid | ghostgrid.j64 | Complete ten stealth missions |
| #maw | maw.jag | Survive the tunnel gates |
| #wirewing | wirewing.jag | Fly through beacons before fuel runs out |
| #hero | hero.jag | Play five rhythm charts |

The external downloads stay with their publishers. The Reboot ZIPs contain Downfall.j64, SFDX.rom, DEGZ.rom, rocksoff.j64 and BEEBRIS.ROM respectively. Particle-Man is a pre-release ROM pinned to Tolbat’s tested revision. Only the local picker or drop target loads these files. Test a replacement download before updating a link.

## Local cartridges

Choose **Load your own cartridge** or drop one uncompressed file anywhere in the arcade. The browser reads the file in memory. Only the core is fetched. A manual save writes a snapshot locally, keyed by a SHA-256 digest of the file contents. Reopen the file to load the snapshot. Reset reuses the current file. Reloading the page clears the selection.

Supported inputs are iNES (.nes), Game Boy and Game Boy Color (.gb, .gbc), Jaguar cartridge images (.j64, .rom) up to 6 MiB and Jaguar executables (.jag, .cof). The overall limit is 8 MiB. Use trusted homebrew files. Header checks catch common mistakes, but do not guarantee that a game will run. Archives, discs and titles requiring a boot ROM are unsupported.

## Verify

From tests/terminal with Playwright and Chrome available, run `npm test` and `PREVIEW_URL=http://127.0.0.1:8000 npm run test:browser` against the static site. Use `LIVE=1 PREVIEW_URL=https://joemattiello.dev node arcade.test.cjs` to require the actual deployed policy and WASM on both layouts.
