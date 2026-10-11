import AppKit

// Draws the app icon (D50): a blue rounded square with a white "LP" monogram.
// Run by app/build.sh as: xcrun swift app/Icon/make-icon.swift <output .iconset dir>
// It lives outside app/Sources/ because build.sh compiles Sources/*.swift into the app itself.

/// Prints a message on stderr and exits with status 1.
func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data("make-icon: \(message)\n".utf8))
    exit(1)
}

guard CommandLine.arguments.count == 2 else {
    FileHandle.standardError.write(Data("usage: make-icon.swift <output .iconset dir>\n".utf8))
    exit(2)
}
let outputDir = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)

/// Every file an .iconset needs, with its pixel size.
let files: [(name: String, size: Int)] = [
    ("icon_16x16.png", 16), ("icon_16x16@2x.png", 32),
    ("icon_32x32.png", 32), ("icon_32x32@2x.png", 64),
    ("icon_128x128.png", 128), ("icon_128x128@2x.png", 256),
    ("icon_256x256.png", 256), ("icon_256x256@2x.png", 512),
    ("icon_512x512.png", 512), ("icon_512x512@2x.png", 1024),
]

/// The design is laid out at 1024 × 1024; `scale` shrinks every number for a smaller size.
func drawIcon(pixels: Int) -> Data {
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels,
        bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
        colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0
    ), let context = NSGraphicsContext(bitmapImageRep: rep) else {
        fail("could not create a \(pixels)px bitmap")
    }
    let scale = CGFloat(pixels) / 1024

    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = context

    // The body: 824 × 824, inset 100 on every side, corners rounded 185.
    let body = NSRect(x: 100 * scale, y: 100 * scale, width: 824 * scale, height: 824 * scale)
    let path = NSBezierPath(roundedRect: body, xRadius: 185 * scale, yRadius: 185 * scale)

    // 1. Shadow: cast by a solid fill, so the gradient below is drawn without one.
    let shadow = NSShadow()
    shadow.shadowColor = NSColor.black.withAlphaComponent(0.3)
    shadow.shadowOffset = NSSize(width: 0, height: -10 * scale)
    shadow.shadowBlurRadius = 20 * scale
    NSGraphicsContext.saveGraphicsState()
    shadow.set()
    NSColor(deviceRed: 31 / 255, green: 111 / 255, blue: 224 / 255, alpha: 1).setFill()
    path.fill()
    NSGraphicsContext.restoreGraphicsState()

    // 2. Fill: the accent #3794FF, lightened (#4AA3FF) at the top and darkened (#1F6FE0) at the bottom.
    let top = NSColor(deviceRed: 74 / 255, green: 163 / 255, blue: 255 / 255, alpha: 1)
    let bottom = NSColor(deviceRed: 31 / 255, green: 111 / 255, blue: 224 / 255, alpha: 1)
    NSGradient(starting: top, ending: bottom)?.draw(in: path, angle: -90)

    // 3. Monogram: centred horizontally on the body, and vertically by cap height rather than line height.
    let base = NSFont.systemFont(ofSize: 400 * scale, weight: .bold)
    let font = base.fontDescriptor.withDesign(.rounded).flatMap { NSFont(descriptor: $0, size: 400 * scale) } ?? base
    let text = NSAttributedString(string: "LP", attributes: [.font: font, .foregroundColor: NSColor.white])
    let baseline = body.midY - font.capHeight / 2
    // draw(at:) puts the bottom of the line box at the point; the descender (negative) sits below the baseline.
    text.draw(at: NSPoint(x: body.midX - text.size().width / 2, y: baseline + font.descender))

    NSGraphicsContext.restoreGraphicsState()

    guard let png = rep.representation(using: .png, properties: [:]) else {
        fail("could not encode a \(pixels)px PNG")
    }
    return png
}

do {
    try FileManager.default.createDirectory(at: outputDir, withIntermediateDirectories: true)
    for file in files {
        try drawIcon(pixels: file.size).write(to: outputDir.appendingPathComponent(file.name))
    }
} catch {
    fail(error.localizedDescription)
}
