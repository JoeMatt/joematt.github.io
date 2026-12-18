{
  "title": "Atari Jaguar 240p Test Suite",
  "date": "2026-06-01T12:00:00-05:00",
  "link": "https://github.com/JoeMatt/atari_jaguar_240p_test_suite",
  "image": "",
  "description": "An actively maintained Atari Jaguar port of Artemio Urbina's 240p Test Suite — calibration patterns, lag tests, scroll tests, audio sweeps, and hardware probes in ~1 MiB of cartridge ROM. This fork is the current, most-developed Jaguar build of the suite.",
  "tags": [
    "Atari Jaguar",
    "68000",
    "GPU",
    "DSP",
    "Assembly",
    "C",
    "240p",
    "Test Suite",
    "Homebrew",
    "Docker",
    "GPL"
  ],
  "fact": "The actively-developed Atari Jaguar build of the 240p Test Suite — carrying the Jaguar port forward with the suite's later features.",
  "featured": true,
  "weight": 1
}

## Overview

A bare-metal port of [Artemio Urbina's 240p Test Suite](https://junkerhq.net/xrgb/index.php?title=240p_test_suite) to the Atari Jaguar. It runs the calibration patterns, lag tests, scroll tests, audio sweeps, and hardware probes the suite is known for, in roughly 1 MiB of cartridge ROM with no external dependencies.

This is a fork. Artemio Urbina wrote the original 240p Test Suite; William Thorup (BitJag) wrote the first Atari Jaguar port. I picked up the Jaguar port and have carried the active development since — this fork is the current, most-complete build for the platform. Licensing stays GPL v2-or-later, matching the upstream distribution.

If you're looking for the 240p Test Suite to run on Jaguar hardware or in an emulator, this is the build to point at.

## What's in it

The suite groups its tests into five menu categories.

- **Test Patterns** — PLUGE, color bars (EBU / SMPTE / referenced), monoscope, grids, gray ramps, sharpness, overscan, convergence, and related calibration displays.
- **Video Tests** — drop-shadow, sprite striping, lag detection (automatic and manual), scroll behavior (horizontal and vertical), checkerboard, and alternating 240p/480i mode tests.
- **Audio Tests** — sound test, audio-sync check, L/R balance with a 1 kHz tone, and an MDFourier frequency-sweep generator.
- **Hardware Tools** — controller test (standard and Pro), rotary-controller support, GPU/DSP/DRAM memory viewers, system info, Jaguar CD detection, video-mode switching, EEPROM test, sprite-stress test, and JagLink communication test.
- **Screen Savers** — color cycling, bouncing square, scrolling bars.

<!-- TODO(Joe): the per-pattern lists above are transcribed from the fork README via a summarizing fetch, not the verbatim source. Confirm the exact pattern/test names against the live README before publish (especially the Test Patterns and Hardware Tools enumerations). -->

## Fork status vs. upstream

This fork extends William Thorup's original Jaguar port with later features from the suite and closes several of its open issues. Per the README, resolved items include MDFourier support, resolution switching, IRE documentation, rotary-controller functionality, Jaguar CD probing, and assorted bug fixes.

<!-- TODO(Joe): drop in the receipts here, in your release-notes style — issue numbers closed, commit/line counts, before/after on specific patterns. The project record says "far more developed than upstream" but doesn't list the metrics. Without numbers this section is the weakest part of the page. -->
<!-- FRAMING (per outreach research 2026-06-01): do NOT call upstream "abandoned" — jagcorner.com self-describes as ongoing and invites contributions. Lead with the provable version/work gap (fork v1.3.1 / 2026-04-27 + shipped issue-fixes vs upstream v0.5.1, no tagged releases — VERIFY these numbers). And contact Thorup (contact@bitjag.com) BEFORE pushing "canonical" positioning publicly; redirecting community links without coordination reads as a hostile grab in a small scene. -->

## Building

Two build paths.

**Docker (recommended).** `make docker-build`, `make docker-rom`, and `make docker-j64` handle the toolchain in a container. The build manages Docker daemon startup and supports Colima on macOS.

**Native.** Requires the `m68k-atari-mint` cross-toolchain, the RMAC assembler, the RLN linker, and the Removers Library. Set `JAGPATH` and invoke the native build targets directly.

Output formats: `.cof` (RAM-executable), `.bin` (raw binary), `.rom` (padded for emulator compatibility), and `.j64` (byte-identical to `.rom`, alternate extension for front-end compatibility).

## Controls

Standard Jaguar controller throughout. D-Pad navigates menus and drives test-specific functions; **A** selects or toggles; **B** goes back; **Option** opens the options menu or exits a test; **Pause** pauses animations where supported; the numeric keypad does fine adjustments in some tests. Controller tests use **LEFT + Option** to exit, so the exit input doesn't collide with the button test itself.

## Links

- [GitHub — JoeMatt/atari_jaguar_240p_test_suite](https://github.com/JoeMatt/atari_jaguar_240p_test_suite)
- [Original 240p Test Suite (Artemio Urbina)](https://junkerhq.net/xrgb/index.php?title=240p_test_suite)
