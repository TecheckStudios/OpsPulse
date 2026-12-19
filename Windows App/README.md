# OpsPulse Windows App

React + TypeScript browser application for the 8 Web Application screens in the Figma board. The layout is responsive and can be run in a desktop browser or installed as a standard web app.

Start the API in a separate terminal first:

```powershell
cd ..\backend
npm run dev
```

Then start the web app:

```powershell
npm install
npm run dev
```

The Vite development server proxies `/api` requests to `http://127.0.0.1:4174`. The fictional Northstar demo workspace uses `demo@opspulse.local` / `DemoPass!234`; it receives simulated readings every 30 seconds. Register to create a separate company workspace with its own sites, team logins, equipment, metrics, readings, and requests. Admins can create team logins under Team access; passwords are not emailed. See [the API README](../backend/README.md) for backend options and production limitations.
