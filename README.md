# OpsPulse

OpsPulse is a manufacturing operations app based on the [OpsPulse Figma design](https://www.figma.com/design/11ODuiGtIxi7CRoaAOMSUK/OpsPulse?node-id=0-1). The Windows App now uses an authenticated local API for company/site-scoped equipment, configurable metrics, live readings, alerts, and shared maintenance requests.

## Platform projects

- [Android](./android/README.md): Kotlin + Jetpack Compose
- [iOS](./ios/README.md): SwiftUI
- [Windows App](./Windows%20App/README.md): React + TypeScript + Vite web app

The board's 8 Web Application screens are in **Windows App**. The Android and iOS projects each include their 9 platform screens and connect to the same API for live equipment, readings, alerts, and maintenance requests.

## Run the Windows App

```powershell
cd backend
npm run dev
```

In another terminal:

```powershell
cd "Windows App"
npm install
npm run dev
```

Use demo credentials `demo@opspulse.local` / `DemoPass!234`, or register a company workspace. The demo tenant is fictional and its readings are simulated. See [backend setup and limitations](./backend/README.md) and each platform README for native IDE instructions.
