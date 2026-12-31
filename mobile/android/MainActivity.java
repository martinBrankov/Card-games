package __PACKAGE__;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.WindowManager;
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
import java.io.IOException;

/** The one screen of the app: the lobby and the games, full screen, from the files inside the app. */
public class MainActivity extends BridgeActivity {

    private static final String HOME = "https://localhost/lobby/";
    private static final String SITE = "https://gamuko.com";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideBars();
        getBridge().setWebViewClient(new Pages(getBridge()));
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                back();
            }
        });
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

        Pages(Bridge bridge) {
            super(bridge);
            this.bridge = bridge;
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
            return super.shouldInterceptRequest(view, request);
        }

        /** A page of the site that is not in the app (the rules, „За нас“) opens in the browser. */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (!ours(url) || packed(url)) return super.shouldOverrideUrlLoading(view, request);
            try {
                bridge.getActivity().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(SITE + url.getPath())));
            } catch (android.content.ActivityNotFoundException noBrowser) {
                // Nothing to open it with: the player stays where they are.
            }
            return true;
        }

        private static boolean ours(Uri url) {
            return "https".equals(url.getScheme()) && "localhost".equals(url.getHost());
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
