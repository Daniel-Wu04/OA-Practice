import AppKit
import WebKit

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    private enum Phase {
        case launching // checking the port
        case starting // server launched, waiting for /api/health
        case ready // web app loaded
        case failed // an alert is up; the app quits after it
        case quitting
    }

    private static let portInUseText =
        "Another server is using the port (for example pnpm dev). Stop it, then open Local Practice again."

    private var phase = Phase.launching
    private var window: NSWindow?
    var webView: WKWebView?
    private var server: ServerProcess?
    private var pageLoaded = false

    /// The about:blank navigation started while quitting, and whether it has finished.
    var blankNavigation: WKNavigation?
    var blankNavigationDone = false

    // MARK: - Lifecycle

    func applicationWillFinishLaunching(_ notification: Notification) {
        NSApp.mainMenu = Menus.mainMenu(reloadTarget: self, reloadAction: #selector(reloadPage(_:)))
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        Task { await launch() }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool {
        true
    }

    /// Window close and ⌘Q both end here: flush the page's event queue, stop the server, then quit.
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if phase == .quitting { return .terminateLater } // already on the way out; one reply ends it
        phase = .quitting
        Task { await finishQuitting() }
        return .terminateLater
    }

    @objc func reloadPage(_ sender: Any?) {
        guard pageLoaded else { return }
        webView?.reload()
    }

    // MARK: - Start-up

    private func launch() async {
        guard let repo = Bundle.main.infoDictionary?["LPRepoPath"] as? String,
              !repo.isEmpty, repo != "__REPO_PATH__"
        else {
            fail("Local Practice could not start", "The app has no repository path. Run pnpm app:build again.")
            return
        }

        // Never start a second server: if anything answers on the port, say so and quit.
        if await Health.status() != nil {
            fail("Local Practice is already running on port \(LP.port)", Self.portInUseText)
            return
        }
        guard phase == .launching else { return } // quit while checking

        let server = ServerProcess(repoPath: repo)
        server.onExit = { [weak self] status, reason in
            self?.serverExited(status: status, reason: reason)
        }
        self.server = server
        do {
            try server.start()
        } catch {
            fail("Local Practice could not start", "The server could not be launched: \(error.localizedDescription)")
            return
        }
        phase = .starting
        showWindow()
        await waitUntilReady()
    }

    /// Polls /api/health every 250 ms for up to 30 s.
    private func waitUntilReady() async {
        let deadline = Date().addingTimeInterval(30)
        while phase == .starting {
            let status = await Health.status()
            guard phase == .starting else { return }
            if status == 200 {
                phase = .ready
                showWebApp()
                return
            }
            if Date() >= deadline {
                fail("Local Practice could not start", failureDetails(lead: "The server did not answer within 30 seconds."))
                return
            }
            try? await Task.sleep(nanoseconds: 250_000_000)
        }
    }

    private func serverExited(status: Int32, reason: Process.TerminationReason) {
        switch phase {
        case .launching, .starting:
            let portInUse = reason == .exit && status == 3
            let lead = portInUse ? "Port \(LP.port) is already in use. \(Self.portInUseText)" : nil
            fail("Local Practice could not start", failureDetails(lead: lead))
        case .ready:
            fail("The server stopped unexpectedly", failureDetails(lead: nil))
        case .failed, .quitting:
            break
        }
    }

    // MARK: - Window

    private func showWindow() {
        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1440, height: 900),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Local Practice"
        window.isReleasedWhenClosed = false // we hold it; AppKit must not release it on close
        window.contentMinSize = NSSize(width: 1000, height: 700)
        window.center()
        _ = window.setFrameAutosaveName("Main") // restores the last size and position, if saved
        window.contentView = makeStartingView()

        let configuration = WKWebViewConfiguration()
        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.isInspectable = true // Safari ▸ Develop can attach its Web Inspector
        webView.uiDelegate = self
        webView.navigationDelegate = self

        self.window = window
        self.webView = webView
        window.makeKeyAndOrderFront(nil)
        NSApp.activate()
    }

    private func showWebApp() {
        guard let window, let webView else { return }
        window.contentView = webView
        pageLoaded = true
        webView.load(URLRequest(url: LP.appURL))
    }

    private func makeStartingView() -> NSView {
        let spinner = NSProgressIndicator()
        spinner.style = .spinning
        spinner.controlSize = .regular
        spinner.startAnimation(nil)

        let label = NSTextField(labelWithString: "Starting Local Practice…")
        label.font = .systemFont(ofSize: 15)
        label.textColor = .secondaryLabelColor

        let stack = NSStackView(views: [spinner, label])
        stack.orientation = .vertical
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false

        let view = NSView()
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
        ])
        return view
    }

    // MARK: - Failure

    private func failureDetails(lead: String?) -> String {
        var parts: [String] = []
        if let lead { parts.append(lead) }
        let tail = server?.logTail(lines: 15) ?? ""
        parts.append(tail.isEmpty ? "The server log is empty." : tail)
        parts.append("Full log: \(LP.logDisplayPath)")
        return parts.joined(separator: "\n\n")
    }

    /// Shows one alert, then quits (the quit path stops the server if it is still running).
    private func fail(_ title: String, _ details: String) {
        guard phase != .failed, phase != .quitting else { return }
        phase = .failed
        NSApp.activate()
        let alert = NSAlert()
        alert.alertStyle = .critical
        alert.messageText = title
        alert.informativeText = details
        alert.addButton(withTitle: "OK")
        alert.runModal()
        NSApp.terminate(nil)
    }

    // MARK: - Quit

    private func finishQuitting() async {
        // 1. Navigate away so the page fires pagehide and sendBeacon flushes its event queue.
        if pageLoaded, server?.isRunning == true, let webView {
            blankNavigationDone = false
            blankNavigation = webView.load(URLRequest(url: URL(string: "about:blank")!))
            let deadline = Date().addingTimeInterval(1.5)
            while !blankNavigationDone && Date() < deadline {
                try? await Task.sleep(nanoseconds: 50_000_000)
            }
            try? await Task.sleep(nanoseconds: 500_000_000) // let the beacon reach the server
        }
        // 2. SIGTERM, up to 3 s, then SIGKILL.
        await server?.stop()
        // 3. Done.
        NSApp.reply(toApplicationShouldTerminate: true)
    }
}
