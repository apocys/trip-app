import SwiftUI

@main
struct MilorouteApp: App {
    var body: some Scene { WindowGroup { TripView() } }
}

struct TripView: View {
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.dynamicTypeSize) private var textSize
    @AccessibilityFocusState private var issueFocused: Bool
    @StateObject private var session = TripSession()

    private var surface: Color {
        colorScheme == .dark ? Color(uiColor: .systemBackground) : Color(red: 0.97, green: 0.96, blue: 0.92)
    }

    var body: some View {
        ZStack {
            surface.ignoresSafeArea()
            if session.origin != nil && session.issue == nil {
                TripWebView(session: session)
                    .ignoresSafeArea(edges: .bottom)
                    .accessibilityHidden(session.loading)
            }
            if let issue = session.issue {
                GeometryReader { viewport in
                    ScrollView {
                        VStack(spacing: 18) {
                            if viewport.size.height >= 380 && !textSize.isAccessibilitySize {
                                Image("Milo").resizable().scaledToFit().frame(width: 136, height: 136)
                                    .accessibilityHidden(true)
                            }
                            Text(LocalizedStringKey(issue))
                                .font(.title3.weight(.semibold))
                                .accessibilityAddTraits(.isHeader)
                                .accessibilityFocused($issueFocused)
                            if session.origin != nil {
                                Button { session.retry() } label: {
                                    Text("Try again").frame(minHeight: 44)
                                }.buttonStyle(.borderedProminent).tint(Color(red: 0.14, green: 0.36, blue: 0.26))
                                    .foregroundStyle(.white)
                                    .keyboardShortcut("r", modifiers: .command)
                            } else {
                                Text("Contact the person who provided this app for a configured version.")
                                    .font(.footnote).foregroundStyle(.secondary)
                            }
                        }
                        .multilineTextAlignment(.center)
                        .padding(24)
                        .frame(maxWidth: .infinity, minHeight: viewport.size.height)
                    }
                    .scrollBounceBehavior(.basedOnSize)
                    .onAppear { issueFocused = true }
                }.background(surface.ignoresSafeArea())
            } else if session.loading {
                VStack(spacing: 12) {
                    Image("Milo").resizable().scaledToFit().frame(width: 112, height: 112).accessibilityHidden(true)
                    ProgressView("Preparing your journey")
                }.padding(26).background(.regularMaterial, in: RoundedRectangle(cornerRadius: 28))
            }
        }
    }
}
