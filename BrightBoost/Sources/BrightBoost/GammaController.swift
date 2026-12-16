import CoreGraphics

/// 透過顯示器 gamma 表把 SDR 內容乘上倍率，搭配 EDR headroom 達到超過 500 nits。
final class GammaController {
    private struct Table { var r: [CGGammaValue]; var g: [CGGammaValue]; var b: [CGGammaValue] }
    private var originals: [CGDirectDisplayID: Table] = [:]
    private(set) var isApplied = false

    private func readTable(_ display: CGDirectDisplayID) -> Table? {
        let capacity = Int(CGDisplayGammaTableCapacity(display))
        guard capacity > 0 else { return nil }
        var r = [CGGammaValue](repeating: 0, count: capacity)
        var g = r, b = r
        var count: UInt32 = 0
        guard CGGetDisplayTransferByTable(display, UInt32(capacity), &r, &g, &b, &count) == .success,
              count > 0 else { return nil }
        let n = Int(count)
        return Table(r: Array(r[0..<n]), g: Array(g[0..<n]), b: Array(b[0..<n]))
    }

    /// 以系統原本（ColorSync）的表為基準乘上倍率。
    /// protect = true 時使用保護曲線：
    /// - 暗部（接近黑）幾乎不拉亮，避免黑色變灰
    /// - 中間調拿到完整倍率
    /// - 接近全白的高光收斂一些，避免過曝
    static func curve(_ t: Float, factor f: Float, protect: Bool) -> Float {
        guard protect else { return t * f }
        func smooth(_ a: Float, _ b: Float, _ x: Float) -> Float {
            let u = min(max((x - a) / (b - a), 0), 1)
            return u * u * (3 - 2 * u)
        }
        let shadow = smooth(0.02, 0.35, t)              // 0 = 黑色不動，1 = 完整增亮
        let highlight = 1 - 0.5 * smooth(0.6, 1.0, t)   // 全白只拿一半的增量
        var out = t * (1 + (f - 1) * shadow * highlight)
        // 背光拉高後黑位會浮起，把最暗的一段再壓深一點
        if t < 0.12 { out *= 0.88 + 0.12 * (t / 0.12) }
        return out
    }

    func apply(factor: Float, protect: Bool, to display: CGDirectDisplayID) {
        if originals[display] == nil {
            CGDisplayRestoreColorSyncSettings()
            guard let t = readTable(display) else { return }
            originals[display] = t
        }
        guard let t = originals[display] else { return }
        let r = t.r.map { Self.curve($0, factor: factor, protect: protect) }
        let g = t.g.map { Self.curve($0, factor: factor, protect: protect) }
        let b = t.b.map { Self.curve($0, factor: factor, protect: protect) }
        if CGSetDisplayTransferByTable(display, UInt32(r.count), r, g, b) == .success {
            isApplied = true
        }
    }

    func restore() {
        CGDisplayRestoreColorSyncSettings()
        isApplied = false
    }

    /// 顯示器重新設定（睡眠喚醒、接外螢幕）後，原始表可能改變，清掉快取。
    func invalidate() {
        originals.removeAll()
    }
}
