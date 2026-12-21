# Frigga Cloud Incident Management

Frigga Cloud is an internal incident-management workspace for engineering teams. It supports the work that begins after an incident is reported: recording impact, assigning ownership, coordinating response, documenting resolution, and retaining an audit history.

## Problem Statement

Incident details are often scattered across chat, tickets, and service-owner knowledge. This system provides a shared operational record with explicit roles, lifecycle rules, assignment controls, optimistic concurrency, and an append-only activity trail. Automated monitoring, outage detection, uptime calculation, and external notifications are outside the project scope.

## Implemented Features

- Cookie-based login, session restoration, refresh-token rotation, logout, CSRF protection, and role-based authorization.
- Incident intake for registered catalog services and unregistered services.
- Incident search, filters, sorting, and server-side pagination.
- Claiming, assignment/reassignment, status and severity changes, resolution details, comments, and chronological activity history.
- Version-checked incident mutations, transactional audit writes, soft deletion, and restoration.
- Dashboard summary metrics, status/severity distributions, trends, service breakdown, and mean time to resolution.
- Admin engineer account creation, activation/deactivation, service catalog management, and incident trash.
- Responsive React interface with loading, empty, error, and confirmation states.

## Roles and Permissions

| Capability | Admin | Engineer |
| --- | :---: | :---: |
| View dashboard, incident queue, and activity history | Yes | Yes |
| Report an incident and comment | Yes | Yes |
| Claim an unassigned active incident | Yes | Yes |
| Progress status, change severity, and resolve | When assigned | When assigned |
| Create, activate, or deactivate engineer accounts | Yes | No |
| Assign or reassign incidents to another user | Yes | No |
| Edit incident details | Yes | No |
| Close or reopen incidents | Yes | No |
| Soft-delete or restore incidents | Yes | No |
| Manage the service catalog | Yes | No |

Backend authorization is authoritative. UI navigation checks are for usability only. User deactivation is rejected while unresolved incidents remain assigned to that user.

## Technology Stack

| Area | Technologies |
| --- | --- |
| Backend | Node.js ES modules, Express 4, Mongoose 9, MongoDB |
| Authentication | JWT access/refresh tokens, HttpOnly cookies, bcrypt, CSRF double-submit token |
| Frontend | React 19, Vite 6, React Router 7, Axios |
| UI | Lucide icons, DM Sans, responsive CSS |
| Backend testing | Jest, Supertest, `mongodb-memory-server-core` replica set |
| Frontend checks | ESLint, Vite production build, browser smoke tests |

## Architecture

```mermaid
flowchart LR
  Browser[Browser]
  UI[React and React Router]
  Auth[Auth context and protected routes]
  Axios[Axios client<br/>cookies and CSRF header]
  API[Express API]
  Middleware[Auth, role, CSRF<br/>and validation middleware]
  Routes[API routers]
  Controllers[Controllers]
  Services[Business services]
  Mongo[Mongoose models]
  DB[(MongoDB replica set)]
  Audit[ActivityLog]

  Browser --> UI
  UI --> Auth
  Auth --> Axios
  Axios --> API
  API --> Middleware --> Routes --> Controllers --> Services --> Mongo --> DB
  Services -->|incident transaction| Audit --> DB
```

The backend follows a route → middleware → controller → service → Mongoose model flow. Incident mutation services write the corresponding activity record inside the same MongoDB transaction.

## Database Models and Relationships

```mermaid
erDiagram
  USER ||--o{ SERVICE : creates
  USER ||--o{ INCIDENT : reports
  USER o|--o{ INCIDENT : assigned_to
  SERVICE o|--o{ INCIDENT : categorizes
  INCIDENT ||--o{ ACTIVITY_LOG : records
  USER ||--o{ ACTIVITY_LOG : acts

  USER {
    ObjectId _id
    string name
    string email
    string role
    boolean isActive
    int authVersion
  }
  SERVICE {
    ObjectId _id
    string name
    string slug
    string serviceType
    boolean isActive
    ObjectId createdBy
  }
  INCIDENT {
    ObjectId _id
    string incidentId
    string title
    ObjectId reportedBy
    ObjectId assignedTo
    ObjectId serviceId
    string serviceType
    string severity
    string status
    int version
    date deletedAt
  }
  ACTIVITY_LOG {
    ObjectId _id
    ObjectId incidentId
    ObjectId actorId
    string type
    object metadata
    date createdAt
  }
```

`Incident.serviceId` is used for registered services; an unregistered service instead stores `customServiceName`. `ActivityLog` records an incident event and its actor. Activity logs are append-only through the API. Service incident counts are calculated from incident records rather than stored counters.

## Incident Lifecycle

```mermaid
stateDiagram-v2
  [*] --> OPEN : report
  OPEN --> ACKNOWLEDGED : assigned user
  ACKNOWLEDGED --> IN_PROGRESS : assigned user
  IN_PROGRESS --> RESOLVED : assigned user + root cause + summary
  RESOLVED --> CLOSED : admin
  RESOLVED --> IN_PROGRESS : admin reopens
  CLOSED --> OPEN : admin reopens
```

Invalid transitions return a conflict. Reopening clears the current resolution fields while retaining the previous resolution in activity metadata. Deletion is a separate soft-delete state; restoration clears its deletion fields and preserves history.

## API Endpoint Summary

Base URL: `/api/v1`. Except for health and CSRF-token acquisition, routes require authentication as noted. Unsafe requests require the configured `Origin`, the `csrfToken` cookie, and the matching `X-CSRF-Token` header.

| Area | Method and path | Access |
| --- | --- | --- |
| Health | `GET /health` | Public |
| Auth | `GET /auth/csrf` | Public; issues CSRF cookie/token |
| Auth | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` | Public route; cookie/CSRF rules apply |
| Auth | `GET /auth/me` | Authenticated |
| Users | `POST /users`, `GET /users`, `GET /users/:id`, `PATCH /users/:id/activate`, `PATCH /users/:id/deactivate` | Admin |
| Services | `GET /services`, `GET /services/:id` | Authenticated |
| Services | `POST /services`, `PATCH /services/:id`, `PATCH /services/:id/deactivate` | Admin |
| Incidents | `POST /incidents`, `GET /incidents`, `GET /incidents/:id`, `PATCH /incidents/:id` | Authenticated; detail edit is admin-only |
| Incidents | `PATCH /incidents/:id/claim`, `PATCH /incidents/:id/status`, `PATCH /incidents/:id/severity` | Authenticated; assigned-user/state rules apply |
| Incidents | `PATCH /incidents/:id/assign`, `DELETE /incidents/:id`, `PATCH /incidents/:id/restore`, `GET /incidents/trash` | Admin |
| Incidents | `POST /incidents/:id/comments`, `GET /incidents/:id/activities` | Authenticated |
| Dashboard | `GET /dashboard/summary`, `GET /dashboard/trends`, `GET /dashboard/services` | Authenticated |

Incident list query parameters include `search`, `status`, `severity`, `serviceId`, `customServiceName`, `assignedTo`, `from`, `to`, `sortBy`, `sortOrder`, `page`, and `limit`. Dashboard date ranges accept `from` and `to`; trends also accept `interval=day|week|month`.

## Technical Decisions

- **Optimistic concurrency:** Incident writes match `_id` and the client’s `version`, apply applicable state/assignment conditions, and increment the version atomically. Stale versions return HTTP 409. The frontend reloads the record and informs the user.
- **Atomic claims:** A claim requires an active user, an active incident, `assignedTo: null`, and the expected version in a conditional update. Concurrent attempts cannot both succeed.
- **Transactions and audit consistency:** Incident state changes and their activity records are committed in one MongoDB transaction. If the audit write fails, the incident mutation rolls back. A transaction-capable replica set is required.
- **JWT and refresh rotation:** Access tokens are short-lived and stored only in HttpOnly cookies; refresh tokens are rotated and only their hashes are stored in MongoDB. The frontend uses an in-memory single-flight refresh promise so concurrent 401 responses share one rotation.
- **CSRF:** Unsafe API requests validate the configured request origin and require the CSRF cookie to match the `X-CSRF-Token` header. The frontend obtains/renews this token through `/auth/csrf`; it does not store bearer tokens in localStorage.
- **Soft deletion:** Admin deletion stores `deletedAt`, `deletedBy`, and a reason, increments the version, and writes an activity event. Normal lists and analytics exclude deleted records; admins can inspect trash and restore records.
- **Incident identifiers:** IDs use random UUID material and a unique database index, with bounded retries for a collision.

## Local Installation

### Prerequisites

- Node.js and npm. The current backend test run used Node.js 24.19.0.
- MongoDB Atlas or another MongoDB replica set. A standalone MongoDB server does not support the incident transactions used here.

### Backend

From the repository root in PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
cd backend
npm install
```

Edit `backend/.env` locally with a transaction-capable `MONGODB_URI`, two distinct random JWT secrets, and initial admin values. Never commit that file. Then seed the initial admin and start the API:

```powershell
npm run seed:admin
npm run dev
```

The API listens on port 5000 by default. `npm start` starts the non-watch server. The seed command creates the admin only when its email does not exist; an existing active admin is left unchanged.

### Frontend

In a second terminal from the repository root:

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open `http://localhost:5173`. The frontend API base defaults to `http://localhost:5000/api/v1`; set `VITE_API_BASE_URL` in `frontend/.env.local` when the API is hosted elsewhere. Set backend `FRONTEND_ORIGIN` to the exact browser origin. For a remote deployment, `localhost` in the browser refers to the user’s computer, not the API host.

## Environment Variables

The backend template is `backend/.env.example`; frontend configuration is in `frontend/.env.example`. The actual `.env` is intentionally not documented or checked in.

| Variable | Purpose | Example placeholder |
| --- | --- | --- |
| `PORT` | Backend listen port | `5000` |
| `MONGODB_URI` | MongoDB replica-set connection string | `<transaction-capable MongoDB URI>` |
| `JWT_ACCESS_SECRET` | Access-token signing key | `<unique random secret>` |
| `JWT_REFRESH_SECRET` | Refresh-token signing key; must differ from access secret | `<different unique random secret>` |
| `INITIAL_ADMIN_NAME` | Seeded admin display name | `Admin` |
| `INITIAL_ADMIN_EMAIL` | Seeded admin email | `admin@example.com` |
| `INITIAL_ADMIN_PASSWORD` | Seeded admin password | `<strong unique password>` |
| `FRONTEND_ORIGIN` | Exact allowed browser origin for CORS/CSRF | `http://localhost:5173` |
| `COOKIE_SECURE` | Secure-cookie toggle for local development | `false` locally; use HTTPS in production |
| `COOKIE_SAME_SITE` | Cookie SameSite policy | `lax` |
| `VITE_API_BASE_URL` | Frontend API base URL | `http://localhost:5000/api/v1` |

Generate distinct secrets locally; do not paste them into documentation or source control. The checked-in backend template contains placeholders, not usable credentials.

## Admin Seeding

Set `INITIAL_ADMIN_NAME`, `INITIAL_ADMIN_EMAIL`, and `INITIAL_ADMIN_PASSWORD` in the local backend environment, ensure `MONGODB_URI` points to the intended development replica set, then run `npm run seed:admin` from `backend/`. The script hashes the password with bcrypt. It will not overwrite an existing account.

## Testing and Verification

Run the backend tests from `backend/`:

```powershell
npm test
npm run test:auth
npm run test:integration
```

`npm test` runs Jest serially and includes both mocked tests and five integration tests. `mongodb-memory-server-core` starts a one-node MongoDB 7.0.14 replica set with a generated database name for the integration suite; the suite does not use `backend/.env` or the application database. The first run may download the MongoDB test binary.

Run frontend checks from `frontend/`:

```powershell
npm run lint
npm run build
npm audit
```

**Verified 2026-12-21:** backend Jest 3 suites / 25 tests passed (20 mocked, 5 real MongoDB replica-set integration tests); frontend lint passed; Vite production build passed; backend and frontend `npm audit` each reported zero vulnerabilities. Authenticated browser smoke tests against a separate disposable replica set exercised login, role-gated navigation, admin account/service operations, incident reporting and lifecycle actions, comments, trash/restore, dashboard counts, and concurrent 401 refresh (five protected requests resulted in one refresh request). These results are local verification, not production deployment evidence.

## Application Screenshots

The screenshots below were captured from the running frontend using synthetic records in a disposable in-memory replica set. They do not contain production data. Captures are full-page browser screenshots at the available mobile viewport.
### Login

![Login Page].(docs/screenshots/dashboard.png)

### Dashboard

![Incident dashboard with live aggregate metrics and service/status breakdowns](docs/screenshots/dashboard.png)

### Incident detail and activity history

![Incident detail with response controls, service ownership, and chronological audit history](docs/screenshots/incident.png)

### Report Incident

![ Report Incident Page].(docs/screenshots/report_incident.png)
## Known Limitations

- Production deployment, hosting, TLS, backups, and monitoring are not configured by this repository.
- A transaction-capable MongoDB replica set is required for incident mutations; a standalone local MongoDB instance is insufficient.
- The frontend has lint/build checks and recorded browser smoke verification, but no dedicated automated frontend unit-test suite.
- Index definitions are present, but production query plans have not been assessed with `explain()` against representative workload data.
- Email/SMS notifications, automated incident detection, infrastructure monitoring, and uptime calculations are out of scope.
- Code0 prompt and contribution history is not present in the repository. See [`docs/code0-experience.md`](docs/code0-experience.md); placeholders are intentionally left for owner-confirmed historical details.

## AI-Assisted Development

The repository includes a Code0 experience record with explicit placeholders wherever historical evidence is unavailable. Subsequent implementation and verification recorded in this workspace were performed with GitHub Copilot; those later changes are not attributed to Code0. No prompts, screenshots, or personal experiences are fabricated. See [`docs/code0-experience.md`](docs/code0-experience.md).
