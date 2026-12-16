// 產生 BrightBoost 圖示：swift Resources/make_icon.swift out.png
import AppKit
let size: CGFloat = 1024
let img = NSImage(size: NSSize(width: size, height: size))
img.lockFocus()
let ctx = NSGraphicsContext.current!.cgContext
// macOS 圓角方形底板（留 100px 邊）
let inset: CGFloat = 100
let rect = CGRect(x: inset, y: inset, width: size - 2*inset, height: size - 2*inset)
let path = CGPath(roundedRect: rect, cornerWidth: 185, cornerHeight: 185, transform: nil)
ctx.saveGState()
ctx.setShadow(offset: CGSize(width: 0, height: -12), blur: 30, color: NSColor.black.withAlphaComponent(0.35).cgColor)
ctx.addPath(path); ctx.setFillColor(NSColor.black.cgColor); ctx.fillPath()
ctx.restoreGState()
ctx.addPath(path); ctx.clip()
let space = CGColorSpaceCreateDeviceRGB()
let bg = CGGradient(colorsSpace: space, colors: [
    NSColor(red: 0.05, green: 0.07, blue: 0.18, alpha: 1).cgColor,
    NSColor(red: 0.16, green: 0.12, blue: 0.38, alpha: 1).cgColor] as CFArray, locations: [0, 1])!
ctx.drawLinearGradient(bg, start: CGPoint(x: 0, y: inset), end: CGPoint(x: 0, y: size - inset), options: [])
let c = CGPoint(x: size/2, y: size/2)
// 光暈
let glow = CGGradient(colorsSpace: space, colors: [
    NSColor(red: 1, green: 0.85, blue: 0.4, alpha: 0.75).cgColor,
    NSColor(red: 1, green: 0.6, blue: 0.2, alpha: 0).cgColor] as CFArray, locations: [0, 1])!
ctx.drawRadialGradient(glow, startCenter: c, startRadius: 0, endCenter: c, endRadius: 390, options: [])
// 光芒
ctx.setStrokeColor(NSColor(red: 1, green: 0.9, blue: 0.55, alpha: 1).cgColor)
ctx.setLineWidth(42); ctx.setLineCap(.round)
for i in 0..<8 {
    let a = CGFloat(i) * .pi / 4
    ctx.move(to: CGPoint(x: c.x + cos(a)*215, y: c.y + sin(a)*215))
    let outer: CGFloat = i == 2 ? 320 : 300  // i == 2 是正上方，加長給箭頭
    ctx.addLine(to: CGPoint(x: c.x + cos(a)*outer, y: c.y + sin(a)*outer))
}
ctx.strokePath()
// 太陽本體
let sun = CGGradient(colorsSpace: space, colors: [
    NSColor(red: 1, green: 1, blue: 0.92, alpha: 1).cgColor,
    NSColor(red: 1, green: 0.78, blue: 0.25, alpha: 1).cgColor] as CFArray, locations: [0, 1])!
ctx.saveGState()
ctx.addEllipse(in: CGRect(x: c.x-160, y: c.y-160, width: 320, height: 320)); ctx.clip()
ctx.drawRadialGradient(sun, startCenter: CGPoint(x: c.x-40, y: c.y+40), startRadius: 0, endCenter: c, endRadius: 170, options: [.drawsAfterEndLocation])
ctx.restoreGState()
// 最上面那根光芒做成向上箭頭（增亮）
ctx.setStrokeColor(NSColor(red: 1, green: 0.9, blue: 0.55, alpha: 1).cgColor)
ctx.setLineWidth(42); ctx.setLineCap(.round); ctx.setLineJoin(.round)
ctx.move(to: CGPoint(x: c.x - 62, y: c.y + 258)); ctx.addLine(to: CGPoint(x: c.x, y: c.y + 320)); ctx.addLine(to: CGPoint(x: c.x + 62, y: c.y + 258))
ctx.strokePath()
img.unlockFocus()
let rep = NSBitmapImageRep(data: img.tiffRepresentation!)!
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
