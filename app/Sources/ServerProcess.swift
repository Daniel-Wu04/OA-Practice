import Foundation

/// Where the app finds its server. The port is fixed: the web app and `pnpm dev` both expect 5180.
enum LP {
    static let port = 5180
    static let appURL = URL(string: "http://127.0.0.1:5180/")!
    static let healthURL = URL(string: "http://127.0.0.1:5180/api/health")!
    static let logURL = URL(fileURLWithPath: NSHomeDirectory())
        .appendingPathComponent("Library/Logs/Local Practice/server.log")
    static let logDisplayPath = "~/Library/Logs/Local Practice/server.log"
}

/// GET /api/health with a short timeout.
enum Health {
    private static let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.urlCache = nil
        config.timeoutIntervalForRequest = 1
        config.timeoutIntervalForResource = 1
        return URLSession(configuration: config)
    }()

    /// The HTTP status code, or nil when nothing answered within `timeout` seconds.
    static func status(timeout: TimeInterval = 1) async -> Int? {
        let request = URLRequest(url: LP.healthURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeout)
        do {
            let (_, response) = try await session.data(for: request)
            return (response as? HTTPURLResponse)?.statusCode
        } catch {
            return nil
        }
    }
}

/// The practice server as a child process. It runs through a login + interactive zsh so that fnm's
/// `node` (set up only in ~/.zshrc) is on PATH; `exec` then turns that zsh into `node`, so this
/// Process's pid is the server itself and SIGTERM reaches it directly.
@MainActor
final class ServerProcess {
    private let repoPath: String
    private let process = Process()

    /// Called on the main actor when the server process exits.
    var onExit: ((_ status: Int32, _ reason: Process.TerminationReason) -> Void)?

    init(repoPath: String) {
        self.repoPath = repoPath
    }

    var isRunning: Bool { process.isRunning }

    func start() throws {
        let fileManager = FileManager.default
        try fileManager.createDirectory(at: LP.logURL.deletingLastPathComponent(), withIntermediateDirectories: true)
        // A fresh log for every launch.
        guard fileManager.createFile(atPath: LP.logURL.path, contents: nil) else {
            throw CocoaError(.fileWriteUnknown, userInfo: [NSFilePathErrorKey: LP.logURL.path])
        }
        let log = try FileHandle(forWritingTo: LP.logURL)
        defer { try? log.close() } // the child keeps its own copy of the descriptor

        var environment = ProcessInfo.processInfo.environment
        // The repo path goes through the environment, not the command string: it contains a space.
        environment["LP_REPO"] = repoPath
        environment["PRACTICE_PORT"] = String(LP.port)
        environment["PRACTICE_WEB_DIR"] = repoPath + "/web/dist"
        environment["PRACTICE_PARENT_PID"] = String(ProcessInfo.processInfo.processIdentifier)

        process.executableURL = URL(fileURLWithPath: "/bin/zsh")
        process.arguments = ["-lic", "cd \"$LP_REPO/server\" && exec node --import tsx src/index.ts"]
        process.environment = environment
        process.standardInput = FileHandle.nullDevice
        process.standardOutput = log
        process.standardError = log
        process.terminationHandler = { [weak self] finished in
            let status = finished.terminationStatus
            let reason = finished.terminationReason
            Task { @MainActor in
                self?.onExit?(status, reason)
            }
        }
        try process.run()
    }

    /// SIGTERM, then up to 3 s for a clean exit, then SIGKILL.
    func stop() async {
        guard process.isRunning else { return }
        process.terminate()
        let deadline = Date().addingTimeInterval(3)
        while process.isRunning && Date() < deadline {
            try? await Task.sleep(nanoseconds: 50_000_000)
        }
        if process.isRunning {
            kill(process.processIdentifier, SIGKILL)
        }
    }

    /// The last `count` non-empty lines of the server log.
    func logTail(lines count: Int) -> String {
        guard let data = try? Data(contentsOf: LP.logURL) else { return "" }
        let text = String(decoding: data.suffix(64 * 1024), as: UTF8.self)
        let lines = text
            .split(whereSeparator: \.isNewline)
            .map(String.init)
            .filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
        return lines.suffix(count).joined(separator: "\n")
    }
}
