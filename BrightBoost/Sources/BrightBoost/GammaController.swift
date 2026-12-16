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
    /// factor 是「線性亮度」倍率（例如 1.4 = 亮 40%）。
    /// gamma 表是在編碼（約 2.2 次方）空間運作，所以換算成 factor^(1/2.2) 等比例套用到三個顏色通道，
    /// 這樣顏色之間的比例不變，彩度不會被放大。
    /// protect = true 時：
    /// - 只有非常接近黑色的一小段漸進增亮，黑色維持黑
    /// - 接近全白時增量柔和收斂，避免過曝
    static func curve(_ t: Float, factor f: Float, protect: Bool) -> Float {
        let g = powf(max(f, 1), 1 / 2.2)
        guard protect else { return t * g }
        func smooth(_ a: Float, _ b: Float, _ x: Float) -> Float {
            let u = min(max((x - a) / (b - a), 0), 1)
            return u * u * (3 - 2 * u)
        }
        let shadow = smooth(0.0, 0.08, t)               // 只影響最暗的 8%
        let highlight = 1 - 0.4 * smooth(0.75, 1.0, t)  // 全白保留 60% 的增量
        return t * (1 + (g - 1) * shadow * highlight)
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
