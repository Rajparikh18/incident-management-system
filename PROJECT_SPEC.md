
# Incident Management System — Project Specification

## 1. Project Overview

A MERN-based internal incident management application that allows engineering teams to report, assign, track, resolve and review operational incidents.

The application focuses on incident management after an incident has been reported. Automated monitoring, outage detection and uptime calculation are outside the project scope.

## 2. Technology Stack

- Frontend: React.js, Vite
- Backend: Node.js, Express.js
- Database: MongoDB Atlas
- ODM: Mongoose
- Authentication: JWT access and refresh tokens
- Password hashing: bcrypt
- Testing: Jest, Supertest and Postman
- Version control: Git and GitHub
- AI development assistant: Frigga Code0

## 3. User Roles

### ADMIN

- Create engineer accounts.
- Activate and deactivate engineer accounts.
- Report and claim incidents.
- Assign and reassign incidents.
- Edit incident details and severity.
- Verify, close and reopen incidents.
- Soft-delete and restore incidents.
- Manage the service catalog.
- View dashboards and activity history.
- Comment on incidents.

### ENGINEER

- View and report incidents.
- Claim unassigned incidents.
- Update the status and severity of assigned incidents.
- Provide root cause and resolution details.
- Comment on incidents.
- View incident history and dashboards.

Engineers cannot assign incidents to other users, delete incidents or close incidents.

All permissions must be enforced by the backend.

## 4. Incident Lifecycle

OPEN
  -> ACKNOWLEDGED
  -> IN_PROGRESS
  -> RESOLVED
  -> CLOSED

### Transition Rules

- Newly reported incidents have OPEN status.
- Incidents may initially be unassigned.
- Only the assigned engineer or assigned admin can acknowledge, investigate and resolve an incident.
- Resolution requires rootCause and resolutionSummary.
- Only an admin can close a resolved incident.
- Admin can reopen RESOLVED incidents to IN_PROGRESS.
- Admin can reopen CLOSED incidents to OPEN.
- Invalid transitions must return HTTP 409.
- Every successful transition must create an activity log.
- Resolution and closure timestamps must remain consistent with the current lifecycle.
- Previous resolution information must remain available in activity history when an incident is reopened.

## 5. Severity Levels

- SEV-1: Critical
- SEV-2: High
- SEV-3: Medium
- SEV-4: Low

Severity is independent of incident status.

Severity changes must be recorded in activity logs.

## 6. Assignment Rules

- Incidents may remain unassigned after creation.
- Active engineers and admins can claim unassigned incidents.
- Claiming an incident must be atomic.
- Two users cannot successfully claim the same incident.
- Only admins can assign or reassign incidents to other users.
- Reassignment requires a reason.
- Deactivated users cannot receive assignments.
- Previous assignment information must remain in activity logs.

## 7. Database Schemas

### 7.1 Users

- _id: ObjectId
- name: String, required
- email: String, required, unique, lowercase
- passwordHash: String, required
- role: Enum [ADMIN, ENGINEER]
- refreshTokenHash: String, nullable
- isActive: Boolean, default true
- deactivatedAt: Date, nullable
- createdAt: Date
- updatedAt: Date

Passwords and refresh token hashes must never be exposed through API responses.

### 7.2 Services

- _id: ObjectId
- name: String, required
- slug: String, required, unique
- serviceType: String, required
- description: String, optional
- isActive: Boolean, default true
- createdBy: ObjectId, reference Users
- createdAt: Date
- updatedAt: Date

Services must not maintain manually updated incident counters.

Incident statistics must be calculated using aggregation queries.

### 7.3 Incidents

- _id: ObjectId
- incidentId: String, required, unique
- title: String, required
- description: String, required
- reportedBy: ObjectId, reference Users
- assignedTo: ObjectId, reference Users, nullable
- serviceType: Enum [REGISTERED, UNREGISTERED]
- serviceId: ObjectId, reference Services, nullable
- customServiceName: String, nullable
- severity: Enum [SEV-1, SEV-2, SEV-3, SEV-4]
- status: Enum [OPEN, ACKNOWLEDGED, IN_PROGRESS, RESOLVED, CLOSED]
- version: Number, default 1
- rootCause: String, nullable
- resolutionSummary: String, nullable
- resolvedAt: Date, nullable
- closedAt: Date, nullable
- deletedAt: Date, nullable
- deletedBy: ObjectId, reference Users, nullable
- deletionReason: String, nullable
- createdAt: Date
- updatedAt: Date

Default status: OPEN.

The human-readable incidentId must be unique and generated safely under concurrent requests.

For REGISTERED services:
- serviceId is required.
- customServiceName must be null.

For UNREGISTERED services:
- customServiceName is required.
- serviceId must be null.

Incident reporting must not be blocked because a service is absent from the service catalog.

### 7.4 ActivityLogs

- _id: ObjectId
- incidentId: ObjectId, reference Incidents
- actorId: ObjectId, reference Users
- type: Enum
- message: String, required
- metadata: Object
- createdAt: Date

Supported event types:

- INCIDENT_CREATED
- INCIDENT_UPDATED
- INCIDENT_CLAIMED
- INCIDENT_ASSIGNED
- INCIDENT_REASSIGNED
- STATUS_CHANGED
- SEVERITY_CHANGED
- COMMENT_ADDED
- INCIDENT_RESOLVED
- INCIDENT_CLOSED
- INCIDENT_REOPENED
- INCIDENT_DELETED
- INCIDENT_RESTORED

Metadata must be validated according to event type.

Example severity change metadata:

{
  "previousSeverity": "SEV-3",
  "newSeverity": "SEV-1"
}

Example reassignment metadata:

{
  "previousAssignee": "userId1",
  "newAssignee": "userId2",
  "reason": "Requires database expertise"
}

Activity logs are append-only.

No API for editing or deleting activity logs.

## 8. Database Indexes

Users:
- Unique index on email.

Services:
- Unique index on slug.

Incidents:
- Unique index on incidentId.
- Compound index: { deletedAt: 1, status: 1, severity: 1 }
- Compound index: { assignedTo: 1, deletedAt: 1 }
- Compound index: { deletedAt: 1, createdAt: -1 }

ActivityLogs:
- Compound index: { incidentId: 1, createdAt: -1 }

These are initial indexes based on expected query patterns.
Validate their effectiveness using MongoDB explain().

## 9. Authentication and Security

- No public registration.
- Initial admin account created through a seed script.
- Seed credentials supplied through environment variables.
- Admin creates engineer accounts.
- Passwords hashed using bcrypt.
- JWT access tokens are short-lived.
- Refresh tokens are stored as hashes in the database.
- Refresh tokens must be rotated on successful refresh.
- Logout invalidates the stored refresh token.
- Authentication middleware validates access tokens.
- Authentication middleware also verifies that the user remains active.
- Authorization middleware enforces role-based permissions.
- Resource-level authorization verifies incident ownership.
- Sensitive configuration must use environment variables.
- Never commit credentials or secrets.
- Validate and sanitize incoming requests.
- Use explicit field allowlists for update operations.
- Configure CORS, security headers and authentication rate limiting.

## 10. Account Deactivation

Users are deactivated instead of permanently deleted.

Before deactivating an engineer:

1. Check whether the engineer owns unresolved incidents.
2. If such incidents exist, return HTTP 409 with their identifiers.
3. Admin must reassign those incidents before deactivation.
4. Set isActive to false.
5. Set deactivatedAt.
6. Invalidate the refresh token.

Existing access tokens must no longer authorize requests.

Historical incidents and activity logs must retain their user references.

Concurrent assignment and deactivation must be considered during implementation.

## 11. Optimistic Concurrency Control

Each incident contains a version field.

Clients must provide the version they received when requesting an incident mutation.

Incident updates must use a conditional database operation matching:

- Incident identifier
- Expected version
- Applicable authorization and state conditions

Successful updates increment version atomically.

If the expected version does not match, return HTTP 409 Conflict.

The frontend must inform the user that the incident has changed and fetch the latest data.

For claiming incidents, the atomic update must additionally verify that assignedTo is null.

Do not implement concurrency protection using only a separate read followed by an unconditional update.

## 12. Database Transactions

Incident mutations and their corresponding activity logs must be committed within the same MongoDB transaction.

Example:

1. Start a database session and transaction.
2. Validate the operation.
3. Perform the conditional incident update.
4. Insert the activity log.
5. Commit the transaction.

If any operation fails, abort the transaction.

An incident update must not succeed without its corresponding audit record.

Use MongoDB Atlas or another transaction-capable replica set.

## 13. Soft Deletion

Only admins can delete incidents.

Deletion requires a reason.

Set:

- deletedAt
- deletedBy
- deletionReason

Normal incident queries must exclude deleted incidents.

Admin can view deleted incidents in a trash section.

Restoring an incident clears its deletion fields.

Deletion and restoration must create activity logs and increment the incident version.

Historical activity logs must not be deleted.

## 14. REST API

Base URL: /api/v1

### Authentication

POST /auth/login
POST /auth/refresh
POST /auth/logout
GET  /auth/me

### Users

POST  /users
GET   /users
GET   /users/:id
PATCH /users/:id/deactivate
PATCH /users/:id/activate

### Services

POST  /services
GET   /services
GET   /services/:id
PATCH /services/:id
PATCH /services/:id/deactivate

### Incidents

POST   /incidents
GET    /incidents
GET    /incidents/trash
GET    /incidents/:id
PATCH  /incidents/:id
DELETE /incidents/:id

PATCH /incidents/:id/claim
PATCH /incidents/:id/assign
PATCH /incidents/:id/status
PATCH /incidents/:id/severity
PATCH /incidents/:id/restore

POST /incidents/:id/comments
GET  /incidents/:id/activities

Generic PATCH operations must not bypass dedicated assignment, severity, lifecycle or deletion rules.

Register static routes before parameterized routes.

### Dashboard

GET /dashboard/summary
GET /dashboard/trends
GET /dashboard/services

## 15. Search, Filtering and Pagination

All operations must be performed on the backend.

Search:
- Incident title
- Human-readable incident ID

Filters:
- Status
- Severity
- Service
- Assignee
- Date range

Sorting:
- Creation date
- Severity

Pagination:
- Default page size: 20
- Return total records, current page and total pages.
- Enforce a maximum page size.

Validate query parameters and escape user-provided search expressions.

## 16. Dashboard

Dashboard must display:

- Total incidents
- Resolved and closed incidents
- Active assigned incidents
- Active unassigned incidents
- Active critical incidents
- Incident distribution by service
- Incident trends over time
- Mean time to resolution

Support date-range filtering.

Active incidents:
OPEN, ACKNOWLEDGED and IN_PROGRESS.

Mean time to resolution:
Average duration between createdAt and resolvedAt for applicable resolved or closed incidents.

Do not present uptime percentages or automated service availability metrics.

## 17. Backend Architecture

Use a layered, MVC-inspired architecture.

backend/
  src/
    config/
    models/
    routes/
    controllers/
    services/
    middlewares/
    validators/
    utils/
    constants/
    app.js
    server.js
  scripts/
  tests/
  .env.example
  .gitignore
  package.json

Request flow:

Route
  -> Authentication and authorization middleware
  -> Request validation
  -> Controller
  -> Service
  -> Mongoose model
  -> MongoDB

Controllers:
- Handle HTTP requests and responses.

Services:
- Implement business logic.
- Enforce lifecycle rules.
- Handle transactions and concurrency.

Models:
- Define database schemas, constraints and indexes.

Middleware:
- Authentication.
- Authorization.
- Centralized error handling.

Avoid unnecessary architectural layers and overengineering.

## 18. Frontend Requirements

Build a responsive React application containing:

- Login page
- Dashboard
- Incident listing
- Incident creation form
- Incident details page
- Activity timeline
- Assignment and reassignment controls
- Status and severity controls
- Resolution form
- Admin user management
- Admin service management
- Admin trash section

Display loading, empty, success and error states.

Handle expired authentication and HTTP 409 conflicts appropriately.

Frontend permission checks are for usability only.
Backend authorization remains mandatory.

## 19. Error Handling

Use consistent JSON error responses.

Example:

{
  "success": false,
  "error": {
    "code": "VERSION_CONFLICT",
    "message": "The incident has been modified."
  }
}

HTTP status codes:

- 200: Successful operation
- 201: Resource created
- 400: Invalid input
- 401: Authentication failure
- 403: Insufficient permissions
- 404: Resource not found
- 409: State or concurrency conflict
- 429: Rate limit exceeded
- 500: Unexpected server error

Do not expose stack traces or database internals in production.

## 20. Testing Requirements

Use Jest and Supertest for automated backend tests.

Required scenarios:

- Successful login.
- Invalid credentials.
- Missing or expired access token.
- Unauthorized role-based operation.
- Unauthorized incident reassignment.
- Two simultaneous claims: exactly one succeeds.
- Stale version update returns 409.
- Invalid status transition returns 409.
- Resolution without mandatory details returns 400.
- Assignment to deactivated user is rejected.
- Deactivation with unresolved incidents returns 409.
- Deactivated user cannot use an existing access token.
- Deleted incidents excluded from normal queries.
- Successful incident restoration.
- Transaction rollback when activity log creation fails.
- Invalid MongoDB identifier returns 400.
- Nonexistent resource returns 404.

Use an isolated, transaction-capable test database.

Never execute destructive tests against production data.

## 21. Code0 Development Documentation

Maintain:

docs/code0-experience.md

Document actual Code0 contributions, including:

- Task objective
- Prompt provided
- AI-generated contribution
- Independent verification
- Corrections made
- Final outcome

Target development activities:

1. Mongoose schema implementation.
2. Authentication middleware.
3. Optimistic concurrency and atomic claiming.
4. Transaction handling.
5. Automated integration testing.

Do not fabricate AI usage or testing results.

## 22. Repository Documentation

README.md must include:

- Project overview
- Features
- Technology stack
- Architecture
- Installation instructions
- Environment variable configuration
- Running the application
- Running tests
- Screenshots or demonstration
- Code0 development experience
- Known limitations

## 23. Development Rules for AI Assistants

This specification is the primary project reference.

- Implement only the explicitly requested module.
- Do not generate the entire application in one operation.
- Do not introduce unapproved features.
- Do not change business rules without approval.
- Do not introduce unnecessary dependencies.
- Do not modify unrelated files.
- Explain important implementation decisions.
- Identify ambiguities before implementing affected functionality.
- Never expose or commit secrets.
- Never disable security controls to bypass errors.
- Never claim that tests passed unless they were executed.
- Report modified files and known limitations.
- Stop after completing the requested module and wait for review.

## 24. Out of Scope

- Automated incident detection
- Real-time infrastructure monitoring
- Uptime calculation
- AI-based incident classification
- Email and SMS notifications
- Microservices
- External monitoring integrations

Prioritize correctness, security, maintainability and a fully functional application over additional features.
