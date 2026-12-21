# A_TECH_CHAT Web

## Run on Windows

Start the backend in one PowerShell window:

```powershell
cd D:\A_TECH_CHAT\server
npm start
```

Start this React/Vite frontend in another:

```powershell
cd D:\A_TECH_CHAT\web_app
npm install
npm run dev
```

Open http://localhost:5173. The frontend connects to http://localhost:3000.
Configure real SMTP settings in `server\.env` before registration; email
verification codes are never returned by the API or shown in the UI.

The staff dashboard reflects the member's database-backed rank. Role and account
changes are enforced by the server, and the Founder-only settings and audit log
are not granted by hiding or displaying frontend controls.

Build the frontend with `npm run build`.
