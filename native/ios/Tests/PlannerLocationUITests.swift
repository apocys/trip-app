import XCTest

// TEST ONLY: actual planner page and production bridge; external simulator sensors supply GPS.
@MainActor
final class PlannerLocationUITests: XCTestCase {
    private let app = XCUIApplication(bundleIdentifier: "com.apocys.miloroute.qa")

    override func setUpWithError() throws {
        continueAfterFailure = false
        app.launchArguments = ["--miloroute-planner-location-qa", "-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
    }

    private func attach(_ name: String) {
        let tree = XCTAttachment(string: app.debugDescription)
        tree.name = name + "-tree"
        tree.lifetime = .keepAlways
        add(tree)
        let screen = XCTAttachment(screenshot: app.screenshot())
        screen.name = name + "-screen"
        screen.lifetime = .keepAlways
        add(screen)
    }

    private func tap(_ element: XCUIElement) throws {
        guard element.waitForExistence(timeout: 15) else {
            attach("missing-control")
            throw NSError(domain: "MiloroutePlannerLocationQA", code: 1)
        }
        let ready = XCTNSPredicateExpectation(predicate: NSPredicate(format: "hittable == true AND enabled == true"), object: element)
        guard XCTWaiter.wait(for: [ready], timeout: 15) == .completed else {
            attach("unavailable-control")
            throw NSError(domain: "MiloroutePlannerLocationQA", code: 2)
        }
        element.tap()
    }

    private func wait(_ element: XCUIElement, _ label: String) throws {
        guard element.waitForExistence(timeout: 20) else {
            attach("missing-" + label)
            throw NSError(domain: "MiloroutePlannerLocationQA", code: 3, userInfo: [NSLocalizedDescriptionKey: label])
        }
    }

    func testNativeGPSInActualPlannerAndNavigationChooser() throws {
        app.launch()
        try wait(app.buttons["My location"], "planner-gps-button")
        attach("01-actual-planner-before-gps")
        try tap(app.buttons["My location"])
        let consent = app.alerts["Use your location?"]
        try wait(consent, "actual-custom-consent")
        Thread.sleep(forTimeInterval: 25)
        XCTAssertTrue(consent.exists, "Actual planner must retain consent beyond its old20-second waiting limit")
        attach("02-planner-delayed-consent")
        consent.buttons["Use location"].tap()

        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        let permission = springboard.alerts.firstMatch
        try wait(permission, "first-os-location-permission")
        XCTAssertTrue(permission.label.contains("Miloroute") || permission.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "Miloroute")).firstMatch.exists)
        let allow = permission.buttons.matching(NSPredicate(format: "label IN %@", ["Allow While Using App", "Allow While Using the App", "Autoriser lorsque l’app est active"]))
        XCTAssertEqual(allow.count, 1, "Never pregrant or select an unknown permission choice")
        let screen = XCTAttachment(screenshot: springboard.screenshot())
        screen.name = "03-planner-actual-os-permission"
        screen.lifetime = .keepAlways
        add(screen)
        allow.firstMatch.tap()

        let origin = app.searchFields["Starting point"]
        let located = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            origin.exists && (origin.value as? String)?.contains("My location · near TEST ONLY — Paris departure address") == true
        }, object: nil)
        guard XCTWaiter.wait(for: [located], timeout: 25) == .completed else {
            attach("gps-integration-failure")
            throw NSError(domain: "MiloroutePlannerLocationQA", code: 4)
        }
        XCTAssertTrue(app.buttons["My location"].isEnabled, "GPS busy state must resolve after native fix and optional address")
        let gpsMap = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@ AND label CONTAINS %@", "Provider road map", "My location")).firstMatch
        try wait(gpsMap, "native-fix-map-accessibility")
        XCTAssertFalse(app.debugDescription.contains("48.8566"))
        XCTAssertFalse(app.debugDescription.contains("2.3522"))
        attach("04-native-fix-address-and-map")

        let destination = app.searchFields["Destination"]
        try tap(destination)
        destination.typeText("Lyon")
        try tap(app.buttons["Find address · Destination"])
        let match = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "TEST ONLY — Lyon arrival")).firstMatch
        try tap(match)
        try tap(app.buttons["Find routes"])
        try wait(app.buttons["Navigate"], "route-ready-navigation")
        attach("05-actual-planner-route-preview")
        try tap(app.buttons["Navigate"])
        try wait(app.links["Apple Maps"], "apple-maps-handoff")
        XCTAssertTrue(app.links.matching(NSPredicate(format: "label BEGINSWITH %@", "Google Maps")).firstMatch.exists)
        XCTAssertTrue(app.links["Waze"].exists)
        XCTAssertTrue(app.links.matching(NSPredicate(format: "label BEGINSWITH %@", "Organic Maps")).firstMatch.exists)
        XCTAssertFalse(app.debugDescription.contains("48.8566"))
        XCTAssertFalse(app.debugDescription.contains("2.3522"))
        attach("06-planner-navigation-chooser")

        try tap(app.links["Apple Maps"])
        let maps = XCUIApplication(bundleIdentifier: "com.apple.Maps")
        XCTAssertTrue(maps.wait(for: .runningForeground, timeout: 20), "Require actual receiving-app dispatch; link generation is insufficient")
        let receiver = XCTAttachment(screenshot: maps.screenshot())
        receiver.name = "07-actual-apple-maps-launch"
        receiver.lifetime = .keepAlways
        add(receiver)
        let receiverTree = XCTAttachment(string: maps.debugDescription)
        receiverTree.name = "07-actual-apple-maps-tree"
        receiverTree.lifetime = .keepAlways
        add(receiverTree)
        app.activate()
        try wait(app.links["Apple Maps"], "return-to-navigation-chooser")
        attach("08-return-to-planner")
    }
}
