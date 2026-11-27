package app.miloroute;

import android.Manifest;
import android.animation.ObjectAnimator;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityNodeProvider;
import android.webkit.GeolocationPermissions;
import android.webkit.JsResult;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.ArrayList;

/** Origin-bound trip companion; external map apps own driving navigation. */
public final class MainActivity extends Activity {
    private static final int LOCATION_PERMISSION = 10, NOTIFICATION_PERMISSION = 11;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private URI origin;
    private FrameLayout root;
    private TrustedWebView web;
    private ScrollView status;
    private int pageFocusable, pageDescendantFocusability, pageAccessibility;
    private boolean pageFocusableInTouchMode;
    private ImageView mascot;
    private ObjectAnimator animation;
    private WebMessagePort nativePort;
    private int channelGeneration;
    private boolean foreground, pageReady, permissionActive, permissionSuspended, statusLoading;
    private int deferredPermission;
    private long gestureTime, lastHaptic;
    private AlertDialog dialog;
    private Runnable dialogCancelled;
    private LocationManager locationManager;
    private LocationListener locationListener;
    private final List<String> locationProviders = new ArrayList<>();
    private Reply locationReply, reminderReply;
    private JSONObject reminderPayload;
    private OriginMigration originMigration;
    private long locationStartedNanos;
    private final Runnable locationTimeout = () -> finishLocation(null, "timeout", R.string.location_timeout);
    private final Runnable reminderTimeout = () -> finishReminder(null, "timeout", R.string.reminder_timeout);

    @Override public void onCreate(Bundle savedState) {
        super.onCreate(savedState);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::handleBack);
        origin = NativeURLPolicy.configuredOrigin(BuildConfig.APP_ORIGIN, BuildConfig.APP_HOST);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(250, 251, 246));
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            } else {
                view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                        insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        setContentView(root);
        if (origin == null) { showStatus(R.string.unconfigured_title, R.string.unconfigured_body, false, false); return; }
        originMigration=new OriginMigration(this,root,NativeURLPolicy.originString(origin),BuildConfig.MIGRATION_ORIGINS,
                ()->foreground,()->{createWebView();loadService();});
        if(!originMigration.showIfNeeded()){createWebView();loadService();}
    }

    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        // Keep the live trip page while its responsive layout and IME insets resize.
        applyTextSize();
        if (root != null) root.requestApplyInsets();
    }

    private void applyTextSize() {
        if (web == null) return;
        // A native 16sp body reference follows the platform's nonlinear scaling.
        // CSS receives one absolute zoom; this is not per-font native sp parity.
        DisplayMetrics metrics = getResources().getDisplayMetrics();
        float baseline = 16f * metrics.density;
        float body = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 16f, metrics);
        float ratio = body / baseline;
        int percent = Float.isFinite(ratio) && ratio > 0 ? Math.max(1, Math.round(ratio * 100f)) : 100;
        if (web.getSettings().getTextZoom() != percent) web.getSettings().setTextZoom(percent);
    }

    private void createWebView() {
        web = new TrustedWebView();
        pageFocusable = web.getFocusable();
        pageFocusableInTouchMode = web.isFocusableInTouchMode();
        pageDescendantFocusability = web.getDescendantFocusability();
        pageAccessibility = web.getImportantForAccessibility();
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.setBackgroundColor(Color.rgb(250, 251, 246));
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setGeolocationEnabled(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setSafeBrowsingEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " MilorouteAndroid/1");
        applyTextSize();
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return !"https".equals(request.getUrl().getScheme());
                if (NativeURLPolicy.trusts(request.getUrl().toString(), origin)) return false;
                boolean activated = request.hasGesture() && consumeGesture();
                // The current trusted page remains loaded if no external app can accept this link.
                // A successful departure revokes the channel through onPause.
                if (activated) openExternal(request.getUrl().toString());
                return true;
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                revoke(); pageReady = false;
                if (!NativeURLPolicy.trusts(url, origin)) { view.stopLoading(); showFailure(); return; }
                // An HTTP error can arrive before this callback. Keep its blocking retry
                // screen; an explicit Retry sets loading again through loadService.
                if (status != null && !statusLoading) return;
                showStatus(R.string.app_name, R.string.loading, false, true);
            }
            @Override public void onPageCommitVisible(WebView view, String url) {
                if (!NativeURLPolicy.trusts(url, origin) || !statusLoading) return;
                pageReady = true;
                // Load completion can precede the first visible commit. Reveal the page here,
                // while a nonloading connection/error screen remains blocking.
                hideStatus();
                installBridge();
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (!NativeURLPolicy.trusts(url, origin) || !pageReady) return;
                installBridge(); hideStatus();
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showFailure();
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, android.webkit.WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 400) showFailure();
            }
            @Override public void onReceivedSslError(WebView view, SslErrorHandler sslHandler, SslError error) {
                sslHandler.cancel(); showFailure();
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                revoke(); root.removeView(view); view.destroy(); web = null;
                pageReady = false; showFailure(); return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) { request.deny(); }
            @Override public void onGeolocationPermissionsShowPrompt(String value, GeolocationPermissions.Callback callback) { callback.invoke(value, false, false); }
            @Override public boolean onJsAlert(WebView view, String url, String message, JsResult result) { result.cancel(); return true; }
            @Override public boolean onJsPrompt(WebView view, String url, String message, String defaultValue, android.webkit.JsPromptResult result) { result.cancel(); return true; }
            @Override public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                if (!trustedActive() || !NativeURLPolicy.trusts(url, origin) || message == null || message.length() > 2000
                        || locationReply != null || reminderReply != null || !consumeGesture()) {
                    result.cancel(); return true;
                }
                confirm(R.string.confirm_action, message, R.string.continue_action, result::confirm, result::cancel);
                return true;
            }
        });
    }

    private void loadService() {
        if (origin == null) return;
        if (web == null) createWebView();
        showStatus(R.string.app_name, R.string.loading, false, true);
        web.loadUrl(origin.toString());
    }

    private void showFailure() {
        revoke(); pageReady = false;
        showStatus(R.string.retry_title, R.string.retry_body, true, false);
    }

    private void showStatus(int titleId, int bodyId, boolean retry, boolean loading) {
        hideStatus();
        statusLoading = loading;
        ImageView illustration = new ImageView(this);
        status = new ScrollView(this) {
            @Override protected void onMeasure(int widthSpec, int heightSpec) {
                illustration.setVisibility(View.MeasureSpec.getSize(heightSpec) < dp(380) ? View.GONE : View.VISIBLE);
                super.onMeasure(widthSpec, heightSpec);
            }
        };
        status.setFillViewport(true);
        status.setClickable(true);
        status.setBackgroundColor(Color.rgb(250, 251, 246));
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER);
        content.setPadding(dp(24), dp(24), dp(24), dp(24));
        status.addView(content);
        // Keep rendering so WebView can report its first visible commit, while
        // the blocking native screen owns keyboard and accessibility navigation.
        if (web != null) {
            web.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            web.setDescendantFocusability(ViewGroup.FOCUS_BLOCK_DESCENDANTS);
            web.setFocusable(false);
            web.clearFocus();
        }
        mascot = illustration;
        mascot.setImageResource(R.drawable.milo); mascot.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        content.addView(mascot, new LinearLayout.LayoutParams(dp(156), dp(156)));
        TextView title = new TextView(this); title.setText(titleId); title.setTextSize(25); title.setTextColor(Color.rgb(37, 72, 60));
        title.setGravity(Gravity.CENTER); title.setPadding(0, dp(20), 0, dp(10));
        if (Build.VERSION.SDK_INT >= 28) title.setAccessibilityHeading(true);
        content.addView(title);
        TextView body = new TextView(this); body.setText(bodyId); body.setTextSize(16); body.setGravity(Gravity.CENTER);
        body.setTextColor(Color.rgb(68, 86, 74)); content.addView(body);
        status.setAccessibilityLiveRegion(View.ACCESSIBILITY_LIVE_REGION_POLITE);
        if (loading) {
            ProgressBar progress = new ProgressBar(this); progress.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(dp(32), dp(32)); params.topMargin = dp(24);
            content.addView(progress, params);
            if (animationsEnabled()) {
                animation = ObjectAnimator.ofFloat(mascot, View.TRANSLATION_Y, 0, -dp(6), 0);
                animation.setDuration(1800); animation.setRepeatCount(ObjectAnimator.INFINITE); animation.start();
            }
        }
        if (retry) {
            Button button = new Button(this); button.setText(R.string.retry); button.setMinHeight(dp(48));
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT); params.topMargin = dp(24);
            content.addView(button, params); button.setOnClickListener(view -> loadService());
        }
        root.addView(status, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    private boolean animationsEnabled() {
        return Settings.Global.getFloat(getContentResolver(), Settings.Global.ANIMATOR_DURATION_SCALE, 1) > 0;
    }
    private int dp(int value) { return Math.round(getResources().getDisplayMetrics().density * value); }
    private void hideStatus() {
        statusLoading = false;
        if (animation != null) { animation.cancel(); animation = null; }
        if (status != null) {
            root.removeView(status);
            status = null;
            if (web != null) {
                web.setFocusableInTouchMode(pageFocusableInTouchMode);
                web.setFocusable(pageFocusable);
                web.setDescendantFocusability(pageDescendantFocusability);
                web.setImportantForAccessibility(pageAccessibility);
            }
        }
    }
    private boolean trustedActive() {
        return foreground && pageReady && web != null && NativeURLPolicy.trusts(web.getUrl(), origin);
    }
    private boolean consumeGesture() {
        boolean present = gestureTime > 0;
        long elapsed = SystemClock.elapsedRealtime() - gestureTime;
        gestureTime = 0;
        return present && elapsed >= 0 && elapsed <= 1000;
    }

    private void installBridge() {
        if (!trustedActive() || nativePort != null) return;
        String script;
        try (InputStream input = getAssets().open("bridge.js"); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096]; int read;
            while ((read = input.read(buffer)) != -1) output.write(buffer, 0, read);
            script = new String(output.toByteArray(), StandardCharsets.UTF_8);
        } catch (IOException error) { showFailure(); return; }
        final int generation = ++channelGeneration;
        String guardedScript = "if (window.top === window && window.location.origin === "
                + JSONObject.quote(NativeURLPolicy.originString(origin)) + ") {" + script + "}";
        web.evaluateJavascript(guardedScript, ignored -> {
            if (!trustedActive() || generation != channelGeneration || nativePort != null) return;
            WebMessagePort[] ports = web.createWebMessageChannel();
            nativePort = ports[0];
            nativePort.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
                @Override public void onMessage(WebMessagePort port, WebMessage message) {
                    if (generation != channelGeneration || port != nativePort || !trustedActive()) return;
                    handleMessage(message.getData(), port, generation);
                }
            });
            String originValue = NativeURLPolicy.originString(origin);
            JSONObject greeting = new JSONObject();
            try { greeting.put("type", "miloroute-native-channel").put("origin", originValue); }
            catch (JSONException impossible) { revoke(); return; }
            web.postWebMessage(new WebMessage(greeting.toString(), new WebMessagePort[]{ports[1]}), Uri.parse(originValue));
        });
    }

    private void handleMessage(String data, WebMessagePort port, int generation) {
        if (data == null || data.length() > 16000) return;
        JSONObject payload;
        try { payload = new JSONObject(data); } catch (JSONException error) { return; }
        String action = payload.optString("action", "");
        if ("ready".equals(action)) {
            try { port.postMessage(new WebMessage("{\"ready\":true}")); } catch (IllegalStateException ignored) {}
            return;
        }
        Object rawId = payload.opt("id");
        if (!(rawId instanceof Number) || ((Number) rawId).doubleValue() != ((Number) rawId).longValue()
                || ((Number) rawId).longValue() < 1 || ((Number) rawId).longValue() > 9007199254740991L) return;
        Reply reply = new Reply(((Number) rawId).longValue(), port, generation);
        if ("cancelLocation".equals(action)) {
            if (locationReply != null) dismissDialog();
            finishLocation(null, "cancelled", R.string.cancelled); reply.success(object("cancelled", true)); return;
        }
        if (!consumeGesture()) { reply.error("activation", R.string.gesture_required); return; }
        if (dialog != null || permissionActive || locationReply != null || reminderReply != null) { reply.error("busy", R.string.busy); return; }
        switch (action) {
            case "location": requestLocation(reply); break;
            case "share": share(payload, reply); break;
            case "notify": requestReminder(payload, reply); break;
            case "cancelReminder": {
                try {
                    ReminderReceiver.clear(this);
                    JSONObject cleared = object("cleared", true);
                    cleared.put("id", ReminderReceiver.CHANNEL);
                    reply.success(cleared);
                } catch (SecurityException | IllegalStateException | JSONException error) {
                    reply.error("unavailable", R.string.reminder_unavailable);
                }
                break;
            }
            case "external": {
                String value = string(payload, "url");
                if (NativeURLPolicy.externalURL(value) == null) reply.error("invalid", R.string.invalid_external);
                else reply.success(object("opened", openExternal(value)));
                break;
            }
            case "haptic": {
                long now = SystemClock.elapsedRealtime(); boolean performed = now - lastHaptic >= 100;
                if (performed) { performed = web.performHapticFeedback(android.view.HapticFeedbackConstants.CLOCK_TICK); lastHaptic = now; }
                reply.success(object("performed", performed)); break;
            }
            default: reply.error("unsupported", R.string.unsupported);
        }
    }

    private static String string(JSONObject object, String key) {
        Object value = object.opt(key); return value instanceof String ? (String) value : null;
    }
    private static JSONObject object(String key, Object value) {
        JSONObject result = new JSONObject(); try { result.put(key, value); } catch (JSONException ignored) {} return result;
    }
    private void confirm(int title, String message, int button, Runnable accepted, Runnable cancelled) {
        if (!trustedActive() || dialog != null || permissionActive) { cancelled.run(); return; }
        dialogCancelled = cancelled;
        AlertDialog alert = new AlertDialog.Builder(this).setTitle(title).setMessage(message)
                .setNegativeButton(R.string.cancel, (value, which) -> finishDialog(false, accepted))
                .setPositiveButton(button, (value, which) -> finishDialog(true, accepted)).create();
        alert.setOnCancelListener(value -> finishDialog(false, accepted));
        dialog = alert; alert.show();
    }
    private void finishDialog(boolean accepted, Runnable action) {
        Runnable cancelled = dialogCancelled;
        dialogCancelled = null; dialog = null;
        if (accepted && trustedActive()) action.run(); else if (cancelled != null) cancelled.run();
    }
    private void dismissDialog() {
        AlertDialog current = dialog; Runnable cancelled = dialogCancelled;
        dialog = null; dialogCancelled = null;
        if (current != null) current.dismiss();
        if (cancelled != null) cancelled.run();
    }

    private void requestLocation(Reply reply) {
        if (locationReply != null) { reply.error("busy", R.string.busy); return; }
        locationReply = reply;
        // Human consent and the OS permission sheet must not consume acquisition time.
        handler.postDelayed(locationTimeout, 30000);
        confirm(R.string.location_title, getString(R.string.location_body), R.string.location_button,
                () -> {
                    if (locationReply != reply) return;
                    if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED
                            && checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                        permissionActive = true;
                        requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, LOCATION_PERMISSION);
                    } else beginLocation();
                }, () -> finishLocation(null, "cancelled", R.string.cancelled));
    }

    private void beginLocation() {
        if (!trustedActive() || locationReply == null) { finishLocation(null, "cancelled", R.string.cancelled); return; }
        locationManager = getSystemService(LocationManager.class);
        if (locationManager == null) { finishLocation(null, "unavailable", R.string.location_unavailable); return; }
        if (Build.VERSION.SDK_INT >= 28 && !locationManager.isLocationEnabled()) {
            finishLocation(null, "disabled", R.string.location_disabled); return;
        }
        handler.removeCallbacks(locationTimeout);
        locationStartedNanos = SystemClock.elapsedRealtimeNanos();
        handler.postDelayed(locationTimeout, 30000);
        Reply acquisitionReply = locationReply;
        locationListener = new LocationListener() {
            @Override public void onLocationChanged(Location fix) {
                if (locationReply != acquisitionReply) return;
                if (!trustedActive() || locationReply == null) { finishLocation(null, "cancelled", R.string.cancelled); return; }
                if (!validLocation(fix, locationStartedNanos, SystemClock.elapsedRealtimeNanos())) return;
                JSONObject result = object("latitude", fix.getLatitude());
                try { result.put("longitude", fix.getLongitude()).put("accuracy", fix.getAccuracy()).put("timestamp", fix.getTime()); }
                catch (JSONException error) { finishLocation(null, "unavailable", R.string.location_unavailable); return; }
                finishLocation(result, null, 0);
            }
            @Override public void onProviderEnabled(String provider) {}
            @Override public void onProviderDisabled(String provider) {
                if (locationReply == acquisitionReply && !hasEnabledLocationProvider()) finishLocation(null, "disabled", R.string.location_disabled);
            }
            @Override public void onStatusChanged(String provider, int state, Bundle extras) {}
        };
        String[] providers = Build.VERSION.SDK_INT >= 31
                ? new String[]{LocationManager.FUSED_PROVIDER, LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}
                : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER};
        List<String> availableProviders = locationManager.getAllProviders();
        boolean available = false, enabled = false;
        for (String provider : providers) {
            if (!availableProviders.contains(provider)) continue;
            available = true;
            try {
                if (locationManager.isProviderEnabled(provider)) {
                    enabled = true;
                    locationManager.requestLocationUpdates(provider, 0, 0, locationListener, Looper.getMainLooper());
                    locationProviders.add(provider);
                }
            } catch (SecurityException | IllegalArgumentException ignored) {}
        }
        if (locationProviders.isEmpty()) finishLocation(null, enabled || !available ? "unavailable" : "disabled",
                enabled || !available ? R.string.location_unavailable : R.string.location_disabled);
    }

    private boolean hasEnabledLocationProvider() {
        if (locationManager == null || Build.VERSION.SDK_INT >= 28 && !locationManager.isLocationEnabled()) return false;
        for (String provider : locationProviders) {
            try { if (locationManager.isProviderEnabled(provider)) return true; }
            catch (IllegalArgumentException ignored) {}
        }
        return false;
    }

    static boolean validLocation(Location fix, long startedNanos, long nowNanos) {
        if (fix == null || !fix.hasAccuracy() || !Float.isFinite(fix.getAccuracy()) || fix.getAccuracy() < 0
                || !Double.isFinite(fix.getLatitude()) || !Double.isFinite(fix.getLongitude())
                || Math.abs(fix.getLatitude()) > 90 || Math.abs(fix.getLongitude()) > 180) return false;
        long timestamp = fix.getElapsedRealtimeNanos();
        return timestamp >= startedNanos && timestamp <= nowNanos && nowNanos - timestamp <= 20_000_000_000L;
    }
    private void finishLocation(JSONObject value, String code, int message) {
        Reply reply = locationReply; locationReply = null;
        if (reply != null && dialog != null) dismissDialog();
        handler.removeCallbacks(locationTimeout);
        if (locationManager != null && locationListener != null) locationManager.removeUpdates(locationListener);
        locationListener = null; locationManager = null; locationProviders.clear();
        if (reply != null) {
            if (value != null) reply.success(value); else reply.error(code, message);
        }
    }

    private void share(JSONObject payload, Reply reply) {
        String text = string(payload, "text"), title = string(payload, "title"), url = string(payload, "url");
        if (text != null && text.length() > 12000 || title != null && title.length() > 120
                || url != null && (NativeURLPolicy.externalURL(url) == null || !url.startsWith("https:"))
                || (text == null || text.isEmpty()) && (url == null || url.isEmpty())) {
            reply.error("invalid", R.string.invalid_share); return;
        }
        String content = (text == null ? "" : text) + (url == null ? "" : "\n" + url);
        if (content.length() > 12000) { reply.error("invalid", R.string.invalid_share); return; }
        Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, content.trim());
        if (title != null) send.putExtra(Intent.EXTRA_SUBJECT, title);
        try {
            // Android chooser presentation cannot prove that another app transmitted the trip.
            startActivity(Intent.createChooser(send, getString(R.string.share_title)));
            JSONObject result = object("shared", false); result.put("presented", true); reply.success(result);
        } catch (ActivityNotFoundException | JSONException error) { reply.error("unavailable", R.string.invalid_share); }
    }

    private boolean openExternal(String value) {
        URI uri = NativeURLPolicy.externalURL(value);
        if (!trustedActive() || uri == null) return false;
        Intent intent = new Intent("tel".equals(uri.getScheme()) ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, Uri.parse(uri.toString()));
        if (NativeURLPolicy.isOrganicRoute(uri)) {
            // The official direct-download release has a separate Android package.
            for (String name : new String[] {"app.organicmaps", "app.organicmaps.web"}) {
                if (!trustedActive()) return false;
                intent.setPackage(name);
                try { startActivity(intent); return true; }
                catch (ActivityNotFoundException | SecurityException error) { /* Try the other official package. */ }
            }
            return false;
        }
        try { startActivity(intent); return true; }
        catch (ActivityNotFoundException | SecurityException error) { return false; }
    }

    private void requestReminder(JSONObject payload, Reply reply) {
        String title = string(payload, "title"), body = string(payload, "body");
        Object rawDelay = payload.opt("delaySeconds");
        double delay = rawDelay instanceof Number ? ((Number) rawDelay).doubleValue() : Double.NaN;
        if (!ReminderReceiver.validContent(title, body) || !Double.isFinite(delay) || delay < 5 || delay > 86400) {
            reply.error("invalid", R.string.invalid_reminder); return;
        }
        reminderReply = reply; reminderPayload = payload;
        handler.postDelayed(reminderTimeout, 28000);
        confirm(R.string.reminder_title, body + "\n\n" + getString(R.string.reminder_delay), R.string.reminder_button,
                () -> {
                    if (reminderReply != reply) return;
                    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                        permissionActive = true; requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATION_PERMISSION);
                    } else scheduleReminder();
                }, () -> finishReminder(null, "cancelled", R.string.cancelled));
    }
    private void scheduleReminder() {
        if (!trustedActive() || reminderReply == null || reminderPayload == null) { finishReminder(null, "cancelled", R.string.cancelled); return; }
        ReminderReceiver.createChannel(this);
        NotificationManager notifications = getSystemService(NotificationManager.class);
        if (!notifications.areNotificationsEnabled()
                || notifications.getNotificationChannel(ReminderReceiver.CHANNEL).getImportance() == NotificationManager.IMPORTANCE_NONE) {
            finishReminder(null, "denied", R.string.notifications_denied); return;
        }
        try {
            AlarmManager alarm = getSystemService(AlarmManager.class);
            android.app.PendingIntent pending = ReminderReceiver.pending(this, string(reminderPayload, "title"), string(reminderPayload, "body"));
            alarm.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP,
                    SystemClock.elapsedRealtime() + Math.round(reminderPayload.getDouble("delaySeconds") * 1000), pending);
            JSONObject result = object("scheduled", true);
            result.put("id", ReminderReceiver.CHANNEL).put("inexact", true);
            finishReminder(result, null, 0);
        } catch (SecurityException | IllegalStateException | JSONException error) { finishReminder(null, "unavailable", R.string.reminder_unavailable); }
    }
    private void finishReminder(JSONObject value, String code, int message) {
        Reply reply = reminderReply; reminderReply = null; reminderPayload = null;
        handler.removeCallbacks(reminderTimeout);
        if (reply != null && dialog != null) dismissDialog();
        if (reply != null) { if (value != null) reply.success(value); else reply.error(code, message); }
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults); permissionActive = false;
        if (!foreground && permissionSuspended && pageReady && web != null && NativeURLPolicy.trusts(web.getUrl(), origin)) {
            deferredPermission = requestCode; return;
        }
        completePermission(requestCode);
    }
    private void completePermission(int requestCode) {
        if (!trustedActive()) { finishLocation(null, "cancelled", R.string.cancelled); finishReminder(null, "cancelled", R.string.cancelled); return; }
        if (requestCode == LOCATION_PERMISSION && locationReply != null) {
            if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                    || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) beginLocation();
            else finishLocation(null, "denied", R.string.location_denied);
        }
        if (requestCode == NOTIFICATION_PERMISSION && reminderReply != null) {
            if (Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) scheduleReminder();
            else finishReminder(null, "denied", R.string.notifications_denied);
        }
    }

    private void revoke() {
        dismissDialog();
        finishLocation(null, "cancelled", R.string.cancelled);
        finishReminder(null, "cancelled", R.string.cancelled);
        gestureTime = 0;
        permissionSuspended = false; deferredPermission = 0;
        if (web != null && NativeURLPolicy.trusts(web.getUrl(), origin)) web.evaluateJavascript("window.__milorouteNativeRevoke?.()", null);
        channelGeneration++;
        if (nativePort != null) { try { nativePort.close(); } catch (IllegalStateException ignored) {} nativePort = null; }
    }
    @Override protected void onResume() {
        super.onResume(); foreground = true;
        applyTextSize();
        if (permissionSuspended && nativePort != null && trustedActive()) {
            permissionSuspended = false;
            try { nativePort.postMessage(new WebMessage("{\"ready\":true}")); } catch (IllegalStateException ignored) { revoke(); }
        }
        installBridge();
        if (deferredPermission != 0) { int request = deferredPermission; deferredPermission = 0; completePermission(request); }
    }
    @Override protected void onPause() {
        if(originMigration!=null)originMigration.onPause();
        if (permissionActive && trustedActive()) {
            // The system permission sheet may pause this activity without hiding its page.
            // Keep only the pending consent reply; no location listener starts until active again.
            permissionSuspended = true; gestureTime = 0;
            web.evaluateJavascript("window.__milorouteNativeSuspend?.()", null);
        } else revoke();
        foreground = false; super.onPause();
    }
    @Override protected void onStop() { revoke(); permissionActive = false; super.onStop(); }
    @Override protected void onDestroy() {
        if(originMigration!=null)originMigration.dispose();
        revoke(); handler.removeCallbacksAndMessages(null); hideStatus();
        if (web != null) { web.stopLoading(); root.removeView(web); web.destroy(); web = null; }
        super.onDestroy();
    }
    @Override public void onBackPressed() {
        handleBack();
    }
    private void handleBack() {
        if (dialog != null) { dismissDialog(); return; }
        if (web != null && web.canGoBack()) web.goBack(); else finish();
    }

    private final class Reply {
        final long id; final WebMessagePort port; final int generation; boolean settled;
        Reply(long id, WebMessagePort port, int generation) { this.id = id; this.port = port; this.generation = generation; }
        void success(JSONObject result) { send(object("result", result)); }
        void error(String code, int message) {
            JSONObject error = object("code", code);
            try { error.put("message", getString(message)); } catch (JSONException ignored) {}
            send(object("error", error));
        }
        void send(JSONObject value) {
            if (settled) return; settled = true;
            if (generation != channelGeneration || port != nativePort) return;
            try { value.put("id", id); port.postMessage(new WebMessage(value.toString())); }
            catch (JSONException | IllegalStateException ignored) {}
        }
    }

    private final class TrustedWebView extends WebView {
        private AccessibilityNodeProvider wrappedProvider, originalProvider;
        TrustedWebView() { super(MainActivity.this); }
        @Override public boolean onTouchEvent(MotionEvent event) {
            if (event.getActionMasked() == MotionEvent.ACTION_UP && trustedActive()) gestureTime = SystemClock.elapsedRealtime();
            return super.onTouchEvent(event);
        }
        @Override public boolean dispatchKeyEvent(KeyEvent event) {
            if (event.getAction() == KeyEvent.ACTION_UP && trustedActive()
                    && (event.getKeyCode() == KeyEvent.KEYCODE_ENTER || event.getKeyCode() == KeyEvent.KEYCODE_DPAD_CENTER || event.getKeyCode() == KeyEvent.KEYCODE_SPACE))
                gestureTime = SystemClock.elapsedRealtime();
            return super.dispatchKeyEvent(event);
        }
        @Override public boolean performAccessibilityAction(int action, Bundle arguments) {
            if (action == AccessibilityNodeInfo.ACTION_CLICK && trustedActive()) gestureTime = SystemClock.elapsedRealtime();
            return super.performAccessibilityAction(action, arguments);
        }
        @Override public AccessibilityNodeProvider getAccessibilityNodeProvider() {
            AccessibilityNodeProvider delegate = super.getAccessibilityNodeProvider();
            if (delegate == null) return null;
            if (delegate != originalProvider) {
                originalProvider = delegate;
                wrappedProvider = new AccessibilityNodeProvider() {
                    @Override public AccessibilityNodeInfo createAccessibilityNodeInfo(int id) { return delegate.createAccessibilityNodeInfo(id); }
                    @Override public List<AccessibilityNodeInfo> findAccessibilityNodeInfosByText(String text, int id) { return delegate.findAccessibilityNodeInfosByText(text, id); }
                    @Override public AccessibilityNodeInfo findFocus(int focus) { return delegate.findFocus(focus); }
                    @Override public boolean performAction(int id, int action, Bundle arguments) {
                        if (action == AccessibilityNodeInfo.ACTION_CLICK && trustedActive()) gestureTime = SystemClock.elapsedRealtime();
                        return delegate.performAction(id, action, arguments);
                    }
                    @Override public void addExtraDataToAccessibilityNodeInfo(int id, AccessibilityNodeInfo info, String key, Bundle arguments) {
                        delegate.addExtraDataToAccessibilityNodeInfo(id, info, key, arguments);
                    }
                };
            }
            return wrappedProvider;
        }
    }
}
