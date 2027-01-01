package __PACKAGE__;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import com.getcapacitor.Logger;
import com.google.android.libraries.ads.mobile.sdk.MobileAds;
import com.google.android.libraries.ads.mobile.sdk.initialization.InitializationConfig;
import java.io.IOException;
import org.json.JSONException;

/** The one screen of the app: the lobby and the games, full screen, from the files inside the app. */
public class MainActivity extends BridgeActivity {

    private static final String HOME = "https://gamuko.com/lobby/";
    /** The address of the files in the app: the site's own, so our server and the sign-in take it for the site. */
    private static final String SITE = "gamuko.com";
    /** Our server: a table against people is entered through a page of it, which leaves the session's cookie. */
    private static final String SERVER = "api.gamuko.com";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideBars();
        getBridge().setWebViewClient(new Pages(getBridge()));
        webAds();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                back();
            }
        });
    }

    /** The site's own ads (AdSense) in the pages: Google allows them in an app whose WebView its SDK knows. */
    private void webAds() {
        WebView web = getBridge().getWebView();
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        // An emulator gets Google's test ads (shared/nativeAds.ts).
        if (Build.HARDWARE.equals("ranchu")) web.getSettings().setUserAgentString(web.getSettings().getUserAgentString() + " GamukoTest");
        new Thread(() -> {
            try {
                MobileAds.initialize(this, new InitializationConfig.Builder("__ADMOB__").build());
                runOnUiThread(() -> MobileAds.registerWebView(web));
            } catch (RuntimeException error) {
                Logger.error("Ads", error);
            }
        }).start();
    }

    /** The sign-in is a cookie: written down before the system may stop the app. */
    @Override
    public void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    /** The system shows its bars again after a dialog, the keyboard or another app. */
    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) hideBars();
    }

    private void hideBars() {
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }

    /** „Back“: from a game or another page to the lobby; from the lobby out of the app, which stays open behind. */
    private void back() {
        WebView web = getBridge().getWebView();
        String url = web.getUrl();
        String path = url == null ? null : Uri.parse(url).getPath();
        if ("/lobby/".equals(path) || "/lobby/index.html".equals(path)) moveTaskToBack(true);
        else web.loadUrl(HOME);
    }

    /** Capacitor's client of the app's files, with folders as a web server has them (`/lobby/` = its index.html). */
    private static class Pages extends BridgeWebViewClient {

        private final Bridge bridge;
        private AppFiles files;

        Pages(Bridge bridge) {
            super(bridge);
            this.bridge = bridge;
        }

        /** Made with the first request, which is not on the screen's thread. */
        private synchronized AppFiles files() throws IOException, JSONException {
            if (files == null) files = new AppFiles(bridge.getContext());
            return files;
        }

        /**
         * What is not a file of the app: the questions of shared/appFiles.ts (`/app/state`, `/app/need?game=…&play=1`)
         * and the files that are downloaded the first time. Null: something else.
         */
        private WebResourceResponse download(Uri url) {
            String path = url.getPath();
            if (!ours(url) || path == null) return null;
            try {
                if (path.equals("/app/state")) return json(files().state());
                if (path.equals("/app/need")) return json(files().need(url.getQueryParameter("game"), "1".equals(url.getQueryParameter("play"))));
                return files().has(path) ? new WebResourceResponse(kind(path), null, files().open(path)) : null;
            } catch (IOException | JSONException error) {
                Logger.error("Downloads", error);
                return null;
            }
        }

        private static WebResourceResponse json(String text) {
            return new WebResourceResponse("application/json", "UTF-8", AppFiles.text(text));
        }

        private static String kind(String path) {
            if (path.endsWith(".webp")) return "image/webp";
            if (path.endsWith(".png")) return "image/png";
            if (path.endsWith(".mp3")) return "audio/mpeg";
            if (path.endsWith(".glb")) return "model/gltf-binary";
            return "application/octet-stream";
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            // Capacitor would answer with the page of the root.
            if (ours(url) && url.getPath() != null && url.getPath().length() > 1 && url.getPath().endsWith("/")) {
                try {
                    return new WebResourceResponse("text/html", "UTF-8", bridge.getContext().getAssets().open(file(url)));
                } catch (IOException missing) {
                    return super.shouldInterceptRequest(view, request);
                }
            }
            WebResourceResponse downloaded = download(url);
            return downloaded != null ? downloaded : super.shouldInterceptRequest(view, request);
        }

        /** A page of the site that is not in the app (the rules, „За нас“) opens in the browser. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            // An ad changes its own frame; only the whole page is ours to keep.
            if (!request.isForMainFrame()) return false;
            if ("https".equals(url.getScheme()) && SERVER.equals(url.getHost())) return false;
            if (!ours(url) || packed(url)) return super.shouldOverrideUrlLoading(view, request);
            try {
                bridge.getActivity().startActivity(new Intent(Intent.ACTION_VIEW, url));
            } catch (android.content.ActivityNotFoundException noBrowser) {
                // Nothing to open it with: the player stays where they are.
            }
            return true;
        }

        private static boolean ours(Uri url) {
            return "https".equals(url.getScheme()) && SITE.equals(url.getHost());
        }

        private static String file(Uri url) {
            String path = url.getPath() == null || url.getPath().isEmpty() ? "/" : url.getPath();
            return "public" + path + (path.endsWith("/") ? "index.html" : "");
        }

        private boolean packed(Uri url) {
            try {
                bridge.getContext().getAssets().open(file(url)).close();
                return true;
            } catch (IOException missing) {
                return false;
            }
        }
    }
}
