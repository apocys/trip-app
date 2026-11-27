package app.miloroute;

import android.Manifest;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.Notification;
import android.app.PendingIntent;
import android.app.NotificationManager;
import android.app.Instrumentation;
import android.app.KeyguardManager;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.location.Location;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.service.notification.StatusBarNotification;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.accessibility.AccessibilityNodeInfo;
import android.webkit.WebView;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.ArrayList;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

/** Passive by default; explicit emulator-only share-return scenario uses controlled UI input. */
public final class NativeRuntimeChecks extends Instrumentation {
    private Bundle arguments;
    private int checks;
    private MainActivity activity;

    @Override public void onCreate(Bundle arguments) {
        this.arguments = arguments == null ? new Bundle() : arguments;
        start();
    }
    private void check(boolean condition, String label) {
        if (!condition) throw new AssertionError(label);
        checks++;
        Bundle progress = new Bundle(); progress.putString("check", label); progress.putInt("checks", checks);
        sendStatus(0, progress);
    }
    private Object field(String name) throws Exception {
        Field value = MainActivity.class.getDeclaredField(name); value.setAccessible(true); return value.get(activity);
    }
    private Object call(String name) throws Exception {
        Method method = MainActivity.class.getDeclaredMethod(name); method.setAccessible(true); return method.invoke(activity);
    }
    private void inspect(Runnable assertion) {
        final Throwable[] failure = new Throwable[1];
        runOnMainSync(() -> { try { assertion.run(); } catch (Throwable error) { failure[0] = error; } });
        if (failure[0] != null) throw new AssertionError("Main-thread assertion failed", failure[0]);
    }
    private JSONObject state() {
        final JSONObject[] result = new JSONObject[1];
        inspect(() -> {
            try {
                WebView view = (WebView) field("web"); View overlay = (View) field("status");
                result[0] = new JSONObject().put("foreground", field("foreground")).put("pageReady", field("pageReady"))
                        .put("port", field("nativePort") != null).put("web", view != null)
                        .put("webVisible", view != null && view.isShown() && view.getWindowVisibility() == View.VISIBLE)
                        .put("windowFocused", view != null && view.hasWindowFocus())
                        .put("pageAccessible", view != null && view.getImportantForAccessibility() != View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS)
                        .put("pageFocusable", view != null && view.isFocusable())
                        .put("nativeOverlayVisible", overlay != null && overlay.isShown())
                        .put("nativeRetryVisible", hasRetryButton(overlay))
                        .put("pageProgress", view == null ? 0 : view.getProgress());
            }
            catch (Exception error) { throw new IllegalStateException(error); }
        });
        return result[0];
    }
    private boolean hasRetryButton(View view) { return retryButton(view) != null; }
    private View retryButton(View view) {
        if (view instanceof android.widget.Button && view.isShown()
                && getTargetContext().getString(R.string.retry).contentEquals(((android.widget.Button) view).getText())) return view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int index = 0; index < group.getChildCount(); index++) {
                View found = retryButton(group.getChildAt(index)); if (found != null) return found;
            }
        }
        return null;
    }
    private JSONObject fixtureReport() throws Exception {
        URL url = new URL(BuildConfig.APP_ORIGIN + "/report");
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(2000); connection.setReadTimeout(2000); connection.setInstanceFollowRedirects(false);
        try {
            if (connection.getResponseCode() != 200) return new JSONObject();
            try (InputStream input = connection.getInputStream(); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[1024]; int count;
                while ((count = input.read(buffer)) != -1) { bytes.write(buffer, 0, count); if (bytes.size() > 65536) throw new AssertionError("Fixture report too large"); }
                return new JSONObject(bytes.toString("UTF-8"));
            }
        } finally { connection.disconnect(); }
    }
    private JSONObject readPage(String expression) throws Exception {
        CountDownLatch completion = new CountDownLatch(1);
        final String[] value = new String[1];
        inspect(() -> {
            try { ((WebView) field("web")).evaluateJavascript("JSON.stringify(" + expression + ")",
                    result -> { value[0] = result; completion.countDown(); }); }
            catch (Exception error) { throw new IllegalStateException(error); }
        });
        if (!completion.await(5, TimeUnit.SECONDS)) throw new AssertionError("Read-only page inspection timed out");
        Object decoded = new JSONTokener(value[0]).nextValue();
        return new JSONObject(String.valueOf(decoded));
    }
    private void requirePositiveEnvironment() {
        check(BuildConfig.DEBUG && (getTargetContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0,
                "positive scenario is a debuggable local build");
        check("https://127.0.0.1:4444".equals(BuildConfig.APP_ORIGIN) && "127.0.0.1".equals(BuildConfig.APP_HOST),
                "positive scenario is restricted to the exact loopback HTTPS fixture");
        check(arguments.getString("emulator_serial", "").matches("emulator-[0-9]+")
                && ("ranchu".equals(Build.HARDWARE) || "goldfish".equals(Build.HARDWARE))
                && (Build.FINGERPRINT.startsWith("generic") || Build.MODEL.startsWith("sdk_gphone")),
                "positive scenario runs on a declared Android SDK emulator");
        check(getTargetContext().getSystemService(PowerManager.class).isInteractive()
                && !getTargetContext().getSystemService(KeyguardManager.class).isKeyguardLocked()
                && !getTargetContext().getSystemService(KeyguardManager.class).isDeviceLocked(),
                "positive scenario requires an already awake and unlocked emulator");
        check(getTargetContext().getResources().getIdentifier("fixture_network_security", "xml", "app.miloroute") != 0
                && getTargetContext().getResources().getIdentifier("fixture_ca", "raw", "app.miloroute") != 0,
                "positive scenario contains debug-only fixture trust resources");
    }
    private void requirePositiveFixture() throws Exception {
        JSONObject page = readPage("({origin:window.location.origin,marker:document.body.innerText.includes('TEST ONLY')})");
        check("https://127.0.0.1:4444".equals(page.optString("origin")) && page.optBoolean("marker"),
                "visible test page has the expected origin and TEST ONLY marker");
        JSONObject report = fixtureReport(), positive = report.optJSONObject("positive");
        check(report.optBoolean("testOnly") && "android-share-v1".equals(report.optString("fixture"))
                && positive != null && positive.optBoolean("testOnly") && "share-return".equals(positive.optString("scenario"))
                && "TEST ONLY".equals(positive.optString("marker")), "server identifies the isolated positive share fixture");
        check(positive.getJSONObject("share").optInt("calls", -1) == 0
                && positive.getJSONObject("haptic").optInt("calls", -1) == 0
                && positive.getJSONObject("share").isNull("result") && positive.getJSONObject("haptic").isNull("result"),
                "positive fixture started with no native action results");
    }
    private String activePackage() {
        AccessibilityNodeInfo root = getUiAutomation().getRootInActiveWindow();
        if (root == null) return "";
        try { CharSequence value = root.getPackageName(); return value == null ? "" : value.toString(); }
        finally { root.recycle(); }
    }
    private void requireVisibleNativePage() throws Exception {
        long deadline = SystemClock.elapsedRealtime() + 3000;
        JSONObject page;
        do {
            page = state();
            if (page.optBoolean("foreground") && page.optBoolean("pageReady") && page.optBoolean("webVisible")
                    && page.optBoolean("windowFocused") && !page.optBoolean("nativeOverlayVisible")) break;
            SystemClock.sleep(100);
        } while (SystemClock.elapsedRealtime() < deadline);
        check(page.optBoolean("foreground") && page.optBoolean("pageReady") && page.optBoolean("webVisible")
                && page.optBoolean("windowFocused") && !page.optBoolean("nativeOverlayVisible"),
                "native loading/error overlay is absent and the foreground WebView is visibly focused: " + page);
    }
    private void tapFixtureButton(String id) throws Exception {
        long deadline = SystemClock.elapsedRealtime() + 3000;
        String focused = "";
        do { focused = activePackage(); if ("app.miloroute".equals(focused)) break; SystemClock.sleep(100); }
        while (SystemClock.elapsedRealtime() < deadline);
        check("app.miloroute".equals(focused) && state().optBoolean("foreground"),
                "controlled tap targets only the foreground test app (active window: " + focused + ")");
        requireVisibleNativePage();
        JSONObject bounds = readPage("(() => { const button = document.getElementById('" + id + "');"
                + " const rect = button?.getBoundingClientRect(); return {visible:!!rect && rect.width>0 && rect.height>0 && rect.left>=0 && rect.top>=0 && rect.right<=innerWidth && rect.bottom<=innerHeight,"
                + " x:rect?.left+rect?.width/2,y:rect?.top+rect?.height/2,width:innerWidth}; })()");
        check(bounds.optBoolean("visible"), "fixture " + id + " button is visible above the fold");
        final float[] position = new float[2];
        inspect(() -> {
            try {
                WebView view = (WebView) field("web"); int[] offset = new int[2]; view.getLocationOnScreen(offset);
                float scale = view.getWidth() / (float) bounds.optDouble("width");
                position[0] = offset[0] + (float) bounds.optDouble("x") * scale;
                position[1] = offset[1] + (float) bounds.optDouble("y") * scale;
            } catch (Exception error) { throw new IllegalStateException(error); }
        });
        check(Float.isFinite(position[0]) && Float.isFinite(position[1]), "controlled tap coordinates are finite");
        tapPosition(position, id);
    }
    private void tapPosition(float[] position, String id) {
        long downTime = SystemClock.uptimeMillis();
        MotionEvent down = MotionEvent.obtain(downTime, downTime, MotionEvent.ACTION_DOWN, position[0], position[1], 0);
        down.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        try { check(getUiAutomation().injectInputEvent(down, true), "controlled " + id + " touch-down delivered"); }
        finally { down.recycle(); }
        SystemClock.sleep(60);
        MotionEvent up = MotionEvent.obtain(downTime, SystemClock.uptimeMillis(), MotionEvent.ACTION_UP, position[0], position[1], 0);
        up.setSource(InputDevice.SOURCE_TOUCHSCREEN);
        try { check(getUiAutomation().injectInputEvent(up, true), "controlled " + id + " touch-up delivered"); }
        finally { up.recycle(); }
    }
    private JSONObject waitPositive(boolean afterShare) throws Exception {
        long deadline = SystemClock.elapsedRealtime() + 12000;
        JSONObject positive = new JSONObject();
        do {
            JSONObject report = fixtureReport();
            if (report.optBoolean("testOnly") && "android-share-v1".equals(report.optString("fixture"))) {
                JSONObject value = report.optJSONObject("positive");
                if (value != null) positive = value;
            }
            JSONObject action = positive.optJSONObject(afterShare ? "share" : "haptic");
            if (action != null && action.optInt("calls") == 1 && !action.isNull("error"))
                throw new AssertionError("Positive " + (afterShare ? "share" : "haptic") + " failed: " + action.optString("error"));
            if (positive.optInt("readyCount") >= 2 && action != null && action.optInt("calls") == 1
                    && action.optJSONObject("result") != null) return positive;
            SystemClock.sleep(100);
        } while (SystemClock.elapsedRealtime() < deadline);
        throw new AssertionError("Positive fixture result/returned readiness did not arrive: " + positive);
    }
    private String capture(String filename) throws Exception {
        getUiAutomation().waitForIdle(300, 3000);
        Bitmap screenshot = getUiAutomation().takeScreenshot();
        check(screenshot != null, filename + " screenshot captured");
        File file = new File(getTargetContext().getCacheDir(), filename);
        try (FileOutputStream stream = new FileOutputStream(file)) {
            check(screenshot.compress(Bitmap.CompressFormat.PNG, 100, stream), filename + " screenshot written");
        } finally { screenshot.recycle(); }
        return file.getAbsolutePath();
    }
    private void awaitRenderedReturn(JSONObject accepted) throws Exception {
        long deadline = SystemClock.elapsedRealtime() + 3000;
        boolean matches = false;
        do {
            JSONObject rendered = readPage("(() => { try { return JSON.parse(document.getElementById('status')?.textContent || '{}'); } catch { return {}; } })()");
            JSONObject share = rendered.optJSONObject("share"), haptic = rendered.optJSONObject("haptic");
            JSONObject shared = share == null ? null : share.optJSONObject("result"), performed = haptic == null ? null : haptic.optJSONObject("result");
            matches = rendered.optInt("ready") >= 2 && share != null && share.optInt("calls") == 1 && share.isNull("error")
                    && shared != null && shared.optBoolean("presented") && shared.has("shared") && !shared.getBoolean("shared")
                    && haptic != null && haptic.optInt("calls") == 1 && haptic.isNull("error") && performed != null
                    && performed.opt("performed").equals(accepted.getJSONObject("haptic").getJSONObject("result").opt("performed"));
            if (!matches) SystemClock.sleep(100);
        } while (!matches && SystemClock.elapsedRealtime() < deadline);
        check(matches, "rendered fixture status matches the accepted share and post-return native reply");
        CountDownLatch drawn = new CountDownLatch(1);
        inspect(() -> {
            try {
                WebView view = (WebView) field("web");
                view.postVisualStateCallback(SystemClock.uptimeMillis(), new WebView.VisualStateCallback() {
                    @Override public void onComplete(long requestId) {
                        view.postOnAnimation(() -> view.postOnAnimation(drawn::countDown));
                    }
                });
            } catch (Exception error) { throw new IllegalStateException(error); }
        });
        check(drawn.await(5, TimeUnit.SECONDS), "updated WebView visual state settled before the final screenshot");
        requireVisibleNativePage();
    }
    private void verifyTerminalFailure(Bundle output) throws Exception {
        String missing = BuildConfig.APP_ORIGIN + "/test-only-missing";
        HttpURLConnection connection = (HttpURLConnection) new URL(missing).openConnection();
        connection.setConnectTimeout(2000); connection.setReadTimeout(2000); connection.setInstanceFollowRedirects(false);
        try { check(connection.getResponseCode() == 404, "separate same-origin fixture failure really returns HTTP404"); }
        finally { connection.disconnect(); }
        inspect(() -> {
            try { ((WebView) field("web")).loadUrl(missing); }
            catch (Exception error) { throw new IllegalStateException(error); }
        });
        long deadline = SystemClock.elapsedRealtime() + 8000;
        JSONObject terminal;
        do {
            terminal = state();
            if (terminal.optInt("pageProgress") == 100 && terminal.optBoolean("nativeRetryVisible")
                    && terminal.optBoolean("nativeOverlayVisible") && !terminal.optBoolean("pageReady") && !terminal.optBoolean("port")) break;
            SystemClock.sleep(100);
        } while (SystemClock.elapsedRealtime() < deadline);
        check(terminal.optInt("pageProgress") == 100 && terminal.optBoolean("nativeRetryVisible")
                && terminal.optBoolean("nativeOverlayVisible") && !terminal.optBoolean("pageReady") && !terminal.optBoolean("port"),
                "actual HTTP404 leaves a blocking native retry screen and revokes the channel: " + terminal
                        + " document=" + readPage("({url:location.href,title:document.title,body:document.body.innerText.slice(0,180),serviceWorkerControlled:!!navigator.serviceWorker?.controller})"));
        CountDownLatch settled = new CountDownLatch(1);
        inspect(() -> {
            try {
                WebView view = (WebView) field("web");
                view.postVisualStateCallback(SystemClock.uptimeMillis(), new WebView.VisualStateCallback() {
                    @Override public void onComplete(long requestId) {
                        view.postOnAnimation(() -> view.postOnAnimation(settled::countDown));
                    }
                });
            } catch (Exception error) { throw new IllegalStateException(error); }
        });
        check(settled.await(5, TimeUnit.SECONDS), "failed page commits visually before checking its native retry screen");
        terminal = state();
        check(terminal.optBoolean("foreground") && terminal.optBoolean("windowFocused") && terminal.optBoolean("nativeRetryVisible")
                && terminal.optBoolean("nativeOverlayVisible") && !terminal.optBoolean("pageReady") && !terminal.optBoolean("port"),
                "terminal failure stays blocking after visible commit and finished-load callbacks");
        check(!terminal.getBoolean("pageAccessible") && !terminal.getBoolean("pageFocusable"),
                "native recovery isolates the failed document from screen readers and keyboard navigation");
        output.putString("failureScreenshot", capture("android-native-error.png"));
        terminal.put("testOnly", true).put("statusCode", 404).put("path", "/test-only-missing");
        output.putString("failureReport", terminal.toString());
        check("app.miloroute".equals(activePackage()) && state().optBoolean("foreground"),
                "native Retry touch targets only the foreground test app");
        final float[] position = new float[2];
        inspect(() -> {
            try {
                View retry = retryButton((View) field("status"));
                check(retry != null && retry.isEnabled() && retry.getWidth() > 0 && retry.getHeight() > 0,
                        "exact native Retry button is visible and enabled");
                int[] offset = new int[2]; retry.getLocationOnScreen(offset);
                position[0] = offset[0] + retry.getWidth() / 2f;
                position[1] = offset[1] + retry.getHeight() / 2f;
            } catch (Exception error) { throw new IllegalStateException(error); }
        });
        tapPosition(position, "native Retry");
        deadline = SystemClock.elapsedRealtime() + 8000;
        boolean recovered;
        do {
            JSONObject page = state(), report = fixtureReport();
            recovered = page.optBoolean("pageReady") && page.optBoolean("port")
                    && report.optBoolean("testOnly") && "android-share-v1".equals(report.optString("fixture"))
                    && report.optBoolean("nativeReady");
            if (!recovered) SystemClock.sleep(100);
        } while (!recovered && SystemClock.elapsedRealtime() < deadline);
        check(recovered, "genuine native Retry returns to the fixture with a fresh ready bridge");
        requireVisibleNativePage();
        JSONObject restored = state();
        check(restored.getBoolean("pageAccessible") && restored.getBoolean("pageFocusable"),
                "successful retry restores the page to keyboard and accessibility navigation");
        JSONObject retryPage = readPage("({origin:location.origin,path:location.pathname,marker:document.body.innerText.includes('TEST ONLY')})");
        check(BuildConfig.APP_ORIGIN.equals(retryPage.optString("origin")) && "/".equals(retryPage.optString("path"))
                && retryPage.optBoolean("marker"), "Retry visibly recovered the expected TEST ONLY root page");
        output.putBoolean("retryRecovered", true);
    }
    private void shareReturn(Bundle output) throws Exception {
        requirePositiveFixture();
        tapFixtureButton("share");
        long deadline = SystemClock.elapsedRealtime() + 8000;
        String chooserPackage = "";
        do { chooserPackage = activePackage();
            if ("android".equals(chooserPackage) || "com.android.intentresolver".equals(chooserPackage)) break;
            SystemClock.sleep(100);
        } while (SystemClock.elapsedRealtime() < deadline);
        check("android".equals(chooserPackage) || "com.android.intentresolver".equals(chooserPackage),
                "actual Android share chooser became the active window");
        check(!state().optBoolean("foreground"), "test app paused while the share chooser is visible");
        output.putString("chooserScreenshot", capture("android-share-chooser.png"));
        long time = SystemClock.uptimeMillis();
        check(getUiAutomation().injectInputEvent(new KeyEvent(time, time, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_BACK, 0), true),
                "Back down dismisses only the verified share chooser");
        check(getUiAutomation().injectInputEvent(new KeyEvent(time, SystemClock.uptimeMillis(), KeyEvent.ACTION_UP, KeyEvent.KEYCODE_BACK, 0), true),
                "Back up completes chooser dismissal without choosing a recipient");
        JSONObject positive = waitPositive(true), share = positive.getJSONObject("share").getJSONObject("result");
        check(share.optBoolean("presented") && share.has("shared") && !share.getBoolean("shared"),
                "actual share promise reports presented true and shared false");
        JSONObject page = state();
        check(page.optBoolean("foreground") && page.optBoolean("pageReady") && page.optBoolean("port")
                && "app.miloroute".equals(waitActivePackage("app.miloroute")), "returned test app has a committed page and active native channel");
        check(positive.optInt("readyCount") >= 2, "returned page received a fresh native-ready event");
        tapFixtureButton("haptic");
        positive = waitPositive(false);
        check(positive.getJSONObject("haptic").getJSONObject("result").opt("performed") instanceof Boolean,
                "a real explicit action after return received an honest optional-haptic reply");
        awaitRenderedReturn(positive);
        output.putString("positiveReport", positive.toString());
        output.putString("screenshot", capture("android-share-return.png"));
        verifyTerminalFailure(output);
    }
    private void phase(String name) {
        Bundle progress = new Bundle(); progress.putString("phase", name); sendStatus(0, progress);
    }
    private JSONObject organicPositive(String scenario) throws Exception {
        JSONObject report = fixtureReport(), positive = report.optJSONObject("positive");
        if (!report.optBoolean("testOnly") || !"android-organic-v1".equals(report.optString("fixture"))
                || positive == null || !positive.optBoolean("testOnly") || !scenario.equals(positive.optString("scenario")))
            throw new AssertionError("Unexpected TEST ONLY Organic Maps report");
        return positive;
    }
    private JSONObject waitOrganicAction(String scenario, String name, int calls, int ready) throws Exception {
        long deadline = SystemClock.elapsedRealtime() + 8000;
        JSONObject positive = new JSONObject();
        do {
            positive = organicPositive(scenario);
            JSONObject action = positive.optJSONObject(name);
            if (action != null && action.optInt("calls") == calls && !action.isNull("error"))
                throw new AssertionError("Organic Maps " + name + " action failed: " + action.optString("error"));
            if (action != null && action.optInt("calls") == calls && action.optJSONObject("result") != null
                    && positive.optInt("readyCount") >= ready) return positive;
            SystemClock.sleep(100);
        } while (SystemClock.elapsedRealtime() < deadline);
        throw new AssertionError("Organic Maps action/returned readiness did not settle: " + positive);
    }
    private boolean organicInstalled(String name) throws Exception {
        if (!"app.organicmaps".equals(name) && !"app.organicmaps.web".equals(name))
            throw new AssertionError("Package inspection requires an exact official map package");
        // Read-only shell package inspection avoids Android11 caller package-visibility filtering.
        ParcelFileDescriptor descriptor = getUiAutomation().executeShellCommand("pm path " + name);
        try (InputStream input = new ParcelFileDescriptor.AutoCloseInputStream(descriptor); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[1024]; int count;
            while ((count = input.read(buffer)) != -1) {
                bytes.write(buffer,0,count); if (bytes.size() > 8192) throw new AssertionError("Package path readback exceeded its bound");
            }
            String value = bytes.toString("UTF-8").trim();
            if (value.isEmpty()) return false;
            for (String line : value.split("\\r?\\n")) if (!line.startsWith("package:/") || !line.endsWith(".apk"))
                throw new AssertionError("Package path readback did not identify an installed APK");
            return true;
        }
    }
    private String waitActivePackage(String expected) {
        long deadline = SystemClock.elapsedRealtime() + 8000;
        String actual;
        do { actual = activePackage(); if (expected.equals(actual)) return actual; SystemClock.sleep(100); }
        while (SystemClock.elapsedRealtime() < deadline);
        return actual;
    }
    private JSONObject denyOrganicFirstLocation(String organicPackage, Bundle output) throws Exception {
        AccessibilityServiceInfo service = getUiAutomation().getServiceInfo();
        service.flags |= AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS;
        getUiAutomation().setServiceInfo(service); getUiAutomation().clearCache();
        AccessibilityNodeInfo window = getUiAutomation().getRootInActiveWindow(), button = null;
        try {
            String owner = window == null || window.getPackageName() == null ? "" : window.getPackageName().toString();
            check(window != null && ("com.google.android.permissioncontroller".equals(owner) || "com.android.permissioncontroller".equals(owner))
                    && (containsText(window,"Allow Organic Maps to access this device’s location?")
                        || containsText(window,"Allow Organic Maps to access this device's location?")),
                    "optional first-launch window is the exact Organic Maps OS location prompt");
            for (String namespace : new String[]{"com.google.android.permissioncontroller","com.android.permissioncontroller"}) {
                java.util.List<AccessibilityNodeInfo> nodes = window.findAccessibilityNodeInfosByViewId(namespace + ":id/permission_deny_button");
                for (AccessibilityNodeInfo node : nodes) {
                    String text = node.getText() == null ? "" : node.getText().toString();
                    if (button == null && node.isVisibleToUser() && node.isEnabled() && node.isClickable()
                            && ("Don’t allow".equals(text) || "Don't allow".equals(text))) button = node;
                    else node.recycle();
                }
            }
            check(button != null, "only the exact visible enabled OS Don't allow button may be touched");
            String id = button.getViewIdResourceName(), text = button.getText().toString();
            output.putString("organicPermissionScreenshot",capture("android-organic-location-prompt.png"));
            check(owner.equals(activePackage()) && button.refresh() && button.isVisibleToUser() && button.isEnabled() && button.isClickable()
                    && id.equals(button.getViewIdResourceName()) && text.contentEquals(button.getText())
                    && (containsText(window,"Allow Organic Maps to access this device’s location?")
                        || containsText(window,"Allow Organic Maps to access this device's location?")),
                    "exact Organic Maps location denial remains visible immediately before genuine touch");
            Rect bounds = new Rect(); button.getBoundsInScreen(bounds);
            check(!bounds.isEmpty() && bounds.left >= 0 && bounds.top >= 0, "OS denial has measured visible screen bounds");
            tapPosition(new float[]{bounds.exactCenterX(),bounds.exactCenterY()},"Organic Maps OS location denial");
            check(organicPackage.equals(waitActivePackage(organicPackage)), "denying optional location returns to the exact installed Organic Maps package");
            return new JSONObject().put("observed",true).put("denied",true).put("controller",owner).put("buttonId",id)
                    .put("buttonText",text).put("appPackage",organicPackage).put("permission","location");
        } finally { if (button != null) button.recycle(); if (window != null) window.recycle(); }
    }
    private void organicHandoff(Bundle output, String scenario) throws Exception {
        boolean installed = "organic-return".equals(scenario);
        check("emulator-5556".equals(arguments.getString("emulator_serial")) && Build.VERSION.SDK_INT == 36
                && "miloroute_maps_qa_20261002".equals(arguments.getString("avd_name")),
                "map scenario requires the exact exclusively owned API36 disposable AVD");
        String organicPackage = arguments.getString("organic_package", "app.organicmaps");
        check("app.organicmaps".equals(organicPackage) || "app.organicmaps.web".equals(organicPackage),
                "installed map package is in the exact official allowlist");
        check(!organicInstalled("app.organicmaps") && (installed ? "app.organicmaps.web".equals(organicPackage) && organicInstalled(organicPackage) : !organicInstalled("app.organicmaps.web")),
                installed ? "declared official Organic Maps package is really installed" : "both official Organic Maps packages are absent");
        requireVisibleNativePage();
        JSONObject visible = readPage("({origin:location.origin,marker:document.body.innerText.includes('TEST ONLY')})");
        check(BuildConfig.APP_ORIGIN.equals(visible.optString("origin")) && visible.optBoolean("marker"),
                "visible Organic Maps fixture has exact trusted origin and TEST ONLY marker");
        JSONObject positive = organicPositive(scenario);
        JSONArray legs = positive.getJSONArray("legs");
        check(legs.length() == 2 && positive.optInt("readyCount") >= 1
                && positive.getJSONObject("first").optInt("calls") == 0 && positive.getJSONObject("second").optInt("calls") == 0
                && positive.getJSONObject("haptic").optInt("calls") == 0, "map fixture starts with two ordered legs and no native actions");
        String[] labels = {"Tour Eiffel, Paris", "Arc de Triomphe, Paris", "Musée du Louvre, Paris"};
        String[] coordinates = {"48.8584,2.2945", "48.8738,2.295", "48.8606,2.3364"};
        String[] urls = new String[2];
        for (int index = 0; index < 2; index++) {
            JSONObject leg = legs.getJSONObject(index); urls[index] = leg.getString("url");
            android.net.Uri uri = android.net.Uri.parse(urls[index]);
            check("https".equals(uri.getScheme()) && "omaps.app".equals(uri.getHost()) && "/route".equals(uri.getPath())
                    && uri.getPort() == -1 && uri.getFragment() == null && uri.getUserInfo() == null
                    && coordinates[index].equals(uri.getQueryParameter("sll")) && coordinates[index + 1].equals(uri.getQueryParameter("dll"))
                    && labels[index].equals(uri.getQueryParameter("saddr")) && labels[index + 1].equals(uri.getQueryParameter("daddr"))
                    && "vehicle".equals(uri.getQueryParameter("type")) && uri.getQueryParameterNames().size() == 5
                    && labels[index].equals(leg.getJSONObject("origin").optString("label"))
                    && labels[index + 1].equals(leg.getJSONObject("destination").optString("label")),
                    "fixture leg " + (index + 1) + " preserves the exact public-landmark route order");
        }
        final ArrayList<Intent> attempts = new ArrayList<>();
        Instrumentation.ActivityMonitor monitor = new Instrumentation.ActivityMonitor() {
            @Override public Instrumentation.ActivityResult onStartActivity(Intent intent) {
                synchronized (attempts) { attempts.add(new Intent(intent)); }
                return null; // Observe the genuine dispatch; never intercept, block or fabricate a result.
            }
        };
        JSONArray dispatched = new JSONArray(), observations = new JSONArray();
        JSONObject screenshots = new JSONObject();
        JSONObject permissionDenial = new JSONObject().put("observed",false).put("denied",false);
        addMonitor(monitor);
        try {
            int ready = positive.optInt("readyCount");
            int count = installed ? 2 : 1;
            for (int index = 0; index < count; index++) {
                final int leg = index + 1;
                int before;
                synchronized (attempts) { before = attempts.size(); }
                int generation = ((Integer) field("channelGeneration")).intValue();
                tapFixtureButton(index == 0 ? "organic-first" : "organic-second");
                if (installed) {
                    String openedPackage = waitActivePackage(organicPackage);
                    if (index == 0 && ("com.google.android.permissioncontroller".equals(openedPackage) || "com.android.permissioncontroller".equals(openedPackage))) {
                        permissionDenial = denyOrganicFirstLocation(organicPackage,output);
                        openedPackage = activePackage();
                    }
                    check(organicPackage.equals(openedPackage), "actual installed Organic Maps is foreground for leg " + leg);
                    long deadline = SystemClock.elapsedRealtime() + 3000;
                    JSONObject paused;
                    do { paused = state(); if (!paused.optBoolean("foreground") && !paused.optBoolean("port")) break; SystemClock.sleep(100); }
                    while (SystemClock.elapsedRealtime() < deadline);
                    check(!paused.optBoolean("foreground") && !paused.optBoolean("port") && ((Long) field("gestureTime")) == 0L,
                            "map departure genuinely paused Miloroute and revoked its channel for leg " + leg);
                    screenshots.put(index == 0 ? "first" : "second", capture("android-organic-leg-" + leg + ".png"));
                    phase("organic-leg-" + leg + "-opened");
                    SystemClock.sleep(1200); // Keep the observed window available for the host's actual OS task readback.
                    check(organicPackage.equals(activePackage()), "one Back will target only the verified Organic Maps window");
                    long time = SystemClock.uptimeMillis();
                    check(getUiAutomation().injectInputEvent(new KeyEvent(time,time,KeyEvent.ACTION_DOWN,KeyEvent.KEYCODE_BACK,0),true),
                            "verified Organic Maps Back down delivered for leg " + leg);
                    check(getUiAutomation().injectInputEvent(new KeyEvent(time,SystemClock.uptimeMillis(),KeyEvent.ACTION_UP,KeyEvent.KEYCODE_BACK,0),true),
                            "verified Organic Maps Back up delivered for leg " + leg);
                    check("app.miloroute".equals(waitActivePackage("app.miloroute")), "one genuine Back returned to Miloroute for leg " + leg);
                    requireVisibleNativePage();
                    positive = waitOrganicAction(scenario,index == 0 ? "first" : "second",1,ready + 1);
                    check(positive.getJSONObject(index == 0 ? "first" : "second").getJSONObject("result").optBoolean("opened"),
                            "genuine map dispatch returned opened true for leg " + leg);
                    ready = positive.optInt("readyCount");
                    observations.put(new JSONObject().put("leg",leg).put("opened",paused).put("returned",state()).put("activePackage",organicPackage));
                } else {
                    positive = waitOrganicAction(scenario,"first",1,ready);
                    JSONObject reply = positive.getJSONObject("first").getJSONObject("result");
                    check(reply.has("opened") && !reply.getBoolean("opened"), "absent installed map returns opened false without a browser fallback");
                    requireVisibleNativePage();
                    check("app.miloroute".equals(activePackage()) && ((Integer) field("channelGeneration")).intValue() == generation
                            && positive.optInt("readyCount") == ready, "missing map keeps the original foreground page and native channel");
                    observations.put(new JSONObject().put("leg",leg).put("returned",state()));
                }
                synchronized (attempts) {
                    int added = attempts.size() - before;
                    check(added == 2 && "app.organicmaps".equals(attempts.get(before).getPackage())
                            && "app.organicmaps.web".equals(attempts.get(before + 1).getPackage()),
                            "map leg " + leg + " tries the absent standard package then the exact official web package only");
                    for (int position = before; position < attempts.size(); position++) {
                        Intent attempt = attempts.get(position); String target = attempt.getPackage();
                        check(Intent.ACTION_VIEW.equals(attempt.getAction()) && urls[index].equals(attempt.getDataString())
                                && ("app.organicmaps".equals(target) || "app.organicmaps.web".equals(target)),
                                "actual unblocked intent preserves the exact route URI and official map package");
                        dispatched.put(new JSONObject().put("leg",leg).put("action",attempt.getAction()).put("package",target).put("url",attempt.getDataString()));
                    }
                    if (installed) check(organicPackage.equals(attempts.get(attempts.size()-1).getPackage()), "final dispatch targets the actually foreground installed package");
                }
                tapFixtureButton("organic-haptic");
                positive = waitOrganicAction(scenario,"haptic",leg,ready);
                check(positive.getJSONObject("haptic").getJSONObject("result").opt("performed") instanceof Boolean,
                        "separate genuine native action works after map attempt " + leg);
            }
            JSONObject rendered = readPage("JSON.parse(document.getElementById('status').textContent)");
            check(rendered.optInt("readyCount") == positive.optInt("readyCount")
                    && rendered.getJSONObject("haptic").optInt("calls") == (installed ? 2 : 1)
                    && rendered.getJSONObject("first").getJSONObject("result").getBoolean("opened") == installed
                    && (!installed || rendered.getJSONObject("second").getJSONObject("result").getBoolean("opened")),
                    "visible fixture results match the genuine map and post-return native replies");
            String expectedVisible = installed ? "Both map legs opened · Native return checked" : "Map app missing · Native return checked";
            JSONObject visibleResult = readPage("({text:document.getElementById('result').textContent})");
            check(expectedVisible.equals(visibleResult.optString("text")), "visible compact result honestly describes map launch and native return");
            CountDownLatch drawn = new CountDownLatch(1);
            inspect(() -> {
                try {
                    WebView view = (WebView) field("web");
                    view.postVisualStateCallback(SystemClock.uptimeMillis(),new WebView.VisualStateCallback() {
                        @Override public void onComplete(long requestId) { view.postOnAnimation(() -> view.postOnAnimation(drawn::countDown)); }
                    });
                } catch (Exception error) { throw new IllegalStateException(error); }
            });
            check(drawn.await(5,TimeUnit.SECONDS), "returned map fixture visual state settled before the final screenshot");
            requireVisibleNativePage();
            positive.put("dispatches",dispatched).put("nativeObservations",observations).put("installedApp",installed).put("launchOnly",true)
                    .put("permissionDenial",permissionDenial).put("permissionsDenied",permissionDenial.optBoolean("denied") ? 1 : 0);
            output.putString("positiveReport",positive.toString());
            if (installed) output.putString("organicScreenshots",screenshots.toString());
            output.putString("screenshot",capture(installed ? "android-organic-return.png" : "android-organic-absent.png"));
        } finally { removeMonitor(monitor); }
    }
    private void requireDeviceEnvironment() {
        check("emulator-5556".equals(arguments.getString("emulator_serial")) && Build.VERSION.SDK_INT >= 35 && Build.VERSION.SDK_INT <= 36,
                "permission scenario is restricted to the exclusively owned disposable API35/36 emulator5556");
        for (String permission : new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.POST_NOTIFICATIONS})
            check(getTargetContext().checkSelfPermission(permission) == PackageManager.PERMISSION_DENIED,
                    "fresh disposable app permission starts denied: " + permission);
        check(getTargetContext().getSystemService(NotificationManager.class).getActiveNotifications().length == 0,
                "fresh disposable app has no active notification");
    }
    private JSONObject devicePositive() throws Exception {
        JSONObject report = fixtureReport();
        check(report.optBoolean("testOnly") && "android-capabilities-v1".equals(report.optString("fixture")),
                "server identifies the isolated location/reminder fixture");
        return report.getJSONObject("positive");
    }
    private void acceptNativeConsent(int titleId, int buttonId, String screenshotField, String filename, Bundle output) throws Exception {
        long deadline = SystemClock.elapsedRealtime() + 3000;
        final float[] position = new float[2]; final boolean[] ready = {false};
        do {
            inspect(() -> {
                try {
                    AlertDialog consent = (AlertDialog) field("dialog");
                    if (consent == null || !consent.isShowing()) return;
                    android.widget.Button button = consent.getButton(AlertDialog.BUTTON_POSITIVE);
                    android.widget.TextView title = consent.findViewById(getTargetContext().getResources().getIdentifier("alertTitle", "id", "android"));
                    if (button == null || !button.isShown() || !button.isEnabled() || button.getWidth() <= 0 || button.getHeight() <= 0 || title == null
                            || !getTargetContext().getString(titleId).contentEquals(title.getText())
                            || !getTargetContext().getString(buttonId).contentEquals(button.getText())) return;
                    int[] offset = new int[2]; button.getLocationOnScreen(offset);
                    position[0] = offset[0] + button.getWidth()/2f; position[1] = offset[1] + button.getHeight()/2f; ready[0] = true;
                } catch (Exception error) { throw new IllegalStateException(error); }
            });
            if (!ready[0]) SystemClock.sleep(50);
        } while (!ready[0] && SystemClock.elapsedRealtime() < deadline);
        check(ready[0] && "app.miloroute".equals(activePackage()) && state().optBoolean("foreground"),
                "exact in-app consent title and positive button are visible in the foreground test app");
        output.putString(screenshotField, capture(filename));
        inspect(() -> {
            try {
                AlertDialog consent = (AlertDialog) field("dialog");
                android.widget.Button button = consent == null ? null : consent.getButton(AlertDialog.BUTTON_POSITIVE);
                check(consent != null && consent.isShowing() && button != null && button.isShown() && button.isEnabled()
                        && button.getWidth() > 0 && button.getHeight() > 0,
                        "native consent button retains measured visible bounds immediately before touch");
                int[] offset = new int[2]; button.getLocationOnScreen(offset);
                position[0] = offset[0] + button.getWidth()/2f; position[1] = offset[1] + button.getHeight()/2f;
            } catch (Exception error) { throw new IllegalStateException(error); }
        });
        check("app.miloroute".equals(activePackage()), "consent touch still targets only the exact native app window");
        tapPosition(position, "native consent");
    }
    private boolean containsText(AccessibilityNodeInfo node, String text) {
        if (node.getText() != null && node.getText().toString().contains(text)) return true;
        for (int index=0; index<node.getChildCount(); index++) {
            AccessibilityNodeInfo child=node.getChild(index); if(child==null)continue;
            try { if(containsText(child,text))return true; } finally {child.recycle();}
        }
        return false;
    }
    private void tapPermissionButton(String id, boolean skipSelected, Bundle output, String screenshotField, String filename) throws Exception {
        AccessibilityServiceInfo service = getUiAutomation().getServiceInfo();
        service.flags |= AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS;
        getUiAutomation().setServiceInfo(service);
        getUiAutomation().clearCache();
        long deadline=SystemClock.elapsedRealtime()+3000;
        AccessibilityNodeInfo window=null, button=null; String owner="";
        do {
            if(window!=null)window.recycle(); window=getUiAutomation().getRootInActiveWindow();
            owner=window==null||window.getPackageName()==null?"":window.getPackageName().toString();
            if (("com.google.android.permissioncontroller".equals(owner)||"com.android.permissioncontroller".equals(owner))
                    && containsText(window,getTargetContext().getString(R.string.app_name))) {
                for (String namespace : new String[]{"com.google.android.permissioncontroller", "com.android.permissioncontroller"}) {
                    java.util.List<AccessibilityNodeInfo> nodes=window.findAccessibilityNodeInfosByViewId(namespace+":id/"+id);
                    for(AccessibilityNodeInfo node:nodes) {
                        if(button==null && node.isVisibleToUser() && node.isEnabled())button=node; else node.recycle();
                    }
                }
            }
            if(button==null)SystemClock.sleep(50);
        } while(button==null&&SystemClock.elapsedRealtime()<deadline);
        try {
            check(button!=null,"exact Android permission button is visible for Miloroute only: "+id+" owner="+owner);
            if (output != null) {
                SystemClock.sleep(150);
                output.putString(screenshotField,capture(filename));
            }
            check(owner.equals(activePackage()) && button.refresh() && button.isVisibleToUser() && button.isEnabled(),
                    "same exact permission controller button remains visible immediately before touch");
            Rect bounds=new Rect();button.getBoundsInScreen(bounds);
            check(!bounds.isEmpty(),"permission button has visible screen bounds");
            if(!skipSelected||!button.isChecked())tapPosition(new float[]{bounds.exactCenterX(),bounds.exactCenterY()},"OS "+id);
        } finally {if(button!=null)button.recycle();if(window!=null)window.recycle();}
    }
    private JSONObject waitDeviceAction(String name) throws Exception { return waitDeviceAction(name,1); }
    private JSONObject waitDeviceAction(String name, int expectedCalls) throws Exception {
        long deadline=SystemClock.elapsedRealtime()+12000;JSONObject positive=new JSONObject();
        do {
            JSONObject report=fixtureReport();
            if(report.optBoolean("testOnly")&&"android-capabilities-v1".equals(report.optString("fixture")))positive=report.getJSONObject("positive");
            JSONObject action=positive.optJSONObject(name);
            if(action!=null&&action.optInt("calls")==expectedCalls&&!action.isNull("error"))throw new AssertionError("Native "+name+" rejected: "+action);
            if(action!=null&&action.optInt("calls")==expectedCalls&&action.optJSONObject("result")!=null)return positive;
            SystemClock.sleep(100);
        }while(SystemClock.elapsedRealtime()<deadline);
        throw new AssertionError("Native "+name+" did not complete: "+positive+" state="+state());
    }
    private void settleDevicePage() throws Exception {
        CountDownLatch settled=new CountDownLatch(1);
        inspect(()->{try {WebView view=(WebView)field("web");view.postVisualStateCallback(SystemClock.uptimeMillis(),new WebView.VisualStateCallback(){
            @Override public void onComplete(long id){view.postOnAnimation(()->view.postOnAnimation(settled::countDown));}
        });}catch(Exception error){throw new IllegalStateException(error);}});
        check(settled.await(5,TimeUnit.SECONDS),"simulated device result page settled visually");requireVisibleNativePage();
    }
    private void locationReminder(Bundle output, boolean cancellation) throws Exception {
        JSONObject positive=devicePositive(),simulated=positive.getJSONObject("simulatedLocation");
        check(positive.optBoolean("testOnly")&&(cancellation?"reminder-cancel":"location-reminder").equals(positive.optString("scenario"))&&"TEST ONLY".equals(positive.optString("marker"))
                &&simulated.optBoolean("simulated")&&"Android emulator GPS injection".equals(simulated.optString("source"))
                &&simulated.optDouble("latitude")==48.8584&&simulated.optDouble("longitude")==2.2945,
                "fixture explicitly labels the simulated public-landmark fix");
        check(positive.getJSONObject("location").optInt("calls")==0&&positive.getJSONObject("reminder").optInt("calls")==0,
                "location and reminder started with no passive actions");
        JSONObject page=readPage("({origin:location.origin,marker:document.body.innerText.includes('TEST ONLY'),simulated:document.body.innerText.includes('SIMULATED')})");
        check(BuildConfig.APP_ORIGIN.equals(page.optString("origin"))&&page.optBoolean("marker")&&page.optBoolean("simulated"),
                "foreground device fixture visibly identifies TEST ONLY SIMULATED use");
        long started=System.currentTimeMillis();
        tapFixtureButton("location");
        acceptNativeConsent(R.string.location_title,R.string.location_button,"locationConsentScreenshot","android-location-consent.png",output);
        long permissionStartedNanos=SystemClock.elapsedRealtimeNanos();
        tapPermissionButton("permission_location_accuracy_radio_fine",true,output,"locationPermissionScreenshot","android-location-permission.png");
        tapPermissionButton("permission_allow_one_time_button",false,null,null,null);
        long deadline=SystemClock.elapsedRealtime()+4000;final boolean[] listening={false};
        do {
            inspect(()->{try{listening[0]=field("locationListener")!=null&&field("locationReply")!=null&&Boolean.TRUE.equals(field("foreground"));}
                catch(Exception error){throw new IllegalStateException(error);}});
            if(!listening[0])SystemClock.sleep(50);
        }while(!listening[0]&&SystemClock.elapsedRealtime()<deadline);
        check(listening[0]&&getTargetContext().checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED,
                "real precise one-time permission resumed the pending native location listener");
        inspect(()->{try{
            check((Long)field("locationStartedNanos")>=permissionStartedNanos,
                    "fresh-fix acquisition clock starts after the OS permission interaction");
            check(!((java.util.List<?>)field("locationProviders")).isEmpty(),"acquisition records its active providers");
        }catch(Exception error){throw new IllegalStateException(error);}});
        phase("location-listening");
        positive=waitDeviceAction("location");JSONObject location=positive.getJSONObject("location").getJSONObject("result");
        check(Math.abs(location.optDouble("latitude")-48.8584)<0.0001&&Math.abs(location.optDouble("longitude")-2.2945)<0.0001
                &&Double.isFinite(location.optDouble("accuracy"))&&location.optDouble("accuracy")>=0
                &&location.optLong("timestamp")>=started&&location.optLong("timestamp")<=System.currentTimeMillis(),
                "real LocationManager callback returned the newly injected simulated Eiffel Tower fix");
        inspect(()->{try{check(field("locationListener")==null&&field("locationReply")==null&&field("locationManager")==null
                &&((java.util.List<?>)field("locationProviders")).isEmpty(),
                "successful one-shot fix removed listener and pending reply");}catch(Exception error){throw new IllegalStateException(error);}});
        requireVisibleNativePage();
        JSONObject payload=positive.getJSONObject("reminder").getJSONObject("payload");
        String title=payload.getString("title"),body=payload.getString("body");
        check(title.startsWith("TEST ONLY local reminder ")&&body.startsWith("TEST ONLY ")&&payload.optDouble("delaySeconds")== (cancellation?60:5),
                "local reminder content and delay are isolated TEST ONLY values");
        tapFixtureButton("reminder");
        acceptNativeConsent(R.string.reminder_title,R.string.reminder_button,"reminderConsentScreenshot","android-reminder-consent.png",output);
        tapPermissionButton("permission_allow_button",false,output,"reminderPermissionScreenshot","android-reminder-permission.png");
        positive=waitDeviceAction("reminder");JSONObject scheduled=positive.getJSONObject("reminder").getJSONObject("result");
        check(getTargetContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED
                &&scheduled.optBoolean("scheduled")&&scheduled.optBoolean("inexact")&&ReminderReceiver.CHANNEL.equals(scheduled.optString("id")),
                "real notification permission returned honest scheduled and inexact reminder status");
        phase("reminder-scheduled");
        if(cancellation) { cancelReminderScenario(output,positive,started);return; }
        NotificationManager manager=getTargetContext().getSystemService(NotificationManager.class);
        StatusBarNotification delivered=null;deadline=SystemClock.elapsedRealtime()+80000;
        do {
            for(StatusBarNotification notification:manager.getActiveNotifications()) {
                Notification value=notification.getNotification();
                if("app.miloroute".equals(notification.getPackageName())&&notification.getId()==ReminderReceiver.ID
                        &&ReminderReceiver.CHANNEL.equals(value.getChannelId())&&title.equals(value.extras.getString(Notification.EXTRA_TITLE))
                        &&body.equals(value.extras.getString(Notification.EXTRA_TEXT))&&notification.getPostTime()>=started
                        &&value.contentIntent!=null&&"app.miloroute".equals(value.contentIntent.getCreatorPackage()))delivered=notification;
            }
            if(delivered==null)SystemClock.sleep(200);
        }while(delivered==null&&SystemClock.elapsedRealtime()<deadline);
        output.putBoolean("deliveryObserved",delivered!=null);
        output.putString("positiveReport",positive.toString());
        JSONObject delivery=new JSONObject().put("testOnly",true).put("scheduled",true).put("inexact",true)
                .put("deliveryObserved",delivered!=null).put("observationSeconds",80);
        if(delivered!=null) {
            check(delivered.getId()==ReminderReceiver.ID,"actual matching local notification delivery observed without forcing a receiver");
            delivery.put("postTime",delivered.getPostTime()).put("channel",delivered.getNotification().getChannelId())
                    .put("title",title).put("body",body);
            manager.cancel(ReminderReceiver.ID);
            check(manager.getActiveNotifications().length==0,"only the matching TEST ONLY notification was cleaned up");
        }
        output.putString("deliveryReport",delivery.toString());
        JSONObject rendered=readPage("(() => { try{return JSON.parse(document.getElementById('status').textContent)}catch{return {}} })()");
        check(rendered.getJSONObject("location").getJSONObject("result").toString().equals(positive.getJSONObject("location").getJSONObject("result").toString())
                &&rendered.getJSONObject("reminder").getJSONObject("result").optBoolean("scheduled"),
                "rendered simulated fixture status matches real location and reminder results");
        settleDevicePage();output.putString("screenshot",capture("android-location-reminder.png"));
        output.putString("result",delivered!=null?"PASS":"SCHEDULED_ONLY");
    }
    private String reminderToken() {
        return getTargetContext().getSharedPreferences(ReminderReceiver.STORE,android.content.Context.MODE_PRIVATE).getString(ReminderReceiver.TOKEN,null);
    }
    private void requireReminderCleared(JSONObject positive, String action, int calls) throws Exception {
        JSONObject entry=positive.getJSONObject(action),result=entry.getJSONObject("result");
        check(entry.optInt("calls")==calls&&entry.isNull("error")&&result.optBoolean("cleared")
                &&ReminderReceiver.CHANNEL.equals(result.optString("id")),"genuine "+action+" returned the fixed cleared reminder identity");
        check(reminderToken()==null,"cancellation durably removed the active generation");
        PendingIntent pending=PendingIntent.getBroadcast(getTargetContext(),ReminderReceiver.ID,
                new Intent(getTargetContext(),ReminderReceiver.class).setAction(ReminderReceiver.ACTION),
                PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
        check(pending==null,"fixed local reminder PendingIntent no longer exists");
        check(getTargetContext().getSystemService(NotificationManager.class).getActiveNotifications().length==0,
                "cancellation removed only the isolated app's active local notification");
        inspect(()->{try{check(field("dialog")==null&&field("reminderReply")==null&&field("locationReply")==null,
                "clear requested no permission or consent and started no unrelated location action");}
            catch(Exception error){throw new IllegalStateException(error);}});
        check(getTargetContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED,
                "clear did not change the granted notification permission");
    }
    private void cancelReminderScenario(Bundle output, JSONObject beforeReload, long started) throws Exception {
        String firstToken=reminderToken();long scheduledAt=SystemClock.elapsedRealtime();
        check(firstToken!=null&&!firstToken.isEmpty(),"scheduled reminder persisted an opaque active generation");
        output.putString("positiveReport",beforeReload.toString());
        inspect(()->{try{((WebView)field("web")).reload();}catch(Exception error){throw new IllegalStateException(error);}});
        SystemClock.sleep(200);configuredPage();requireVisibleNativePage();
        JSONObject positive=devicePositive();
        check("reminder-cancel".equals(positive.optString("scenario"))&&positive.getJSONObject("location").optInt("calls")==0
                &&positive.getJSONObject("reminder").optInt("calls")==0&&firstToken.equals(reminderToken()),
                "page reload kept the pending native reminder with fresh page action counters");
        tapFixtureButton("cancel-before");positive=waitDeviceAction("cancelBefore");requireReminderCleared(positive,"cancelBefore",1);
        check(SystemClock.elapsedRealtime()-scheduledAt<60000,"real clear completed before the original 60-second due time");
        phase("reminder-cleared-before-due");
        tapFixtureButton("cancel-before");positive=waitDeviceAction("cancelBefore",2);requireReminderCleared(positive,"cancelBefore",2);
        JSONObject payload=positive.getJSONObject("reminderDelivered").getJSONObject("payload");
        String title=payload.getString("title"),body=payload.getString("body");
        check(title.startsWith("TEST ONLY delivered reminder ")&&body.equals("TEST ONLY local delivery cancellation check.")
                &&payload.optInt("delaySeconds")==5,"replacement delivery content is isolated TEST ONLY five-second data");
        tapFixtureButton("reminder-deliver");
        acceptNativeConsent(R.string.reminder_title,R.string.reminder_button,"replacementConsentScreenshot","android-reminder-replacement-consent.png",output);
        positive=waitDeviceAction("reminderDelivered");JSONObject scheduled=positive.getJSONObject("reminderDelivered").getJSONObject("result");
        check(scheduled.optBoolean("scheduled")&&scheduled.optBoolean("inexact")&&ReminderReceiver.CHANNEL.equals(scheduled.optString("id")),
                "genuine replacement scheduling returned honest inexact status");
        check(reminderToken()!=null&&!firstToken.equals(reminderToken()),"new reminder generation differs from the canceled broadcast generation");
        phase("reminder-delivery-scheduled");
        NotificationManager manager=getTargetContext().getSystemService(NotificationManager.class);
        StatusBarNotification delivered=null;long deadline=SystemClock.elapsedRealtime()+80000;
        do {
            for(StatusBarNotification notification:manager.getActiveNotifications()) {
                Notification value=notification.getNotification();
                if("app.miloroute".equals(notification.getPackageName())&&notification.getId()==ReminderReceiver.ID
                        &&ReminderReceiver.CHANNEL.equals(value.getChannelId())&&title.equals(value.extras.getString(Notification.EXTRA_TITLE))
                        &&body.equals(value.extras.getString(Notification.EXTRA_TEXT))&&notification.getPostTime()>=started
                        &&value.contentIntent!=null&&"app.miloroute".equals(value.contentIntent.getCreatorPackage()))delivered=notification;
            }
            if(delivered==null)SystemClock.sleep(200);
        }while(delivered==null&&SystemClock.elapsedRealtime()<deadline);
        JSONObject delivery=new JSONObject().put("testOnly",true).put("scheduled",true).put("inexact",true)
                .put("deliveryObserved",delivered!=null).put("observationSeconds",80).put("clearedBeforeDue",true).put("clearedAfterDelivery",false);
        if(delivered!=null) {
            check(delivered.getId()==ReminderReceiver.ID,"replacement local notification actually delivered without a forced receiver");
            delivery.put("postTime",delivered.getPostTime()).put("channel",delivered.getNotification().getChannelId()).put("title",title).put("body",body);
            tapFixtureButton("cancel-after");positive=waitDeviceAction("cancelAfter");requireReminderCleared(positive,"cancelAfter",1);
            phase("reminder-cleared-after-delivery");
            tapFixtureButton("cancel-after");positive=waitDeviceAction("cancelAfter",2);requireReminderCleared(positive,"cancelAfter",2);
            delivery.put("clearedAfterDelivery",true);
        }
        output.putString("cancellationReport",positive.toString());output.putString("deliveryReport",delivery.toString());
        output.putBoolean("deliveryObserved",delivered!=null);
        JSONObject rendered=readPage("(() => {try{return JSON.parse(document.getElementById('status').textContent)}catch{return {}}})()");
        check(rendered.getJSONObject("cancelBefore").optInt("calls")==2&&rendered.getJSONObject("cancelBefore").getJSONObject("result").optBoolean("cleared")
                &&(!delivery.optBoolean("clearedAfterDelivery")||(rendered.getJSONObject("cancelAfter").optInt("calls")==2
                &&rendered.getJSONObject("cancelAfter").getJSONObject("result").optBoolean("cleared"))),
                "rendered TEST ONLY status matches genuine idempotent cancellation results");
        settleDevicePage();output.putString("screenshot",capture("android-reminder-cancel.png"));
        output.putString("result",delivered!=null?"PASS":"SCHEDULED_ONLY");
    }
    private void configuredPage() throws Exception {
        long deadline = SystemClock.elapsedRealtime() + 40000;
        JSONObject page;
        do { page = state(); if (page.optBoolean("foreground") && page.optBoolean("pageReady") && page.optBoolean("port")) break;
            SystemClock.sleep(150);
        } while (SystemClock.elapsedRealtime() < deadline);
        check(page.optBoolean("foreground"), "configured activity is foreground");
        check(page.optBoolean("web"), "configured service has a WebView");
        check(page.optBoolean("pageReady"), "TLS page committed successfully");
        check(page.optBoolean("port"), "exact-origin native WebMessagePort installed");
        String key = arguments.getString("report_ready_key", "nativeReady");
        JSONObject report = new JSONObject();
        do { try { report = fixtureReport(); } catch (Exception ignored) {} if (report.optBoolean(key)) break;
            SystemClock.sleep(150);
        } while (SystemClock.elapsedRealtime() < deadline);
        check(report.optBoolean(key), "fixture confirmed native bridge readiness: " + key);
        CountDownLatch completion = new CountDownLatch(1);
        final String[] value = new String[1];
        inspect(() -> {
            try { ((WebView) field("web")).evaluateJavascript("JSON.stringify({platform:window.MilorouteNative?.platform,supports:window.MilorouteNative?.supports})", result -> { value[0] = result; completion.countDown(); }); }
            catch (Exception error) { throw new IllegalStateException(error); }
        });
        check(completion.await(5, TimeUnit.SECONDS), "read-only bridge inspection callback completed");
        Object decoded = new JSONTokener(value[0]).nextValue();
        JSONObject bridge = new JSONObject(String.valueOf(decoded));
        check("android".equals(bridge.optString("platform")), "actual WebView exposes Android bridge");
        check(bridge.getJSONArray("supports").length() == 5, "bridge exposes exactly five foreground capabilities");
    }
    private void passiveNativeState() {
        inspect(() -> {
            try {
                check(field("locationReply") == null, "no location request was started passively");
                check(((java.util.List<?>)field("locationProviders")).isEmpty(), "no passive provider registration remains");
                check(field("reminderReply") == null, "no reminder request was started passively");
                check(field("dialog") == null, "no native consent dialog was started passively");
                check(((Long) field("gestureTime")) == 0L, "no native gesture was synthesized");
                check(Boolean.FALSE.equals(call("consumeGesture")), "native gate rejects absence of user gesture");
                check(((Long) field("gestureTime")) == 0L, "rejected gesture leaves no reusable activation");
            } catch (Exception error) { throw new IllegalStateException(error); }
        });
    }
    private static Location fix(double latitude, double longitude, float accuracy, long nanos) {
        Location result = new Location("test-only-no-provider");
        result.setLatitude(latitude); result.setLongitude(longitude); result.setAccuracy(accuracy); result.setElapsedRealtimeNanos(nanos);
        return result;
    }
    private void locations() {
        long now = SystemClock.elapsedRealtimeNanos(); long started = now - 1_000_000_000L;
        check(MainActivity.validLocation(fix(48.8584, 2.2945, 4f, now), started, now), "fresh public-landmark Location accepted");
        check(!MainActivity.validLocation(null, started, now), "null fix rejected");
        check(!MainActivity.validLocation(new Location("empty"), started, now), "missing accuracy rejected");
        check(!MainActivity.validLocation(fix(48, 2, -1f, now), started, now), "negative accuracy rejected");
        check(!MainActivity.validLocation(fix(48, 2, Float.NaN, now), started, now), "NaN accuracy rejected");
        check(!MainActivity.validLocation(fix(48, 2, Float.POSITIVE_INFINITY, now), started, now), "infinite accuracy rejected");
        check(!MainActivity.validLocation(fix(Double.NaN, 2, 1f, now), started, now), "NaN latitude rejected");
        check(!MainActivity.validLocation(fix(48, Double.POSITIVE_INFINITY, 1f, now), started, now), "infinite longitude rejected");
        check(!MainActivity.validLocation(fix(91, 2, 1f, now), started, now), "latitude bounds enforced");
        check(!MainActivity.validLocation(fix(48, -181, 1f, now), started, now), "longitude bounds enforced");
        check(!MainActivity.validLocation(fix(48, 2, 1f, started - 1), started, now), "pre-request stale fix rejected");
        check(!MainActivity.validLocation(fix(48, 2, 1f, now + 1), started, now), "future fix rejected");
        check(!MainActivity.validLocation(fix(48, 2, 1f, now - 20_000_000_001L), now - 30_000_000_000L, now), "fix older than twenty seconds rejected");
        check(MainActivity.validLocation(fix(-90, 180, 0f, now), started, now), "inclusive coordinate boundaries accepted");
    }
    @Override public void onStart() {
        Bundle result = new Bundle();
        try {
            String scenario = arguments.getString("scenario", "passive");
            if (!"passive".equals(scenario) && !"share-return".equals(scenario) && !"location-reminder".equals(scenario) && !"reminder-cancel".equals(scenario)
                    && !"organic-absent".equals(scenario) && !"organic-return".equals(scenario)) throw new AssertionError("Unknown runtime scenario");
            if (!"passive".equals(scenario)) requirePositiveEnvironment();
            if ("location-reminder".equals(scenario) || "reminder-cancel".equals(scenario)) requireDeviceEnvironment();
            if ("reminder-cancel".equals(scenario)) check(Build.VERSION.SDK_INT==36,"reminder cancellation runs on the owned API36 emulator");
            activity = (MainActivity) startActivitySync(new Intent(getTargetContext(), MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            waitForIdleSync();
            if (BuildConfig.APP_ORIGIN.isEmpty()) {
                JSONObject state = state();
                check(state.optBoolean("foreground"), "unconfigured activity is foreground");
                check(!state.optBoolean("web"), "unconfigured app creates no WebView or network page");
                inspect(() -> { try { check(field("status") instanceof View && ((View) field("status")).getVisibility() == View.VISIBLE, "unconfigured branded status is visible"); } catch (Exception error) { throw new IllegalStateException(error); } });
            } else configuredPage();
            passiveNativeState(); locations();
            if ("location-reminder".equals(scenario) || "reminder-cancel".equals(scenario)) {
                locationReminder(result,"reminder-cancel".equals(scenario)); result.putString("mode", scenario+"-fixture");
                result.putInt("checks", checks); finish(Activity.RESULT_OK, result); return;
            }
            if ("share-return".equals(scenario)) {
                shareReturn(result); result.putString("mode", "share-return-fixture");
                result.putInt("checks", checks); result.putString("result", "PASS");
                finish(Activity.RESULT_OK, result); return;
            }
            if ("organic-absent".equals(scenario) || "organic-return".equals(scenario)) {
                organicHandoff(result,scenario); result.putString("mode",scenario+"-fixture");
                result.putInt("checks",checks); result.putString("result","PASS");
                finish(Activity.RESULT_OK,result); return;
            }
            getUiAutomation().waitForIdle(500, 5000);
            Bitmap screenshot = getUiAutomation().takeScreenshot();
            check(screenshot != null, "foreground test-app screenshot captured");
            File file = new File(getTargetContext().getCacheDir(), "android-native.png");
            try (FileOutputStream stream = new FileOutputStream(file)) { check(screenshot.compress(Bitmap.CompressFormat.PNG, 100, stream), "screenshot written to app-local cache"); }
            screenshot.recycle();
            result.putString("screenshot", file.getAbsolutePath()); result.putString("mode", BuildConfig.APP_ORIGIN.isEmpty() ? "unconfigured" : "configured-fixture");
            result.putInt("checks", checks); result.putString("result", "PASS");
            finish(Activity.RESULT_OK, result);
        } catch (Throwable error) {
            result.putInt("checks", checks); result.putString("result", "FAIL"); result.putString("error", error.toString());
            finish(Activity.RESULT_CANCELED, result);
        }
    }
}
