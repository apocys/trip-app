package app.miloroute;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.graphics.Bitmap;
import android.location.Location;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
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

/** Local-debug runtime assertions. Never synthesizes input, grants permissions or bypasses TLS. */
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
            try { result[0] = new JSONObject().put("foreground", field("foreground")).put("pageReady", field("pageReady"))
                    .put("port", field("nativePort") != null).put("web", field("web") != null); }
            catch (Exception error) { throw new IllegalStateException(error); }
        });
        return result[0];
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
            activity = (MainActivity) startActivitySync(new Intent(getTargetContext(), MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            waitForIdleSync();
            if (BuildConfig.APP_ORIGIN.isEmpty()) {
                JSONObject state = state();
                check(state.optBoolean("foreground"), "unconfigured activity is foreground");
                check(!state.optBoolean("web"), "unconfigured app creates no WebView or network page");
                inspect(() -> { try { check(field("status") instanceof View && ((View) field("status")).getVisibility() == View.VISIBLE, "unconfigured branded status is visible"); } catch (Exception error) { throw new IllegalStateException(error); } });
            } else configuredPage();
            passiveNativeState(); locations();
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
