# OpsPulse iOS

Native SwiftUI iOS app. Open `OpsPulse.xcodeproj` in Xcode and run on an iOS 17+ simulator.

The app signs in to the shared OpsPulse API and refreshes the user's assigned site's equipment, readings, alerts, and maintenance requests every 30 seconds. Manual readings and work-request updates are shared with the web app. Use `demo@opspulse.local` / `DemoPass!234`, or create a company account and team logins in the Windows App and sign in here.

Run the API on the same Mac as the iOS simulator at `http://localhost:4174`; local networking is allowed for development. This setup is simulator-only. Before shipping, configure a production HTTPS API endpoint and remove the local-networking exception from the Xcode build settings.
