import CryptoKit
import Foundation
import UniformTypeIdentifiers
import WebKit

/// The pictures, models and sounds that are not inside the app (public/app/files.json, written by mobile/app.mjs): each
/// comes from the site the first time a page asks for it and stays on the phone, under the hash of its content. When there
/// is no room, the games not played for the longest time lose theirs. Only data comes this way, never code.
/// The same as android/AppFiles.java; the pages ask through shared/appFiles.ts (`/app/state`, `/app/need?game=…&play=1`).
@MainActor
final class AppFiles: NSObject, WKURLSchemeHandler {
    /// Room the phone keeps for itself: below it older games make place.
    private static let reserve: Int64 = 200 << 20
    /// Below this nothing more is downloaded, even if there is nothing left to remove.
    private static let least: Int64 = 20 << 20
    private static let played = "played."

    private struct Entry: Sendable {
        let path: String
        let hash: String
        let size: Int64
    }

    private struct Problem: Error { let text: String }

    /// Capacitor's handler of the files inside the app.
    private let inner: WKURLSchemeHandler
    private let folder: URL
    private let site: String
    private let source: String
    private var files: [String: Entry] = [:]
    private var games: [String: [Entry]] = [:]
    private var loading: [String: Task<URL, Error>] = [:]
    /// The requests we answer ourselves and that the page still waits for.
    private var open: Set<ObjectIdentifier> = []

    init?(inner: WKURLSchemeHandler) {
        guard let list = Self.packed("/app/files.json"), let data = try? Data(contentsOf: list),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let site = json["site"] as? String, let source = json["source"] as? String,
              let rows = json["files"] as? [[Any]], let byGame = json["games"] as? [String: [Int]],
              let support = try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        else { return nil }
        self.inner = inner
        self.site = site
        self.source = source
        var folder = support.appendingPathComponent("files", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? folder.setResourceValues(values)
        self.folder = folder
        super.init()
        let order = rows.compactMap { row -> Entry? in
            guard row.count == 3, let path = row[0] as? String, let hash = row[1] as? String, let size = row[2] as? NSNumber else { return nil }
            return Entry(path: path, hash: hash, size: size.int64Value)
        }
        for entry in order { files["/" + entry.path] = entry }
        games = byGame.mapValues { $0.filter(order.indices.contains).map { order[$0] } }
        forgetOld()
    }

    /// The file of the app for a path, with folders as a web server has them (`/lobby/` = its index.html).
    nonisolated static func packed(_ path: String) -> URL? {
        guard !path.split(separator: "/").contains("..") else { return nil }
        let name = path.isEmpty || path.hasSuffix("/") ? path + "/index.html" : path
        let url = Bundle.main.bundleURL.appendingPathComponent("public").appendingPathComponent(name)
        var folder: ObjCBool = false
        return FileManager.default.fileExists(atPath: url.path, isDirectory: &folder) && !folder.boolValue ? url : nil
    }

    // MARK: - The page asks

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return inner.webView(webView, start: task) }
        let path = url.path(percentEncoded: false)
        if path == "/app/state" { return answer(task, json(state()), "application/json") }
        if path == "/app/need" {
            let query = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
            let value = { (name: String) in query.first { $0.name == name }?.value }
            return answer(task, json(need(value("game") ?? "", play: value("play") == "1")), "application/json")
        }
        if path.hasSuffix("/"), let page = Self.packed(path), let data = try? Data(contentsOf: page) { return answer(task, data, "text/html; charset=utf-8") }
        guard let entry = files[path] else { return inner.webView(webView, start: task) }
        let id = ObjectIdentifier(task)
        open.insert(id)
        Task {
            do {
                let data = try Data(contentsOf: try await fetch(entry), options: .mappedIfSafe)
                guard open.remove(id) != nil else { return }
                answer(task, data, UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? "application/octet-stream")
            } catch {
                if open.remove(id) != nil { task.didFailWithError(error) }
            }
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        if open.remove(ObjectIdentifier(task)) == nil { inner.webView(webView, stop: task) }
    }

    /// A player of sound or video asks for parts.
    private func answer(_ task: WKURLSchemeTask, _ data: Data, _ kind: String) {
        var headers = ["Content-Type": kind, "Cache-Control": "no-cache", "Accept-Ranges": "bytes"]
        var part = data
        var status = 200
        if let range = task.request.value(forHTTPHeaderField: "Range"), range.hasPrefix("bytes=") {
            let ends = range.dropFirst(6).split(separator: "-", omittingEmptySubsequences: false).map { Int($0) }
            let from = ends.first.flatMap { $0 } ?? 0
            let to = min(ends.count > 1 ? ends[1] ?? data.count - 1 : data.count - 1, data.count - 1)
            if from <= to {
                part = data.subdata(in: from..<to + 1)
                headers["Content-Range"] = "bytes \(from)-\(to)/\(data.count)"
                status = 206
            }
        }
        headers["Content-Length"] = String(part.count)
        guard let url = task.request.url, let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers) else { return }
        task.didReceive(response)
        task.didReceive(part)
        task.didFinish()
    }

    private func json(_ value: [String: Any]) -> Data {
        (try? JSONSerialization.data(withJSONObject: value)) ?? Data("{}".utf8)
    }

    // MARK: - Downloads

    private func place(_ entry: Entry) -> URL { folder.appendingPathComponent(entry.hash) }

    private func here(_ entry: Entry) -> Bool {
        (try? FileManager.default.attributesOfItem(atPath: place(entry).path)[.size] as? NSNumber)?.int64Value == entry.size
    }

    /// Two pages that ask for the same file wait for one download.
    private func fetch(_ entry: Entry) async throws -> URL {
        let target = place(entry)
        if here(entry) { return target }
        if let running = loading[entry.hash] { return try await running.value }
        let (site, source) = (self.site, self.source)
        let task = Task.detached { () throws -> URL in
            do {
                try await Self.download(site + entry.path + "?h=" + entry.hash, entry, to: target)
            } catch {
                // The site has a newer picture, or none: the one of this version of the app is in the repository.
                let folder = entry.path.hasPrefix("asset-packs/") ? "app/public/" : ""
                try await Self.download(source + folder + entry.path, entry, to: target)
            }
            return target
        }
        loading[entry.hash] = task
        defer { loading[entry.hash] = nil }
        return try await task.value
    }

    private nonisolated static func download(_ address: String, _ entry: Entry, to target: URL) async throws {
        guard let url = URL(string: address) else { throw Problem(text: address) }
        let (part, response) = try await URLSession.shared.download(from: url)
        defer { try? FileManager.default.removeItem(at: part) }
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw Problem(text: "\(address): no file") }
        let data = try Data(contentsOf: part, options: .mappedIfSafe)
        let hash = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
        guard data.count == entry.size, hash.hasPrefix(entry.hash) else { throw Problem(text: "\(address): another file") }
        try? FileManager.default.removeItem(at: target)
        try FileManager.default.moveItem(at: part, to: target)
    }

    /// After an update of the app: the pictures that no game uses any more.
    private func forgetOld() {
        let known = Set(files.values.map(\.hash))
        for name in (try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? [] where !known.contains(name) {
            try? FileManager.default.removeItem(at: folder.appendingPathComponent(name))
        }
    }

    // MARK: - What a game needs

    /// What `game` still needs, once each.
    private func missing(_ game: String) -> [Entry] {
        var seen: Set<String> = []
        return (games[game] ?? []).filter { !here($0) && seen.insert($0.hash).inserted }
    }

    /// `{ games: { id: bytes still to download }, all: bytes }` for the lobby.
    private func state() -> [String: Any] {
        var sizes: [String: Int64] = [:]
        var all: [String: Int64] = [:]
        for game in games.keys {
            let missing = missing(game)
            sizes[game] = missing.reduce(0) { $0 + $1.size }
            for entry in missing { all[entry.hash] = entry.size }
        }
        return ["games": sizes, "all": all.values.reduce(0, +)]
    }

    /// `{ missing: [[path, bytes]…], bytes, room }` for a game about to be downloaded. With `play` it is being opened: it
    /// counts as played now, and older games may make room for it.
    private func need(_ game: String, play: Bool) -> [String: Any] {
        if play, games[game] != nil { UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: Self.played + game) }
        let missing = missing(game)
        let bytes = missing.reduce(0) { $0 + $1.size }
        if play, bytes > 0 { makeRoom(bytes, keep: game) }
        return [
            "missing": missing.map { [$0.path, $0.size] as [Any] },
            "bytes": bytes,
            "room": bytes == 0 || free() >= bytes + (play ? Self.least : Self.reserve),
        ]
    }

    private func free() -> Int64 {
        let values = try? folder.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey, .volumeAvailableCapacityKey])
        return max(values?.volumeAvailableCapacityForImportantUsage ?? 0, Int64(values?.volumeAvailableCapacity ?? 0))
    }

    /// Removes the downloads of whole games, the one not played for the longest time first, never those of `keep`.
    private func makeRoom(_ bytes: Int64, keep: String) {
        let time = { (game: String) in UserDefaults.standard.double(forKey: Self.played + game) }
        let order = games.keys.filter { $0 != keep }.sorted { time($0) < time($1) }
        for (i, game) in order.enumerated() {
            if free() >= bytes + Self.reserve { return }
            // What it shares with a game played later stays with that game.
            let later = order[(i + 1)...].filter { time($0) > 0 } + [keep]
            let needed = Set(later.flatMap { games[$0] ?? [] }.map(\.hash))
            for entry in games[game] ?? [] where !needed.contains(entry.hash) { try? FileManager.default.removeItem(at: place(entry)) }
        }
    }
}
