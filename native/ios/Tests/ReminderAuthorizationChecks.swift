@main
enum ReminderAuthorizationChecks {
    private enum PauseFailure: Error { case cancelled }

    @MainActor
    static func main() async {
        var checks = 0
        func verify(_ condition: Bool, _ message: String) {
            precondition(condition, message)
            checks += 1
        }

        var waits = 0
        let active = await ReminderAuthorizationGate.waitForForeground(isCurrent: { true }, phase: { .active }, pause: { waits += 1 })
        verify(active && waits == 0, "An active current request continues immediately")

        var phase = ReminderForegroundPhase.inactive
        let resumed = await ReminderAuthorizationGate.waitForForeground(isCurrent: { true }, phase: { phase }, pause: {
            waits += 1
            phase = .active
        })
        verify(resumed && waits == 1, "Transient permission inactivity resumes only after active")

        waits = 0
        let background = await ReminderAuthorizationGate.waitForForeground(isCurrent: { true }, phase: { .background }, pause: { waits += 1 })
        verify(!background && waits == 0, "Actual background never schedules or waits for a later activation")

        phase = .inactive
        let backgroundDuringWait = await ReminderAuthorizationGate.waitForForeground(isCurrent: { true }, phase: { phase }, pause: {
            waits += 1
            phase = .background
        })
        verify(!backgroundDuringWait && waits == 1, "Background entered while permission UI settles revokes resumption")

        var generation = 1
        phase = .inactive
        let generationRevoked = await ReminderAuthorizationGate.waitForForeground(isCurrent: { generation == 1 }, phase: { phase }, pause: {
            generation += 1
            phase = .active
        })
        verify(!generationRevoked, "Returning active cannot revive a navigated or torn-down request")

        var trustedOrigin = true
        phase = .inactive
        let originRevoked = await ReminderAuthorizationGate.waitForForeground(isCurrent: { trustedOrigin }, phase: { phase }, pause: {
            trustedOrigin = false
            phase = .active
        })
        verify(!originRevoked, "Returning active cannot revive a foreign page")

        waits = 0
        let alreadyRevoked = await ReminderAuthorizationGate.waitForForeground(isCurrent: { false }, phase: { .active }, pause: { waits += 1 })
        verify(!alreadyRevoked && waits == 0, "Current authority is required even when active")

        waits = 0
        let timedOut = await ReminderAuthorizationGate.waitForForeground(isCurrent: { true }, phase: { .inactive }, pause: { waits += 1 })
        verify(!timedOut && waits == 40, "Persistent inactivity is bounded to forty 50ms production waits")

        let failedPause = await ReminderAuthorizationGate.waitForForeground(isCurrent: { true }, phase: { .inactive }, pause: { throw PauseFailure.cancelled })
        verify(!failedPause, "Cancelled/interrupted sleep never schedules")

        let start = ContinuousClock().now
        var instant = start
        phase = .inactive
        let withinDeadline = await ReminderAuthorizationGate.waitForForeground(isCurrent: { true }, phase: { phase }, now: { instant }, pause: {
            instant = start.advanced(by: .milliseconds(1999))
            phase = .active
        })
        verify(withinDeadline, "An active wake before the monotonic deadline remains eligible")

        instant = start
        phase = .inactive
        let atDeadline = await ReminderAuthorizationGate.waitForForeground(isCurrent: { true }, phase: { phase }, now: { instant }, pause: {
            instant = start.advanced(by: .seconds(2))
            phase = .active
        })
        verify(!atDeadline, "An active wake at the monotonic deadline cannot schedule")

        instant = start
        phase = .inactive
        let afterDeadline = await ReminderAuthorizationGate.waitForForeground(isCurrent: { true }, phase: { phase }, now: { instant }, pause: {
            instant = start.advanced(by: .milliseconds(2001))
            phase = .active
        })
        verify(!afterDeadline, "A delayed MainActor wake after the deadline cannot revive the request")

        let cancelled = Task { @MainActor in
            await ReminderAuthorizationGate.waitForForeground(isCurrent: { true }, phase: { .active })
        }
        cancelled.cancel()
        verify(!(await cancelled.value), "An already cancelled operation cannot continue")

        phase = .inactive
        let cancelledWhileWaiting = Task { @MainActor in
            await ReminderAuthorizationGate.waitForForeground(isCurrent: { true }, phase: { phase }, pause: {
                withUnsafeCurrentTask { $0?.cancel() }
                phase = .active
            })
        }
        verify(!(await cancelledWhileWaiting.value), "Cancellation during permission settling wins over a new active state")

        print("Reminder authorization foreground gate: \(checks) checks passed")
    }
}
