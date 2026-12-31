package app.wattska;

import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.widget.EditText;
import android.widget.FrameLayout;
import androidx.appcompat.app.AlertDialog;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import com.getcapacitor.CapConfig;
import com.getcapacitor.Logger;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Hosts the Wattska web client from its server. The server URL comes from capacitor.config.ts
 * (build time, WATTSKA_SHELL_URL) unless the user saved another one in the app. Only the
 * server's host may load in the WebView and use the native bridge.
 */
public class MainActivity extends BridgeActivity {

    static final String ACTION_CHANGE_SERVER = "app.wattska.CHANGE_SERVER";
    private static final String PREFS = "wattska-shell";
    private static final String KEY_URL = "serverUrl";

    private String buildUrl;
    private String serverUrl;
    private AlertDialog dialog;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        JSONObject json = readConfig();
        JSONObject server = json.optJSONObject("server");
        buildUrl = server != null ? server.optString("url", null) : null;
        serverUrl = prefs().getString(KEY_URL, buildUrl);
        try {
            if (server == null) json.put("server", server = new JSONObject());
            server.put("url", serverUrl);
            server.put("allowNavigation", new JSONArray().put(Uri.parse(serverUrl).getAuthority()));
            // chrome://inspect for debug builds, as Capacitor does when it reads the config itself.
            json.put("webContentsDebuggingEnabled", (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        } catch (Exception e) {
            Logger.error("wattska: could not apply the server URL", e);
        }
        config = new CapConfig(getAssets(), json);
        registerPlugin(ThermalPlugin.class);
        super.onCreate(savedInstanceState);

        Bridge bridge = getBridge();
        if (bridge != null) bridge.setWebViewClient(new ShellClient(bridge));
        if (savedInstanceState == null) handleIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleIntent(intent);
    }

    private void handleIntent(Intent intent) {
        if (intent != null && ACTION_CHANGE_SERVER.equals(intent.getAction())) {
            intent.setAction(Intent.ACTION_MAIN); // don't show it again on rotation
            showServerDialog(null);
        }
    }

    private SharedPreferences prefs() {
        return getSharedPreferences(PREFS, MODE_PRIVATE);
    }

    private JSONObject readConfig() {
        try (
            BufferedReader r = new BufferedReader(
                new InputStreamReader(getAssets().open("capacitor.config.json"), StandardCharsets.UTF_8)
            )
        ) {
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = r.readLine()) != null) sb.append(line).append('\n');
            return new JSONObject(sb.toString());
        } catch (Exception e) {
            Logger.error("wattska: could not read capacitor.config.json", e);
            return new JSONObject();
        }
    }

    /** An https origin (path, query and fragment dropped), or null if the text isn't one. */
    static String normalise(String text) {
        if (text == null) return null;
        String t = text.trim();
        if (t.isEmpty()) return null;
        if (!t.contains("://")) t = "https://" + t;
        Uri u = Uri.parse(t);
        if (!"https".equalsIgnoreCase(u.getScheme()) || u.getHost() == null || u.getHost().isEmpty()) return null;
        return "https://" + u.getEncodedAuthority().toLowerCase();
    }

    /** No server chosen yet: the app was built without one, so it still has the placeholder from capacitor.config.ts. */
    private boolean noServerYet() {
        String host = serverUrl == null ? null : Uri.parse(serverUrl).getHost();
        return host == null || host.endsWith(".example.org");
    }

    /** Ask for the server URL, then save it and reload. `problem` says why it is shown when the user didn't ask. */
    void showServerDialog(String problem) {
        if (isFinishing() || isDestroyed()) return;
        if (dialog != null && dialog.isShowing()) dialog.dismiss();
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setSingleLine(true);
        boolean first = noServerYet();
        input.setHint("https://");
        if (!first) input.setText(serverUrl);
        input.setSelectAllOnFocus(true);
        FrameLayout box = new FrameLayout(this);
        int pad = (int) (20 * getResources().getDisplayMetrics().density);
        box.setPadding(pad, pad / 2, pad, 0);
        box.addView(input);

        String msg = first
            ? "This app opens your own Wattska server. What's its address? It has to start with https.\n\nNo server yet? See github.com/akempster/wattska"
            : (problem != null ? problem + "\n\n" : "") + "The Wattska server to open (https only).";
        AlertDialog.Builder b = new AlertDialog.Builder(this)
            .setTitle("Wattska server")
            .setMessage(msg)
            .setView(box)
            .setPositiveButton("Save", null)
            .setCancelable(!first)
            .setNegativeButton(first ? "Close" : problem != null ? "Retry" : "Cancel", (d, w) -> {
                if (first) finish();
                else if (problem != null) reload();
            });
        if (buildUrl != null && !buildUrl.equals(serverUrl) && !buildUrl.endsWith(".example.org")) b.setNeutralButton("Default", (d, w) -> save(buildUrl));
        AlertDialog dlg = b.create();
        dlg.setOnShowListener((d) ->
            dlg
                .getButton(AlertDialog.BUTTON_POSITIVE)
                .setOnClickListener((v) -> {
                    String url = normalise(input.getText().toString());
                    if (url == null) {
                        input.setError("Needs an https address, like https://wattska.example.org");
                        return;
                    }
                    dlg.dismiss();
                    save(url);
                })
        );
        dialog = dlg;
        dlg.show();
    }

    private void save(String url) {
        if (url.equals(buildUrl)) prefs().edit().remove(KEY_URL).apply();
        else prefs().edit().putString(KEY_URL, url).apply();
        if (url.equals(serverUrl)) {
            reload();
            return;
        }
        // The bridge reads the URL and the allowed host at start-up, so start afresh.
        Intent restart = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TASK | Intent.FLAG_ACTIVITY_NEW_TASK);
        finish();
        startActivity(restart);
    }

    private void reload() {
        Bridge bridge = getBridge();
        if (bridge != null) bridge.getWebView().loadUrl(serverUrl);
    }

    @Override
    public void onDestroy() {
        if (dialog != null) dialog.dismiss();
        super.onDestroy();
    }

    /** Offers to retry or change the server when the page itself can't be loaded. */
    private class ShellClient extends BridgeWebViewClient {

        ShellClient(Bridge bridge) {
            super(bridge);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            super.onReceivedError(view, request, error);
            if (request.isForMainFrame()) {
                showServerDialog("Can't open " + serverUrl + ": " + error.getDescription() + ".");
            }
        }

        @Override
        public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            super.onReceivedHttpError(view, request, response);
            if (request.isForMainFrame() && response.getStatusCode() >= 500) {
                showServerDialog(serverUrl + " answered " + response.getStatusCode() + ". Is the server running?");
            }
        }
    }
}
