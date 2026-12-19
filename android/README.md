# OpsPulse Android

Native Android implementation using Kotlin and Jetpack Compose.

Open the `android` folder in Android Studio and sync Gradle. The sign-in uses the shared OpsPulse API; the demo credentials are prefilled.

The app loads the company's site, equipment, readings, alerts, and maintenance requests from the API, then refreshes every 30 seconds. Manual readings and maintenance request status updates are sent to the same API as the web app.

For the Android emulator, start the API on the host machine with these PowerShell commands:

```powershell
cd backend
$env:HOST = "0.0.0.0"
$env:PORT = "4174"
npm run dev
```

The app connects to `10.0.2.2:4174`. This development setup permits HTTP only for that emulator host. Configure an HTTPS API endpoint and update `ApiBaseUrl` and the network security configuration before distributing a production build. Create additional company accounts in the Windows App, then sign in with those credentials here.

Screens are selected from the top strip and bottom navigation: login, overview, assets, asset detail, alerts, work orders, work order detail, notifications, and profile settings.
