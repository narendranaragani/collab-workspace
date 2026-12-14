# Collab Workspace

Team workspace app: workspaces, projects, kanban boards, tasks, invitations, activity feed, real-time team chat and real-time updates.

- **backend/** - Express 5, MongoDB (Mongoose), Socket.IO, JWT auth, Zod validation
- **frontend/** - React 19, Vite, Tailwind CSS 4, Redux Toolkit, TanStack Query

## Local development

```bash
cd backend  && cp .env.example .env && npm install && npm run dev   # http://localhost:5000
cd frontend && cp .env.example .env && npm install && npm run dev   # http://localhost:5173
```

## Production

| Concern | Setting |
| --- | --- |
| API config | `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET` (>= 32 random chars), `CLIENT_URL` (deployed frontend URL). The server refuses to start otherwise. |
| Extra origins | `CORS_ORIGINS` (comma-separated) |
| Behind a proxy | `TRUST_PROXY=true` so rate limiting sees real client IPs |
| Rate limits | `RATE_LIMIT_MAX` (API) and `AUTH_RATE_LIMIT_MAX` (login/register) per `RATE_LIMIT_WINDOW_MS` |
| Chat uploads | `UPLOAD_DIR` (defaults to `./uploads`; use a persistent volume) |
| Frontend | build with `VITE_API_BASE_URL=https://api.example.com/api` |

Both apps ship a `Dockerfile`; the frontend also includes `nginx.conf` and `vercel.json` (SPA rewrites, caching, security headers). The API exposes `GET /api/health` and shuts down gracefully on SIGTERM.

Checks: `npm run typecheck && npm test` (backend), `npm run lint && npm run build` (frontend).

## Team chat

Slack-style communication at `/workspaces/:id/chat`: a general channel per workspace, an automatic channel per project, one-to-one direct messages, replies, emoji reactions, `@mentions`, typing indicators, online presence, read receipts ("Seen" in DMs), message search, file/image attachments and a notification panel (bell).

- **Access:** every workspace member (owner, admin, member) can use the general and project channels. Direct messages are visible only to their two participants - nobody else, including owners/admins. Roles and workspace IDs are always derived server-side from the JWT and database.
- **Moderation:** authors edit/delete their own messages. Owners can delete any channel message; admins can delete members' messages (not owners' or other admins'). DMs are never moderated.
- **Mentions:** type `@` and pick a teammate; the handle is the part of their email before the `@`.
- **Attachments:** images (png/jpg/gif/webp), pdf, txt/md/csv, zip, docx/xlsx/pptx, max 5 MB, up to 5 per message. Files are validated by content (not the client-declared type), stored under `UPLOAD_DIR` with random names and served only through an authenticated endpoint. SVG/HTML are rejected. In production point `UPLOAD_DIR` at persistent storage.
- **Realtime:** REST is the source of truth; Socket.IO events are emitted only after the database write succeeds. Sockets authenticate with the same JWT and every room join / send is re-checked against current workspace membership.
- **Limits:** presence is kept in memory, so run a single API instance or add the Socket.IO Redis adapter plus shared presence before scaling out.

## Roles and demo data

Roles belong to a workspace, not an account: whoever creates a workspace is its **owner**; owners/admins invite others by email as **admin** or **member** (the invitee signs in with that exact email and accepts from the bell or the Workspaces page).

## Invitation emails

Set the `SMTP_*` variables in `backend/.env` (see `.env.example`; any SMTP provider works, e.g. a Gmail app password, Resend, Brevo, SendGrid, SES). When an owner/admin invites someone, they get an HTML email with an "Accept invitation" button. Without SMTP settings the invitation is still created and the invitee can accept it in-app after signing in with that email; in development the link is also logged.

## Google sign-in

1. In [Google Cloud Console](https://console.cloud.google.com/) > APIs & Services > Credentials, create an **OAuth client ID** of type **Web application**.
2. Add **Authorised JavaScript origins**: `http://localhost:5173` (dev) and your deployed frontend URL. No redirect URI or client secret is needed.
3. Put the client ID in `backend/.env` as `GOOGLE_CLIENT_ID` and in `frontend/.env` as `VITE_GOOGLE_CLIENT_ID`, then restart both.

The login and register pages then show "Continue with Google". The API verifies Google's ID token server-side, creates the user on first sign-in, and links Google to an existing account with the same (Google-verified) email. Email/password sign-in keeps working. Without the client ID the Google button is hidden.

## Clearing data

`cd backend && npm run reset-data` prints document counts (dry run); `npm run reset-data -- --yes` permanently deletes all users, workspaces, projects, tasks, activity and invitations.
