import AppKit
import CoreGraphics
import Foundation

struct AnnotationError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

struct Item: Decodable {
    let type: String
    let screen: String?
    let x: Double?, y: Double?, width: Double?, height: Double?
    let x1: Double?, y1: Double?, x2: Double?, y2: Double?
    let text: String?, label: String?, color: String?
    let lineWidth: Double?, fontSize: Double?, durationSeconds: Double?
}
struct Configuration: Decodable {
    let screen: String?
    let durationSeconds: Double?
    let annotations: [Item]
}
func displayID(_ screen: NSScreen) -> CGDirectDisplayID {
    (screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)?.uint32Value ?? 0
}
func findScreen(_ selector: String) throws -> NSScreen {
    let target: CGDirectDisplayID
    if selector == "primary" { target = CGMainDisplayID() }
    else if let id = UInt32(selector) { target = id }
    else { throw AnnotationError(message: "Unknown screen selector: \(selector). Use primary or an ID from --list-screens.") }
    guard let result = NSScreen.screens.first(where: { displayID($0) == target }) else {
        throw AnnotationError(message: "Screen not available: \(selector). Run --list-screens again.")
    }
    return result
}
func positive(_ n: Double?, _ key: String, default fallback: Double? = nil, maximum: Double = 1_000_000) throws -> CGFloat {
    guard let value = n ?? fallback, value.isFinite, value > 0, value <= maximum else {
        throw AnnotationError(message: "\(key) must be a finite number between 0 (exclusive) and \(maximum).")
    }
    return CGFloat(value)
}
func coord(_ n: Double?, _ key: String, max: CGFloat) throws -> CGFloat {
    guard let value = n, value.isFinite, value >= 0, value <= max else {
        throw AnnotationError(message: "\(key) must be between 0 and \(max) logical points on the selected display.")
    }
    return CGFloat(value)
}
func color(_ raw: String?) throws -> NSColor {
    let value = (raw ?? "red").lowercased()
    let names: [String:NSColor] = ["red": .systemRed, "orange": .systemOrange, "yellow": .systemYellow,
                                   "green": .systemGreen, "blue": .systemBlue, "purple": .systemPurple,
                                   "pink": .systemPink, "cyan": .systemCyan, "white": .white, "black": .black]
    if let named = names[value] { return named }
    guard value.first == "#", value.count == 7 || value.count == 9,
          let hex = UInt64(value.dropFirst(), radix: 16) else { throw AnnotationError(message: "Invalid color: \(value). Use #RRGGBB, #RRGGBBAA, or a named color.") }
    let rgba = value.count == 7 ? (hex << 8) | 255 : hex
    return NSColor(srgbRed: CGFloat((rgba >> 24) & 255)/255, green: CGFloat((rgba >> 16) & 255)/255,
                   blue: CGFloat((rgba >> 8) & 255)/255, alpha: CGFloat(rgba & 255)/255)
}
// Coordinates here are display-local, top-left origin, exactly like the drawn arrow.
func arrowCloseOrigin(from: CGPoint, to: CGPoint, thickness: CGFloat,
                      screen: CGSize, size: CGFloat = 24, extra: CGFloat = 0) -> CGPoint {
    let dx=to.x-from.x, dy=to.y-from.y, length=hypot(dx,dy)
    let ux=dx/length, uy=dy/length
    // Project the button's half-width onto the arrow direction and leave a small gap.
    let gap=(size/2)*(abs(ux)+abs(uy))+thickness/2+5+extra
    func clamp(_ center: CGPoint) -> CGPoint {
        CGPoint(x:max(1,min(center.x-size/2,screen.width-size-1)),
                y:max(1,min(center.y-size/2,screen.height-size-1)))
    }
    let origin=clamp(CGPoint(x:from.x-ux*gap,y:from.y-uy*gap))
    func distanceToTail(_ p:CGPoint)->CGFloat {
        hypot(p.x+size/2-from.x,p.y+size/2-from.y)
    }
    // If the tail is right against the display boundary, there may be no room behind it.
    // In that case hug the nearest side instead of placing the button on the arrow.
    if distanceToTail(origin)<size/2+thickness/2+3 {
        let sides=[clamp(CGPoint(x:from.x-uy*gap,y:from.y+ux*gap)),
                   clamp(CGPoint(x:from.x+uy*gap,y:from.y-ux*gap))]
        return ([origin]+sides).max(by:{distanceToTail($0)<distanceToTail($1)}) ?? origin
    }
    return origin
}
enum Shape { case arrow(CGPoint, CGPoint), rect(CGRect), ellipse(CGRect), text(CGPoint) }
final class Mark {
    let id: Int, screen: NSScreen, shape: Shape, tint: NSColor, thickness: CGFloat, fontSize: CGFloat
    let label: String?, text: String?, duration: TimeInterval?
    var visible = true
    init(id: Int, item: Item, config: Configuration) throws {
        self.id = id
        screen = try findScreen(item.screen ?? config.screen ?? "primary")
        let w = screen.frame.width, h = screen.frame.height
        tint = try color(item.color ?? (item.type == "text" ? "white" : nil))
        thickness = try positive(item.lineWidth, "lineWidth", default: 6, maximum: 40)
        fontSize = try positive(item.fontSize, "fontSize", default: 24, maximum: 100)
        label = item.label
        text = item.text
        if let duration = item.durationSeconds { self.duration = TimeInterval(try positive(duration, "durationSeconds")) }
        else { duration = nil }
        for s in [label, text].compactMap({$0}) where s.count > 500 {
            throw AnnotationError(message: "Text and labels may be at most 500 characters each.")
        }
        switch item.type {
        case "arrow":
            let from = CGPoint(x:try coord(item.x1,"x1",max:w), y:try coord(item.y1,"y1",max:h))
            let to = CGPoint(x:try coord(item.x2,"x2",max:w), y:try coord(item.y2,"y2",max:h))
            guard hypot(to.x-from.x, to.y-from.y) >= 1 else { throw AnnotationError(message: "Arrow endpoints must differ.") }
            shape = .arrow(from,to)
        case "rect", "ellipse", "circle":
            let x=try coord(item.x,"x",max:w), y=try coord(item.y,"y",max:h)
            let width=try positive(item.width,"width",maximum:Double(w)), height=try positive(item.height,"height",maximum:Double(h))
            guard x+width <= w, y+height <= h else { throw AnnotationError(message: "Shape extends beyond the selected display.") }
            let r=CGRect(x:x,y:y,width:width,height:height)
            shape = item.type == "rect" ? .rect(r) : .ellipse(r)
        case "text":
            guard let text, !text.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty else { throw AnnotationError(message: "Text cannot be empty.") }
            shape = .text(CGPoint(x:try coord(item.x,"x",max:w),y:try coord(item.y,"y",max:h)))
        default: throw AnnotationError(message: "Unknown annotation type: \(item.type). Use arrow, rect, ellipse, circle, or text.")
        }
    }
    var anchor: CGPoint {
        switch shape {
        case let .arrow(from,to): return CGPoint(x:min(from.x,to.x),y:min(from.y,to.y))
        case let .rect(r), let .ellipse(r): return r.origin
        case let .text(p): return p
        }
    }
}

final class MarkView: NSView {
    let marks: [Mark]
    init(frame: CGRect, marks: [Mark]) { self.marks=marks; super.init(frame:frame) }
    required init?(coder: NSCoder) { return nil }
    override var isFlipped: Bool { true }
    func bubble(_ s:String, at p:CGPoint, fontSize:CGFloat, tint:NSColor) {
        let font = NSFont.boldSystemFont(ofSize:fontSize)
        let attr:[NSAttributedString.Key:Any] = [.font:font,.foregroundColor:tint]
        let limit=max(20,bounds.width-24)
        let measured=(s as NSString).boundingRect(with:NSSize(width:limit,height:bounds.height-24),
                                                   options:[.usesLineFragmentOrigin,.usesFontLeading],attributes:attr)
        let box=CGSize(width:min(limit,ceil(measured.width))+16,height:min(bounds.height-16,ceil(measured.height)+12))
        let x=max(2,min(p.x,bounds.width-box.width-2)),y=max(2,min(p.y,bounds.height-box.height-2))
        let rect=CGRect(origin:CGPoint(x:x,y:y),size:box)
        let rgb=tint.usingColorSpace(.deviceRGB)
        let luminosity=rgb.map{0.2126*$0.redComponent+0.7152*$0.greenComponent+0.0722*$0.blueComponent} ?? 1
        (luminosity < 0.35 ? NSColor.white : NSColor.black).withAlphaComponent(0.88).setFill()
        NSBezierPath(roundedRect:rect,xRadius:8,yRadius:8).fill()
        (s as NSString).draw(with:rect.insetBy(dx:8,dy:6),options:[.usesLineFragmentOrigin,.usesFontLeading],attributes:attr)
    }
    override func draw(_ dirtyRect:NSRect) {
        NSColor.clear.setFill(); dirtyRect.fill(using:.copy)
        for mark in marks where mark.visible {
            mark.tint.setStroke(); mark.tint.setFill()
            switch mark.shape {
            case let .arrow(a,b):
                let p=NSBezierPath(); p.lineWidth=mark.thickness; p.lineCapStyle = .round
                p.move(to:a); p.line(to:b); p.stroke()
                let angle=atan2(b.y-a.y,b.x-a.x)
                let len=min(max(13,mark.thickness*4),hypot(b.x-a.x,b.y-a.y)*0.65)
                let tip=NSBezierPath()
                tip.move(to:b)
                tip.line(to:CGPoint(x:b.x-len*cos(angle-0.52),y:b.y-len*sin(angle-0.52)))
                tip.line(to:CGPoint(x:b.x-len*cos(angle+0.52),y:b.y-len*sin(angle+0.52)))
                tip.close();tip.fill()
            case let .rect(r):
                let p=NSBezierPath(roundedRect:r,xRadius:8,yRadius:8);p.lineWidth=mark.thickness;p.stroke()
            case let .ellipse(r):
                let p=NSBezierPath(ovalIn:r);p.lineWidth=mark.thickness;p.stroke()
            case let .text(p):
                bubble(mark.text ?? "",at:p,fontSize:mark.fontSize,tint:mark.tint)
            }
            if let label=mark.label, !label.isEmpty {
                let a=mark.anchor
                bubble(label,at:CGPoint(x:a.x,y:a.y-mark.fontSize*1.6),fontSize:mark.fontSize,tint:.white)
            }
        }
    }
}
final class NonActivatingPanel:NSPanel {
    override var canBecomeKey:Bool { false }
    override var canBecomeMain:Bool { false }
}
final class CloseButton:NSButton {
    override func acceptsFirstMouse(for event:NSEvent?) -> Bool { true }
}
func makePanel(_ frame:CGRect,mouseThrough:Bool)->NSPanel {
    let p=NonActivatingPanel(contentRect:frame,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
    p.isOpaque=false;p.backgroundColor = .clear;p.hasShadow=false
    p.level = .floating;p.ignoresMouseEvents=mouseThrough
    p.hidesOnDeactivate=false;p.becomesKeyOnlyIfNeeded=true
    p.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary]
    p.isReleasedWhenClosed=false
    return p
}
final class Controller:NSObject {
    let marks:[Mark]
    var overlays:[CGDirectDisplayID:NSPanel]=[:]
    var views:[CGDirectDisplayID:MarkView]=[:]
    var controls:[Int:NSPanel]=[:]
    var timers:[Timer]=[]
    init(_ marks:[Mark]) {self.marks=marks}
    @objc func closeOne(_ sender:NSButton) { remove(sender.tag) }
    func remove(_ id:Int) {
        guard let m=marks.first(where:{$0.id==id}),m.visible else { return }
        m.visible=false;controls[id]?.orderOut(nil);controls[id]=nil
        views[displayID(m.screen)]?.needsDisplay=true
        if !marks.contains(where:{$0.visible && displayID($0.screen)==displayID(m.screen)}) { overlays[displayID(m.screen)]?.orderOut(nil) }
        if !marks.contains(where:{$0.visible}) { exit(0) }
    }
    func schedule(_ seconds:TimeInterval,_ action:@escaping @Sendable (Timer)->Void) {
        let timer=Timer(timeInterval:seconds,repeats:false,block:action)
        timers.append(timer);RunLoop.main.add(timer,forMode:.common)
    }
    func show() {
        for (id,group) in Dictionary(grouping:marks,by:{displayID($0.screen)}) {
            let frame=group[0].screen.frame
            let panel=makePanel(frame,mouseThrough:true)
            let view=MarkView(frame:CGRect(origin:.zero,size:frame.size),marks:group)
            panel.contentView=view;views[id]=view;overlays[id]=panel;panel.orderFrontRegardless()
            var used:[CGRect]=[]
            for mark in group {
                // Keep the close square fully on screen; move nearby collisions apart.
                let a=mark.anchor, w=frame.width, h=frame.height, size:CGFloat=24
                let x=max(1,min(a.x-12,w-size-1)),y=max(1,min(a.y-30,h-size-1))
                var local=CGRect(x:x,y:y,width:size,height:size)
                if case let .arrow(from,to)=mark.shape {
                    // Place × behind the arrow's actual tail, not its bounding box.
                    for extra:CGFloat in [0,28,56,84] {
                        let origin=arrowCloseOrigin(from:from,to:to,thickness:mark.thickness,
                                                    screen:frame.size,size:size,extra:extra)
                        local=CGRect(origin:origin,size:CGSize(width:size,height:size))
                        if !used.contains(where:{$0.intersects(local)}) {break}
                    }
                }
                if used.contains(where:{$0.intersects(local)}) {
                    outer: for row in 0...Int(h/28) {
                        for column in 0...Int(w/28) {
                            let candidate=CGRect(x:min(1+CGFloat(column)*28,w-size-1),y:min(1+CGFloat(row)*28,h-size-1),width:size,height:size)
                            if !used.contains(where:{$0.intersects(candidate)}) {local=candidate;break outer}
                        }
                    }
                }
                used.append(local)
                let close=makePanel(CGRect(x:frame.minX+local.minX,y:frame.maxY-local.maxY,width:size,height:size),mouseThrough:false)
                let button=CloseButton(title:"×",target:self,action:#selector(closeOne(_:)))
                button.frame=CGRect(x:0,y:0,width:size,height:size);button.tag=mark.id;button.isBordered=false
                button.attributedTitle=NSAttributedString(string:"×",attributes:[.font:NSFont.systemFont(ofSize:18,weight:.medium),.foregroundColor:NSColor.white])
                button.wantsLayer=true;button.layer?.backgroundColor=NSColor.black.withAlphaComponent(0.86).cgColor
                button.layer?.cornerRadius=12;button.toolTip="Close this annotation"
                close.contentView?.addSubview(button);controls[mark.id]=close;close.orderFrontRegardless()
                if let duration=mark.duration {schedule(duration){[weak self] _ in self?.remove(mark.id)}}
            }
        }
    }
}

func parseConfiguration(_ args:[String]) throws -> (Configuration,TimeInterval?) {
    var data:Data?, overall:TimeInterval?, i=0
    while i<args.count {
        let key=args[i];i+=1
        guard i<args.count else { throw AnnotationError(message: "Missing value after \(key).") }
        let value=args[i];i+=1
        switch key {
        case "--json":
            guard data==nil else { throw AnnotationError(message: "Use only one --json or --file.") };data=Data(value.utf8)
        case "--file":
            guard data==nil else { throw AnnotationError(message: "Use only one --json or --file.") };data=try Data(contentsOf:URL(fileURLWithPath:value))
        case "--duration":
            overall=TimeInterval(try positive(Double(value),"--duration"))
        default:throw AnnotationError(message: "Unknown option: \(key).")
        }
    }
    guard let data else { throw AnnotationError(message: "Supply --json or --file.") }
    let config=try JSONDecoder().decode(Configuration.self,from:data)
    guard !config.annotations.isEmpty, config.annotations.count<=100 else { throw AnnotationError(message: "Supply between 1 and 100 annotations.") }
    if let seconds=config.durationSeconds {
        let validated=TimeInterval(try positive(seconds,"durationSeconds"))
        if overall==nil {overall=validated}
    }
    return (config,overall)
}
func main() throws {
    let args=Array(CommandLine.arguments.dropFirst())
    guard let command=args.first else { throw AnnotationError(message: "Use --help with the launcher.") }
    let previous = NSWorkspace.shared.frontmostApplication
    let app = NSApplication.shared
    app.setActivationPolicy(.accessory)
    if command == "--list-screens" {
        guard args.count==1 else { throw AnnotationError(message: "--list-screens accepts no additional arguments.") }
        let screens:[[String:Any]]=NSScreen.screens.enumerated().map { i,screen in
            let frame=screen.frame
            return ["index":i,"id":String(displayID(screen)),"primary":displayID(screen)==CGMainDisplayID(),
                    "name":screen.localizedName,"widthPoints":frame.width,"heightPoints":frame.height,
                    "backingScaleFactor":screen.backingScaleFactor,
                    "appKitFrame":["x":frame.minX,"y":frame.minY,"width":frame.width,"height":frame.height]]
        }
        let data=try JSONSerialization.data(withJSONObject:screens,options:[.prettyPrinted,.sortedKeys])
        print(String(data:data,encoding:.utf8)!)
        return
    }
    guard command=="--show" || command=="--validate" else {throw AnnotationError(message: "Unknown command: \(command).")}
    let (config,duration)=try parseConfiguration(Array(args.dropFirst()))
    let marks=try config.annotations.enumerated().map { try Mark(id:$0.offset,item:$0.element,config:config) }
    if command=="--validate" { print("Valid: \(marks.count) annotations on \(Set(marks.map { displayID($0.screen) }).count) display(s)");return }
    // Register as an agent before creating panels; no activation request is made.
    // If AppKit/Launch Services activated our process during startup, restore
    // only the previously active app, and never override a user switch to a different app.
    app.finishLaunching()
    func restoreFocusIfNeeded() {
        guard NSWorkspace.shared.frontmostApplication?.processIdentifier == ProcessInfo.processInfo.processIdentifier else { return }
        app.deactivate()
        if NSWorkspace.shared.frontmostApplication?.processIdentifier == ProcessInfo.processInfo.processIdentifier,
           let previous, previous.processIdentifier != ProcessInfo.processInfo.processIdentifier {
            _ = previous.activate()
        }
    }
    restoreFocusIfNeeded()
    let controller=Controller(marks);controller.show()
    // Handshake from the running event loop, after the compositor can order windows.
    // Do not activate the overlay process merely to make it visible.
    DispatchQueue.main.asyncAfter(deadline:.now()+0.15) {
        restoreFocusIfNeeded()
        if let duration {controller.schedule(duration){_ in exit(0)}}
        print("READY annotations=\(marks.count) displays=\(controller.overlays.count) closeControls=\(controller.controls.count)")
        fflush(stdout)
    }
    withExtendedLifetime(controller) {app.run()}
}
do { try main() }
catch { fputs("mac-screen-annotation: \(error.localizedDescription)\n",stderr);exit(2) }
