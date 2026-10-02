import XCTest

// TEST ONLY: operates the separately compiled QA app through genuine XCTest UI input.
@MainActor
final class ReminderUITests: XCTestCase {
    private let app = XCUIApplication()
    private let reminderID = "miloroute.trip-reminder"
    private var lastInspection: Double = 0
    private var evidenceIndex = 0

    override func setUpWithError() throws {
        continueAfterFailure = false
        app.launchArguments = ["--miloroute-reminder-qa", "-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
    }

    private func waitForStatus(_ prefix: String, timeout: TimeInterval = 15) throws -> String {
        let status = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", prefix)).firstMatch
        guard status.waitForExistence(timeout: timeout) else {
            attach("failure-ui-tree", text: app.debugDescription)
            throw NSError(domain: "MilorouteReminderQA", code: 1, userInfo: [NSLocalizedDescriptionKey: "Missing fixture status: \(prefix)"])
        }
        return status.label
    }

    private func tap(_ identifier: String, label: String) throws {
        let button = app.buttons.matching(NSPredicate(format: "identifier == %@ OR label == %@ OR label == %@", identifier, identifier, label)).firstMatch
        XCTAssertTrue(button.waitForExistence(timeout: 10), "Missing fixture button \(identifier)")
        let hittable = XCTNSPredicateExpectation(predicate: NSPredicate(format: "hittable == true AND enabled == true"), object: button)
        XCTAssertEqual(XCTWaiter.wait(for: [hittable], timeout: 10), .completed)
        button.tap()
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

    private func inspect(_ name: String, screenshot: Bool = false) throws -> [String: Any] {
        try tap("qa-inspect", label: "Inspect OS reminders")
        let fresh = XCTNSPredicateExpectation(predicate: NSPredicate { [self] _, _ in
            let status = self.app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", "QA INSPECT ")).firstMatch
            guard status.exists,
                  let result = try? JSONSerialization.jsonObject(with: Data(status.label.dropFirst("QA INSPECT ".count).utf8)) as? [String: Any],
                  let timestamp = result["checkedAt"] as? Double else { return false }
            return timestamp > self.lastInspection
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [fresh], timeout: 15), .completed, "Require a newly completed OS readback")
        let label = try waitForStatus("QA INSPECT ")
        let data = Data(label.dropFirst("QA INSPECT ".count).utf8)
        let result = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        XCTAssertEqual(result["testOnly"] as? Bool, true)
        XCTAssertEqual(result["bundleIdentifier"] as? String, "com.apocys.miloroute.qa")
        let checkedAt = try XCTUnwrap(result["checkedAt"] as? Double)
        XCTAssertGreaterThan(checkedAt, lastInspection, "Readback must be a fresh app-context OS query")
        lastInspection = checkedAt
        attach(name, text: label, screenshot: screenshot)
        return result
    }

    private func notifications(_ observation: [String: Any], _ key: String) throws -> [[String: Any]] {
        try XCTUnwrap(observation[key] as? [[String: Any]])
    }

    private func assertAbsent(_ observation: [String: Any]) throws {
        XCTAssertFalse(try notifications(observation, "pending").contains { $0["id"] as? String == reminderID })
        XCTAssertFalse(try notifications(observation, "delivered").contains { $0["id"] as? String == reminderID })
    }

    private func schedule(_ kind: String, firstPermission: Bool = false) throws {
        try tap(kind == "pending" ? "qa-schedule-pending" : "qa-schedule-delivery",
                label: kind == "pending" ? "Schedule pending reminder" : "Schedule delivery reminder")
        let consent = app.alerts["Set a trip reminder?"]
        XCTAssertTrue(consent.waitForExistence(timeout: 10))
        XCTAssertTrue(consent.staticTexts["Isolated iOS reminder acceptance"].exists)
        if firstPermission { attach("native-reminder-consent", text: consent.debugDescription, screenshot: true) }
        consent.buttons["Set reminder"].tap()
        if firstPermission {
            let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
            let permission = springboard.alerts.firstMatch
            XCTAssertTrue(permission.waitForExistence(timeout: 10), "Fresh app must display actual OS notification authorization")
            attach("os-notification-permission-tree", text: permission.debugDescription)
            let image = XCTAttachment(screenshot: springboard.screenshot())
            image.name = "actual-os-notification-permission"
            image.lifetime = .keepAlways
            add(image)
            XCTAssertTrue(permission.label.contains("Miloroute") || permission.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "Miloroute")).firstMatch.exists,
                          "Verify the OS request belongs to our QA app")
            let allow = permission.buttons.matching(NSPredicate(format: "label == %@ OR label == %@", "Allow", "Autoriser"))
            let deny = permission.buttons.matching(NSPredicate(format: "label == %@ OR label == %@ OR label == %@", "Don’t Allow", "Don't Allow", "Refuser"))
            XCTAssertEqual(allow.count, 1, "Require an exact known English/French authorization button")
            XCTAssertEqual(deny.count, 1, "Require its exact known rejection counterpart")
            allow.firstMatch.tap()
        }
        do {
            _ = try waitForStatus("QA SCHEDULED " + kind)
        } catch {
            _ = try? inspect("schedule-failure-os-readback", screenshot: true)
            throw error
        }
    }

    private func clear() throws {
        try tap("qa-clear", label: "Clear reminder")
        _ = try waitForStatus("QA CLEARED")
    }

    func testActualPendingAndDeliveredRemoval() throws {
        app.launch()
        _ = try waitForStatus("QA READY")
        let fresh = try inspect("fresh-os-state", screenshot: true)
        XCTAssertEqual(fresh["authorizationStatus"] as? Int, 0, "Fresh authorization must be notDetermined; never pregrant")
        XCTAssertTrue(try notifications(fresh, "pending").isEmpty)
        XCTAssertTrue(try notifications(fresh, "delivered").isEmpty)

        try schedule("pending", firstPermission: true)
        let registered = try inspect("pending-registered", screenshot: true)
        XCTAssertEqual(registered["authorizationStatus"] as? Int, 2)
        let phases = try XCTUnwrap(registered["authorizationPhases"] as? [[String: Any]])
        XCTAssertTrue(phases.contains { $0["stage"] as? String == "permission-return" && $0["generationCurrent"] as? Bool == true && $0["originTrusted"] as? Bool == true })
        XCTAssertTrue(phases.contains { $0["stage"] as? String == "foreground-resolved" && $0["state"] as? Int == 0 && $0["resumed"] as? Bool == true })
        let request = try XCTUnwrap(try notifications(registered, "pending").first { $0["id"] as? String == reminderID })
        let pendingTitle = try XCTUnwrap(request["title"] as? String)
        XCTAssertTrue(pendingTitle.hasPrefix("TEST ONLY pending "))
        XCTAssertEqual(request["body"] as? String, "Isolated iOS reminder acceptance")
        let runID = String(pendingTitle.dropFirst("TEST ONLY pending ".count))
        XCTAssertNotNil(UUID(uuidString: runID))
        try clear()
        try assertAbsent(inspect("pending-cleared", screenshot: true))
        try clear()
        try assertAbsent(inspect("idempotent-clear"))

        try schedule("pending")
        try tap("qa-reload", label: "Reload fixture")
        _ = try waitForStatus("QA READY")
        let reloaded = try inspect("reload-pending-persists")
        XCTAssertEqual(try notifications(reloaded, "pending").first { $0["id"] as? String == reminderID }?["title"] as? String, pendingTitle)
        try clear()
        try assertAbsent(inspect("reload-cleared"))

        try schedule("pending")
        app.terminate()
        app.launch()
        _ = try waitForStatus("QA READY")
        let restarted = try inspect("restart-pending-persists")
        XCTAssertEqual(try notifications(restarted, "pending").first { $0["id"] as? String == reminderID }?["title"] as? String, pendingTitle)
        try clear()
        try assertAbsent(inspect("restart-cleared"))

        let deliveryStarted = Date().timeIntervalSince1970 * 1000
        try schedule("delivery")
        let deliveryTitle = "TEST ONLY delivery " + runID
        let deliveryRegistered = try inspect("delivery-registered")
        XCTAssertEqual(try notifications(deliveryRegistered, "pending").first { $0["id"] as? String == reminderID }?["title"] as? String, deliveryTitle)
        XCUIDevice.shared.press(.home)
        Thread.sleep(forTimeInterval: 16)
        app.activate()
        var actual: [String: Any]?
        let deadline = Date().addingTimeInterval(40)
        while Date() < deadline {
            let observation = try inspect("delivery-poll")
            if let notification = try notifications(observation, "delivered").first(where: { $0["id"] as? String == reminderID && $0["title"] as? String == deliveryTitle }) {
                actual = notification
                break
            }
            Thread.sleep(forTimeInterval: 0.5)
        }
        let delivered = try XCTUnwrap(actual, "Require actual OS delivered notification; a scheduling promise is insufficient")
        XCTAssertEqual(delivered["body"] as? String, "Isolated iOS reminder acceptance")
        XCTAssertGreaterThanOrEqual(try XCTUnwrap(delivered["date"] as? Double), deliveryStarted)
        attach("actual-delivery", text: String(data: try JSONSerialization.data(withJSONObject: delivered, options: [.sortedKeys]), encoding: .utf8)!, screenshot: true)
        try clear()
        try assertAbsent(inspect("delivered-cleared", screenshot: true))
        try clear()
        try assertAbsent(inspect("final-idempotent-clear"))
    }
}
