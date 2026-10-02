import XCTest

// TEST ONLY: genuine UIKit permission input and Core Location results from simulator sensors.
@MainActor
final class LocationUITests: XCTestCase {
    private let app = XCUIApplication(bundleIdentifier: "com.apocys.miloroute.qa")
    private var evidenceIndex = 0

    override func setUpWithError() throws {
        continueAfterFailure = false
        app.launchArguments = ["--miloroute-location-qa", "-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
    }

    private func attach(_ name: String, text: String, screenshot: Bool = false) {
        evidenceIndex += 1
        let attachment = XCTAttachment(string: text)
        attachment.name = String(format: "%02d-%@", evidenceIndex, name)
        attachment.lifetime = .keepAlways
        add(attachment)
        if screenshot {
            let image = XCTAttachment(screenshot: app.screenshot())
            image.name = (attachment.name ?? name) + "-screen"
            image.lifetime = .keepAlways
            add(image)
        }
    }

    private func waitForStatus(_ prefix: String, timeout: TimeInterval = 25) throws -> [String: Any] {
        let status = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", prefix + " ")).firstMatch
        guard status.waitForExistence(timeout: timeout) else {
            attach("failure-ui-tree", text: app.debugDescription, screenshot: true)
            throw NSError(domain: "MilorouteLocationQA", code: 1, userInfo: [NSLocalizedDescriptionKey: "Missing status \(prefix)"])
        }
        let result = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(status.label.dropFirst(prefix.count + 1).utf8)) as? [String: Any])
        attach(prefix, text: status.label)
        return result
    }

    private func tap(_ identifier: String) throws {
        let button = app.buttons.matching(NSPredicate(format: "identifier == %@ OR label == %@", identifier, identifier)).firstMatch
        XCTAssertTrue(button.waitForExistence(timeout: 10), "Missing fixture button \(identifier)")
        let ready = XCTNSPredicateExpectation(predicate: NSPredicate(format: "hittable == true AND enabled == true"), object: button)
        XCTAssertEqual(XCTWaiter.wait(for: [ready], timeout: 10), .completed)
        button.tap()
    }

    private func consent() throws -> XCUIElement {
        let alert = app.alerts["Use your location?"]
        XCTAssertTrue(alert.waitForExistence(timeout: 10), "Require actual custom consent")
        XCTAssertTrue(alert.staticTexts["Set your departure point. No background tracking."].exists)
        return alert
    }

    private func permission(allow: Bool) throws -> Double {
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let alert = springboard.alerts.firstMatch
        XCTAssertTrue(alert.waitForExistence(timeout: 10), "Require actual OS authorization; do not pregrant")
        XCTAssertTrue(alert.label.contains("Miloroute") || alert.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "Miloroute")).firstMatch.exists)
        attach("actual-os-location-permission", text: alert.debugDescription)
        let image = XCTAttachment(screenshot: springboard.screenshot())
        image.name = "actual-os-location-permission-screen"
        image.lifetime = .keepAlways
        add(image)
        let allowButton = alert.buttons.matching(NSPredicate(format: "label IN %@", ["Allow While Using App", "Allow While Using the App", "Autoriser lorsque l’app est active"])).firstMatch
        let denyButton = alert.buttons.matching(NSPredicate(format: "label IN %@", ["Don’t Allow", "Don't Allow", "Ne pas autoriser", "Refuser"])).firstMatch
        XCTAssertTrue(allowButton.exists, "Require the precise While Using authorization choice")
        XCTAssertTrue(denyButton.exists, "Require the precise denial choice")
        let at = Date().timeIntervalSince1970 * 1000
        (allow ? allowButton : denyButton).tap()
        return at
    }

    private func assertFresh(_ value: [String: Any], action: String, notBefore: Double) throws -> Double {
        XCTAssertEqual(value["action"] as? String, action)
        XCTAssertEqual(value["outcome"] as? String, "ready")
        let position = try XCTUnwrap(value["position"] as? [String: Any])
        let timestamp = try XCTUnwrap(position["timestamp"] as? Double)
        let accuracy = try XCTUnwrap(position["accuracy"] as? Double)
        XCTAssertTrue(timestamp.isFinite && accuracy.isFinite)
        XCTAssertGreaterThanOrEqual(timestamp, notBefore, "Require a new OS CLLocation after this acquisition, not a cached pre-request estimate")
        XCTAssertLessThanOrEqual(timestamp, Date().timeIntervalSince1970 * 1000)
        XCTAssertGreaterThanOrEqual(accuracy, 0)
        XCTAssertEqual(try XCTUnwrap(position["latitude"] as? Double), 48.8566, accuracy: 0.0001)
        XCTAssertEqual(try XCTUnwrap(position["longitude"] as? Double), 2.3522, accuracy: 0.0001)
        attach("fresh-core-location-simulator-result", text: String(data: try JSONSerialization.data(withJSONObject: value, options: [.sortedKeys]), encoding: .utf8)!, screenshot: true)
        return timestamp
    }

    private func assertCancelled(action: String) throws {
        let result = try waitForStatus("QA GPS CANCELLED")
        XCTAssertEqual(result["action"] as? String, action)
        XCTAssertEqual(result["outcome"] as? String, "cancelled")
        XCTAssertTrue((result["error"] as? String)?.localizedCaseInsensitiveContains("cancelled") == true)
        attach("actual-native-cancellation", text: String(data: try JSONSerialization.data(withJSONObject: result), encoding: .utf8)!, screenshot: true)
    }

    func testActualGPSConsentFreshFixAndCancellation() throws {
        app.launch()
        let idle = try waitForStatus("QA GPS IDLE")
        XCTAssertEqual(idle["platform"] as? String, "ios")

        // Reject custom consent first: this must not display the OS permission sheet.
        try tap("qa-get")
        let rejected = try consent()
        rejected.buttons["Cancel"].tap()
        try assertCancelled(action: "qa-get")
        XCTAssertFalse(XCUIApplication(bundleIdentifier: "com.apple.springboard").alerts.firstMatch.exists)

        // Exercise the genuine gesture-free cancelLocation while custom consent is pending.
        try tap("qa-cancel")
        try assertCancelled(action: "qa-cancel")
        XCTAssertFalse(app.alerts["Use your location?"].exists)

        try tap("qa-get")
        let delayed = try consent()
        attach("custom-consent-before25seconds", text: delayed.debugDescription, screenshot: true)
        Thread.sleep(forTimeInterval: 25)
        XCTAssertTrue(delayed.exists, "Delayed consent must not expire at the old20-second outer limit")
        attach("custom-consent-after25seconds", text: delayed.debugDescription, screenshot: true)
        delayed.buttons["Use location"].tap()
        let allowedAt = try permission(allow: true)
        let first = try waitForStatus("QA GPS READY")
        let firstTimestamp = try assertFresh(first, action: "qa-get", notBefore: allowedAt)

        try tap("qa-cancel")
        try assertCancelled(action: "qa-cancel")
        let retryAt = Date().timeIntervalSince1970 * 1000
        try tap("qa-retry")
        let retry = try waitForStatus("QA GPS READY")
        let retryTimestamp = try assertFresh(retry, action: "qa-retry", notBefore: retryAt)
        XCTAssertGreaterThan(retryTimestamp, firstTimestamp)

        try tap("qa-background")
        XCUIDevice.shared.press(.home)
        Thread.sleep(forTimeInterval: 1)
        app.activate()
        try assertCancelled(action: "qa-background")
        let resumedAt = Date().timeIntervalSince1970 * 1000
        try tap("qa-retry")
        let resumed = try waitForStatus("QA GPS READY")
        XCTAssertGreaterThan(try assertFresh(resumed, action: "qa-retry", notBefore: resumedAt), retryTimestamp)

        try tap("qa-state")
        let state = try waitForStatus("QA GPS STATE")
        XCTAssertNil(state["pending"] as? [String: Any])
        let events = try XCTUnwrap(state["events"] as? [[String: Any]])
        XCTAssertEqual(events.filter { $0["stage"] as? String == "settled" && ($0["result"] as? [String: Any])?["outcome"] as? String == "ready" }.count, 3)
        for action in ["qa-cancel", "qa-background"] {
            XCTAssertFalse(events.contains { $0["action"] as? String == action && ($0["result"] as? [String: Any])?["outcome"] as? String == "ready" })
        }
        attach("final-native-gps-events", text: String(data: try JSONSerialization.data(withJSONObject: state, options: [.sortedKeys]), encoding: .utf8)!, screenshot: true)
    }

    func testActualOSLocationDenialAndRetry() throws {
        // Root resets only the disposable simulator's privacy before selecting this method.
        app.launch()
        _ = try waitForStatus("QA GPS IDLE")
        try tap("qa-get")
        try consent().buttons["Use location"].tap()
        _ = try permission(allow: false)
        let denied = try waitForStatus("QA GPS ERROR")
        XCTAssertEqual(denied["error"] as? String, "Location permission disabled")
        attach("actual-os-location-denied", text: String(data: try JSONSerialization.data(withJSONObject: denied), encoding: .utf8)!, screenshot: true)
        try tap("qa-retry")
        let retry = try waitForStatus("QA GPS ERROR")
        XCTAssertEqual(retry["action"] as? String, "qa-retry")
        XCTAssertEqual(retry["error"] as? String, "Location permission disabled")
        XCTAssertFalse(XCUIApplication(bundleIdentifier: "com.apple.springboard").alerts.firstMatch.exists)
        try tap("qa-state")
        let state = try waitForStatus("QA GPS STATE")
        let events = try XCTUnwrap(state["events"] as? [[String: Any]])
        XCTAssertFalse(events.contains { ($0["result"] as? [String: Any])?["outcome"] as? String == "ready" })
        attach("denied-retry-native-events", text: String(data: try JSONSerialization.data(withJSONObject: state, options: [.sortedKeys]), encoding: .utf8)!, screenshot: true)
    }
}
