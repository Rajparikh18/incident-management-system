# Code0 Development Experience

## 1. Overview

During the development of the Incident Management System, I used Frigga Code0 as an AI-assisted development tool for backend initialization, database schema implementation, and authentication and security development.

My approach was to define the application requirements and architectural decisions before requesting implementation assistance. I reviewed generated code, identified improvements, made manual corrections, and verified functionality before proceeding to subsequent development stages.

This document is based on contemporaneous development discussions and recorded implementation results. The complete original Code0 transcripts are unavailable, so task descriptions are paraphrased rather than presented as verbatim prompts.

## 2. Task 1: Backend Initialization and Configuration

### Objective

Establish a maintainable Express.js backend with MongoDB connectivity, environment-based configuration, and a structured development environment.

### Code0 Assistance

Code0 assisted with:

- Initializing the Node.js and Express backend.
- Creating the backend directory structure.
- Implementing application and server entry points.
- Configuring MongoDB connectivity using Mongoose.
- Implementing the health-check endpoint.
- Creating environment configuration templates.
- Configuring development and production startup scripts.

### Manual Review and Corrections

After reviewing the generated implementation, I:

- Reviewed dependency vulnerabilities reported by npm audit.
- Upgraded Mongoose to version 9.13.6.
- Removed nodemon and adopted Node.js native watch mode.
- Configured MongoDB Atlas connectivity manually.
- Reviewed the server startup sequence to ensure that the database connection was established before accepting requests.

### Verification

- Reviewed backend configuration and startup logic.
- Checked dependency audit results.
- Confirmed the local backend setup.

The original complete terminal output from this development stage is unavailable.

### Outcome

Established the backend foundation used for subsequent application development, with a structured directory layout and environment-based configuration.

## 3. Task 2: Database Schema Implementation

### Objective

Implement database models that reflect the incident management requirements, enforce data integrity, and support efficient application queries.

### Code0 Assistance

Code0 assisted with implementing:

- User model.
- Service model.
- Incident model.
- ActivityLog model.
- Shared enumerations for roles, incident statuses, severity levels, service classifications, and activity events.
- Mongoose relationships and schema validation.
- Database index definitions.
- Conditional validation for registered and unregistered services.

### Manual Review and Corrections

I reviewed the four model implementations against the application specification and made the following improvements:

- Made the incident status field explicitly required.
- Strengthened the incident version field by requiring a positive integer.
- Reviewed unique and compound indexes against anticipated query patterns.
- Reviewed conditional service-field validation.
- Reviewed the exclusion of password and refresh-token hashes from default user queries.

The version field was particularly important because it would later support optimistic concurrency control during incident updates.

### Verification

Schema-level validation checks were performed to verify:

- Required fields and references.
- Default field values.
- Valid registered-service incidents.
- Valid unregistered-service incidents.
- Rejection of registered-service incidents without a service reference.
- Rejection of unregistered-service incidents containing a registered-service reference.
- Declared model indexes.

These checks verified schema behavior. They did not establish live database transaction behavior or production query performance.

### Outcome

Established the four core database models with explicit validation rules, relationships, and indexes, providing the foundation for the incident management workflows.

## 4. Task 3: Authentication and Security Implementation

### Objective

Establish a secure authentication foundation supporting password hashing, JWT-based sessions, refresh-token handling, and administrative account initialization.

### Code0 Assistance

Code0 assisted with:

- Implementing password hashing and verification utilities using bcrypt.
- Implementing JWT access-token and refresh-token utilities.
- Implementing refresh-token hashing.
- Creating the initial administrator seed script.
- Configuring authentication-related environment variables.
- Adding cookie-parsing support.
- Supporting subsequent authentication and security implementation.

### Manual Review and Corrections

I reviewed the generated authentication utilities and security decisions, including:

- Password hashing and verification behavior.
- Separation of access-token and refresh-token secrets.
- Token expiration and verification behavior.
- Refresh-token hashing before database storage.
- Administrator account initialization.
- Cookie-based authentication and CSRF protection.
- Refresh-token rotation.

During the password utility review, I identified bcrypt's 72-byte password input limitation and added explicit byte-length validation to prevent silent password truncation.

### Verification

Utility-level checks performed during this development stage included:

- Password hashing and verification.
- JWT generation and verification.
- Rejection of access tokens by refresh-token verification and vice versa.
- Rejection of missing JWT secrets.
- Rejection of identical access-token and refresh-token secrets.
- Verification of unique JWT identifiers.
- Refresh-token hashing.

These checks established the behavior of the authentication utilities. Later automated authentication and database integration tests are reported separately.

### Outcome

Established the authentication foundation required for secure administrator and engineer sessions.

The authentication implementation was subsequently extended and hardened during later development.

## 5. Code0 Experience and Challenges

### Development Workflow

I used Code0 after defining the application requirements, database structure, authorization rules, and architectural approach.

My workflow consisted of:

1. Defining the implementation requirements.
2. Providing task-specific instructions to Code0.
3. Reviewing the proposed implementation.
4. Inspecting generated source code.
5. Making corrections where necessary.
6. Verifying the implementation before proceeding.

### Challenges Encountered

#### Windows Sandbox Issues

My initial attempt to use Codex through Code0 encountered Windows sandbox-related issues.

I subsequently switched to GitHub Copilot through Code0 to continue development.

#### Workspace Checkout Issues

Code0 reported that the repository was not checked out in its workspace, even though the project already existed locally.

I resolved this by explicitly instructing Code0 to work within the existing local VS Code workspace rather than attempting another repository checkout.

#### Authentication Issues

A Code0 authentication error interrupted one implementation session.

Restarting VS Code and initiating a fresh session allowed development to continue.

#### Development Time

The Code0 workflow provided useful structured implementation assistance. However, workspace issues and repeated approval steps introduced delays.

Given the assessment deadline, I subsequently continued development using native GitHub Copilot.

## 6. Subsequent GitHub Copilot Development

The following work was completed during subsequent native GitHub Copilot-assisted development and is not attributed to Code0:

- User and service management APIs.
- Incident lifecycle and assignment workflows.
- Optimistic concurrency control.
- Atomic incident claiming.
- Transactional incident updates and activity logging.
- Concurrent account deactivation and assignment handling.
- Soft deletion and restoration.
- Dashboard aggregation APIs.
- Authentication hardening.
- Automated backend testing.
- Isolated MongoDB replica-set integration testing.
- React/Vite frontend implementation.
- Browser-based smoke testing.
- Submission documentation and application screenshots.

## 7. Final Project Verification

The following results were recorded during subsequent project verification on December 21, 2026.

| Verification | Result |
|---|---|
| Backend automated tests | 25 passed |
| Mocked backend tests | 20 passed |
| MongoDB replica-set integration tests | 5 passed |
| Frontend ESLint | Passed |
| Frontend production build | Passed |
| Backend npm audit | 0 reported vulnerabilities |
| Frontend npm audit | 0 reported vulnerabilities |
| Authenticated browser smoke testing | Passed |
| Concurrent access-token refresh testing | Passed |

The real MongoDB integration tests covered:

- Administrator login and refresh-token rotation.
- Concurrent incident claiming.
- Optimistic concurrency control and stale-version conflicts.
- Transaction rollback following an activity-log insertion failure.
- Concurrent account deactivation and incident assignment.

Browser smoke testing covered authentication, administration, incident lifecycle workflows, comments, deletion and restoration, dashboard rendering, and concurrent token refresh handling.

These are final project verification results and should not be interpreted as tests executed exclusively through Code0.

The project does not currently include a dedicated automated frontend test suite.

## 8. Key Learnings

This development experience reinforced several engineering principles:

- AI-generated code requires independent review.
- Clear specifications improve implementation consistency.
- Schema validation alone cannot guarantee concurrency correctness.
- Security utilities must account for underlying library limitations.
- Mocked tests and real database integration tests serve different purposes.
- Transactional behavior should be verified against an actual database.
- AI assistance does not replace architectural understanding or developer responsibility.

Code0 was useful in establishing the initial backend foundation. Subsequent implementation, manual review, and testing helped transform that foundation into a functional full-stack incident management application.

## 9. Attribution and Evidence Limitations

The three Code0 tasks described above are based on recorded development discussions and implementation history.

Exact original prompts, complete Code0 execution transcripts, and all task-time terminal outputs are unavailable. Therefore, this document does not present reconstructed prompts as verbatim records or attribute subsequent GitHub Copilot implementation and verification results to Code0.