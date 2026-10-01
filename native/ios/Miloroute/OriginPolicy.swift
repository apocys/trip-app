import Foundation

enum NativeURLPolicy {
    static func configuredOrigin(_ value: String, boundDomains: [String]) -> URL? {
        guard let url = URL(string: value), url.scheme == "https", let host = url.host,
              !host.isEmpty, host != "localhost", url.user == nil, url.password == nil,
              url.query == nil, url.fragment == nil, url.path.isEmpty || url.path == "/",
              boundDomains.contains(where: { $0.lowercased() == host.lowercased() }) else { return nil }
        return url
    }

    static func trusts(_ url: URL?, origin: URL?) -> Bool {
        guard let url, let origin else { return false }
        return url.scheme == "https" && url.host?.lowercased() == origin.host?.lowercased()
            && (url.port ?? 443) == (origin.port ?? 443) && url.user == nil && url.password == nil
    }

    static func externalURL(_ value: String) -> URL? {
        guard value.count <= 2048, let url = URL(string: value), url.user == nil, url.password == nil else { return nil }
        if url.scheme == "https", let host = url.host, !host.isEmpty { return url }
        if url.scheme == "tel", value.range(of: "^tel:[+0-9 ()-]{3,30}$", options: .regularExpression) != nil { return url }
        return nil
    }
}
