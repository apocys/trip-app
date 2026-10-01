package app.miloroute;

import java.net.URI;

/** Runs on the host JDK: no Android, JUnit or network dependency. */
public final class NativeURLPolicyTest {
    private static int checks;
    private static void check(boolean condition, String label) {
        checks++;
        if (!condition) throw new AssertionError(label);
    }
    public static void main(String[] args) throws Exception {
        URI origin = NativeURLPolicy.configuredOrigin("https://trip.example", "trip.example");
        check(origin != null, "configured HTTPS origin");
        check(NativeURLPolicy.configuredOrigin("https://trip.example/", "TRIP.example") != null, "root slash and case-insensitive bound host");
        check(NativeURLPolicy.configuredOrigin("https://trip.example:4444", "trip.example") != null, "explicit HTTPS port");
        String[] invalidOrigins = { "", "http://trip.example", "https://other.example", "https://trip.example/path", "https://trip.example?", "https://trip.example#", "https://trip.example?token=secret", "https://trip.example#token", "https://user@trip.example", "https://user:password@trip.example", " https://trip.example", "https://trip.example ", "https://trip.example\\evil", "https://trip.example\n", "https://trip.example:0", "https://trip.example:65536", "file:///trip.example", "javascript:alert(1)", "https://trip.example.evil", "https://trip.example@evil.example", "https://trip.example/%2e%2e" };
        for (String value : invalidOrigins) check(NativeURLPolicy.configuredOrigin(value, "trip.example") == null, "invalid configured origin: " + value);
        check(NativeURLPolicy.configuredOrigin(null, "trip.example") == null, "null configured URL");
        check(NativeURLPolicy.configuredOrigin("https://trip.example", null) == null, "null bound host");
        check(NativeURLPolicy.configuredOrigin("https://localhost", "localhost") == null, "localhost rejected");
        check(NativeURLPolicy.configuredOrigin("https://127.0.0.1:4444", "127.0.0.1") != null, "explicit TLS test origin accepted");
        check(NativeURLPolicy.trusts("https://trip.example/route?city=Paris#workspace", origin), "same-origin page path allowed");
        check(NativeURLPolicy.trusts("https://TRIP.example:443/route", origin), "default HTTPS port equivalence");
        String[] untrusted = { "http://trip.example", "https://trip.example:4444", "https://trip.example.evil", "https://evil.example/trip.example", "https://user@trip.example", "https://trip.example\\@evil.example", "data:text/html,hello", "file:///etc/passwd", "about:blank", " https://trip.example" };
        for (String value : untrusted) check(!NativeURLPolicy.trusts(value, origin), "untrusted page: " + value);
        check(!NativeURLPolicy.trusts("https://trip.example", null), "unconfigured page never trusted");
        check(!NativeURLPolicy.trusts(null, origin), "null page never trusted");
        check(NativeURLPolicy.externalURL("https://www.google.com/maps/dir/?api=1&destination=48.8,2.3") != null, "Google HTTPS handoff");
        check(NativeURLPolicy.externalURL("https://waze.com/ul?ll=48.8,2.3&navigate=yes") != null, "Waze HTTPS handoff");
        check(NativeURLPolicy.externalURL("tel:+33123456789") != null, "phone dial handoff");
        check(NativeURLPolicy.externalURL("tel:+33 (1) 23-45-67-89") != null, "readable phone number handoff");
        String[] invalidExternal = { "http://example.com", "javascript:alert(1)", "file:///etc/passwd", "content://contacts", "intent://anything", "market://details?id=app.organicmaps", "tel:911;anything", "tel:12", "https://user:pass@example.com", "https://example.com\\evil", "https://omaps.app:4444/route?sll=48,2&dll=49,3" };
        for (String value : invalidExternal) check(NativeURLPolicy.externalURL(value) == null, "external rejection: " + value);
        check(NativeURLPolicy.externalURL("https://omaps.app/%72oute?x=1") == null, "encoded Organic route cannot fall back to browser");
        check(NativeURLPolicy.externalURL("https://omaps.app/route/?x=1") == null, "alternate Organic path cannot fall back to browser");
        check(NativeURLPolicy.externalURL("https://example.com/" + new String(new char[2048]).replace('\0', 'a')) == null, "oversized handoff rejected");
        check(NativeURLPolicy.isOrganicRoute(new URI("https://omaps.app/route?sll=48,2&dll=49,3&type=vehicle")), "installed Organic Maps route");
        check(!NativeURLPolicy.isOrganicRoute(new URI("https://omaps.app.evil/route")), "Organic Maps host lookalike rejected");
        check(!NativeURLPolicy.isOrganicRoute(new URI("https://omaps.app/download")), "nonroute organic URL is not installed route");
        check(!NativeURLPolicy.isOrganicRoute(new URI("http://omaps.app/route")), "Organic route requires HTTPS");
        check(!NativeURLPolicy.isOrganicRoute(null), "null route rejected");
        check("https://trip.example".equals(NativeURLPolicy.originString(origin)), "canonical default origin");
        check("https://trip.example:4444".equals(NativeURLPolicy.originString(new URI("https://trip.example:4444/"))), "canonical nondefault origin");
        System.out.println("NativeURLPolicy: " + checks + " checks passed");
    }
}
