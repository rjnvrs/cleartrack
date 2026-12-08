# ClearTrack System Explanation

## Purpose

ClearTrack is a full-stack compliance issue tracker. The browser UI is a single-page application. `server.mjs` serves the frontend and exposes the authenticated API, persistence, evidence handling, remediation playbook, approvals, audit log, and MCP-compatible JSON-RPC endpoint.

## 1. Startup and application shell

Run `npm run dev`. This starts `node server.mjs`, normally on port 4173. The server serves `index.html`, `styles.css`, `app.js`, and the view modules.

`index.html` supplies the shell: sidebar navigation, workspace container, user account area, and toast area. `app.js` loads the current demo session, maps hash URLs to views, binds navigation, provides the shared API client, opens modals, and displays notifications.

Routes are `#dashboard`, `#issues`, `#approvals`, `#audit`, `#settings`, and `#issues/<issueKey>`. Each view has a render function that returns HTML and a bind function that attaches event handlers and calls the API.

The shared API client sends credentials, handles JSON errors, detects an offline server, and re-authenticates the default demo account after an expired session.

## 2. Dashboard

`views/dashboard.js` renders the compliance overview. It shows open, overdue, completed, and awaiting-review counts; the workflow strip; attention table; AI plan count; recent activity; workload by severity; the current user's queue; and a review queue preview.

It calls `GET /api/v1/dashboard`, `GET /api/v1/issues`, `GET /api/v1/me`, and `GET /api/v1/approvals`. Search and severity/owner filters update the attention table. Queue and issue rows open the relevant issue detail page. The server calculates the live counts and the browser fills the cards.

## 3. Issues

`views/issues.js` renders the full issue list. It supports search, severity, status, owner, overdue-only filtering, refresh, evidence counts, due-date warnings, and row navigation.

It calls `GET /api/v1/issues`, `GET /api/v1/me`, and `GET /api/v1/assignees`. The Create issue control is available only to users with `issues:create` and directly opens the shared modal in `app.js`.

The modal requires a title, owner, and due date. Description, compliance reference, and acceptance criteria are optional. Submission calls `POST /api/v1/issues`, then opens the new issue.

## 4. Issue details

`views/issue-detail.js` loads one issue with `GET /api/v1/issues/:issueKey`. It displays ownership, severity, due date, status, version, description, acceptance criteria, compliance reference, evidence, comments, activity, and AI remediation state.

Authorized users can edit owner, severity, due date, and compliance reference with `PATCH /api/v1/issues/:issueKey`. The request includes the current version, so stale edits are rejected instead of overwriting another user's work.

Workflow changes use `POST /api/v1/issues/:issueKey/transitions`. Direct closure is blocked. Closure is performed only by an independent reviewer through the approval workflow.

Evidence references use `POST /api/v1/issues/:issueKey/evidence-references`. Uploaded files use `POST /api/v1/issues/:issueKey/evidence`; files are stored in quarantine, hashed, and scanned using `POST /api/v1/evidence/:id/scan`. Only clean evidence is review-ready. Verified evidence can be downloaded through `GET /api/v1/evidence/:id/download`.

Comments use `POST /api/v1/issues/:issueKey/comments` and appear in the activity feed.

## 5. AI remediation playbook

The issue details AI panel calls `POST /api/v1/issues/:issueKey/playbook-runs`. The deterministic playbook records a run containing a summary, missing information, recommended steps, risk levels, and proposed actions.

Typical steps are confirming scope, collecting owner sign-off, and submitting evidence for review. Low-risk actions can be executed by an authorized user through `POST /api/v1/playbook-actions/:actionId/execute`. Approval-required actions remain pending until a human reviewer acts.

Runs can be inspected with `GET /api/v1/playbook-runs/:runId`. Actions are allowlisted, version-bound, idempotent, and recorded in the audit log. The AI cannot approve or close its own actions.

## 6. Approvals page

`views/approvals.js` is the human review screen. It calls `GET /api/v1/me` to determine whether the current user has `actions:approve`, then loads pending requests using `GET /api/v1/approvals`.

Each request shows the issue, proposed action, requester, issue version, expiry date, and evidence readiness. Server text is escaped before insertion into HTML.

Reviewers must check Evidence reviewed, Acceptance criteria met, and Independent reviewer confirmed. The Approve and close button stays disabled until all three checks are selected. This browser guard is backed by equivalent server validation.

Approval sends `POST /api/v1/approvals/:approvalId/decision` with decision `approved` and the checklist. The server validates permission, pending state, issue version, evidence readiness, and all checks, then closes the issue and adds an audit event.

Request changes prompts for a required explanation and sends the same endpoint with decision `rejected`. The server returns the issue to In progress, records the reviewer comment, and adds an audit event.

Issue owners see their submitted requests; reviewers and administrators see the independent review queue. Viewers are denied approval access. The Switch to Daniel Kim button re-authenticates the reviewer demo account and reloads permissions.

## 7. Audit log

`views/audit.js` calls `GET /api/v1/audit`. It displays event type, issue, actor, timestamp, and details. Search and event-type filters are available. Export creates `cleartrack-audit.csv` in the browser.

Events are recorded for issue creation and updates, status transitions, evidence, comments, playbook runs, action execution, approval requests, and approval decisions.

## 8. Settings

`views/settings.js` displays the current demo account, role, permissions, timezone, notifications, approval expiry, connection state, and security guidance.

It calls `GET /api/v1/me` and `GET /api/v1/settings`. Administrators save workspace preferences through `PATCH /api/v1/settings`. Switching accounts calls `POST /api/v1/auth/demo-login` and reloads the application so the controls match the selected role.

## 9. Backend authentication and permissions

`server.mjs` creates an HTTP-only `ct_session` cookie after demo login. Every protected route resolves the session to a user and checks permissions server-side. Roles include viewer, issue owner, compliance reviewer, and administrator.

Frontend hiding is only a usability feature. The backend is the security boundary and rejects unauthorized requests with HTTP 403. The API also applies issue ownership checks, version checks, evidence readiness checks, approval checks, and transition rules.

## 10. Persistence and evidence storage

The server stores issues, evidence, comments, playbook runs, playbook actions, approvals, audit events, settings, and sessions. It uses SQLite when available and falls back to `data/cleartrack-state.json`. Uploaded bytes are stored below `data/evidence`, with quarantine and scan status tracked in the state.

## 11. MCP integration

The authenticated `/mcp` endpoint supports JSON-RPC `initialize`, `tools/list`, and `tools/call`. Available tools include `list_issues`, `get_issue`, `list_issue_evidence`, `get_issue_audit`, `analyze_issue`, `add_issue_comment`, `add_evidence_reference`, and `request_action_approval`.

MCP calls use the same session and permissions as the UI. An AI agent can inspect issues, analyze them, add comments or evidence references, and request human approval. It cannot bypass the approval boundary.

## 12. End-to-end workflow

Create issue -> assign owner -> remediate -> attach evidence -> scan evidence -> run playbook -> request approval -> independent reviewer verifies evidence -> approve or request changes -> close issue -> write audit trail.

For Access review evidence missing, Maria adds the access review PDF, the file is scanned, the playbook recommends owner sign-off, Maria requests review, Daniel verifies the evidence and acceptance criteria, and Daniel approves closure. Each step is visible in the issue activity and audit log.

## 13. Demo limitations and production replacements

The assignment implementation uses demo email login, local SQLite/JSON persistence, local evidence storage, a demo scanner, and a deterministic playbook. Production deployment should replace these with durable identity/SSO, PostgreSQL, private object storage, a real malware scanner, a real model provider, CSRF protection, rate limiting, and organization-level tenancy while retaining the existing domain rules and approval safeguards.
