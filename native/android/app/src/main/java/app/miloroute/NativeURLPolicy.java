package app.miloroute;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;

/** Pure policy used before WebView creation and every native capability. */
final class NativeURLPolicy {
    private NativeURLPolicy() {}

    static URI configuredOrigin(String value, String configuredHost) {
        URI uri = parse(value);
        if (!https(uri) || configuredHost == null || !uri.getHost().equalsIgnoreCase(configuredHost)
                || uri.getHost().equalsIgnoreCase("localhost") || uri.getRawQuery() != null
                || uri.getRawFragment() != null || !(uri.getRawPath().isEmpty() || uri.getRawPath().equals("/"))) return null;
        return uri;
    }

    static boolean trusts(String value, URI origin) {
        URI uri = parse(value);
        return origin != null && https(uri) && uri.getHost().equalsIgnoreCase(origin.getHost())
                && port(uri) == port(origin);
    }

    static URI externalURL(String value) {
        if (value == null || value.length() > 2048) return null;
        if (value.matches("tel:[+0-9 ()-]{3,30}")) {
            try { return new URI(value.replace(" ", "%20")); } catch (URISyntaxException ignored) { return null; }
        }
        URI uri = parse(value);
        if (!https(uri)) return null;
        // Do not let alternate/encoded Organic Maps paths fall through to a browser with route coordinates.
        if ("omaps.app".equalsIgnoreCase(uri.getHost()) && (!isOrganicRoute(uri) || uri.getPort() != -1)) return null;
        return uri;
    }

    static boolean isOrganicRoute(URI uri) {
        return uri != null && "https".equals(uri.getScheme()) && "omaps.app".equalsIgnoreCase(uri.getHost())
                && "/route".equals(uri.getRawPath());
    }

    static String originString(URI uri) {
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        return "https://" + host + (port(uri) == 443 ? "" : ":" + uri.getPort());
    }

    private static int port(URI uri) { return uri.getPort() == -1 ? 443 : uri.getPort(); }
    private static boolean https(URI uri) {
        return uri != null && "https".equals(uri.getScheme()) && uri.getHost() != null
                && !uri.getHost().isEmpty() && uri.getRawUserInfo() == null
                && (uri.getPort() == -1 || uri.getPort() > 0 && uri.getPort() <= 65535);
    }
    private static URI parse(String value) {
        if (value == null || value.length() > 2048 || !value.equals(value.trim())
                || value.matches(".*[\\x00-\\x20\\x7f\\\\].*")) return null;
        try { return new URI(value); } catch (URISyntaxException ignored) { return null; }
    }
}
