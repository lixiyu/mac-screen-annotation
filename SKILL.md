---
name: mac-screen-annotation
description: Draw temporary arrows directly on Ego Lite web pages, or arrows, outlines, circles and text on a user's macOS desktop to point out a visible UI target without taking control of the mouse. Use when the user asks to highlight, mark, indicate, or explain a screen location. Not for editing an image file or clicking the indicated target.
---

# mac-screen-annotation

## Fast path: Ego Lite web pages

For visible web-page menus and buttons, use the already selected Ego Lite Page;
do not run the native screen-list/validate/show sequence. After identifying the
target in the current page, draw and verify the arrow in one browser round. Replace the example path with the absolute file path of this installed skill:

```js
const { pointAt } = await import("/absolute/path/to/mac-screen-annotation/scripts/ego-page-arrow.mjs");
console.log(await pointAt(page, { text: "Launch Model" }));
```

Use the observed exact visible text, or a unique CSS selector (`{selector: "..."}`).
A nonempty visible label takes priority over aria-label and title, and a text
match must keep its original label source. Textless controls may use auxiliary
labels; when an icon has visible glyph text instead, prefer a unique selector.
Default text lookup includes native button, submit and reset inputs. If a matching
set contains a visible native control with an uninspectable UA default or CSS-
transformed label, text lookup refuses to guess; use a unique selector instead.
When both are verifiable, combine selector and exact current text for controls
whose function may change: `{selector: "#edit", text: "Edit"}`. Uniqueness is rechecked
before painting and before reporting initial success; later tracking follows the
verified original node. Potentially visible same-name controls still count even
when their geometry or hit testing cannot support a safe mark. A boxless
display:contents ancestor alone cannot establish invisibility through opacity
or content-visibility. Narrow the selector instead of assuming the undrawable
item is hidden; a verified unique selector is especially useful on long lists.
For an icon or canvas target already confirmed from a screenshot, pass viewport
CSS coordinates (`{x: 420, y: 260}`). New calls clear the previous mark; a failed
or ambiguous request leaves no mark when it returns. Observe again, never guess. Text/selector arrows follow the original target edge and
are clickable only at their own gray ×. They disappear if the original match changes,
the browser cannot confirm painted visibility, or the target becomes unsafe,
when closed, or on page navigation. The visibility check is intentionally
conservative, requires at least 4 CSS px per visible dimension and 10% intersecting
area, and rejects arbitrary CSS clips. Rectangular overflow and paint containment (including explicit body containment)
are rechecked using fractional geometry on each follow frame. The close control avoids adjacent buttons,
labels and switch/checkbox/radio controls. It may refuse partially obscured,
translucent, or transformed targets. Native top-layer dialogs and unsupported or uncertain web targets should
use the native desktop fallback.
Coordinate-only arrows mark an observed static point after an initial rendered
visibility check; monitoring starts as soon as the point is resolved. DOM, scrolling,
viewport or animation changes, and pointer/keyboard/focus interactions with page
content during confirmation or afterward cancel or dismiss the mark rather than guess. Coordinate mode rejects embedded documents and
author shadow boundaries, including elements eligible to host closed roots
(e.g. div/span or custom elements). Ordinary top-level elements may still use
a unique selector. Raw points are not continuously paint-verified: pure-style or
script changes without an observable event (including hidden closed-shadow slots
and dynamic canvas drawing) may go undetected. Use semantic targeting for actionable
controls; raw points are only for directly observed, static content. For an internal
point or actively changing page, re-observe the actual target and use the native
desktop fallback; never reuse the old point.
Do not click the underlying target. Keep the relevant page visible for the user.

## Native desktop fallback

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
