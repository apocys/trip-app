import SwiftUI
import WebKit
import CoreLocation
import UserNotifications

@MainActor
final class TripSession: ObservableObject {
    let origin: URL?
    @Published var loading = false
    @Published var issue: String?
    weak var webView: WKWebView?

    init() {
        let value = Bundle.main.object(forInfoDictionaryKey: "MilorouteAppOrigin") as? String ?? ""
        let domains = Bundle.main.object(forInfoDictionaryKey: "WKAppBoundDomains") as? [String] ?? []
        origin = NativeURLPolicy.configuredOrigin(value, boundDomains: domains)
        if origin == nil { issue = "Your trip service is not configured" }
    }

    func trusts(_ url: URL?) -> Bool { NativeURLPolicy.trusts(url, origin: origin) }

    func reload() {
        guard let origin else { return }
        issue = nil
        loading = true
        webView?.load(URLRequest(url: origin))
    }
}

struct TripWebView: UIViewRepresentable {
    @ObservedObject var session: TripSession

    func makeCoordinator() -> Coordinator { Coordinator(session: session) }
    func makeUIView(context: Context) -> WKWebView {
        let controller = WKUserContentController()
        controller.addScriptMessageHandler(context.coordinator, contentWorld: .page, name: "miloroute")
        controller.addUserScript(WKUserScript(source: Self.bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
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
        session.webView = view
        context.coordinator.webView = view
        session.reload()
        return view
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
    static func dismantleUIView(_ uiView: WKWebView, coordinator: Coordinator) {
        uiView.stopLoading()
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "miloroute", contentWorld: .page)
        coordinator.finishLocation(error: "Location request cancelled")
        coordinator.finishWebConfirm(accepted: false)
    }

    private static let bridge = """
    (() => {
      if (window.top !== window) return;
      const invoke = (action, payload = {}) => {
        if (action !== 'cancelLocation' && !navigator.userActivation?.isActive) return Promise.reject(new Error('Use an app button to continue'));
        return window.webkit.messageHandlers.miloroute.postMessage({action, ...payload});
      };
      Object.defineProperty(window, 'MilorouteNative', {value: Object.freeze({
        platform: 'ios', supports: Object.freeze(['location','share','notifications','haptics','external']),
        getLocation: () => invoke('location'), cancelLocation: () => invoke('cancelLocation'), share: payload => invoke('share', payload),
        notify: payload => invoke('notify', payload), haptic: () => invoke('haptic'),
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
        private var lastHaptic = Date.distantPast
        private var actionInFlight = false

        init(session: TripSession) {
            self.session = session
            super.init()
            locationManager.delegate = self
            locationManager.desiredAccuracy = kCLLocationAccuracyHundredMeters
            UNUserNotificationCenter.current().delegate = self
        }

        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
            session.loading = true
            session.issue = nil
        }
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { session.loading = false }
        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { failed(error) }
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { failed(error) }
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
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
            decisionHandler(.cancel)
            if navigationAction.navigationType == .linkActivated { openExternal(url) }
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
            guard UIApplication.shared.applicationState == .active else { replyHandler(nil, "App is inactive"); return }
            switch action {
            case "location":
                guard locationReply == nil else { replyHandler(nil, "Location request already active"); return }
                locationReply = replyHandler
                locationGeneration += 1
                let generation = locationGeneration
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
                UIApplication.shared.open(url, options: [:]) { opened in replyHandler(["opened": opened], nil) }
            case "notify":
                guard let title = payload["title"] as? String, !title.isEmpty, title.count <= 120,
                      let body = payload["body"] as? String, !body.isEmpty, body.count <= 500,
                      let delay = payload["delaySeconds"] as? Double, delay.isFinite, delay >= 5, delay <= 86400 else {
                    replyHandler(nil, "Invalid reminder"); return
                }
                confirm("Set a trip reminder?", message: body, button: "Set reminder") { accepted in
                    guard accepted else { replyHandler(nil, "Reminder cancelled"); return }
                    Task { @MainActor in
                        do {
                            let center = UNUserNotificationCenter.current()
                            guard try await center.requestAuthorization(options: [.alert, .sound]) else {
                                replyHandler(nil, "Notifications disabled"); return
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
            default: replyHandler(nil, "Unsupported action")
            }
        }

        private func beginLocation() {
            guard locationReply != nil else { return }
            locationTimeout = Task { [weak self] in
                try? await Task.sleep(nanoseconds: 20_000_000_000)
                if !Task.isCancelled { self?.finishLocation(error: "Location timed out") }
            }
            switch locationManager.authorizationStatus {
            case .notDetermined: locationManager.requestWhenInUseAuthorization()
            case .authorizedAlways, .authorizedWhenInUse: locationManager.requestLocation()
            default: finishLocation(error: "Location permission disabled")
            }
        }
        func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
            guard locationReply != nil else { return }
            switch manager.authorizationStatus {
            case .authorizedAlways, .authorizedWhenInUse: manager.requestLocation()
            case .denied, .restricted: finishLocation(error: "Location permission disabled")
            default: break
            }
        }
        func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
            guard let location = locations.last, location.horizontalAccuracy >= 0,
                  abs(location.timestamp.timeIntervalSinceNow) < 120 else { finishLocation(error: "Location unavailable"); return }
            let reply = locationReply
            locationReply = nil; locationTimeout?.cancel(); locationManager.stopUpdatingLocation()
            reply?(["latitude": location.coordinate.latitude, "longitude": location.coordinate.longitude,
                    "accuracy": location.horizontalAccuracy, "timestamp": location.timestamp.timeIntervalSince1970 * 1000], nil)
        }
        func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) { finishLocation(error: "Location unavailable") }
        func finishLocation(error: String) {
            let reply = locationReply; locationReply = nil
            locationGeneration += 1
            if let alert = locationConsentAlert {
                locationConsentAlert = nil
                actionInFlight = false
                alert.dismiss(animated: false)
            }
            locationTimeout?.cancel(); locationManager.stopUpdatingLocation()
            reply?(nil, error)
        }
    }
}
