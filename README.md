# A_TECH_CHAT

## Run locally (Windows)

Start the API and Socket.io server:

```powershell
cd D:\A_TECH_CHAT\server
npm install
npm start
```

In another PowerShell window, start the React/Vite web app:

```powershell
cd D:\A_TECH_CHAT\web_app
npm install
npm run dev
```

Open **http://localhost:5173**. The app uses the server at `http://localhost:3000`.

Copy `server\.env.example` to `server\.env` and configure `SMTP_HOST`,
`SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and a strong `JWT_SECRET`.
Registration sends an email verification code and does not issue a session until
the code is confirmed. The founder account is reserved for the address defined
in `server/src/roles.js`; register and verify that account to use founder access.

The admin console is available to admin accounts from the shield button. Account
settings let each user change their profile photo, name, about text, password,
theme, and accent color.

The server currently uses a local SQLite database. Local database files,
uploads, dependencies, and environment files are excluded from Git; use
`.env.example` as the safe configuration template.
