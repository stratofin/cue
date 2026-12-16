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
    func apply(factor: Float, to display: CGDirectDisplayID) {
        if originals[display] == nil {
            CGDisplayRestoreColorSyncSettings()
            guard let t = readTable(display) else { return }
            originals[display] = t
        }
        guard let t = originals[display] else { return }
        let r = t.r.map { $0 * factor }
        let g = t.g.map { $0 * factor }
        let b = t.b.map { $0 * factor }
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
