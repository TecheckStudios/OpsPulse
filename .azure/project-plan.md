# OpsPulse project plan

## Goal

Implement the shared OpsPulse Figma screens as separate Android, iOS, and Windows App/browser projects, then provide company/site-scoped live operations data for manufacturing teams. Companies configure tracked metrics, record readings, view current alerts, and coordinate maintenance requests through one shared lifecycle.

## Platform structure

- `android/`: Kotlin and Jetpack Compose native app.
- `ios/`: Swift and SwiftUI native app.
- `Windows App/`: React, TypeScript, and Vite browser app.
- `backend/`: Node.js API with SQLite persistence, session authentication, simulated demo telemetry, and Server-Sent Events.

## Screens

- Android: `01_login`, `02_overview`, `03_assets`, `04_asset_detail`, `05_alerts`, `06_work_orders`, `07_work_order_detail`, `08_notifications`, `09_profile_settings`.
- iOS: `01_login`, `02_overview`, `03_assets`, `04_asset_detail`, `05_alerts`, `06_work_orders`, `07_work_order_detail`, `08_notifications`, `09_profile_settings`.
- Windows App: `01_dashboard`, `02_equipment_inventory`, `03_equipment_detail`, `04_alerts`, `05_maintenance`, `06_reports`, `07_team_access`, `08_settings`.

## Scope and implementation notes

- Each screen is reachable through platform-native navigation or web navigation.
- Tenant scope comes from the authenticated user session; API operations validate company/site ownership.
- Support multiple companies and sites, team logins, configurable metric definitions and thresholds, equipment, readings, derived alerts, and maintenance requests.
- Use the explicitly fictional Northstar demo company for simulated readings. Do not represent simulated data as a real sensor/SCADA integration.
- Maintenance requests follow Submitted → Assigned → In progress → Completed.
- The web client uses live server events; native clients refresh shared API data every 30 seconds.
- Keep the API's default local binding and demo credentials development-only. A production deployment still needs TLS, production identity, backups, monitoring, data-retention policies, and a managed database.
- Preserve the dark navy, pale cyan cards, and teal action styling visible in the Figma board.
- Validate the backend with Node's built-in test runner and build the web client. Native builds require Android Studio/SDK and macOS/Xcode, respectively.
- Detailed content not visible in the browser board should be kept consistent with screen names and the shared operations-management domain rather than presented as confirmed design detail.
