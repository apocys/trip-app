import Foundation

@main
enum LocationRequestChecks {
    static func main() {
        var checks = 0, failures = 0
        func verify(_ condition: Bool, _ message: String) {
            checks += 1
            if !condition { failures += 1; print("FAIL: \(message)") }
        }
        var gate = LocationRequestGate()
        gate.begin(generation: 1, now: 100)
        verify(!gate.acquire(generation: 1, authorized: true, active: true, now: 101), "Authorization initialization cannot start before app consent")
        gate.cancel(); gate.begin(generation: 2, now: 100)
        gate.acceptConsent(generation: 2, now: 125)
        verify(!gate.expired(generation: 2, now: 144), "Consent and permission retain a finite waiting allowance")
        verify(gate.expired(generation: 2, now: 145), "Waiting is bounded to 45 seconds from the tap")

        gate.cancel(); gate.begin(generation: 3, now: 100); gate.acceptConsent(generation: 3, now: 100)
        verify(!gate.acquire(generation: 3, authorized: false, active: true, now: 110), "Permission is required")
        verify(!gate.acquire(generation: 3, authorized: true, active: false, now: 118), "Transient inactive permission UI must not start acquisition")
        verify(gate.acquire(generation: 3, authorized: true, active: true, now: 119), "Returning active starts acquisition once")
        verify(!gate.acquire(generation: 3, authorized: true, active: true, now: 120), "Repeated authorization does not restart acquisition")
        verify(!gate.expired(generation: 3, now: 124), "A fresh fix 5 seconds after delayed permission remains eligible")
        verify(gate.accepts(generation: 3, timestamp: 124, latitude: 48, longitude: 2, accuracy: 12, now: 124), "Fresh valid position is eligible")
        verify(!gate.accepts(generation: 3, timestamp: 118, latitude: 48, longitude: 2, accuracy: 12, now: 124), "Pre-acquisition cached position is rejected")
        verify(!gate.accepts(generation: 3, timestamp: 34, latitude: 48, longitude: 2, accuracy: 12, now: 124), "A 90-second-old position cannot become a fresh location")
        for (latitude, longitude, accuracy, timestamp) in [(Double.nan, 2.0, 12.0, 124.0), (91.0, 2.0, 12.0, 124.0), (48.0, 181.0, 12.0, 124.0), (48.0, 2.0, Double.infinity, 124.0), (48.0, 2.0, -1.0, 124.0), (48.0, 2.0, 12.0, Double.nan), (48.0, 2.0, 12.0, 125.0)] {
            verify(!gate.accepts(generation: 3, timestamp: timestamp, latitude: latitude, longitude: longitude, accuracy: accuracy, now: 124), "Malformed or future fix is rejected")
        }
        verify(!gate.expired(generation: 3, now: 138.99) && gate.expired(generation: 3, now: 139), "Fresh acquisition has an independent 20-second deadline")
        verify(!gate.accepts(generation: 3, timestamp: 139, latitude: 48, longitude: 2, accuracy: 12, now: 139), "A fix at the deadline cannot win a timeout race")
        gate.cancel()
        verify(!gate.accepts(generation: 3, timestamp: 124, latitude: 48, longitude: 2, accuracy: 12, now: 124), "Cancellation revokes a late callback")
        gate.begin(generation: 4, now: 130); gate.acceptConsent(generation: 4, now: 130)
        verify(!gate.acquire(generation: 3, authorized: true, active: true, now: 130), "An old permission callback cannot acquire for a retry")
        verify(gate.acquire(generation: 4, authorized: true, active: true, now: 130), "Retry starts its own fresh acquisition")
        verify(!gate.accepts(generation: 3, timestamp: 131, latitude: 48, longitude: 2, accuracy: 12, now: 131), "An old generation cannot deliver to the retry")
        gate.cancel(); gate.begin(generation: 5, now: 100); gate.acceptConsent(generation: 5, now: 100)
        verify(!gate.acquire(generation: 5, authorized: true, active: true, now: 145), "Expired permission cannot revive acquisition")
        print("\(checks - failures)/\(checks) native location policy checks passed; no device or OS acquisition was exercised")
        if failures > 0 { exit(1) }
    }
}
