import Foundation

// The single-request policy is independent of UIKit and device coordinates.
struct LocationRequestGate {
    private(set) var generation: Int?
    private(set) var consentAccepted = false
    private(set) var acquisitionStartedAt: TimeInterval?
    private(set) var deadline: TimeInterval?

    mutating func begin(generation: Int, now: TimeInterval) {
        self.generation = generation
        consentAccepted = false
        acquisitionStartedAt = nil
        deadline = now + 45
    }
    mutating func acceptConsent(generation: Int, now: TimeInterval) {
        guard self.generation == generation else { return }
        consentAccepted = true
    }
    mutating func acquire(generation: Int, authorized: Bool, active: Bool, now: TimeInterval) -> Bool {
        guard self.generation == generation, consentAccepted, authorized, active,
              now.isFinite, !expired(generation: generation, now: now), acquisitionStartedAt == nil else { return false }
        acquisitionStartedAt = now
        deadline = now + 20
        return true
    }
    func accepts(generation: Int, timestamp: TimeInterval, latitude: Double, longitude: Double, accuracy: Double, now: TimeInterval) -> Bool {
        guard self.generation == generation, let startedAt = acquisitionStartedAt,
              !expired(generation: generation, now: now) else { return false }
        return timestamp.isFinite && now.isFinite && timestamp >= startedAt && timestamp <= now &&
            latitude.isFinite && longitude.isFinite && abs(latitude) <= 90 && abs(longitude) <= 180 &&
            accuracy.isFinite && accuracy >= 0
    }
    func expired(generation: Int, now: TimeInterval) -> Bool {
        self.generation == generation && deadline.map { now >= $0 } == true
    }
    mutating func cancel() {
        generation = nil
        consentAccepted = false
        acquisitionStartedAt = nil
        deadline = nil
    }
}
