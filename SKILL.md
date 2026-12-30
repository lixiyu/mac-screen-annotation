---
name: mac-screen-annotation
description: Draw temporary arrows directly on Ego Lite web pages, or arrows, outlines, circles and text on a user's macOS desktop to point out a visible UI target without taking control of the mouse. Use when the user asks to highlight, mark, indicate, or explain a screen location. Not for editing an image file or clicking the indicated target.
---

# mac-screen-annotation

## Ego Lite optimization initiative

There are two independent acceleration tracks: annotation drawing and actual
mouse operation. The webpage arrow is the completed Beta; reusable web
targeting, visibility and layout-following logic for rectangle, ellipse and
text annotations is planned, not yet implemented or benchmarked. Use the native
fallback for those shapes today.

### 1. Annotation drawing acceleration (arrow Beta)

For visible web-page menus and buttons, use the already selected Ego Lite Page;
do not run the native screen-list/validate/show sequence. After identifying the
target in the current page, draw and verify the arrow in one browser round. Replace the example path with the absolute file path of this installed skill:

```js
const { pointAt } = await import("/absolute/path/to/mac-screen-annotation/scripts/ego-page-arrow.mjs");
console.log(await pointAt(page, { text: "Launch Model" }));
```

Use the observed exact visible text, or a unique CSS selector (`{selector: "..."}`).
A nonempty DOM-rendered text label takes priority over aria-label and title, and
a text match must keep its original label source. DOM text is not pixel-perfect
visible text: detectable generated wording (including possible prefix/DOM/suffix
combinations), transparent text or clipped screen-reader fragments that may overlap the requested name are unverifiable.
Do not force an old text label even with a selector. Re-observe the actual
control and use an explicit selector/state condition (e.g. `#act:not(.confirm)`). Textless controls may use auxiliary
labels; when an icon has visible glyph text instead, prefer a unique selector.
Default text lookup includes native button, submit and reset inputs. If a matching
set contains a visible native control with an uninspectable UA default or CSS-
transformed label, or a value label with fully transparent color/fill or zero
font size, text lookup refuses to guess; use a unique selector instead.
When both are verifiable, combine selector and exact current text for controls
whose function may change: `{selector: "#edit", text: "Edit"}`. Uniqueness is rechecked
before painting and before reporting initial success; later tracking follows the
verified original node. Potentially visible same-name controls still count even
when their geometry or hit testing cannot support a safe mark. A boxless
display:contents ancestor alone cannot establish invisibility through opacity
or content-visibility; a non-atomic inline layer's content-visibility may also
leave descendants visible. Narrow the selector instead of assuming the undrawable
item is hidden; a verified unique selector is especially useful on long lists.
For an icon or canvas target already confirmed from a screenshot, pass viewport
CSS coordinates (`{x: 420, y: 260}`). New calls clear the previous mark; a failed
or ambiguous request leaves no mark when it returns. Observe again, never guess. Text/selector arrows follow the original target edge and
are clickable only at their own gray ×. They disappear if the original match changes,
the browser cannot confirm painted visibility, or the target becomes unsafe,
when closed, or on page navigation. The visibility check is intentionally
conservative, requires at least 4 CSS px per visible dimension and 10% intersecting
area, and rejects arbitrary CSS clips. Rectangular overflow and paint containment are rechecked using fractional
geometry on each follow frame, including body overflow when the root overflow
is not visible. The close control avoids adjacent buttons,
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

The measured end-to-end tool latency for arrows on a dedicated static page fell
from P50 37.23 s to 9.03 s (4.12× faster, 75.75% less) and P95 42.18 s to
13.08 s, comparing three actual native executor requests with one web request,
including tool scheduling, round trips and verified result returns. Of 21
attempted matched pairs, 20 passed structural checks; one was separately
reported as a mismatch because the browser window moved between displays.
Native verification was structural only (screen-recording permission was
unavailable); a separate browser screenshot verified web-arrow pixels. Do not
describe these checks as equivalent full-screen pixel verification. The
roughly 100× local command execution gain is a supplementary diagnostic, not
the end-to-end improvement. Eight additional matched pairs measured P50/P95
9.312/10.636 s for the full arrow request, and 8.892/11.158 s for an empty
command using the same executor. The local arrow CLI P50 was 115.6 ms and
the in-page part was 22.4 ms; paired full-minus-local remaining time was
P50/P95 9.209/10.530 s. This remaining time includes uninstrumented orchestration,
authorization, transport and result handling; do not attribute it to any one
platform stage. With eight samples, nearest-rank P95 is the maximum. See
[README.md](README.md) for the measurement scope.

### Live teaching: overlap narration with the tool request

Use this rhythm by default for live, spoken walkthroughs:

1. Decide the current target and confirm permission; dispatch the arrow tool
   immediately as the explanation starts. Do not finish an entire explanation
   or merely say "I'll mark it" and then wait before dispatching.
2. While the request is in flight, explain the actual item and its purpose.
   For example, when teaching Worker Details, explain GPU Mem Usage as the
   worker's current used GPU memory while the arrow request is already running.
   Do not say the arrow is visible or the action succeeded before confirmation.
3. If the arrow has not arrived by the end of the explanation, pause briefly
   for confirmation. Let the user see the confirmed arrow before moving to the
   next item; avoid replacing a still-awaited marker with the next one.
4. When observable, record decision/dispatch time, actual narration start and
   end, and annotation confirmation time separately. Observe any extra wait
   after the explanation for later review and reduce it where practical,
   without prescribing a fixed time or making it an acceptance criterion.
   If actual speech timestamps are unavailable, say so; do not fabricate
   them or substitute the tool duration for the observed waiting time.

If the user pauses, interrupts or stops the walkthrough, pause subsequent
actions. With explicit authorization for low-risk navigation, continue the
explanation while initiating the next verified click; indicating a target
is not itself permission to click. Never pre-send an action for a changing
or unverified target, and never blindly replay a click.

### 2. Mouse operation acceleration (reusable practice)

Annotation alone never authorizes a click. If the user separately requests an
actual webpage operation, use the official `ego-browser` Skill and native Page
SDK by default, not this annotation tool. For a normal reversible operation,
observe the current page and identify the unique, current target; then use one
browser round for **one click, verify its expected result, and return the current
viewport snapshot**. Do not delegate multiple consecutive actions or let local
code choose the next operation. The next decision remains with the agent.

The concrete improvement follows the fast arrow path above: use the existing
Page directly instead of making separate tool calls to locate screen coordinates,
move/click, and read back the result. Once the target has been observed (an unknown
target still needs observation), the native `page.click` resolves its current
semantic locator and performs the click. The SDK then waits for the expected
page state and returns a snapshot, all inside **one `ego-browser nodejs` command**.
Do not simulate a second mouse movement or hold a stale coordinate.

For example, after observing the intended row and its actual record ID, and
confirming that the expected result is not already present, the following
illustrative operation uses the SDK methods verified on the real Mac:

```bash
ego-browser nodejs <<'EOF'
const task = await useTaskSpace("existing task name");
const page = task.page("p1");
await page.click("button[data-record-id='A']", { label: "Open record A", timeout: 1000 });
await page.waitForFunction(
  (expected) => document.querySelector("#record-detail")?.innerText.trim() === expected,
  "Record A opened",
  { timeout: 1000 },
);
console.log(await page.snapshot());
EOF
```

Replace the example task, page, locator and result condition with freshly
observed values; prefer the current unique snapshot reference where applicable.
Use an identity-specific visible result (not a generic successful toast) and a
bounded wait. If there is ambiguity, unexpected identity or geometry change,
occlusion, takeover, or uncertainty, stop and re-observe. Do not replay an uncertain
click, force an obscured target, or use the annotation as permission for an
irreversible or high-impact action. Follow the existing confirmation rules and
preserve user control and reading context. The SDK click is not a guarantee of
atomic identity verification on dynamic pages; where a target could change
before the click, do not force the action.

Do not enable `ego-lite-single-action/` experimental helpers or page-input
interception as a default operation path. The first optimization compared with
an unnecessarily slow three-call baseline. On the real Mac, 100 matched synthetic
operations per method gave P95 295.36 ms (three calls), 228.58 ms (candidate
single-call helper), and 208.00 ms (official single round). All 300 ordinary
operations passed the event audit, but the helper was 9.89% slower than the fair
official baseline. The bespoke coordinate click also moved the mouse again after
identity validation: in a separate 240-case dynamic stress test on the Mac, the
original helper misclicked 64 times; native selector dispatch reduced this to 7,
not zero. A generic success toast could mask the wrong record. These are synthetic
stress results, not ordinary website error rates. The experimental helper therefore
remains disabled; the official one-round workflow is the practical default.
Five new matched groups (15/15 verified operations) measured actual
executor request-to-verified-response P50/P95: old three-request workflow
30.713/35.846 s; official single-round SDK 9.094/10.055 s; experimental
single-round helper 9.433/9.644 s. The official workflow reduced median
latency by 70.39% versus the old workflow. The helper did not beat the
official median and remains disabled. With five samples, nearest-rank P95
is the maximum; three prior groups are retained separately and not pooled
into this result.
Before proposing another performance optimization, read the official current
Skill first, compare with its recommended single-round workflow under matched
conditions, and independently audit actual events and result identity. The
primary performance acceptance metric is **end-to-end tool-operation latency**:
start when the target is determined and the agent sends the first tool request;
stop when the agent receives the verified completion/result. Include every tool
scheduling delay, round trip, and response return in the measured interval.
Report both P50 and P95 alongside accuracy and safety. Local Mac CLI timing is
only a supplementary diagnostic (100 matched samples had P50 209.56 ms for
three calls, 204.89 ms for the official single round, and 136.95 ms for the
experimental helper). Do not extrapolate a local 30% saving to user-perceived
speed or claim acceptance without measured tool-level end-to-end gains; human
speech/understanding and perception are separate unless explicitly measured.
The experimental measurements and rejected alternatives are retained in the
local experiment records; they are not part of this distributed skill.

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
