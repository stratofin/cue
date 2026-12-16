// swift-tools-version:5.9
import PackageDescription

let package = Package(
    name: "BrightBoost",
    platforms: [.macOS(.v13)],
    targets: [
        .executableTarget(name: "BrightBoost", path: "Sources/BrightBoost")
    ]
)
