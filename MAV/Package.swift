// swift-tools-version: 6.0

import PackageDescription

let package = Package(
    name: "MAV",
    platforms: [
        .iOS(.v18),
    ],
    products: [
        // The app (xtool: exactly one app library, named in xtool.yml `product`).
        .library(name: "MAV", targets: ["MAV"]),
        // Lock-screen Live Activity (guest at the gate, technician on the way).
        .library(name: "MAVWidget", targets: ["MAVWidget"]),
    ],
    targets: [
        // Code shared by the app and the widget extension.
        .target(name: "MAVShared"),
        .target(
            name: "MAV",
            dependencies: ["MAVShared"],
            resources: [.copy("Resources")],
            // Emit an ad-hoc signature so xtool's signer replaces it instead of having to
            // insert a new LC_CODE_SIGNATURE (it misreads zero-fill __bss as "no header space").
            linkerSettings: [.unsafeFlags(["-Xlinker", "-adhoc_codesign"])]
        ),
        .target(
            name: "MAVWidget",
            dependencies: ["MAVShared"],
            // xtool links extensions with `-e _NSExtensionMain -dead_strip`; nothing references
            // our @main WidgetBundle, so it gets stripped and no Live Activity is drawn.
            // `-u _main` keeps it alive; _NSExtensionMain then calls it (xtool issue #313 / PR #393).
            linkerSettings: [.unsafeFlags(["-Xlinker", "-adhoc_codesign", "-Xlinker", "-u", "-Xlinker", "_main"])]
        ),
    ],
    swiftLanguageModes: [.v5]
)
