# A_TECH_CHAT Web

React 19 + Vite 8 web client for `A_TECH_CHAT`.

## Structure

- `src/App.jsx` — main shell and real-time Socket.io orchestration
- `src/constants/i18n.js` — navigation tabs, role helpers, Arabic/English translations
- `src/utils/chat.js` — chat titles, deduplication, preview updates, URL/time/duration helpers
- `src/services/api.js` — Axios client and Socket.io session manager
- `src/components/common/` — `Avatar`, `Modal`, `StatusMark`
- `src/components/auth/` — `AuthScreen` (Login, Register, Email OTP verification)
- `src/components/chat/` — `WelcomePane`, `ContextMenu`, `MessageContent`
- `src/components/modals/` — `ChatModals`, `ProfileModal`, `AdminModal`
- `src/components/tabs/` — `TabSidebar` (24h Statuses/Updates, Communities, Call History)

## Run & verify

```powershell
cd D:\A_TECH_CHAT\web_app
npm install
npm run dev
```

Open `http://localhost:5173`. The frontend connects to `VITE_API_URL` (defaults to `http://localhost:3000`).

```powershell
npm run lint
npm run build
```
