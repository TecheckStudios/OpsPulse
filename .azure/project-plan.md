# OpsPulse project plan

## Goal

Implement the screens in the shared OpsPulse Figma file as separate Android, iOS, and Windows App/browser projects. The user approved this initial architecture and a local sample-data prototype without a backend.

## Platform structure

- `android/`: Kotlin and Jetpack Compose native app.
- `ios/`: Swift and SwiftUI native app.
- `Windows App/`: React, TypeScript, and Vite browser app.

## Screens

- Android: `01_login`, `02_overview`, `03_assets`, `04_asset_detail`, `05_alerts`, `06_work_orders`, `07_work_order_detail`, `08_notifications`, `09_profile_settings`.
- iOS: `01_login`, `02_overview`, `03_assets`, `04_asset_detail`, `05_alerts`, `06_work_orders`, `07_work_order_detail`, `08_notifications`, `09_profile_settings`.
- Windows App: `01_dashboard`, `02_equipment_inventory`, `03_equipment_detail`, `04_alerts`, `05_maintenance`, `06_reports`, `07_team_access`, `08_settings`.

## Scope and implementation notes

- Each screen is reachable through platform-native navigation or web navigation.
- Use local sample records and in-app state; do not add a remote API or authentication backend.
- Preserve the dark navy, pale cyan cards, and teal action styling visible in the Figma board.
- Build and validate the web project locally. Android and iOS source projects should be structured for their native IDEs; iOS compilation requires macOS/Xcode.
- Detailed content not visible in the browser board should be kept consistent with screen names and the shared operations-management domain rather than presented as confirmed design detail.
