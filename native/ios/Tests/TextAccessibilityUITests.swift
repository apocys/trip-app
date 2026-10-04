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
