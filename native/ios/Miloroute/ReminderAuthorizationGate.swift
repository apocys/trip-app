enum ReminderForegroundPhase {
    case active, inactive, background
}

enum ReminderAuthorizationGate {
    // Permission UI may finish before UIKit reports active. Never resume a revoked request.
    @MainActor
    static func waitForForeground(
        isCurrent: () -> Bool,
        phase: () -> ReminderForegroundPhase,
        now: () -> ContinuousClock.Instant = { ContinuousClock().now },
        pause: () async throws -> Void = { try await Task.sleep(nanoseconds: 50_000_000) }
    ) async -> Bool {
        let deadline = now().advanced(by: .seconds(2))
        for attempt in 0...40 {
            guard !Task.isCancelled, isCurrent(), now() < deadline else { return false }
            switch phase() {
            case .active: return true
            case .background: return false
            case .inactive:
                guard attempt < 40 else { return false }
                do { try await pause() } catch { return false }
            }
        }
        return false
    }
}
