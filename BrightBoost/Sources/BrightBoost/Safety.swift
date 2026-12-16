import Foundation
import IOKit.ps

struct BatteryStatus {
    var percent: Int
    var onAC: Bool
}

enum Safety {
    static func battery() -> BatteryStatus? {
        guard let info = IOPSCopyPowerSourcesInfo()?.takeRetainedValue(),
              let list = IOPSCopyPowerSourcesList(info)?.takeRetainedValue() as? [CFTypeRef] else { return nil }
        for ps in list {
            guard let desc = IOPSGetPowerSourceDescription(info, ps)?.takeUnretainedValue() as? [String: Any],
                  (desc[kIOPSTypeKey] as? String) == kIOPSInternalBatteryType else { continue }
            let cur = desc[kIOPSCurrentCapacityKey] as? Int ?? 0
            let max = desc[kIOPSMaxCapacityKey] as? Int ?? 100
            let state = desc[kIOPSPowerSourceStateKey] as? String
            return BatteryStatus(percent: max > 0 ? cur * 100 / max : cur,
                                 onAC: state == kIOPSACPowerValue)
        }
        return nil
    }

    static var thermalTooHot: Bool {
        let s = ProcessInfo.processInfo.thermalState
        return s == .serious || s == .critical
    }

    static var thermalDescription: String {
        switch ProcessInfo.processInfo.thermalState {
        case .nominal: return "正常"
        case .fair: return "微熱"
        case .serious: return "過熱"
        case .critical: return "嚴重過熱"
        @unknown default: return "未知"
        }
    }
}
