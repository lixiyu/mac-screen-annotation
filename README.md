# mac-screen-annotation

[简体中文](README.zh-CN.md)

**Give your AI coach a laser pointer.**

Point to the exact menu, button, or field instead of describing where to click.

> **New: 4.12× faster end-to-end tool operations for Ego Lite webpage arrows.** Median latency fell from 37.23 s to 9.03 s (75.75% less); P95 fell from 42.18 s to 13.08 s. Measured on the same Mac with 20 valid matched pairs, including actual executor request scheduling, round trips and verified result returns.

A small native macOS tool and agent skill for temporary, click-through screen annotations. Draw arrows, rectangles, circles and text over existing apps without capturing or modifying them. Each mark has its own close button; marks remain until dismissed unless a duration is specified.

## Quick start

Requires macOS and Xcode Command Line Tools (`xcode-select --install`). No third-party packages, network access, or screenshot permissions are required by the tool.

Run from the repository root:

```bash
./scripts/mac-screen-annotation --list-screens
./scripts/mac-screen-annotation --show --json '{"annotations":[{"type":"arrow","x1":100,"y1":120,"x2":250,"y2":80,"color":"red"},{"type":"rect","x":300,"y":200,"width":160,"height":90,"label":"Look here"}]}'
```

The command reports a PID and returns; the annotation remains independently running. Click the × next to a mark to remove only that mark, or use `--clear PID` to remove that instance. Set `--duration 300` (five minutes) or `600` (ten minutes) for automatic dismissal.

## Input and coordinates

Use `--json '...'` or `--file annotations.json`. Use `--validate` before `--show` to check a configuration without showing UI. `--help` lists the options.

```json
{
  "screen": "primary",
  "durationSeconds": 300,
  "annotations": [
    {"type":"arrow","x1":100,"y1":120,"x2":250,"y2":80,"color":"#FF453A"},
    {"type":"rect","x":300,"y":200,"width":160,"height":90,"label":"Look here"},
    {"type":"ellipse","x":550,"y":200,"width":120,"height":90,"color":"yellow"},
    {"type":"text","x":100,"y":300,"text":"Hello","fontSize":24}
  ]
}
```

Coordinates are **logical points measured from the top-left of the selected screen**, not AppKit global coordinates or necessarily screenshot pixels. On Retina, divide unscaled screenshot pixel coordinates by the reported `backingScaleFactor` (usually 2); use already-logical coordinates as-is. Choose the display's actual `id` from `--list-screens` rather than its index. Each annotation can override `screen`; connect or rearrange displays before listing them again.

Set optional `lineWidth`, `fontSize`, `color` (named color, hex RGB or RGBA), `label` and per-annotation `durationSeconds`. A circle is an ellipse with equal width and height. For arrows, × sits just behind the tail, in the reverse direction of the arrow; it stays inside the display and may shift to the side near an edge. Other marks use the top-left. If marks overlap, their close buttons may move to a free spot.

## Agent skill

Use this repository as a skill folder or copy it to your agent's supported skill directory. The entry point is [SKILL.md](SKILL.md), and all required code is in `scripts/`. The configured agent must be connected to the Mac to draw on that Mac.

No clicks on targets, no network, no telemetry. Close buttons alone receive mouse clicks. The overlay uses ordinary floating AppKit panels, so certain protected or higher-level system UI may appear above it; it is not intended to bypass the operating system.

## Ego Lite optimization initiative

Two parallel tracks make routine browser work faster without reducing verification:

### 1. Annotation drawing acceleration (arrow Beta)

The webpage arrow is the completed Beta. The next step is to extract shared web annotation logic for safe targeting, visibility checks and layout tracking, then reuse it for rectangles, ellipses and text. These three shapes still use the native tool today; their webpage acceleration has not been implemented or measured.

For an already open Ego Lite web page, import `scripts/ego-page-arrow.mjs` and call `pointAt(page, {text: "Menu name"})`. It also accepts a unique CSS selector or confirmed viewport CSS coordinates. The arrow is page-local, click-through except for its close button, and does not invoke the native compiler. The text/selector arrow follows page layout changes and removes itself when the original target no longer matches or is no longer visible or safely markable. A nonempty DOM-rendered text label takes priority over `aria-label` and `title`; a text match never silently switches to a different label source. DOM text is not pixel-perfect visual text: detectable generated wording (including possible prefix/DOM/suffix combinations), transparent text and visually clipped screen-reader fragments that may overlap the requested name are treated as unverifiable rather than reconstructed. This applies even with a selector plus text. Observe the actual control again, using a verified selector or an explicit state condition (e.g. `#act:not(.confirm)`) if its visible wording is uncertain.

**Target identity.** Default text search includes native button/submit/reset inputs as well as HTML buttons, but not ordinary text fields. A visible native control with an uninspectable default, CSS-transformed, fully transparent or zero-size value label makes text lookup fail closed; use a unique selector instead of guessing its rendered name. Candidate identity and marking safety are separate: a potentially visible same-name control still counts even when its clips or hit testing prevent drawing. Only clearly hidden candidates are excluded; a boxless display:contents ancestor does not prove its child hidden merely by opacity or content-visibility, and content-visibility on a non-atomic inline ancestor may not hide its child. Use a narrower selector to disambiguate. The initial selection is checked again before drawing and before reporting success, while later tracking follows the verified original element. A new command clears the existing mark; a failed command leaves no mark once it returns. For controls whose function can change, combine the unique selector and observed text when both are verifiable.

**Visibility and following.** The browser's conservative painted-visibility check also detects opaque mouse-transparent covers and requires at least 4 CSS px in each visible dimension and 10% intersecting area. Arbitrary CSS clip shapes and legacy clips are refused rather than approximated; rectangular paint containment and overflow clipping are checked during each follow frame with fractional geometry, including the body's own overflow when root overflow is not visible. This enforces the minimum size without mistaking viewport-propagated body overflow for a local clip. Uncertain targets fail closed. The close control also avoids labels and switch/checkbox/radio controls.

**Static coordinates and fallback.** A raw coordinate marks a static, observed point only. DOM, scroll, viewport, animation and page pointer/keyboard/focus interactions from the start of confirmation cancel or remove the mark rather than guessing a new point. Raw coordinates are limited to inspectable top-level DOM elements: embedded documents and author shadow boundaries are rejected, including elements that could be closed shadow hosts (such as div/span and custom elements). An ordinary div/span can still be marked with a unique selector. A raw coordinate is not continuously paint-verified: script-only or pure-style changes without observable events, including hidden closed-shadow slotted content and dynamic canvas drawing, may not be detected. Use text/selector for actionable controls; reserve raw points for static, directly observed content. Re-observe any internal or changing point and use the native screen fallback if needed. Use the native desktop fallback if the webpage result is uncertain or the browser does not support this visibility check. The desktop entry point is unchanged.

**End-to-end benchmark.** On a dedicated test page, after the same visible target was identified, the old native path used three actual executor requests (screen listing, validation and drawing); the new path used one. Timing started with the first request and ended when the verified result was received. The 20 valid matched pairs alternated the order of the two methods; one of 21 attempted pairs was reported separately and excluded from the matched latency statistics because the browser window moved between displays. All 20 valid pairs passed structural checks. The native checks confirmed configuration, READY, the annotation's own two windows and consistent browser geometry; screen-recording permission was unavailable, so native screen pixels were not verified. The webpage checks confirmed the SVG arrow's tip and shaft geometry and target visibility; one separate browser screenshot also confirmed rendered arrow pixels. These are not equivalent full-screen pixel proofs or voice-to-display measurements.

**Latency breakdown (8 additional matched pairs).** The full web-arrow request had P50/P95 9.312/10.636 s, while a paired empty command through the same executor had 8.892/11.158 s. On the Mac, the arrow CLI subprocess took P50 115.6 ms, including SDK startup and verification; the in-page operation took 22.4 ms. Per-sample subtraction of the local subprocess duration from the full request gives P50/P95 9.209/10.530 s of remaining time, encompassing tool orchestration, authorization, transport, response handling and other uninstrumented work. These measurements do not identify each platform component's latency; the empty-command latency also varies. With eight samples, the nearest-rank P95 is the maximum. Fewer executor round trips, rather than further micro-optimizing drawing code, are the main demonstrated improvement.

**Supplementary local diagnostics.** On the same Mac, the original native list/validate/show commands took 9.33 s in total; ten separate complete webpage commands took 74–95 ms (median 93.33 ms), roughly 100× faster in local command execution alone. This is not the end-to-end improvement above. The third safety iteration took a median of 39.86 ms for 15 page-evaluate calls. On a synthetic animated page with 10,000 extra nodes, the same test measured 66 fps before marking, 65 fps during marking and 65 fps after closing, with at most 25 hit tests per measured frame on a clear moving target. These are machine- and fixture-specific observations, not universal frame-rate guarantees. The tenth iteration's 15 page-evaluate calls had a median of 40.06 ms. This iteration addressed accuracy rather than extreme-page performance: densely crowded 10,000-node pages and long lists of offscreen same-name controls may take longer. Specify a verified unique selector on such pages. Run `./scripts/check-ego-arrow.sh` to reproduce the browser regression and animation pressure tests.


### 2. Mouse operation acceleration (reusable practice)

For a separately authorized ordinary web operation, observe the actual target first, then use the official Ego Lite Page SDK in **one browser round** to locate and click it, wait for the expected identity-specific result, and return the current snapshot. Avoid splitting the same action into separate coordinate lookup, move/click and result-readback requests.

[SKILL.md](SKILL.md#2-mouse-operation-acceleration-reusable-practice) contains an executable example, verification rules, the three-request workflow lesson, and why the experimental custom helper is not enabled by default. Annotation alone never authorizes a click. In five new matched groups (15/15 verified operations), the end-to-end tool-operation latency was:

| Workflow | P50 | P95 |
| --- | ---: | ---: |
| Old three-request workflow | 30.713 s | 35.846 s |
| Official single-round SDK workflow (recommended) | 9.094 s | 10.055 s |
| Experimental single-round helper (disabled) | 9.433 s | 9.644 s |

The official workflow reduced median latency by 70.39% versus the old workflow; the experimental helper did not beat the official median, so it remains disabled. All five matched groups used actual executor request/verified response timing; with five samples, nearest-rank P95 is the maximum. Three prior groups were collected separately and are not pooled into this result. These figures describe the tested operations, not universal browser latency.
