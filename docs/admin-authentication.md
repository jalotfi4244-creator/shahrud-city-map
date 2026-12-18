# Administrator authentication contract

## Current boundary

Migration `database/migrations/0003_admin_auth.sql` defines the D1 schema only. It has not been applied. No administrator account, password, session, API endpoint, or login page is provisioned by this change.

The first super-administrator must be created through a one-time operator-controlled provisioning process after D1 and the Worker secrets/bindings are configured. Never seed a default username or password in source control.

## Password handling

- Hash passwords in the Worker using Web Crypto PBKDF2-HMAC-SHA-256 with a per-user cryptographically random salt and a benchmarked, current work factor.
- Store only a versioned encoded password hash; never store plaintext passwords or reversible encryption.
- Compare derived hashes in constant time where the runtime permits.
- Enforce password length limits and reject oversized request bodies before hashing.
- Password changes and role/status changes must emit append-only security events.

## Session handling

- Generate opaque session and CSRF tokens from a cryptographically secure random source.
- Persist only SHA-256 digests of those tokens in D1; return the raw values only to the client once.
- Use a host-only cookie named with the `__Host-` prefix, with `Secure; HttpOnly; SameSite=Strict; Path=/` and no `Domain` attribute.
- Keep session lifetimes bounded. Validate expiry, revocation, and active administrator status on every protected request.
- Require a CSRF token in a custom request header for state-changing requests and compare its digest with the session record.
- Revoke sessions on logout, password change, account disablement, and privilege changes. Do not hard-delete session rows.

## Login abuse controls

- Normalize usernames before lookup.
- Rate-limit by both account identifier and client network identity. The persisted limit key must be an HMAC digest using a server secret, not a raw IP address or a plain hash of a predictable identifier.
- Apply generic login failure responses so the endpoint does not reveal whether an account exists.
- Never store attempted passwords or raw IP addresses in the login-limit table.
- Add a Cloudflare rate-limit binding or equivalent edge control before public exposure; D1 counters are supplementary, not a substitute for edge throttling.

## Authorization and audit

- Deny access by default. Require an active admin session and an explicit role check on every admin endpoint.
- Only a super-administrator may create administrators or grant/revoke the super-admin role.
- Public map reads must continue to use only the approved-store view. Admin endpoints must never expose session token digests or password hashes.
- Security events are append-only. Account disablement and session revocation replace hard deletion.
- Do not log passwords, raw session/CSRF tokens, or sensitive request headers.

## Deployment prerequisites

1. Provision D1 and apply migrations in order.
2. Configure server-side secrets and bindings; do not put secrets in frontend files or repository variables visible to clients.
3. Implement and test login, logout, session validation, CSRF, rate limiting, role authorization, and first-admin provisioning.
4. Verify cookie behavior over HTTPS and test expiry/revocation.
5. Only then expose the admin UI and store CRUD endpoints.

No billable Cloudflare resource is created by this schema/documentation branch.
