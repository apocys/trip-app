import Foundation

let origin = NativeURLPolicy.configuredOrigin("https://trip.example", boundDomains: ["trip.example"])
precondition(origin != nil, "Configured HTTPS origin should load")
for value in ["", "http://trip.example", "https://localhost", "https://user:password@trip.example", "https://trip.example/private", "https://trip.example?secret=1", "https://trip.example#fragment"] {
    precondition(NativeURLPolicy.configuredOrigin(value, boundDomains: ["trip.example", "localhost"]) == nil, "Unsafe app origin: \(value)")
}
precondition(NativeURLPolicy.configuredOrigin("https://other.example", boundDomains: ["trip.example"]) == nil)
precondition(NativeURLPolicy.trusts(URL(string: "https://trip.example/route?trip=1"), origin: origin))
precondition(NativeURLPolicy.trusts(URL(string: "https://trip.example:443/route"), origin: origin))
for value in ["https://trip.example.evil.test", "https://trip.example:8443", "http://trip.example", "file:///trip.example", "https://someone@trip.example"] {
    precondition(!NativeURLPolicy.trusts(URL(string: value), origin: origin), "Unsafe bridge origin: \(value)")
}
for value in ["https://maps.apple.com/?daddr=Paris", "https://www.google.com/maps/dir/?api=1&destination=Lyon", "tel:+33123456789"] {
    precondition(NativeURLPolicy.externalURL(value) != nil, "Safe handoff should open")
}
for value in ["javascript:alert(1)", "file:///private/secret", "http://trip.example", "https://user:password@trip.example", "tel:+3312345;123", "data:text/html,hello"] {
    precondition(NativeURLPolicy.externalURL(value) == nil, "Unsafe handoff: \(value)")
}
precondition(NativeURLPolicy.externalURL("https://trip.example/" + String(repeating: "x", count: 2048)) == nil)
print("Native origin and external handoff security checks passed")
