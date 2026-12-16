import AppKit
import Carbon
import ServiceManagement

final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate {
    private let defaults = UserDefaults.standard
    private var statusItem: NSStatusItem!
    private let gamma = GammaController()
    private var edrWindow: EDRTriggerWindow?
    private var hotKey: HotKey?
    private var timer: Timer?

    // 選單元件
    private let toggleItem = NSMenuItem(title: "啟用增亮", action: #selector(toggle), keyEquivalent: "")
    private let sliderLabel = NSTextField(labelWithString: "")
    private let slider = NSSlider(value: 1.4, minValue: 1.0, maxValue: 2.0, target: nil, action: nil)
    private let infoItem = NSMenuItem(title: "", action: nil, keyEquivalent: "")
    private let safetyMsgItem = NSMenuItem(title: "", action: nil, keyEquivalent: "")
    private let thermalItem = NSMenuItem(title: "過熱時自動關閉", action: #selector(toggleThermal), keyEquivalent: "")
    private let batteryItem = NSMenuItem(title: "電量低於 20% 且未接電源時自動關閉", action: #selector(toggleBattery), keyEquivalent: "")
    private let satLabel = NSTextField(labelWithString: "")
    private let satSlider = NSSlider(value: 0.8, minValue: 0, maxValue: 1, target: nil, action: nil)
    private let loginItem = NSMenuItem(title: "登入時自動啟動", action: #selector(toggleLogin), keyEquivalent: "")

    private var enabled: Bool {
        get { defaults.bool(forKey: "enabled") }
        set { defaults.set(newValue, forKey: "enabled") }
    }
    private var target: Double {
        get { defaults.object(forKey: "targetLinear") as? Double ?? 1.4 }
        set { defaults.set(newValue, forKey: "targetLinear") }
    }
    private var thermalGuard: Bool {
        get { defaults.object(forKey: "thermalGuard") as? Bool ?? true }
        set { defaults.set(newValue, forKey: "thermalGuard") }
    }
    private var batteryGuard: Bool {
        get { defaults.object(forKey: "batteryGuard") as? Bool ?? true }
        set { defaults.set(newValue, forKey: "batteryGuard") }
    }
    private var sat: Double {
        get { defaults.object(forKey: "satComp") as? Double ?? 0.8 }
        set { defaults.set(newValue, forKey: "satComp") }
    }
    /// 被安全機制暫停（使用者仍想開，條件恢復後自動回復）
    private var suspendedReason: String?

    // MARK: - Lifecycle

    func applicationDidFinishLaunching(_ note: Notification) {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        buildMenu()

        // ⌃⌥⌘B 切換
        hotKey = HotKey(keyCode: UInt32(kVK_ANSI_B),
                        modifiers: UInt32(controlKey | optionKey | cmdKey)) { [weak self] in self?.toggle() }

        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(screensChanged),
                       name: NSApplication.didChangeScreenParametersNotification, object: nil)
        NSWorkspace.shared.notificationCenter.addObserver(self, selector: #selector(screensChanged),
                       name: NSWorkspace.didWakeNotification, object: nil)
        nc.addObserver(self, selector: #selector(tick),
                       name: ProcessInfo.thermalStateDidChangeNotification, object: nil)

        timer = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in self?.tick() }
        update()
    }

    func applicationWillTerminate(_ note: Notification) {
        gamma.restore()
    }

    // MARK: - Core

    private var builtInScreen: NSScreen? {
        NSScreen.screens.first { s in
            guard let id = s.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? CGDirectDisplayID else { return false }
            return CGDisplayIsBuiltin(id) != 0
        }
    }

    private func displayID(_ s: NSScreen) -> CGDirectDisplayID? {
        s.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? CGDirectDisplayID
    }

    private var effectiveOn: Bool { enabled && suspendedReason == nil }

    /// 依目前狀態套用或還原。
    private func update() {
        guard let screen = builtInScreen, let id = displayID(screen) else {
            stopBoost()
            refreshUI(headroom: 1)
            return
        }
        if effectiveOn {
            if edrWindow == nil { edrWindow = EDRTriggerWindow(screen: screen) }
            edrWindow?.move(to: screen)
            edrWindow?.orderFrontRegardless()
            edrWindow?.render(value: Double(screen.maximumPotentialExtendedDynamicRangeColorComponentValue))
            // 實際倍率不超過系統目前給的 headroom，避免亮部被截掉
            let headroom = Double(screen.maximumExtendedDynamicRangeColorComponentValue)
            let factor = min(target, max(1.0, headroom))  // 都是線性倍率
            gamma.apply(factor: Float(factor), sat: Float(sat), to: id)
            refreshUI(headroom: headroom)
        } else {
            stopBoost()
            refreshUI(headroom: Double(screen.maximumExtendedDynamicRangeColorComponentValue))
        }
    }

    private func stopBoost() {
        if gamma.isApplied { gamma.restore() }
        edrWindow?.orderOut(nil)
    }

    @objc private func tick() {
        if enabled {
            var reason: String?
            if thermalGuard && Safety.thermalTooHot { reason = "Mac 過熱，已暫停增亮" }
            if batteryGuard, let b = Safety.battery(), !b.onAC, b.percent < 20 {
                reason = "電量 \(b.percent)%，已暫停增亮"
            }
            suspendedReason = reason
        } else {
            suspendedReason = nil
        }
        update()
    }

    @objc private func screensChanged() {
        gamma.invalidate()
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in self?.update() }
    }

    // MARK: - Menu

    private func buildMenu() {
        let menu = NSMenu()
        menu.delegate = self
        menu.autoenablesItems = false

        toggleItem.target = self
        toggleItem.keyEquivalent = "b"
        toggleItem.keyEquivalentModifierMask = [.control, .option, .command]
        menu.addItem(toggleItem)
        menu.addItem(.separator())

        // 滑桿
        let box = NSView(frame: NSRect(x: 0, y: 0, width: 260, height: 50))
        sliderLabel.frame = NSRect(x: 18, y: 28, width: 230, height: 18)
        sliderLabel.font = .menuFont(ofSize: 13)
        slider.frame = NSRect(x: 16, y: 4, width: 228, height: 22)
        slider.target = self
        slider.action = #selector(sliderMoved)
        slider.isContinuous = true
        slider.doubleValue = target
        box.addSubview(sliderLabel)
        box.addSubview(slider)
        let sliderItem = NSMenuItem()
        sliderItem.view = box
        menu.addItem(sliderItem)
        menu.addItem(.separator())

        let satBox = NSView(frame: NSRect(x: 0, y: 0, width: 260, height: 50))
        satLabel.frame = NSRect(x: 18, y: 28, width: 230, height: 18)
        satLabel.font = .menuFont(ofSize: 13)
        satSlider.frame = NSRect(x: 16, y: 4, width: 228, height: 22)
        satSlider.target = self
        satSlider.action = #selector(satMoved)
        satSlider.isContinuous = true
        satSlider.doubleValue = sat
        satBox.addSubview(satLabel)
        satBox.addSubview(satSlider)
        let satItem = NSMenuItem()
        satItem.view = satBox
        menu.addItem(satItem)
        menu.addItem(.separator())

        infoItem.isEnabled = false
        menu.addItem(infoItem)
        safetyMsgItem.isEnabled = false
        menu.addItem(safetyMsgItem)
        menu.addItem(.separator())

        for item in [thermalItem, batteryItem, loginItem] {
            item.target = self
            menu.addItem(item)
        }
        menu.addItem(.separator())
        menu.addItem(NSMenuItem(title: "結束 BrightBoost", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))
        statusItem.menu = menu
    }

    func menuWillOpen(_ menu: NSMenu) { tick() }

    private func refreshUI(headroom: Double) {
        let on = effectiveOn
        if let button = statusItem.button {
            let name = on ? "sun.max.fill" : "sun.max"
            button.image = NSImage(systemSymbolName: name, accessibilityDescription: "BrightBoost")
            button.toolTip = on ? "BrightBoost：開啟" : "BrightBoost：關閉"
        }
        toggleItem.state = enabled ? .on : .off
        sliderLabel.stringValue = "亮度：\(Int((target * 100).rounded()))%（約 \(Int(target * 500)) nits）"
        var info = "EDR headroom \(String(format: "%.2f", headroom))× · 溫度\(Safety.thermalDescription)"
        if let b = Safety.battery() { info += " · 電量 \(b.percent)%\(b.onAC ? "（充電中）" : "")" }
        infoItem.title = info
        let potential = Double(builtInScreen?.maximumPotentialExtendedDynamicRangeColorComponentValue ?? 1)
        let unsupported = potential <= 1.01 ? "這台 Mac 的內建螢幕沒有 HDR/XDR 空間，無法增亮" : nil
        let msg = suspendedReason ?? unsupported
        safetyMsgItem.title = msg ?? ""
        safetyMsgItem.isHidden = msg == nil
        satLabel.stringValue = "彩度／對比補償：\(Int((sat * 100).rounded()))%"
        thermalItem.state = thermalGuard ? .on : .off
        batteryItem.state = batteryGuard ? .on : .off
        loginItem.state = SMAppService.mainApp.status == .enabled ? .on : .off
    }

    // MARK: - Actions

    @objc private func toggle() {
        enabled.toggle()
        tick()
    }

    @objc private func sliderMoved() {
        target = (slider.doubleValue * 50).rounded() / 50  // 2% 一格
        if !enabled { enabled = true }
        tick()
    }

    @objc private func satMoved() {
        sat = (satSlider.doubleValue * 20).rounded() / 20  // 5% 一格
        tick()
    }
    @objc private func toggleThermal() { thermalGuard.toggle(); tick() }
    @objc private func toggleBattery() { batteryGuard.toggle(); tick() }

    @objc private func toggleLogin() {
        do {
            if SMAppService.mainApp.status == .enabled {
                try SMAppService.mainApp.unregister()
            } else {
                try SMAppService.mainApp.register()
            }
        } catch {
            let alert = NSAlert()
            alert.messageText = "無法設定登入時啟動"
            alert.informativeText = "請先把 BrightBoost.app 放到「應用程式」資料夾再試一次。\n\n\(error.localizedDescription)"
            alert.runModal()
        }
        tick()
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
