---
name: mac-screen-annotation
description: Draw temporary arrows, outlines, circles, and text directly on a user's macOS desktop to point out a visible UI target without taking control of the mouse. Use when the user asks to highlight, mark, indicate, or explain a screen location. Not for editing an image file or clicking the indicated target.
---

# mac-screen-annotation

Run `scripts/mac-screen-annotation --list-screens` from this skill's directory. Identify the intended display and obtain the target's bounds from the available screen screenshot or UI observation tool. If the target isn't visible or its display/bounds are uncertain, ask or observe again.

Convert coordinates into **display-local logical points, top-left origin**. Raw screenshot pixels on Retina usually need division by the display's listed `backingScaleFactor`; do not divide an already logical-coordinate UI observation. For cropped or scaled screenshots, first undo the crop and resize. Use display ID from the screen list, not an array index. AppKit's global frame is lower-left origin and may contain negative coordinates for secondary displays.

Validate a JSON configuration, then show it:

```bash
scripts/mac-screen-annotation --validate --json '{"screen":"primary","annotations":[{"type":"arrow","x1":100,"y1":120,"x2":250,"y2":80,"color":"red"},{"type":"rect","x":300,"y":200,"width":160,"height":90,"label":"Look here"}]}'
scripts/mac-screen-annotation --show --json '{"screen":"primary","annotations":[{"type":"arrow","x1":100,"y1":120,"x2":250,"y2":80,"color":"red"},{"type":"rect","x":300,"y":200,"width":160,"height":90,"label":"Look here"}]}'
```

The example coordinates are illustrative: replace them with verified target coordinates. Support `arrow`, `rect`, `ellipse` (or `circle`), and `text`. Options, format and colors: `scripts/mac-screen-annotation --help`.

The overlay is click-through apart from individual close buttons. Do not hide warnings, permission dialogs or sensitive indicators; put labels beside the target rather than over critical text. Use only for the requested annotation, not as permission to click the underlying UI. No network, capture, or data collection by this script.

The launcher returns `READY` and `PID` after windows are created. Re-observe the screen if possible, and report only what was verified. Default is manual close (each × removes just its annotation); set `--duration 300` or `600` if asked for a five- or ten-minute expiry. Retain the PID to clear just this instance via `--clear PID` if requested. Leave annotations visible after the task unless expiry or clearing was requested.
