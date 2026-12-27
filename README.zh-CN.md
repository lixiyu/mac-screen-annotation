# mac-screen-annotation

[English](README.md)

原生 macOS 屏幕标注小工具与 Agent Skill。可在已有窗口上绘制箭头、方框、圆圈、文字，不抢焦点；除每个标注的独立 × 外，鼠标穿透。默认手动关闭，也可定时消失。无需联网、第三方依赖或占用屏幕操作助手。

## 使用

需要 macOS 和 Xcode 命令行工具（`xcode-select --install`）。在项目目录运行：

```bash
./scripts/mac-screen-annotation --list-screens
./scripts/mac-screen-annotation --show --json '{"annotations":[{"type":"arrow","x1":100,"y1":120,"x2":250,"y2":80,"color":"red"},{"type":"rect","x":300,"y":200,"width":160,"height":90,"label":"看这里"}]}'
```

命令返回 PID 后标注仍保留。箭头的 × 位于箭尾后方（屏幕边缘空间不足时就近调整），其余标注的 × 仍在左上角。点击 × 仅删除对应标注；`--clear PID` 删除这个进程的全部标注。
`--duration 300` / `600` 对应5 / 10分钟自动消失。

## 坐标与参数

以目标屏幕左上角为原点、使用**逻辑点**而非像素。Retina 原尺寸截图像素应除以 `backingScaleFactor`，已经是逻辑点的不除；多屏使用 `--list-screens` 的显示器 ID。默认主屏，每个标注可指定不同 `screen`。

支持 `arrow`、`rect`、`ellipse`（圆形使用相同宽高）、`text`。可传 JSON 字符串或文件，设置颜色、文字、线宽、字号及持续时间。完整 JSON 示例见 [README.md](README.md)，`--help` 看参数，`--validate` 可以仅验证。

## Agent Skill

将本项目作为 Skill 目录加载，入口为 [SKILL.md](SKILL.md)。必须在需要标注的 Mac 上运行。实际坐标需依据屏幕观察，不能自动点击目标、遮挡权限提示或采集屏幕数据。工具使用普通原生浮层，受系统安全窗口层级限制。
