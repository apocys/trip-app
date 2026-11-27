import SwiftUI
import WebKit
import CoreLocation
import UserNotifications

@MainActor
final class TripSession: ObservableObject {
    let origin: URL?
    @Published var loading = false
    @Published var issue: String?

    init() {
        let value = Bundle.main.object(forInfoDictionaryKey: "MilorouteAppOrigin") as? String ?? ""
        let domains = Bundle.main.object(forInfoDictionaryKey: "WKAppBoundDomains") as? [String] ?? []
        origin = NativeURLPolicy.configuredOrigin(value, boundDomains: domains)
        if origin == nil { issue = "Your trip service is not configured" }
        else { loading = true }
    }

    func trusts(_ url: URL?) -> Bool { NativeURLPolicy.trusts(url, origin: origin) }

    func retry() {
        loading = true
        issue = nil
    }
}

struct TripWebView: UIViewRepresentable {
    @ObservedObject var session: TripSession

    func makeCoordinator() -> Coordinator { Coordinator(session: session) }
    func makeUIView(context: Context) -> WKWebView {
        let controller = WKUserContentController()
        controller.addScriptMessageHandler(context.coordinator, contentWorld: .page, name: "miloroute")
        controller.addUserScript(WKUserScript(source: Self.bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
#if MILOROUTE_REMINDER_QA
        controller.addUserScript(WKUserScript(source: ReminderQAObserver.bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
#endif
        let configuration = WKWebViewConfiguration()
        configuration.userContentController = controller
        configuration.limitsNavigationsToAppBoundDomains = true
        configuration.websiteDataStore = .default()
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = false
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.allowsBackForwardNavigationGestures = true
        view.scrollView.contentInsetAdjustmentBehavior = .automatic
        view.isOpaque = false
        context.coordinator.webView = view
        if let origin = session.origin { view.load(URLRequest(url: origin)) }
        return view
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {
        let blocked = session.issue != nil || session.loading
        if blocked && uiView.isUserInteractionEnabled { uiView.endEditing(true) }
        uiView.isUserInteractionEnabled = !blocked
        uiView.isHidden = blocked
        context.coordinator.applyTextSize()
    }
    static func dismantleUIView(_ uiView: WKWebView, coordinator: Coordinator) {
        uiView.navigationDelegate = nil
        uiView.uiDelegate = nil
        uiView.stopLoading()
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "miloroute", contentWorld: .page)
        coordinator.stopLocationWatch(code: "cancelled", message: "Driving location cancelled")
        coordinator.finishLocation(error: "Location request cancelled")
        coordinator.finishWebConfirm(accepted: false)
        coordinator.invalidateReminderRequest()
    }

    private static let bridge = """
    (() => {
      if (window.top !== window) return;
      const invoke = (action, payload = {}) => {
        if (!['cancelLocation','stopLocationWatch'].includes(action) && !navigator.userActivation?.isActive) return Promise.reject(new Error('Use an app button to continue'));
        return window.webkit.messageHandlers.miloroute.postMessage({action, ...payload});
      };
      Object.defineProperty(window, 'MilorouteNative', {value: Object.freeze({
        platform: 'ios', supports: Object.freeze(['location','locationWatch','share','notifications','haptics','external']),
        getLocation: () => invoke('location'), cancelLocation: () => invoke('cancelLocation'),
        startLocationWatch: () => invoke('startLocationWatch'), stopLocationWatch: payload => invoke('stopLocationWatch', payload), share: payload => invoke('share', payload),
        notify: payload => invoke('notify', payload), cancelReminder: () => invoke('cancelReminder'), haptic: () => invoke('haptic'),
        openExternal: payload => invoke('external', payload)
      }), writable: false, configurable: false});
    })();
    """

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply, @preconcurrency CLLocationManagerDelegate, UNUserNotificationCenterDelegate {
        let session: TripSession
        weak var webView: WKWebView?
        private let locationManager = CLLocationManager()
        private var locationReply: ((Any?, String?) -> Void)?
        private var locationGeneration = 0
        private var locationConsentAlert: UIAlertController?
        private var webConfirmReply: ((Bool) -> Void)?
        private var locationTimeout: Task<Void, Never>?
        private var locationConsent = false
        private var locationRequestGate = LocationRequestGate()
        private var oneShotLocationManager: CLLocationManager?
        private var locationPermissionRequested = false
        private var watchId: String?
        private var watchReply: ((Any?, String?) -> Void)?
        private var watchConsentAlert: UIAlertController?
        private var watchStartedAt: Date?
        private var watchTimeout: Task<Void, Never>?
        private var savedIdleTimerDisabled: Bool?
        private var lastHaptic = Date.distantPast
        private var actionInFlight = false
        private var reminderInFlight = false
        private var reminderGeneration = 0
        private var textSizeCategory = UIApplication.shared.preferredContentSizeCategory

        init(session: TripSession) {
            self.session = session
            super.init()
            locationManager.delegate = self
            locationManager.desiredAccuracy = kCLLocationAccuracyHundredMeters
            UNUserNotificationCenter.current().delegate = self
            NotificationCenter.default.addObserver(self, selector: #selector(leaveForeground), name: UIApplication.didEnterBackgroundNotification, object: nil)
            NotificationCenter.default.addObserver(self, selector: #selector(becameActive), name: UIApplication.didBecomeActiveNotification, object: nil)
            NotificationCenter.default.addObserver(self, selector: #selector(restoreIdleTimer), name: UIApplication.willResignActiveNotification, object: nil)
            NotificationCenter.default.addObserver(self, selector: #selector(textSizeChanged), name: UIContentSizeCategory.didChangeNotification, object: nil)
        }

        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
            invalidateReminderRequest()
            stopLocationWatch(code: "cancelled", message: "Driving location cancelled")
            finishLocation(error: "Location request cancelled")
            session.loading = true
            session.issue = nil
        }
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            applyTextSize()
            session.loading = false
        }

        @objc private func textSizeChanged(_ notification: Notification) {
            textSizeCategory = notification.userInfo?[UIContentSizeCategory.newValueUserInfoKey] as? UIContentSizeCategory
                ?? UIApplication.shared.preferredContentSizeCategory
            applyTextSize()
        }

        func applyTextSize() {
            guard let webView, session.trusts(webView.url), let origin = session.origin else { return }
            let base = UIFont.preferredFont(forTextStyle: .body,
                compatibleWith: UITraitCollection(preferredContentSizeCategory: .large)).pointSize
            let selected = UIFont.preferredFont(forTextStyle: .body,
                compatibleWith: UITraitCollection(preferredContentSizeCategory: textSizeCategory)).pointSize
            let percentage = Double(selected / base * 100)
            guard percentage.isFinite, percentage > 0 else { return }
            // One text-only scale replaces WebKit's automatic inflation. Never compound
            // CSS font sizes or pageZoom; category changes preserve this live document.
            webView.callAsyncJavaScript(Self.textSizeScript,
                arguments: ["origin": origin.absoluteString, "percentage": percentage],
                in: nil, in: .page, completionHandler: nil)
        }

        static let textSizeScript = """
        if (window.top !== window || new URL(origin).origin !== window.location.origin ||
            !Number.isFinite(percentage) || percentage <= 0 || !document.documentElement) return false;
        const value = `${percentage}%`;
        document.documentElement.style.setProperty('text-size-adjust', value, 'important');
        document.documentElement.style.setProperty('-webkit-text-size-adjust', value, 'important');
        return true;
        """
        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { failed(error) }
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { failed(error) }
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            invalidateReminderRequest()
            stopLocationWatch(code: "cancelled", message: "Driving location cancelled")
            finishLocation(error: "Location request cancelled")
            session.loading = false
            session.issue = "Your journey needs a refresh"
        }
        nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                    withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
            completionHandler([.banner, .sound])
        }
        private func failed(_ error: Error) {
            if (error as NSError).code == NSURLErrorCancelled { return }
            session.loading = false
            session.issue = "Cannot reach your trip service"
        }

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
            if navigationAction.targetFrame?.isMainFrame == false { decisionHandler(.allow); return }
            if session.trusts(url) { decisionHandler(.allow); return }
            stopLocationWatch(code: "cancelled", message: "Driving location cancelled")
            decisionHandler(.cancel)
            if navigationAction.navigationType == .linkActivated { openExternal(url) }
        }
        func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse,
                     decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
            if navigationResponse.isForMainFrame,
               let response = navigationResponse.response as? HTTPURLResponse, response.statusCode >= 400 {
                session.loading = false
                session.issue = "Cannot reach your trip service"
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if navigationAction.navigationType == .linkActivated, let url = navigationAction.request.url { openExternal(url) }
            return nil
        }

        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            guard frame.isMainFrame, session.trusts(frame.request.url), session.trusts(webView.url),
                  UIApplication.shared.applicationState == .active, message.count <= 2000,
                  webConfirmReply == nil else { completionHandler(false); return }
            webConfirmReply = completionHandler
            confirm("Confirm this action?", message: message, button: "Continue") { [weak self] accepted in
                self?.finishWebConfirm(accepted: accepted)
            }
        }

        func finishWebConfirm(accepted: Bool) {
            let reply = webConfirmReply
            webConfirmReply = nil
            reply?(accepted)
        }

        private func safeExternal(_ url: URL) -> Bool {
            NativeURLPolicy.externalURL(url.absoluteString) != nil
        }
        private func openExternal(_ url: URL) {
            guard safeExternal(url) else { return }
            UIApplication.shared.open(url)
        }
        private var presenter: UIViewController? {
            guard let scene = webView?.window?.windowScene,
                  var current = scene.windows.first(where: { $0.isKeyWindow })?.rootViewController else { return nil }
            while let presented = current.presentedViewController { current = presented }
            return current
        }
        @discardableResult
        private func confirm(_ title: String, message: String, button: String, completion: @escaping (Bool) -> Void) -> UIAlertController? {
            guard let presenter, !actionInFlight else { completion(false); return nil }
            actionInFlight = true
            let alert = UIAlertController(title: NSLocalizedString(title, comment: "Native action"), message: NSLocalizedString(message, comment: "Native action purpose"), preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: NSLocalizedString("Cancel", comment: "Dismiss native action"), style: .cancel) { [weak self] _ in
                self?.actionInFlight = false; completion(false)
            })
            alert.addAction(UIAlertAction(title: NSLocalizedString(button, comment: "Confirm native action"), style: .default) { [weak self] _ in
                self?.actionInFlight = false; completion(true)
            })
            presenter.present(alert, animated: true)
            return alert
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                                   replyHandler: @escaping (Any?, String?) -> Void) {
            guard message.frameInfo.isMainFrame, session.trusts(message.frameInfo.request.url), session.trusts(webView?.url),
                  let payload = message.body as? [String: Any], let action = payload["action"] as? String else {
                replyHandler(nil, "Untrusted request"); return
            }
            if action == "cancelLocation" {
                finishLocation(error: "Location request cancelled")
                replyHandler(["cancelled": true], nil)
                return
            }
            if action == "stopLocationWatch" {
                guard watchId != nil, ((payload["watchId"] as? String) == watchId || (payload["watchId"] == nil && watchReply != nil)) else {
                    replyHandler(["stopped": false], nil); return
                }
                stopLocationWatch(code: "cancelled", message: "Driving location cancelled")
                replyHandler(["stopped": true], nil)
                return
            }
            guard UIApplication.shared.applicationState == .active else { replyHandler(nil, "App is inactive"); return }
            switch action {
#if MILOROUTE_REMINDER_QA
            case "qaInspectReminder":
                let generation = reminderGeneration
                Task { @MainActor in
                    let observation = await ReminderQAObserver.inspect()
                    guard self.reminderGeneration == generation,
                          UIApplication.shared.applicationState == .active,
                          self.session.trusts(self.webView?.url) else {
                        replyHandler(nil, "QA observation cancelled"); return
                    }
                    replyHandler(observation, nil)
                }
#endif
            case "location":
                guard locationReply == nil, watchId == nil else { replyHandler(nil, "Location request already active"); return }
                locationReply = replyHandler
                locationGeneration += 1
                let generation = locationGeneration
                locationRequestGate.begin(generation: generation, now: Date().timeIntervalSince1970)
                let manager = CLLocationManager()
                manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
                oneShotLocationManager = manager
                manager.delegate = self
                locationPermissionRequested = false
                armLocationTimeout()
                if locationConsent { beginLocation() }
                else {
                    locationConsentAlert = confirm("Use your location?", message: "Set your departure point. No background tracking.", button: "Use location") { [weak self] accepted in
                        guard let self, self.locationGeneration == generation, self.locationReply != nil else { return }
                        self.locationConsentAlert = nil
                        guard accepted else { self.finishLocation(error: "Location cancelled"); return }
                        self.locationConsent = true
                        self.beginLocation()
                    }
                }
            case "startLocationWatch":
                guard watchId == nil, locationReply == nil else { replyHandler(nil, "Location request already active"); return }
                watchId = UUID().uuidString
                watchReply = replyHandler
                locationGeneration += 1
                let generation = locationGeneration
                watchConsentAlert = confirm("Start driving location?", message: "Follow your journey while this app is open. No background tracking.", button: "Start driving") { [weak self] accepted in
                    guard let self, self.locationGeneration == generation, self.watchId != nil else { return }
                    self.watchConsentAlert = nil
                    guard accepted else { self.stopLocationWatch(code: "cancelled", message: "Driving location cancelled"); return }
                    self.beginLocationWatch()
                }
            case "share":
                guard let presenter, !actionInFlight else { replyHandler(nil, "Share sheet unavailable"); return }
                var items: [Any] = []
                if let text = payload["text"] as? String {
                    guard text.count <= 12000 else { replyHandler(nil, "Share text is too long"); return }
                    if !text.isEmpty { items.append(text) }
                }
                if let title = payload["title"] as? String, !title.isEmpty, title.count <= 120 { items.insert(title, at: 0) }
                if let value = payload["url"] as? String {
                    guard let url = URL(string: value), safeExternal(url), url.scheme == "https" else { replyHandler(nil, "Invalid share URL"); return }
                    items.append(url)
                }
                guard !items.isEmpty else { replyHandler(nil, "Nothing to share"); return }
                let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
                sheet.popoverPresentationController?.sourceView = webView
                sheet.popoverPresentationController?.sourceRect = CGRect(x: (webView?.bounds.midX ?? 0), y: (webView?.bounds.midY ?? 0), width: 1, height: 1)
                sheet.completionWithItemsHandler = { _, completed, _, error in
                    replyHandler(["shared": completed], error?.localizedDescription)
                }
                presenter.present(sheet, animated: true)
            case "haptic":
                guard Date().timeIntervalSince(lastHaptic) > 0.1 else { replyHandler(["performed": false], nil); return }
                lastHaptic = Date()
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
                replyHandler(["performed": true], nil)
            case "external":
                guard let value = payload["url"] as? String, let url = URL(string: value), safeExternal(url) else {
                    replyHandler(nil, "Invalid external URL"); return
                }
                let organicRoute = url.scheme == "https" && url.host?.lowercased() == "omaps.app" && url.path == "/route"
                guard !organicRoute || url.port == nil else { replyHandler(nil, "Invalid external URL"); return }
                // Route links must reach the installed app; the website interprets /route as a map slug.
                let options: [UIApplication.OpenExternalURLOptionsKey: Any] = organicRoute ? [.universalLinksOnly: true] : [:]
                UIApplication.shared.open(url, options: options) { opened in replyHandler(["opened": opened], nil) }
            case "notify":
                guard let title = payload["title"] as? String, !title.isEmpty, title.count <= 120,
                      let body = payload["body"] as? String, !body.isEmpty, body.count <= 500,
                      let delay = payload["delaySeconds"] as? Double, delay.isFinite, delay >= 5, delay <= 86400 else {
                    replyHandler(nil, "Invalid reminder"); return
                }
                guard !reminderInFlight else { replyHandler(nil, "Reminder request already active"); return }
                reminderInFlight = true
                let generation = reminderGeneration
                confirm("Set a trip reminder?", message: body, button: "Set reminder") { [weak self] accepted in
                    guard let self else { replyHandler(nil, "Reminder unavailable"); return }
                    guard accepted else { self.reminderInFlight = false; replyHandler(nil, "Reminder cancelled"); return }
                    Task { @MainActor in
                        defer { self.reminderInFlight = false }
                        do {
                            guard self.reminderGeneration == generation,
                                  UIApplication.shared.applicationState == .active,
                                  self.session.trusts(self.webView?.url) else {
                                replyHandler(nil, "Reminder cancelled"); return
                            }
                            let center = UNUserNotificationCenter.current()
                            guard try await center.requestAuthorization(options: [.alert, .sound]) else {
                                replyHandler(nil, "Notifications disabled"); return
                            }
#if MILOROUTE_REMINDER_QA
                            ReminderQAObserver.recordAuthorizationPhase("permission-return", state: UIApplication.shared.applicationState.rawValue,
                                generationCurrent: self.reminderGeneration == generation, originTrusted: self.session.trusts(self.webView?.url))
#endif
                            let resumed = await ReminderAuthorizationGate.waitForForeground(
                                isCurrent: { self.reminderGeneration == generation && self.session.trusts(self.webView?.url) },
                                phase: {
                                    switch UIApplication.shared.applicationState {
                                    case .active: return .active
                                    case .inactive: return .inactive
                                    case .background: return .background
                                    @unknown default: return .background
                                    }
                                })
#if MILOROUTE_REMINDER_QA
                            ReminderQAObserver.recordAuthorizationPhase("foreground-resolved", state: UIApplication.shared.applicationState.rawValue,
                                generationCurrent: self.reminderGeneration == generation, originTrusted: self.session.trusts(self.webView?.url), resumed: resumed)
#endif
                            guard resumed, self.reminderGeneration == generation,
                                  UIApplication.shared.applicationState == .active,
                                  self.session.trusts(self.webView?.url) else {
                                replyHandler(nil, "Reminder cancelled"); return
                            }
                            let content = UNMutableNotificationContent()
                            content.title = title; content.body = body; content.sound = .default
                            let identifier = "miloroute.trip-reminder"
                            let request = UNNotificationRequest(identifier: identifier, content: content,
                                trigger: UNTimeIntervalNotificationTrigger(timeInterval: delay, repeats: false))
                            try await center.add(request)
                            replyHandler(["scheduled": true, "id": identifier], nil)
                        } catch { replyHandler(nil, "Reminder unavailable") }
                    }
                }
            case "cancelReminder":
                guard !actionInFlight, !reminderInFlight else { replyHandler(nil, "Reminder request already active"); return }
                reminderInFlight = true
                let generation = reminderGeneration
                let identifier = "miloroute.trip-reminder"
                let center = UNUserNotificationCenter.current()
                center.removePendingNotificationRequests(withIdentifiers: [identifier])
                center.removeDeliveredNotifications(withIdentifiers: [identifier])
                var finished = false
                func finish(_ value: Any?, error: String?) {
                    guard !finished else { return }
                    finished = true
                    self.reminderInFlight = false
                    guard self.reminderGeneration == generation,
                          UIApplication.shared.applicationState == .active,
                          self.session.trusts(self.webView?.url) else {
                        replyHandler(nil, "Reminder cancelled"); return
                    }
                    replyHandler(value, error)
                }
                let timeout = Task { @MainActor in
                    try? await Task.sleep(nanoseconds: 2_000_000_000)
                    guard !Task.isCancelled else { return }
                    finish(nil, error: "Reminder removal unavailable")
                }
                Task { @MainActor in
                    defer { timeout.cancel() }
                    for attempt in 0..<3 {
                        guard !finished else { return }
                        let pending = await center.pendingNotificationRequests()
                        guard !finished else { return }
                        let delivered = await center.deliveredNotifications()
                        guard !finished else { return }
                        if !pending.contains(where: { $0.identifier == identifier }),
                           !delivered.contains(where: { $0.request.identifier == identifier }) {
                            finish(["cleared": true, "id": identifier], error: nil)
                            return
                        }
                        if attempt < 2 { try? await Task.sleep(nanoseconds: 100_000_000) }
                    }
                    finish(nil, error: "Reminder removal unavailable")
                }
            default: replyHandler(nil, "Unsupported action")
            }
        }

        private func beginLocation() {
            guard locationReply != nil, let manager = oneShotLocationManager, locationConsent else { return }
            locationRequestGate.acceptConsent(generation: locationGeneration, now: Date().timeIntervalSince1970)
            guard CLLocationManager.locationServicesEnabled() else {
                finishLocation(error: "Location services disabled"); return
            }
            switch manager.authorizationStatus {
            case .notDetermined:
                if !locationPermissionRequested, UIApplication.shared.applicationState == .active {
                    locationPermissionRequested = true
                    manager.requestWhenInUseAuthorization()
                }
            case .authorizedAlways, .authorizedWhenInUse:
                if locationRequestGate.acquire(generation: locationGeneration, authorized: true,
                    active: UIApplication.shared.applicationState == .active, now: Date().timeIntervalSince1970) {
                    armLocationTimeout()
                    // Bounded foreground collection stops at the first fresh fix. Temporary
                    // locationUnknown errors may recover without restarting its 20-second clock.
                    manager.startUpdatingLocation()
                }
            default: finishLocation(error: "Location permission disabled")
            }
        }
        private func armLocationTimeout() {
            locationTimeout?.cancel()
            guard let deadline = locationRequestGate.deadline else { return }
            let generation = locationGeneration
            let delay = max(0, deadline - Date().timeIntervalSince1970)
            locationTimeout = Task { [weak self] in
                try? await Task.sleep(nanoseconds: UInt64(delay * 1_000_000_000))
                guard !Task.isCancelled, let self, self.locationGeneration == generation,
                      self.locationReply != nil else { return }
                self.finishLocation(error: "Location timed out")
            }
        }
        @objc private func becameActive() {
            textSizeCategory = UIApplication.shared.preferredContentSizeCategory
            applyTextSize()
            if locationReply != nil, locationConsentAlert == nil, locationRequestGate.consentAccepted {
                beginLocation()
            }
            if watchId != nil, watchReply != nil, watchConsentAlert == nil,
               [.authorizedAlways, .authorizedWhenInUse].contains(locationManager.authorizationStatus) {
                activateLocationWatch()
            }
        }

        @objc private func restoreIdleTimer() {
            if let saved = savedIdleTimerDisabled {
                UIApplication.shared.isIdleTimerDisabled = saved
                savedIdleTimerDisabled = nil
            }
        }

        @objc private func leaveForeground() {
            invalidateReminderRequest()
            stopLocationWatch(code: "paused", message: "Driving location paused; resume from the app")
            finishLocation(error: "Location request cancelled")
        }

        func invalidateReminderRequest() {
            reminderGeneration += 1
        }

        private func beginLocationWatch() {
            guard watchId != nil, UIApplication.shared.applicationState == .active else {
                stopLocationWatch(code: "paused", message: "Driving location paused; resume from the app"); return
            }
            armWatchTimeout()
            switch locationManager.authorizationStatus {
            case .notDetermined: locationManager.requestWhenInUseAuthorization()
            case .authorizedAlways, .authorizedWhenInUse: activateLocationWatch()
            default: stopLocationWatch(code: "denied", message: "Location permission disabled")
            }
        }

        private func activateLocationWatch() {
            guard let identifier = watchId, watchReply != nil, UIApplication.shared.applicationState == .active else { return }
            watchStartedAt = Date()
            locationManager.desiredAccuracy = kCLLocationAccuracyBestForNavigation
            locationManager.activityType = .automotiveNavigation
            locationManager.distanceFilter = kCLDistanceFilterNone
            locationManager.pausesLocationUpdatesAutomatically = false
            locationManager.startUpdatingLocation()
            let reply = watchReply
            watchReply = nil
            reply?(["watchId": identifier], nil)
        }

        private func armWatchTimeout() {
            watchTimeout?.cancel()
            let generation = locationGeneration
            watchTimeout = Task { [weak self] in
                try? await Task.sleep(nanoseconds: 20_000_000_000)
                guard !Task.isCancelled, let self, self.locationGeneration == generation, self.watchId != nil else { return }
                self.stopLocationWatch(code: "timeout", message: "Driving location timed out; resume from the app")
            }
        }

        private func emitLocationWatch(_ detail: [String: Any]) {
            guard let webView, session.trusts(webView.url), let origin = session.origin else { return }
            webView.callAsyncJavaScript(
                "if (new URL(origin).origin === window.location.origin) window.dispatchEvent(new CustomEvent('miloroute-location', {detail}));",
                arguments: ["origin": origin.absoluteString, "detail": detail], in: nil, in: .page,
                completionHandler: nil)
        }

        func stopLocationWatch(code: String, message: String) {
            guard let identifier = watchId else { return }
            watchId = nil
            locationGeneration += 1
            let reply = watchReply
            watchReply = nil
            watchStartedAt = nil
            watchTimeout?.cancel()
            watchTimeout = nil
            locationManager.stopUpdatingLocation()
            locationManager.desiredAccuracy = kCLLocationAccuracyHundredMeters
            locationManager.activityType = .other
            locationManager.pausesLocationUpdatesAutomatically = true
            restoreIdleTimer()
            if let alert = watchConsentAlert {
                watchConsentAlert = nil
                actionInFlight = false
                alert.dismiss(animated: false)
            }
            if let reply { reply(nil, message) }
            else { emitLocationWatch(["watchId": identifier, "error": ["code": code, "message": message]]) }
        }

        func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
            if manager !== locationManager {
                guard manager === oneShotLocationManager, locationReply != nil,
                      locationConsentAlert == nil, locationRequestGate.consentAccepted else { return }
                beginLocation()
                return
            }
            if watchId != nil {
                switch manager.authorizationStatus {
                case .authorizedAlways, .authorizedWhenInUse:
                    if watchConsentAlert == nil { activateLocationWatch() }
                case .denied, .restricted: stopLocationWatch(code: "denied", message: "Location permission disabled")
                default: break
                }
                return
            }
        }
        func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
            if manager !== locationManager {
                guard manager === oneShotLocationManager, locationReply != nil,
                      UIApplication.shared.applicationState == .active,
                      session.trusts(webView?.url), let location = locations.last,
                      locationRequestGate.accepts(generation: locationGeneration,
                        timestamp: location.timestamp.timeIntervalSince1970,
                        latitude: location.coordinate.latitude, longitude: location.coordinate.longitude,
                        accuracy: location.horizontalAccuracy, now: Date().timeIntervalSince1970) else { return }
                completeLocation(value: ["latitude": location.coordinate.latitude, "longitude": location.coordinate.longitude,
                    "accuracy": location.horizontalAccuracy, "timestamp": location.timestamp.timeIntervalSince1970 * 1000], error: nil)
                return
            }
            if let identifier = watchId {
                guard watchReply == nil, let startedAt = watchStartedAt,
                      UIApplication.shared.applicationState == .active else { return }
                guard let location = locations.last, location.horizontalAccuracy >= 0,
                      location.horizontalAccuracy.isFinite, CLLocationCoordinate2DIsValid(location.coordinate),
                      location.timestamp >= startedAt, abs(location.timestamp.timeIntervalSinceNow) < 20 else { return }
                armWatchTimeout()
                if savedIdleTimerDisabled == nil {
                    savedIdleTimerDisabled = UIApplication.shared.isIdleTimerDisabled
                    UIApplication.shared.isIdleTimerDisabled = true
                }
                let heading: Any = location.course.isFinite && location.course >= 0 && location.course < 360 ? location.course : NSNull()
                let speed: Any = location.speed.isFinite && location.speed >= 0 ? location.speed : NSNull()
                emitLocationWatch(["watchId": identifier, "position": [
                    "latitude": location.coordinate.latitude, "longitude": location.coordinate.longitude,
                    "accuracy": location.horizontalAccuracy, "heading": heading, "speed": speed,
                    "timestamp": location.timestamp.timeIntervalSince1970 * 1000]])
                return
            }
        }
        func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
            if manager !== locationManager {
                guard manager === oneShotLocationManager, locationReply != nil else { return }
                if !CLLocationManager.locationServicesEnabled() { finishLocation(error: "Location services disabled"); return }
                if (error as? CLError)?.code == .locationUnknown { return }
                finishLocation(error: (error as? CLError)?.code == .denied ? "Location permission disabled" : "Location unavailable")
                return
            }
            if watchId != nil {
                // A temporary missing fix keeps the bounded timer alive; never invent a position.
                if (error as? CLError)?.code == .locationUnknown { return }
                let denied = (error as? CLError)?.code == .denied
                stopLocationWatch(code: denied ? "denied" : "unavailable", message: denied ? "Location permission disabled" : "Driving location unavailable")
            }
        }
        func finishLocation(error: String) {
            completeLocation(value: nil, error: error)
        }
        private func completeLocation(value: Any?, error: String?) {
            guard locationReply != nil else { return }
            let reply = locationReply; locationReply = nil
            locationGeneration += 1
            locationRequestGate.cancel()
            oneShotLocationManager?.delegate = nil
            oneShotLocationManager?.stopUpdatingLocation()
            oneShotLocationManager = nil
            locationPermissionRequested = false
            if let alert = locationConsentAlert {
                locationConsentAlert = nil
                actionInFlight = false
                alert.dismiss(animated: false)
            }
            locationTimeout?.cancel()
            locationTimeout = nil
            reply?(value, error)
        }
    }
}
