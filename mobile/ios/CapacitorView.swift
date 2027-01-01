import CapApp_SPM
import Capacitor
import SwiftUI
import WebKit

/// The address of the files in the app: capacitor://gamuko.com, the site's own name, so our server takes it for the site.
private let site = "gamuko.com"
/// Our server: a table against people is entered through a page of it, which leaves the session's cookie.
private let server = "api.gamuko.com"

/// The one screen of the app (Capacitor's `CapacitorView`, in whose place mobile/app.mjs puts this file).
public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        GamukoViewController()
    }

    public func updateUIViewController(_ controller: CAPBridgeViewController, context: Context) {}
}

/// The lobby and the games, full screen, from the files inside the app.
final class GamukoViewController: CAPBridgeViewController {
    private var instance: InstanceConfiguration?

    override func webViewConfiguration(for instanceConfiguration: InstanceConfiguration) -> WKWebViewConfiguration {
        instance = instanceConfiguration
        let made = super.webViewConfiguration(for: instanceConfiguration)
        #if targetEnvironment(simulator)
        // Google's test ads (shared/nativeAds.ts)
        made.applicationNameForUserAgent = (made.applicationNameForUserAgent ?? "Mobile/15E148") + " GamukoTest"
        #endif
        return made
    }

    /// Capacitor's handler answers only with files of the app. Ours stands before it; a handler cannot be replaced, so the
    /// view gets a configuration of its own.
    override func webView(with frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        guard let instance, let scheme = instance.localURL.scheme, let inner = configuration.urlSchemeHandler(forURLScheme: scheme),
              let files = AppFiles(inner: inner) else { return super.webView(with: frame, configuration: configuration) }
        let own = webViewConfiguration(for: instance)
        own.userContentController = configuration.userContentController
        own.setURLSchemeHandler(files, forURLScheme: scheme)
        let web = WKWebView(frame: frame, configuration: own)
        // The site's own ads (AdSense) in the pages: Google allows them in an app whose web view its SDK knows.
        registerForAds(web)
        return web
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(Pages())
        #if targetEnvironment(simulator)
        if let webView { TestDriver.start(webView) }
        #endif
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        UIApplication.shared.isIdleTimerDisabled = true
    }

    override var prefersHomeIndicatorAutoHidden: Bool { true }
}

/// Which pages open in the app: its own ones and our server's. The rest of the site (the rules, „За нас“) goes to Safari.
@objc(GamukoPages)
final class Pages: CAPPlugin, CAPBridgedPlugin {
    let identifier = "GamukoPages"
    let jsName = "GamukoPages"
    let pluginMethods: [CAPPluginMethod] = []

    /// true: not in this view; false: load it; nil: Capacitor decides (another site → the browser).
    override func shouldOverrideLoad(_ action: WKNavigationAction) -> NSNumber? {
        guard let url = action.request.url else { return nil }
        // An ad changes its own frame; only the whole page is ours to keep.
        if let frame = action.targetFrame, !frame.isMainFrame { return false }
        if url.scheme == "https", url.host == server { return false }
        guard url.host == site, url.scheme == "https" || url.scheme == "capacitor" else { return nil }
        let inside = Self.packed(url)
        // The server sends the player back to the site's address: the page is here.
        if inside, url.scheme == "capacitor", action.targetFrame != nil { return false }
        guard let target = Self.address(url, scheme: inside ? "capacitor" : "https") else { return nil }
        if inside { bridge?.webView?.load(URLRequest(url: target)) } else { UIApplication.shared.open(target) }
        return true
    }

    private static func address(_ url: URL, scheme: String) -> URL? {
        var parts = URLComponents(url: url, resolvingAgainstBaseURL: false)
        parts?.scheme = scheme
        return parts?.url
    }

    private static func packed(_ url: URL) -> Bool {
        AppFiles.packed(url.path(percentEncoded: false)) != nil
    }
}
