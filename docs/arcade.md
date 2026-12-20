# After Hours arcade

Enter `arcade` in the terminal or use `/arcade/`. The page is public but excluded from navigation and marked noindex. Select a cartridge to boot it, or press Play to start the previewed cartridge. Game audio is opt-in. A hash such as `/arcade/#tobu` preselects a game.

## Build

The site serves precompiled cores. The source archives alongside the bridge are git archives of [Gambatte](https://github.com/libretro/gambatte-libretro/tree/c0d68b5558324305da54bd5d1a31af66c4b0bf5a) and [QuickNES](https://github.com/libretro/QuickNES_Core/tree/26bb785c9deddb66a17717b21bb4e328f03ade32). Use GNU make and Emscripten 7.0.1 with Binaryen, then run `sh static-site/arcade/source/build.sh`. The script links each core separately and includes the bundled libretro-common for Gambatte. Keep the source, GPL notices and build script with every binary release. Bump the storage key when changing save formats.

The arcade document needs the last response rule in `cloudflare-transform-rules.json` (arcade_page_rule). Other pages do not need WebAssembly. If compilation is disallowed, the same core runs via the wasm2js compatibility build. No external JS, BIOS, ROM fetch proxy or user uploads are required.

## Cartridges

- [Falling NES v1.1](https://retretos.com/downloads/roms/falling-v1.1.zip) includes its MIT notice.
- [gbdev release snapshot](https://github.com/gbdev/database/tree/d345ef2a03a97ede6977c7130e7055e065afa87d/entries) contains tobutobugirl/tobu.gb, postbot/PostBot.gb and flooder/flooder.gb. The respective MIT notices are in roms. The art and music of Tobu Tobu Girl are CC BY 4.0, credited in the cabinet. All four thumbnails are in-emulator frame captures.
- Keep the shelf, license links and command preview count in sync.

## Verify

From tests/terminal with Playwright and Chrome available, run `npm test` and `PREVIEW_URL=http://127.0.0.1:8000 npm run test:browser` against the static site. Use `LIVE=1 PREVIEW_URL=https://joemattiello.dev node arcade.test.cjs` to require the actual deployed policy and WASM on both layouts.
