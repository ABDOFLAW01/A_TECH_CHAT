# A_TECH_CHAT Server

Express, Socket.io, SQLite, and JWT backend for the React A_TECH_CHAT frontend.

## Features

- Password-based registration and login with bcrypt password hashing
- Mandatory email OTP verification delivered by configured SMTP; codes are hashed, expire, and are attempt/rate limited
- Eight database-backed staff ranks with hierarchy checks, account suspension, role freezing, and administrative audit logs
- Editable profile name, about, avatar, light/dark theme, and accent color
- JWT authentication for REST and Socket.io
- User profile and online/last-seen status
- Direct and group chats
- Text, file, image, and reply message records
- Sent/delivered/seen message states
- Local uploads with a 10 MB limit and MIME allowlist
- Realtime rooms, typing, delivery, seen, and presence events

## Setup

```powershell
cd D:\A_TECH_CHAT\server
npm install
Copy-Item .env.example .env
npm start
```

The SQLite database is created automatically at `server/chat.sqlite`. Uploaded files are stored in `server/uploads/`.

Before starting, copy `.env.example` to `.env` and set `JWT_SECRET` to a random secret and configure real `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`. Registration intentionally fails until SMTP is configured; no development or production OTP is returned in API responses. Phone-number OTP is not enabled: it needs a real SMS provider integration.

The Founder rank is reserved for `abdoflaw01@gmail.com` and is applied automatically after registration or by migration. Legacy `admin` accounts other than the Founder account migrate to Administrative Assistant (level 5) to preserve staff access without granting Founder authority. Role choices and account actions are checked against the current database rank on every request.

To grant admin access to an existing, active account after its email is verified, run:

```powershell
npm run admin:setup -- abdoflaw01@gmail.com
```

The command refuses other emails, missing, unverified, or deactivated accounts. It does not create accounts, set passwords, or bypass email verification.
Open `http://localhost:3000` for the branded server landing page, or `http://localhost:5173` for the React web app. Set `WEB_APP_URL` if Vite uses another port.

## REST endpoints

| Method | Endpoint | Auth |
|---|---|---|
| GET | `/api/health` | No |
| POST | `/api/auth/register` | No |
| POST | `/api/auth/login` | No |
| POST | `/api/auth/otp/request` | No |
| POST | `/api/auth/otp/verify` | No |
| GET | `/api/users/me` | Bearer |
| PATCH | `/api/users/me` | Bearer |
| POST | `/api/users/me/avatar` | Bearer multipart |
| PATCH | `/api/users/me/password` | Bearer |
| PATCH | `/api/users/me/status` | Bearer |
| GET | `/api/users?search=` | Bearer |
| POST | `/api/chats/direct` | Bearer |
| POST | `/api/chats/group` | Bearer |
| GET | `/api/chats` | Bearer |
| GET | `/api/chats/:chatId/messages` | Bearer |
| POST | `/api/chats/:chatId/messages` | Bearer |
| POST | `/api/chats/:chatId/upload` | Bearer multipart |
| GET | `/api/admin/overview` | Admin |
| GET | `/api/admin/users` | Admin |
| PATCH | `/api/admin/users/:userId` | Admin |

Multipart upload field name: `file`. Optional fields: `text`, `replyTo`.

## Socket.io events

- `join_room` -> `{ chatId }`
- `send_message` -> `{ chatId, text, replyTo }`
- `typing` -> `{ chatId, isTyping }`
- `message_delivered` -> `{ messageId }`
- `message_seen` -> `{ chatId, messageId }`
- `online_status` is emitted to connected clients
- `new_message`, `typing`, `message_delivered`, and `message_seen` are received events

Socket authentication: set `auth: { token }` in the client connection options.
