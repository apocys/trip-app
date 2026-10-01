import SwiftUI

@main
struct MilorouteApp: App {
    var body: some Scene { WindowGroup { TripView() } }
}

struct TripView: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @StateObject private var session = TripSession()
    var body: some View {
        ZStack {
            Color(red: 0.97, green: 0.96, blue: 0.92).ignoresSafeArea()
            if session.origin != nil {
                TripWebView(session: session).ignoresSafeArea(edges: .bottom)
            }
            if let issue = session.issue {
                VStack(spacing: 18) {
                    Image("Milo").resizable().scaledToFit().frame(width: 136, height: 136)
                    Text(LocalizedStringKey(issue)).font(.title3.weight(.semibold)).multilineTextAlignment(.center)
                    if session.origin != nil {
                        Button { session.reload() } label: { Label("Try again", systemImage: "arrow.clockwise") }.buttonStyle(.borderedProminent).tint(.green)
                    } else {
                        Text("Set MILOROUTE_APP_ORIGIN to your HTTPS service in the build configuration.")
                            .font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.center)
                    }
                }.padding(32).frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Color(red: 0.97, green: 0.96, blue: 0.92))
            } else if session.loading {
                VStack(spacing: 12) {
                    Image("Milo").resizable().scaledToFit().frame(width: 112, height: 112)
                    ProgressView("Preparing your journey")
                }.padding(26).background(.regularMaterial, in: RoundedRectangle(cornerRadius: 28))
                    .transition(.opacity)
            }
        }.animation(reduceMotion ? nil : .easeOut(duration: 0.2), value: session.loading)
    }
}
