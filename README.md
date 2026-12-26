# A_TECH_CHAT

Full-stack chat and community platform with:
- **`server/`**: Modular Express 5, Socket.io 4, SQLite, JWT, Nodemailer, Multer, and Sharp backend
- **`web_app/`**: Modular React 19 + Vite 8 web client (Chats, 24h Statuses/Updates, Communities, Call History, Profile & Admin Console)
- **`chat_app/`**: Flutter client wired to the real REST and Socket.io backend (Login / Register / Email Verification, Chats, Statuses, Communities, Calls, and real-time chat room)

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

Open **http://localhost:5173**. The web app uses the server at `http://localhost:3000`.

### Environment configuration

Copy `server\.env.example` to `server\.env` and configure:
- `JWT_SECRET` (strong random secret, 32+ characters in production)
- `FOUNDER_EMAIL` (reserved founder account email)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`

Registration sends a real email verification code and does not issue a session until verified.

### Google sign-in

Create a Google OAuth Web client in Google Cloud Console and add its client ID to both `server\.env` (`GOOGLE_CLIENT_ID`) and `web_app\.env` (`VITE_GOOGLE_CLIENT_ID`). Add the web app origin (for example `http://localhost:5173`) to the OAuth client's authorized JavaScript origins, then restart the server and Vite. Google sign-in verifies the ID token on the server and accepts only accounts with a Google-verified email.

### Security notes

- Uploaded files under `/uploads/:filename` are **not** publicly exposed; they require either a valid `Authorization: Bearer` header or an HMAC-signed expiring URL issued by the API.
- Device registration (`POST /api/devices/register`) accepts **public keys only** and strictly rejects private/`identityKey` fields. Flutter keeps the X25519 private key exclusively on-device inside `FlutterSecureStorage`.
- End-to-end encryption for chat messages is not yet enabled on the web client; UI notices accurately describe current account security (password hashing + email verification).

### Testing & verification

```powershell
# Server unit + security integration tests
cd D:\A_TECH_CHAT\server
npm run check
npm test

# Web lint + production build
cd D:\A_TECH_CHAT\web_app
npm run lint
npm run build

# Flutter static analysis + tests
cd D:\A_TECH_CHAT\chat_app
flutter analyze
flutter test
```
