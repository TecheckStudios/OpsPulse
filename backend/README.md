# OpsPulse API

Local development API for tenant-scoped equipment, configurable metrics, readings, alerts, and maintenance requests. It uses Node's built-in SQLite support and Server-Sent Events; no packages need to be installed.

```powershell
node --version
npm run dev
```

Use Node 22.13 or newer. The demo tenant is fictional and its sensor readings are simulated every 30 seconds. Local demo sign-in:

- Email: `demo@opspulse.local`
- Password: `DemoPass!234`

The demo account is seeded only outside production. New workspaces can be created through the registration screen. Set `OPSPULSE_DB_PATH` to choose a database file, `PORT` to change the API port, and `ENABLE_SIMULATOR=false` to turn off simulated readings.

This local API is a development/demo foundation, not a production deployment. Before hosting real company data, configure TLS, production identity, backups, monitoring, retention policies, and a managed database.
