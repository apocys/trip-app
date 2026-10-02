package app.miloroute;

import android.app.Activity;
import android.app.Instrumentation;
import android.app.KeyguardManager;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.graphics.Bitmap;
import android.location.Location;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.SystemClock;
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
                && "app.miloroute".equals(activePackage()), "returned test app has a committed page and active native channel");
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
            if (!"passive".equals(scenario) && !"share-return".equals(scenario)) throw new AssertionError("Unknown runtime scenario");
            if ("share-return".equals(scenario)) requirePositiveEnvironment();
            activity = (MainActivity) startActivitySync(new Intent(getTargetContext(), MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            waitForIdleSync();
            if (BuildConfig.APP_ORIGIN.isEmpty()) {
                JSONObject state = state();
                check(state.optBoolean("foreground"), "unconfigured activity is foreground");
                check(!state.optBoolean("web"), "unconfigured app creates no WebView or network page");
                inspect(() -> { try { check(field("status") instanceof View && ((View) field("status")).getVisibility() == View.VISIBLE, "unconfigured branded status is visible"); } catch (Exception error) { throw new IllegalStateException(error); } });
            } else configuredPage();
            passiveNativeState(); locations();
            if ("share-return".equals(scenario)) {
                shareReturn(result); result.putString("mode", "share-return-fixture");
                result.putInt("checks", checks); result.putString("result", "PASS");
                finish(Activity.RESULT_OK, result); return;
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
