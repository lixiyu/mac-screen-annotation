# mac-screen-annotation

[简体中文](README.zh-CN.md)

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
