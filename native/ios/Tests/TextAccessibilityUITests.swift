import XCTest

// TEST ONLY: ordinary app's real WKWebView; system category is changed by simctl
// outside the app. No bridge injection, permissions, GPS or supplier requests.
@MainActor
final class TextAccessibilityUITests: XCTestCase {
    func testSystemTextChangePreservesUnsavedFocusedDocument() throws {
        continueAfterFailure = false
        let app = XCUIApplication(bundleIdentifier: "com.apocys.miloroute")
        app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        let field = app.textFields["Unsaved departure"]
        XCTAssertTrue(field.waitForExistence(timeout: 20))
        field.tap()
        field.typeText("Paris unsaved QA")
        XCTAssertTrue(app.staticTexts["Text baseline ready"].waitForExistence(timeout: 15))
        let before = XCTAttachment(screenshot: app.screenshot())
        before.name = "text-default-focused"; before.lifetime = .keepAlways; add(before)
        XCTAssertTrue(app.staticTexts["Text enlarged ready"].waitForExistence(timeout: 60))
        XCTAssertEqual(field.value as? String, "Paris unsaved QA")
        XCTAssertTrue(app.keyboards.firstMatch.exists, "System size changes must retain the editing session")
        let enlarged = XCTAttachment(screenshot: app.screenshot())
        enlarged.name = "text-enlarged-focused"; enlarged.lifetime = .keepAlways; add(enlarged)
        XCTAssertTrue(app.staticTexts["Text restored ready"].waitForExistence(timeout: 60))
        XCTAssertEqual(field.value as? String, "Paris unsaved QA")
        XCTAssertTrue(app.keyboards.firstMatch.exists)
        let restored = XCTAttachment(screenshot: app.screenshot())
        restored.name = "text-restored-focused"; restored.lifetime = .keepAlways; add(restored)
        let tree = XCTAttachment(string: app.debugDescription)
        tree.name = "text-restored-tree"; tree.lifetime = .keepAlways; add(tree)
    }
}

// TEST ONLY: ordinary app, actual served planner, genuine native address/plan input.
@MainActor
final class PlannerTextAccessibilityUITests: XCTestCase {
    private let app = XCUIApplication(bundleIdentifier: "com.apocys.miloroute")
    private func attach(_ name: String) {
        let image = XCTAttachment(screenshot: app.screenshot()); image.name = name; image.lifetime = .keepAlways; add(image)
        let tree = XCTAttachment(string: app.debugDescription); tree.name = name + "-tree"; tree.lifetime = .keepAlways; add(tree)
    }
    private func tap(_ node: XCUIElement) {
        XCTAssertTrue(node.waitForExistence(timeout: 25)); XCTAssertTrue(node.isHittable); node.tap()
    }
    private func phase(_ name: String) {
        XCTAssertTrue(app.staticTexts["TEST ONLY · synthetic road · planner " + name + " ready"].waitForExistence(timeout: 90))
    }
    private func fieldClearsKeyboard(_ field: XCUIElement, _ name: String) {
        XCTAssertTrue(app.keyboards.firstMatch.exists)
        var top = app.keyboards.firstMatch.frame.minY
        let assistant = app.otherElements["SystemInputAssistantView"]
        if assistant.exists && assistant.frame.height > 0 { top = min(top, assistant.frame.minY) }
        for toolbar in app.toolbars.allElementsBoundByIndex where toolbar.frame.height > 0 {
            if toolbar.buttons["Done"].exists { top = min(top, toolbar.frame.minY) }
        }
        let geometry: [String: Any] = ["testOnly": true, "field": ["x": field.frame.minX, "y": field.frame.minY, "width": field.frame.width, "height": field.frame.height, "bottom": field.frame.maxY], "keyboard": ["x": app.keyboards.firstMatch.frame.minX, "y": app.keyboards.firstMatch.frame.minY, "width": app.keyboards.firstMatch.frame.width, "height": app.keyboards.firstMatch.frame.height], "visibleBottom": top]
        let receipt = XCTAttachment(data: try! JSONSerialization.data(withJSONObject: geometry, options: [.prettyPrinted, .sortedKeys]), uniformTypeIdentifier: "public.json")
        receipt.name = name + "-geometry"; receipt.lifetime = .keepAlways; add(receipt)
        attach(name)
        XCTAssertGreaterThanOrEqual(field.frame.height, 44)
        XCTAssertGreaterThanOrEqual(field.frame.minY, app.webViews.firstMatch.frame.minY)
        XCTAssertGreaterThanOrEqual(field.frame.minX, app.webViews.firstMatch.frame.minX)
        XCTAssertLessThanOrEqual(field.frame.maxX, app.webViews.firstMatch.frame.maxX)
        XCTAssertLessThanOrEqual(field.frame.maxY, top, "Full focused field must clear native keypad and accessory")
    }
    private func checkpoint(_ phase: String) async throws {
        let (_, response) = try await URLSession.shared.data(from: URL(string: "https://127.0.0.1:4460/__qa/native-checkpoint?phase=" + phase)!)
        XCTAssertEqual((response as? HTTPURLResponse)?.statusCode, 200)
    }
    func testSelectedPlannerSystemTextAndKeyboard() async throws {
        continueAfterFailure = false
        app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        let origin = app.searchFields["Starting point"], destination = app.searchFields["Destination"]
        tap(origin); origin.typeText("Eiffel")
        let onboarding = app.buttons["Continue"]
        if onboarding.waitForExistence(timeout: 2) { onboarding.tap() }
        tap(app.buttons["Find address · Starting point"])
        tap(app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "TEST ONLY · Tour Eiffel")).firstMatch)
        tap(destination); destination.typeText("Louvre")
        tap(app.buttons["Find address · Destination"])
        tap(app.buttons.matching(NSPredicate(format: "label CONTAINS %@", "TEST ONLY · Musée du Louvre")).firstMatch)
        tap(app.buttons["Plan my trip"])
        XCTAssertTrue(app.buttons["Navigate to next stop"].waitForExistence(timeout: 30))
        attach("ios-planner-text-selected-road")
        if !origin.isHittable {
            let surface = app.webViews.firstMatch
            surface.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.25)).press(forDuration: 0.05, thenDragTo: surface.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.55)))
        }
        tap(origin)
        phase("baseline"); let address = origin.value as? String
        fieldClearsKeyboard(origin, "ios-planner-text-default-focused")
        try await checkpoint("baseline")
        phase("enlarged"); XCTAssertEqual(origin.value as? String, address)
        fieldClearsKeyboard(origin, "ios-planner-text-largest-focused")
        try await checkpoint("enlarged")
        phase("restored"); XCTAssertEqual(origin.value as? String, address)
        fieldClearsKeyboard(origin, "ios-planner-text-restored-focused")
        let done = app.buttons["Done"]
        if done.exists { done.tap() } else { app.keyboards.buttons["Search"].tap() }
        XCTAssertTrue(app.buttons["Navigate to next stop"].exists)
        attach("ios-planner-text-restored-road")
        try await checkpoint("restored-road")
        phase("map enlarged")
        XCTAssertFalse(app.keyboards.firstMatch.exists)
        let surface = app.webViews.firstMatch
        for _ in 0..<4 { surface.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.3)).press(forDuration: 0.05, thenDragTo: surface.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.7))) }
        let fit = app.buttons["Fit route"]
        for _ in 0..<4 { if fit.isHittable { break }; surface.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.7)).press(forDuration: 0.05, thenDragTo: surface.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.3))) }
        tap(fit)
        attach("ios-planner-text-largest-map-fit")
        try await checkpoint("map-fit")
        let navigate = app.buttons["Navigate to next stop"]
        for _ in 0..<12 { if navigate.isHittable { break }; surface.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.7)).press(forDuration: 0.05, thenDragTo: surface.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.3))) }
        tap(navigate)
        XCTAssertTrue(app.staticTexts["Navigation app"].waitForExistence(timeout: 15))
        let apple = app.staticTexts["Apple Maps"]
        for _ in 0..<8 { if apple.isHittable { break }; surface.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.7)).press(forDuration: 0.05, thenDragTo: surface.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.3))) }
        tap(apple)
        XCTAssertTrue(app.links["Open Apple Maps"].waitForExistence(timeout: 15))
        attach("ios-planner-text-largest-navigation-chooser")
        let close = app.buttons["Close"]
        for _ in 0..<8 { if close.isHittable { break }; surface.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.3)).press(forDuration: 0.05, thenDragTo: surface.coordinate(withNormalizedOffset: CGVector(dx: 0.4, dy: 0.7))) }
        tap(close)
        try await checkpoint("map-complete")
    }
}

// Ordinary app configured with Tests/fixture-server.mjs on a loopback TLS origin.
@MainActor
final class RecoveryAccessibilityUITests: XCTestCase {
    func testServiceFailureAndAccessibleRetry() {
        continueAfterFailure = false
        let device = XCUIDevice.shared
        let originalOrientation = device.orientation
        defer { device.orientation = originalOrientation }
        device.orientation = .landscapeLeft
        let app = XCUIApplication(bundleIdentifier: "com.apocys.miloroute")
        app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        let link = app.links["Test service recovery"]
        XCTAssertTrue(link.waitForExistence(timeout: 15))
        link.tap()
        let retry = app.buttons["Try again"]
        XCTAssertTrue(retry.waitForExistence(timeout: 10))
        XCTAssertTrue(retry.isHittable)
        XCTAssertGreaterThanOrEqual(retry.frame.height, 44)
        XCTAssertTrue(app.frame.contains(retry.frame))
        XCTAssertFalse(app.webViews.firstMatch.exists)
        XCTAssertTrue(app.staticTexts["Cannot reach your trip service"].exists)
        let image = XCTAttachment(screenshot: app.screenshot())
        image.name = "accessible-ios-recovery"; image.lifetime = .keepAlways; add(image)
        retry.tap()
        XCTAssertTrue(link.waitForExistence(timeout: 15), "Retry restores the original trip service")
        XCTAssertFalse(retry.exists)
        link.tap()
        XCTAssertTrue(retry.waitForExistence(timeout: 10), "The restored document accepts user input")
    }
}
