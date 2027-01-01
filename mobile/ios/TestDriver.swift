#if targetEnvironment(simulator)
import UIKit
import WebKit

/// Only in the simulator and only for mobile/test/ios.mjs: it leaves questions as files in the folder GAMUKO_TEST
/// (`ask.json`: `{ id, js }`, `{ id, internet }` or `{ id, close }`), the answer goes to `<id>.json`.
@MainActor
enum TestDriver {
    static func start(_ web: WKWebView) {
        guard let path = ProcessInfo.processInfo.environment["GAMUKO_TEST"] else { return }
        let folder = URL(fileURLWithPath: path)
        let question = folder.appendingPathComponent("ask.json")
        Task {
            while true {
                try? await Task.sleep(nanoseconds: 100_000_000)
                guard let data = try? Data(contentsOf: question), let ask = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      let id = ask["id"] as? Int else { continue }
                try? FileManager.default.removeItem(at: question)
                var answer: [String: Any] = [:]
                do { answer["value"] = try await run(ask, web) } catch { answer["error"] = "\(error)" }
                let text = try? JSONSerialization.data(withJSONObject: answer)
                try? text?.write(to: folder.appendingPathComponent("\(id).json"), options: .atomic)
            }
        }
    }

    private static func run(_ ask: [String: Any], _ web: WKWebView) async throws -> String {
        if let js = ask["js"] as? String {
            return try await web.callAsyncJavaScript("return JSON.stringify((await (\(js))) ?? null)", arguments: [:], in: nil, contentWorld: .page) as? String ?? "null"
        }
        if let internet = ask["internet"] as? Bool {
            let content = web.configuration.userContentController
            content.removeAllContentRuleLists()
            if !internet, let list = try await WKContentRuleListStore.default().compileContentRuleList(
                forIdentifier: "offline", encodedContentRuleList: #"[{"trigger":{"url-filter":"^http"},"action":{"type":"block"}},{"trigger":{"url-filter":"^ws"},"action":{"type":"block"}}]"#) { content.add(list) }
            return "true"
        }
        // What covers the page: the class of Google's full-screen ad. `close` presses its × (there after some seconds).
        // The page itself leaves the window while an ad covers it.
        let windows = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows)
        guard let root = windows.compactMap(\.rootViewController).first(where: { $0.presentedViewController != nil }),
              let shown = root.presentedViewController else { return "null" }
        if ask["close"] as? Bool == true {
            let buttons = controls(in: shown.view)
            NSLog("TestDriver: %@", buttons.map { "\(type(of: $0)) \($0.convert($0.bounds, to: nil))" }.joined(separator: ", "))
            buttons.forEach { $0.sendActions(for: .touchUpInside) }
            if buttons.isEmpty { await root.dismiss(animated: false) }
        }
        return "\"\(type(of: shown))\""
    }

    private static func controls(in view: UIView) -> [UIControl] {
        guard !view.isHidden, view.alpha > 0.01 else { return [] }
        return (view as? UIControl).map { [$0] } ?? view.subviews.flatMap(controls)
    }
}
#endif
