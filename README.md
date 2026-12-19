# OpsPulse

OpsPulse is a local-data operations management prototype based on the [OpsPulse Figma design](https://www.figma.com/design/11ODuiGtIxi7CRoaAOMSUK/OpsPulse?node-id=0-1).

## Platform projects

- [Android](./android/README.md): Kotlin + Jetpack Compose
- [iOS](./ios/README.md): SwiftUI
- [Windows App](./Windows%20App/README.md): React + TypeScript + Vite web app

The board's 8 Web Application screens are in **Windows App**. The Android and iOS projects each include their 9 platform screens. All implementations currently use local sample data; no backend or live authentication is configured.

## Run the Windows App

```powershell
cd "Windows App"
npm install
npm run dev
```

See each platform README for native IDE setup instructions.
