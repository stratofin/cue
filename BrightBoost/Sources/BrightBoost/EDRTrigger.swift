import AppKit
import Metal
import QuartzCore

/// 一個 1x1 的極小視窗，用 Metal 畫出超過 1.0 的 EDR 色值。
/// 只要畫面上有 EDR 內容，macOS 就會把 XDR 面板的背光拉高，取得 HDR headroom。
final class EDRTriggerWindow: NSWindow {
    private let metalLayer = CAMetalLayer()
    private let device: MTLDevice
    private let queue: MTLCommandQueue

    init?(screen: NSScreen) {
        guard let device = MTLCreateSystemDefaultDevice(),
              let queue = device.makeCommandQueue() else { return nil }
        self.device = device
        self.queue = queue
        let rect = NSRect(x: screen.frame.minX, y: screen.frame.minY, width: 1, height: 1)
        super.init(contentRect: rect, styleMask: .borderless, backing: .buffered, defer: false)
        isOpaque = false
        backgroundColor = .clear
        ignoresMouseEvents = true
        hasShadow = false
        isReleasedWhenClosed = false
        level = .screenSaver
        collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle, .fullScreenAuxiliary]

        let view = NSView(frame: NSRect(origin: .zero, size: rect.size))
        metalLayer.device = device
        metalLayer.pixelFormat = .rgba16Float
        metalLayer.wantsExtendedDynamicRangeContent = true
        metalLayer.colorspace = CGColorSpace(name: CGColorSpace.extendedLinearDisplayP3)
        metalLayer.framebufferOnly = true
        metalLayer.isOpaque = false
        view.layer = metalLayer
        view.wantsLayer = true
        contentView = view
    }

    func move(to screen: NSScreen) {
        setFrame(NSRect(x: screen.frame.minX, y: screen.frame.minY, width: 1, height: 1), display: false)
    }

    /// 用大於 1.0 的值清除畫面（不需要 shader）。
    func render(value: Double) {
        let scale = screen?.backingScaleFactor ?? 2
        metalLayer.contentsScale = scale
        metalLayer.drawableSize = CGSize(width: scale, height: scale)
        guard let drawable = metalLayer.nextDrawable(),
              let buffer = queue.makeCommandBuffer() else { return }
        let pass = MTLRenderPassDescriptor()
        pass.colorAttachments[0].texture = drawable.texture
        pass.colorAttachments[0].loadAction = .clear
        pass.colorAttachments[0].storeAction = .store
        pass.colorAttachments[0].clearColor = MTLClearColor(red: value, green: value, blue: value, alpha: 1)
        buffer.makeRenderCommandEncoder(descriptor: pass)?.endEncoding()
        buffer.present(drawable)
        buffer.commit()
    }
}
