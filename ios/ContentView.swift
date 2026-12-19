import SwiftUI
import Combine
import Foundation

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

private struct MetricReading: Decodable, Identifiable {
    let id: String
    let name: String
    let unit: String
    let lowThreshold: Double?
    let highThreshold: Double?
    let latest: ReadingValue?
}

private struct ReadingValue: Decodable {
    let value: Double
    let recordedAt: String
}

private struct Equipment: Decodable, Identifiable {
    let id: String
    let name: String
    let category: String
    let location: String
    let status: String
    let metrics: [MetricReading]
}

private struct WorkOrder: Decodable, Identifiable {
    let id: String
    let assetId: String
    let asset: String
    let title: String
    let description: String
    let priority: String
    let status: String
    let requestedById: String
    let requestedBy: String
    let assignedToId: String?
    let assignedTo: String?
    let createdAt: String
    let updatedAt: String
}

private struct AlertRecord: Decodable, Identifiable {
    let id: String
    let assetId: String
    let asset: String
    let metric: String
    let value: Double
    let unit: String
    let threshold: Double
    let severity: String
    let recordedAt: String
    let message: String
}

private struct Site: Decodable {
    let id: String
    let name: String
}

private struct OpsUser: Decodable {
    let id: String
    let companyId: String
    let companyName: String
    let siteId: String
    let name: String
    let email: String
    let role: String
}

private struct TeamMember: Decodable, Identifiable {
    let id: String
    let name: String
    let email: String
    let role: String
}

private struct RecentReading: Decodable, Identifiable {
    let id: String
    let asset: String
    let metric: String
    let unit: String
    let value: Double
    let recordedAt: String
}

private struct DashboardData: Decodable {
    let site: Site
    let activeEquipment: Int
    let operational: Int
    let needsAttention: Int
    let critical: Int
    let openRequests: Int
    let activeAlerts: Int
    let recentReadings: [RecentReading]
}

private struct AuthResponse: Decodable { let user: OpsUser }

@MainActor
private final class OpsPulseStore: ObservableObject {
    @Published var user: OpsUser?
    @Published var dashboard: DashboardData?
    @Published var equipment: [Equipment] = []
    @Published var requests: [WorkOrder] = []
    @Published var alerts: [AlertRecord] = []
    @Published var team: [TeamMember] = []
    @Published var errorMessage = ""
    private var pollingTask: Task<Void, Never>?

    private let baseURL = "http://localhost:4174"

    private func request<T: Decodable>(
        _ path: String,
        method: String = "GET",
        body: [String: Any]? = nil
    ) async throws -> T {
        guard let url = URL(string: baseURL + path) else { throw URLError(.badURL) }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let httpResponse = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        guard (200..<300).contains(httpResponse.statusCode) else {
            let payload = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
            throw NSError(domain: "OpsPulseAPI", code: httpResponse.statusCode, userInfo: [
                NSLocalizedDescriptionKey: payload?["error"] as? String ?? "Request failed (\(httpResponse.statusCode))."
            ])
        }
        return try JSONDecoder().decode(T.self, from: data)
    }

    func restoreSession() async {
        do {
            struct MeResponse: Decodable { let user: OpsUser }
            let response: MeResponse = try await request("/api/auth/me")
            user = response.user
            try await refresh()
            startPolling()
        } catch {
            user = nil
        }
    }

    func login(email: String, password: String) async throws {
        let response: AuthResponse = try await request(
            "/api/auth/login",
            method: "POST",
            body: ["email": email, "password": password]
        )
        user = response.user
        try await refresh()
        startPolling()
    }

    func refresh() async throws {
        guard let user else { return }
        let query = "?siteId=\(user.siteId)"
        dashboard = try await request("/api/dashboard\(query)")
        equipment = try await request("/api/assets\(query)")
        requests = try await request("/api/work-requests\(query)")
        alerts = try await request("/api/alerts\(query)")
        team = try await request("/api/team")
        errorMessage = ""
    }

    func createRequest(assetId: String, title: String, description: String, priority: String) async throws {
        let _: WorkOrder = try await request(
            "/api/work-requests",
            method: "POST",
            body: ["siteId": user?.siteId ?? "", "assetId": assetId, "title": title, "description": description, "priority": priority]
        )
        try await refresh()
    }

    func advance(_ workOrder: WorkOrder) async throws {
        let nextStatus: String
        switch workOrder.status {
        case "Submitted": nextStatus = "Assigned"
        case "Assigned": nextStatus = "In progress"
        case "In progress": nextStatus = "Completed"
        default: nextStatus = workOrder.status
        }
        var body: [String: Any] = ["status": nextStatus]
        if nextStatus == "Assigned", let assignee = team.first?.id { body["assignedToId"] = assignee }
        let _: WorkOrder = try await request("/api/work-requests/\(workOrder.id)", method: "PATCH", body: body)
        try await refresh()
    }

    func record(assetId: String, metricId: String, value: Double) async throws {
        let _: ReadingValue = try await request(
            "/api/readings",
            method: "POST",
            body: ["assetId": assetId, "metricId": metricId, "value": value]
        )
        try await refresh()
    }

    func signOut() async {
        struct LogoutResponse: Decodable { let signedOut: Bool }
        do {
            let _: LogoutResponse = try await request("/api/auth/logout", method: "POST", body: [:])
        } catch {
            errorMessage = error.localizedDescription
        }
        pollingTask?.cancel()
        pollingTask = nil
        user = nil
        dashboard = nil
    }

    func startPolling() {
        pollingTask?.cancel()
        pollingTask = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(30))
                guard let self, !Task.isCancelled else { return }
                do { try await self.refresh() }
                catch { self.errorMessage = error.localizedDescription }
            }
        }
    }
}

struct ContentView: View {
    @StateObject private var store = OpsPulseStore()
    @State private var signedIn = false
    @State private var selected: OpsScreen = .overview
    @State private var showRequestSheet = false
    @State private var selectedAssetId = ""
    @State private var authError = ""

    var body: some View {
        ZStack {
            OpsPalette.navy.ignoresSafeArea()
            if signedIn {
                appContent
            } else {
                LoginScreen(errorMessage: authError) { email, password in
                    Task {
                        do {
                            try await store.login(email: email, password: password)
                            signedIn = true
                            authError = ""
                        } catch {
                            authError = error.localizedDescription
                        }
                    }
                }
            }
        }
        .preferredColorScheme(.dark)
        .task {
            await store.restoreSession()
            signedIn = store.user != nil
        }
    }

    private var appContent: some View {
        VStack(spacing: 0) {
            header
            screenPicker
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    ScreenBody(
                        screen: selected,
                        orders: store.requests,
                        equipment: store.equipment,
                        alerts: store.alerts,
                        dashboard: store.dashboard,
                        user: store.user,
                        selectedAssetId: selectedAssetId,
                        onCreateOrder: { showRequestSheet = true },
                        onAdvanceOrder: { workOrder in
                            Task { do { try await store.advance(workOrder) } catch { store.errorMessage = error.localizedDescription } }
                        },
                        onOpenAsset: { assetId in selectedAssetId = assetId; selected = .assetDetail },
                        onRecordReading: { assetId, metricId, value in
                            Task { do { try await store.record(assetId: assetId, metricId: metricId, value: value) } catch { store.errorMessage = error.localizedDescription } }
                        },
                        onSignOut: { Task { await store.signOut(); signedIn = false } }
                    )
                    if let error = store.errorMessage.nilIfEmpty {
                        Text(error).font(.system(size: 11)).foregroundStyle(Color.orange)
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 16)
                .padding(.bottom, 24)
            }
            bottomNavigation
        }
        .sheet(isPresented: $showRequestSheet) {
            MaintenanceRequestSheet(equipment: store.equipment) { assetId, title, description, priority in
                try await store.createRequest(assetId: assetId, title: title, description: description, priority: priority)
            }
            .presentationDetents([.medium, .large])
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

}

private struct LoginScreen: View {
    let errorMessage: String
    let onContinue: (String, String) -> Void
    @State private var email = "demo@opspulse.local"
    @State private var password = "DemoPass!234"

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Spacer()
            Text("OpsPulse").font(.system(size: 28, weight: .bold, design: .rounded)).foregroundStyle(OpsPalette.card)
            Text("Operations, in sync.").font(.system(size: 23, weight: .bold, design: .rounded)).foregroundStyle(.white)
            Text("Sign in to your company workspace.").font(.system(size: 13)).foregroundStyle(OpsPalette.muted).padding(.bottom, 8)
            TextField("Email", text: $email).textInputAutocapitalization(.never).keyboardType(.emailAddress).loginField()
            SecureField("Password", text: $password).loginField()
            if !errorMessage.isEmpty { Text(errorMessage).font(.system(size: 11)).foregroundStyle(Color.orange) }
            Button { onContinue(email, password) } label: {
                Text("Sign in").font(.system(size: 14, weight: .bold)).foregroundStyle(.white)
                    .frame(maxWidth: .infinity).padding(.vertical, 14)
                    .background(OpsPalette.teal, in: RoundedRectangle(cornerRadius: 14))
            }
            Text("Demo login is prefilled. Register a workspace in the Windows App.")
                .font(.system(size: 10)).foregroundStyle(OpsPalette.muted)
            Spacer()
        }
        .padding(.horizontal, 24)
    }
}

private struct MaintenanceRequestSheet: View {
    let equipment: [Equipment]
    let onSubmit: (String, String, String, String) async throws -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var assetId = ""
    @State private var title = ""
    @State private var description = ""
    @State private var priority = "Normal"
    @State private var errorMessage = ""
    @State private var submitting = false

    var body: some View {
        NavigationStack {
            Form {
                Picker("Equipment", selection: $assetId) {
                    ForEach(equipment) { asset in Text(asset.name).tag(asset.id) }
                }
                TextField("Request title", text: $title)
                TextField("Description", text: $description, axis: .vertical)
                    .lineLimit(3...6)
                Picker("Priority", selection: $priority) {
                    ForEach(["Low", "Normal", "High", "Urgent"], id: \.self) { Text($0) }
                }
                if !errorMessage.isEmpty { Text(errorMessage).foregroundStyle(.red) }
                Button(submitting ? "Submitting..." : "Submit request") {
                    Task {
                        submitting = true
                        do {
                            try await onSubmit(assetId, title, description, priority)
                            dismiss()
                        } catch {
                            errorMessage = error.localizedDescription
                        }
                        submitting = false
                    }
                }
                .disabled(submitting || assetId.isEmpty || title.isEmpty || description.isEmpty)
            }
            .navigationTitle("Maintenance request")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
            .onAppear { assetId = equipment.first?.id ?? "" }
        }
    }
}

private struct ScreenBody: View {
    let screen: OpsScreen
    let orders: [WorkOrder]
    let equipment: [Equipment]
    let alerts: [AlertRecord]
    let dashboard: DashboardData?
    let user: OpsUser?
    let selectedAssetId: String
    let onCreateOrder: () -> Void
    let onAdvanceOrder: (WorkOrder) -> Void
    let onOpenAsset: (String) -> Void
    let onRecordReading: (String, String, Double) -> Void
    let onSignOut: () -> Void
    @State private var readingValue = ""
    @State private var readingMetricId = ""

    private var selectedAsset: Equipment? { equipment.first { $0.id == selectedAssetId } }

    var body: some View {
        switch screen {
        case .overview:
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: dashboard?.site.name ?? "Operations", subtitle: "Live status for your company site.")
                HStack(spacing: 10) {
                    MetricCard(title: "Equipment", value: "\(dashboard?.activeEquipment ?? 0)", note: "\(dashboard?.operational ?? 0) operating")
                    MetricCard(title: "Open requests", value: "\(dashboard?.openRequests ?? 0)", note: "Shared request queue")
                }
                InfoCard(title: "Active alerts", value: "\(dashboard?.activeAlerts ?? 0)", note: "\(dashboard?.critical ?? 0) critical equipment")
                sectionHeading("Latest readings")
                ForEach(dashboard?.recentReadings ?? []) { reading in
                    InfoCard(title: reading.asset, value: "\(reading.value) \(reading.unit)", note: "\(reading.metric) · \(reading.recordedAt)")
                }
                sectionHeading("Maintenance requests")
                ForEach(orders.prefix(3)) { order in WorkOrderCard(order: order, onAdvance: onAdvanceOrder) }
                ActionButton(title: "＋  New maintenance request", action: onCreateOrder)
            }
        case .assets:
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: "Assets", subtitle: "Current equipment and readings")
                ForEach(equipment) { asset in
                    Button { onOpenAsset(asset.id) } label: {
                        VStack(alignment: .leading, spacing: 7) {
                            HStack {
                                Text(asset.name).font(.system(size: 15, weight: .bold))
                                Spacer()
                                Text(asset.status).font(.system(size: 10, weight: .semibold))
                                    .foregroundStyle(asset.status == "Operational" ? OpsPalette.teal : Color(hex: 0x944B5B))
                            }
                            Text("\(asset.category) · \(asset.location)").font(.system(size: 11)).foregroundStyle(OpsPalette.ink.opacity(0.72))
                            ForEach(asset.metrics) { metric in
                                Text("\(metric.name): \(metric.latest.map { "\($0.value) \(metric.unit)" } ?? "No reading")")
                                    .font(.system(size: 10)).foregroundStyle(OpsPalette.ink.opacity(0.72))
                            }
                        }
                        .padding(15).frame(maxWidth: .infinity, alignment: .leading)
                        .background(OpsPalette.card, in: RoundedRectangle(cornerRadius: 18))
                        .foregroundStyle(OpsPalette.ink)
                    }.buttonStyle(.plain)
                }
            }
        case .assetDetail:
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: selectedAsset?.name ?? "Equipment", subtitle: selectedAsset?.location ?? "Select equipment from the inventory")
                InfoCard(title: "Equipment status", value: selectedAsset?.status ?? "Unavailable", note: selectedAsset?.category ?? "")
                ForEach(selectedAsset?.metrics ?? []) { metric in
                    InfoCard(
                        title: metric.name,
                        value: metric.latest.map { "\($0.value) \(metric.unit)" } ?? "No reading",
                        note: "Configured limits: \(metric.lowThreshold.map { String($0) } ?? "—") to \(metric.highThreshold.map { String($0) } ?? "—") \(metric.unit)"
                    )
                }
                if let selectedAsset, !selectedAsset.metrics.isEmpty {
                    HStack {
                        ForEach(selectedAsset.metrics) { metric in
                            Button(metric.name) { readingMetricId = metric.id }
                                .font(.system(size: 10, weight: .semibold))
                                .foregroundStyle((readingMetricId.isEmpty ? selectedAsset.metrics.first?.id : readingMetricId) == metric.id ? OpsPalette.card : OpsPalette.muted)
                        }
                    }
                    if let metric = selectedAsset.metrics.first(where: { $0.id == readingMetricId }) ?? selectedAsset.metrics.first {
                        TextField("Manual \(metric.name) reading", text: $readingValue).keyboardType(.decimalPad).loginField()
                        ActionButton(title: "Save reading") {
                            if let value = Double(readingValue) {
                                onRecordReading(selectedAsset.id, metric.id, value)
                                readingValue = ""
                            }
                        }
                    }
                }
                ActionButton(title: "Create maintenance request", action: onCreateOrder)
            }
        case .alerts:
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: "Alerts", subtitle: "Current readings outside operating limits")
                ForEach(alerts) { alert in
                    AlertCard(
                        title: "\(alert.metric) · \(alert.asset)",
                        status: alert.severity,
                        description: "\(alert.message) Value \(alert.value) \(alert.unit); limit \(alert.threshold) \(alert.unit)."
                    )
                }
                if alerts.isEmpty { InfoCard(title: "No active alerts", value: "Readings are within configured limits", note: "Alerts update with new readings.") }
            }
        case .workOrders:
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: "Maintenance requests", subtitle: "Shared request lifecycle")
                ForEach(orders) { order in WorkOrderCard(order: order, onAdvance: onAdvanceOrder) }
                ActionButton(title: "＋  New maintenance request", action: onCreateOrder)
            }
        case .workOrderDetail:
            let order = orders.first
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: order?.title ?? "Maintenance request", subtitle: order?.asset ?? "No request available")
                InfoCard(title: "Status", value: order?.status ?? "Unavailable", note: "Requested by \(order?.requestedBy ?? "—")")
                InfoCard(title: "Description", value: order?.description ?? "—", note: "Assigned to \(order?.assignedTo ?? "Unassigned")")
                if let order, order.status != "Completed" {
                    ActionButton(title: "Advance request", action: { onAdvanceOrder(order) })
                }
                ActionButton(title: "Create another request", action: onCreateOrder)
            }
        case .notifications:
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: "Notifications", subtitle: "Live workspace updates")
                ForEach(alerts) { alert in InfoCard(title: alert.metric, value: alert.asset, note: alert.message) }
                ForEach(orders.prefix(5)) { order in InfoCard(title: order.title, value: order.status, note: order.asset) }
            }
        case .profileSettings:
            VStack(alignment: .leading, spacing: 12) {
                SectionIntro(title: "Profile settings", subtitle: "Authenticated workspace account")
                InfoCard(title: "Company", value: user?.companyName ?? "Company workspace", note: dashboard?.site.name ?? "")
                InfoCard(title: "Role", value: user?.role ?? "", note: user?.email ?? "")
                ActionButton(title: "Sign out", action: onSignOut)
            }
        }
    }

    private func sectionHeading(_ title: String) -> some View {
        Text(title).font(.system(size: 16, weight: .bold, design: .rounded)).foregroundStyle(.white).padding(.top, 4)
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
    let onAdvance: (WorkOrder) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(order.title).font(.system(size: 15, weight: .bold)).foregroundStyle(OpsPalette.ink)
            Text("\(order.asset) · \(order.assignedTo ?? "Unassigned")").font(.system(size: 11)).foregroundStyle(OpsPalette.ink.opacity(0.72))
            Text(order.status).font(.system(size: 11, weight: .bold)).foregroundStyle(order.status == "Submitted" ? Color(hex: 0x944B5B) : OpsPalette.teal).padding(.top, 4)
            if order.status != "Completed" {
                Button(order.status == "Submitted" ? "Assign" : order.status == "Assigned" ? "Start" : "Complete") {
                    onAdvance(order)
                }
                .font(.system(size: 11, weight: .semibold))
                .foregroundStyle(OpsPalette.teal)
            }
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

private extension String {
    var nilIfEmpty: String? { isEmpty ? nil : self }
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
