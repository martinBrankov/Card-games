import GoogleMobileAds
import WebKit

/// In the package of the plugins (CapApp-SPM), where Google's SDK is.
@MainActor
public func registerForAds(_ web: WKWebView) {
    MobileAds.shared.register(web)
}
