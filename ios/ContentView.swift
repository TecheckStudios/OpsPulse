import SwiftUI

private enum OpsPalette {
    static let navy = Color(hex: 0x071629)
    static let card = Color(hex: 0xBCE7EF)
    static let teal = Color(hex: 0x087C75)
    static let ink = Color(hex: 0x102B3C)
    static let muted = Color(hex: 0x91A4B7)
}

private enum OpsScreen: String, CaseIterable, Identifiable {
    case overview = "Overview"
    case assets = "Assets"
    case assetDetail = "Asset detail"
    case alerts = "Alerts"
    case workOrders = "Work orders"
    case workOrderDetail = "Work order detail"
    case notifications = "Notifications"
    case profileSettings = "Profile settings"

    var id: String { rawValue }
    var shortTitle: String {
        switch self {
        case .overview: return "Home"
        case .assets: return "Assets"
        case .assetDetail: return "Detail"
        case .alerts: return "Alerts"
        case .workOrders: return "Work"
        case .workOrderDetail: return "Order"
        case .notifications: return "Updates"
        case .profileSettings: return "Profile"
        }
    }
}

private struct WorkOrder: Identifiable {
    let id = UUID()
    let title: String
    let asset: String
    let owner: String
    let status: String
}

private struct Equipment: Identifiable {
    let id: String
    let name: String
    let location: String
    let status: String
}

private let equipmentList = [
    Equipment(id: "CV-04", name: "Conveyor 04", location: "Production line A", status: "Needs attention"),
    Equipment(id: "PS-A1", name: "Pump Station A", location: "Utilities · North", status: "Operational"),
    Equipment(id: "PL-02", name: "Press Line 02", location: "Production line B", status: "Critical"),
    Equipment(id: "CH-01", name: "Chiller Unit 01", location: "Roof · Building 1", status: "Operational"),
]

private let alertList = [
    ("Bearing temperature high", "Conveyor 04 · Critical", "Temperature reached 72°C, above the 65°C threshold."),
    ("Hydraulic pressure drop", "Press Line 02 · High", "Pressure is 18% below its 24-hour average."),
    ("Filter replacement due", "Pump Station A · Medium", "Scheduled maintenance is due within 24 hours."),
]

struct ContentView: View {
    @State private var signedIn = false
    @State private var selected: OpsScreen = .overview
    @State private var orders = [
        WorkOrder(title: "Inspect bearing", asset: "Conveyor 04", owner: "Jordan Lee", status: "Overdue"),
        WorkOrder(title: "Replace filter", asset: "Pump Station A", owner: "Sam Rivera", status: "Scheduled"),
        WorkOrder(title: "Safety check", asset: "Press Line 02", owner: "Taylor Kim", status: "Scheduled"),
    ]

    var body: some View {
        ZStack {
            OpsPalette.navy.ignoresSafeArea()
            if signedIn {
                appContent
            } else {
                LoginScreen(onContinue: { signedIn = true })
            }
        }
        .preferredColorScheme(.dark)
    }

    private var appContent: some View {
        VStack(spacing: 0) {
            header
            screenPicker
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    ScreenBody(
                        screen: selected,
                        orders: orders,
                        onCreateOrder: createWorkOrder,
                        onOpenAsset: { selected = .assetDetail },
                        onSignOut: { signedIn = false }
                    )
                }
                .padding(.horizontal, 16)
                .padding(.top, 16)
                .padding(.bottom, 24)
            }
            bottomNavigation
        }
    }

    private var header: some View {
        HStack {
            VStack(alignment: .leading, spacing: 3) {
                Text("OpsPulse")
                    .font(.system(size: 17, weight: .bold, design: .rounded))
                    .foregroundStyle(.white)
                Text(selected.rawValue)
                    .font(.system(size: 11, weight: .medium))
                    .foregroundStyle(OpsPalette.muted)
            }
            Spacer()
            Button {
                selected = .notifications
            } label: {
                Image(systemName: "bell.badge")
                    .font(.system(size: 17, weight: .medium))
                    .foregroundStyle(OpsPalette.card)
                    .frame(width: 38, height: 38)
                    .background(Color.white.opacity(0.06), in: Circle())
            }
            .accessibilityLabel("Notifications")
        }
        .padding(.horizontal, 18)
        .padding(.vertical, 11)
    }

    private var screenPicker: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 7) {
                ForEach(OpsScreen.allCases) { screen in
                    Button {
                        selected = screen
                    } label: {
                        Text(screen.shortTitle)
                            .font(.system(size: 10, weight: .semibold))
                            .foregroundStyle(selected == screen ? OpsPalette.card : OpsPalette.muted)
                            .padding(.horizontal, 12)
                            .padding(.vertical, 8)
                            .background(selected == screen ? OpsPalette.teal.opacity(0.35) : Color.white.opacity(0.04), in: Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 14)
        }
        .padding(.bottom, 4)
    }

    private var bottomNavigation: some View {
        HStack(spacing: 0) {
            ForEach([OpsScreen.overview, .assets, .alerts, .workOrders]) { screen in
                Button {
                    selected = screen
                } label: {
                    VStack(spacing: 4) {
                        Image(systemName: icon(for: screen))
                            .font(.system(size: 16, weight: .medium))
                        Text(screen.shortTitle)
                            .font(.system(size: 9, weight: .medium))
                    }
                    .foregroundStyle(selected == screen ? OpsPalette.card : OpsPalette.muted)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 9)
                }
                .buttonStyle(.plain)
            }
        }
        .background(Color(hex: 0x0B2034))
    }

    private func icon(for screen: OpsScreen) -> String {
        switch screen {
        case .overview: return "square.grid.2x2"
        case .assets: return "shippingbox"
        case .alerts: return "exclamationmark.triangle"
        case .workOrders: return "checklist"
        default: return "circle"
        }
    }

    private func createWorkOrder() {
        orders.insert(
            WorkOrder(title: "Routine inspection", asset: "Chiller Unit 01", owner: "Unassigned", status: "Scheduled"),
            at: 0
        )
        selected = .workOrders
    }
}

private struct LoginScreen: View {
    let onContinue: () -> Void
    @State private var email = ""
    @State private var password = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Spacer()
            Text("OpsPulse")
                .font(.system(size: 28, weight: .bold, design: .rounded))
                .foregroundStyle(OpsPalette.card)
            Text("Operations, in sync.")
                .font(.system(size: 23, weight: .bold, design: .rounded))
            .foregroundStyle(.white)
            Text("Sign in to your workspace to continue.")
                .font(.system(size: 13))
                .foregroundStyle(OpsPalette.muted)
                .padding(.bottom, 8)
            TextField("Email", text: $email)
                .textInputAutocapitalization(.never)
                .keyboardType(.emailAddress)
                .loginField()
            SecureField("Password", text: $password)
                .loginField()
            Button(action: onContinue) {
                Text("Sign in")
                    .font(.system(size: 14, weight: .bold))
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 14)
                    .background(OpsPalette.teal, in: RoundedRectangle(cornerRadius: 14))
            }
            Button("Continue with sample workspace", action: onContinue)
                .font(.system(size: 12, weight: .semibold))
                .foregroundStyle(OpsPalette.card)
                .frame(maxWidth: .infinity)
            Spacer()
        }
        .padding(.horizontal, 24)
    }
}

private struct ScreenBody: View {
    let screen: OpsScreen
    let orders: [WorkOrder]
    let onCreateOrder: () -> Void
    let onOpenAsset: () -> Void
    let onSignOut: () -> Void
    @State private var dailySummaryEnabled = true
    @State private var alertsEnabled = true

    var body: some View {
        switch screen {
        case .overview:
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: "Good morning", subtitle: "Here’s how your operations are doing today.")
                HStack(spacing: 10) {
                    MetricCard(title: "Equipment", value: "128", note: "96% operational")
                    MetricCard(title: "Open work", value: "18", note: "6 due today")
                }
                InfoCard(title: "Equipment health", value: "96.4% uptime this week", note: "↑ 2.1% from last month")
                sectionHeading("Recent work orders")
                ForEach(orders.prefix(3)) { order in WorkOrderCard(order: order) }
                ActionButton(title: "＋  New work order", action: onCreateOrder)
            }
        case .assets:
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: "Assets", subtitle: "Equipment across your facility")
                ForEach(equipmentList) { asset in
                    Button(action: onOpenAsset) {
                        VStack(alignment: .leading, spacing: 7) {
                            HStack {
                                Text(asset.name).font(.system(size: 15, weight: .bold))
                                Spacer()
                                Text(asset.status).font(.system(size: 10, weight: .semibold)).foregroundStyle(OpsPalette.teal)
                            }
                            Text("\(asset.location) · \(asset.id)")
                                .font(.system(size: 11))
                                .foregroundStyle(OpsPalette.ink.opacity(0.72))
                        }
                        .padding(15)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(OpsPalette.card, in: RoundedRectangle(cornerRadius: 18))
                        .foregroundStyle(OpsPalette.ink)
                    }
                    .buttonStyle(.plain)
                }
            }
        case .assetDetail:
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: "Conveyor 04", subtitle: "Production line A · CV-04")
                MetricCard(title: "Asset health", value: "Needs attention", note: "Bearing temperature is above threshold")
                InfoCard(title: "Current temperature", value: "72°C", note: "Operating threshold: 65°C")
                InfoCard(title: "Recent activity", value: "Temperature warning · Today, 9:42 AM", note: "Routine inspection · May 18")
                ActionButton(title: "Create work order", action: onCreateOrder)
            }
        case .alerts:
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: "Alerts", subtitle: "Issues that need your attention")
                ForEach(Array(alertList.enumerated()), id: \.offset) { item in
                    AlertCard(title: item.element.0, status: item.element.1, description: item.element.2)
                }
            }
        case .workOrders:
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: "Work orders", subtitle: "Planned and active maintenance")
                ForEach(orders) { order in WorkOrderCard(order: order) }
                ActionButton(title: "＋  New work order", action: onCreateOrder)
            }
        case .workOrderDetail:
            let order = orders.first
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: order?.title ?? "Inspect bearing", subtitle: "\(order?.asset ?? "Conveyor 04") · Assigned to \(order?.owner ?? "Jordan Lee")")
                InfoCard(title: "Status", value: order?.status ?? "Overdue", note: "Due today · 10:30 AM")
                InfoCard(title: "Description", value: "Inspect the bearing and record temperature and vibration readings.", note: "Safety checklist required before starting.")
                ActionButton(title: "Create follow-up order", action: onCreateOrder)
            }
        case .notifications:
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: "Notifications", subtitle: "Recent updates for your workspace")
                InfoCard(title: "Bearing temperature high", value: "Conveyor 04 · 8 min ago", note: "Critical equipment alert")
                InfoCard(title: "Filter replacement due", value: "Pump Station A · 1 hour ago", note: "Maintenance reminder")
                InfoCard(title: "Work order assigned", value: "Safety check · Today, 8:30 AM", note: "Assigned to Taylor Kim")
            }
        case .profileSettings:
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: "Profile settings", subtitle: "Manage your account and preferences")
                InfoCard(title: "Operations lead", value: "Administrator", note: "admin@opspulse.example")
                ToggleCard(title: "Daily operations summary", subtitle: "Receive a daily facility overview.", isOn: $dailySummaryEnabled)
                ToggleCard(title: "Alert notifications", subtitle: "Get notified about critical equipment issues.", isOn: $alertsEnabled)
                ActionButton(title: "Sign out", action: onSignOut)
            }
        }
    }

    private func sectionHeading(_ title: String) -> some View {
        Text(title)
            .font(.system(size: 16, weight: .bold, design: .rounded))
            .foregroundStyle(.white)
            .padding(.top, 4)
    }
}

private struct SectionIntro: View {
    let title: String
    let subtitle: String

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.system(size: 21, weight: .bold, design: .rounded)).foregroundStyle(.white)
            Text(subtitle).font(.system(size: 12)).foregroundStyle(OpsPalette.muted)
        }
        .padding(.bottom, 3)
    }
}

private struct MetricCard: View {
    let title: String
    let value: String
    let note: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.system(size: 10, weight: .medium)).foregroundStyle(OpsPalette.ink.opacity(0.72))
            Text(value).font(.system(size: 17, weight: .bold, design: .rounded)).foregroundStyle(OpsPalette.ink)
            Text(note).font(.system(size: 9)).foregroundStyle(OpsPalette.ink.opacity(0.72))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(13)
        .background(OpsPalette.card, in: RoundedRectangle(cornerRadius: 18))
    }
}

private struct InfoCard: View {
    let title: String
    let value: String
    let note: String

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(title).font(.system(size: 10, weight: .medium)).foregroundStyle(OpsPalette.ink.opacity(0.7))
            Text(value).font(.system(size: 14, weight: .bold)).foregroundStyle(OpsPalette.ink)
            Text(note).font(.system(size: 10)).foregroundStyle(OpsPalette.ink.opacity(0.72))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(15)
        .background(OpsPalette.card, in: RoundedRectangle(cornerRadius: 18))
    }
}

private struct WorkOrderCard: View {
    let order: WorkOrder

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(order.title).font(.system(size: 15, weight: .bold)).foregroundStyle(OpsPalette.ink)
            Text("\(order.asset) · \(order.owner)").font(.system(size: 11)).foregroundStyle(OpsPalette.ink.opacity(0.72))
            Text(order.status).font(.system(size: 11, weight: .bold)).foregroundStyle(order.status == "Overdue" ? Color(hex: 0x944B5B) : OpsPalette.teal).padding(.top, 4)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(OpsPalette.card, in: RoundedRectangle(cornerRadius: 18))
    }
}

private struct AlertCard: View {
    let title: String
    let status: String
    let description: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.system(size: 14, weight: .bold)).foregroundStyle(OpsPalette.ink)
            Text(status).font(.system(size: 10, weight: .bold)).foregroundStyle(Color(hex: 0x944B5B))
            Text(description).font(.system(size: 10)).foregroundStyle(OpsPalette.ink.opacity(0.72))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(15)
        .background(OpsPalette.card, in: RoundedRectangle(cornerRadius: 18))
    }
}

private struct ToggleCard: View {
    let title: String
    let subtitle: String
    @Binding var isOn: Bool

    var body: some View {
        Toggle(isOn: $isOn) {
            VStack(alignment: .leading, spacing: 4) {
                Text(title).font(.system(size: 12, weight: .bold)).foregroundStyle(OpsPalette.ink)
                Text(subtitle).font(.system(size: 9)).foregroundStyle(OpsPalette.ink.opacity(0.7))
            }
        }
        .tint(OpsPalette.teal)
        .padding(15)
        .background(OpsPalette.card, in: RoundedRectangle(cornerRadius: 18))
    }
}

private struct ActionButton: View {
    let title: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(title)
                .font(.system(size: 13, weight: .bold))
                .foregroundStyle(.white)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 14)
                .background(OpsPalette.teal, in: RoundedRectangle(cornerRadius: 14))
        }
        .buttonStyle(.plain)
    }
}

private extension View {
    func loginField() -> some View {
        self
            .padding(12)
            .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 10))
            .foregroundStyle(.white)
            .autocorrectionDisabled()
    }
}

private extension Color {
    init(hex: UInt32) {
        self.init(
            .sRGB,
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255,
            opacity: 1
        )
    }
}
