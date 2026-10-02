#if MILOROUTE_REMINDER_QA
import Foundation
import UserNotifications

// TEST ONLY: compiled solely into the dedicated simulator QA app target.
enum ReminderQAObserver {
    @MainActor private static var authorizationPhases: [[String: Any]] = []

    @MainActor
    static func recordAuthorizationPhase(_ stage: String, state: Int, generationCurrent: Bool, originTrusted: Bool, resumed: Bool? = nil) {
        var phase: [String: Any] = ["stage": stage, "state": state, "generationCurrent": generationCurrent,
                                    "originTrusted": originTrusted, "checkedAt": Date().timeIntervalSince1970 * 1000]
        if let resumed { phase["resumed"] = resumed }
        authorizationPhases.append(phase)
        if authorizationPhases.count > 20 { authorizationPhases.removeFirst() }
    }

    static let bridge = """
    (() => {
      if (window.top !== window) return;
      Object.defineProperty(window, 'MilorouteReminderQA', {value: Object.freeze({
        inspect: () => {
          if (!navigator.userActivation?.isActive) return Promise.reject(new Error('Use a QA button to inspect'));
          return window.webkit.messageHandlers.miloroute.postMessage({action: 'qaInspectReminder'});
        }
      }), writable: false, configurable: false});
    })();
    """

    @MainActor
    static func inspect() async -> [String: Any] {
        let center = UNUserNotificationCenter.current()
        let settings = await center.notificationSettings()
        let pending = await center.pendingNotificationRequests()
        let delivered = await center.deliveredNotifications()
        return [
            "testOnly": true,
            "bundleIdentifier": Bundle.main.bundleIdentifier ?? "",
            "authorizationStatus": settings.authorizationStatus.rawValue,
            "checkedAt": Date().timeIntervalSince1970 * 1000,
            "authorizationPhases": authorizationPhases,
            "pending": pending.map { ["id": $0.identifier, "title": $0.content.title, "body": $0.content.body] },
            "delivered": delivered.map { ["id": $0.request.identifier, "title": $0.request.content.title,
                                          "body": $0.request.content.body, "date": $0.date.timeIntervalSince1970 * 1000] }
        ]
    }
}
#endif
