import AppKit

// A programmatic AppKit app: no nib, no storyboard. AppDelegate does the rest.
MainActor.assumeIsolated {
    let app = NSApplication.shared
    let delegate = AppDelegate()
    app.delegate = delegate // weak: keep `delegate` alive for the whole run
    app.setActivationPolicy(.regular)
    withExtendedLifetime(delegate) {
        app.run()
    }
}
