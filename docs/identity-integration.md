# Identity integration

The frontend integrates all 26 endpoints in the backend Identity module. The requested list contains **22 additional endpoints**, alongside the existing login, refresh, current-device logout and own-profile read.

Backend contract: `hcyk268/sports-booking-be` main, commit `d995235`. The backend must include migration **V18** and the versioned Identity DTOs. This frontend does not invent version numbers or retry conflicting writes automatically.

## Pages

- `/register`: registration and activation instructions.
- `/verify-email?token=…`: process the activation link, including missing/expired-token errors and recovery links.
- `/resend-verification`: generic response and resend cooldown.
- `/forgot-password` and `/reset-password`: request OTP and reset a password. Email travels in navigation state rather than a query string.
- `/account`: read and update your profile with `USER_UPDATE_SELF`.
- `/account/security`: current-password verification, OTP, password change and confirmed logout-all.
- `/admin`: administration overview and navigation.
- `/admin/login`, `/admin/forgot-password`, `/admin/reset-password`: standalone admin sign-in and OTP recovery, without the customer header/footer or registration links.
- `/admin/account` and `/admin/account/security`: own profile (requires `USER_READ_SELF`), password change and logout-all inside the admin layout.
- `/admin/bookings`, `/admin/bookings/:id`, `/admin/payments`, `/admin/payments/:id`: ADMIN-only operational lists and details using the existing backend APIs and resource scopes.
- `/admin/403` and unknown `/admin/*` paths: access-denied/not-found pages inside the admin layout.
- `/admin/users`: user list with status filter and pagination.
- `/admin/users/new`: create a user with selected roles; backend emails the temporary password.
- `/admin/users/:id`: details, profile edits, role replacement, lock, unlock and disable.
- `/admin/roles` and `/admin/roles/:code`: role catalog and permission-change OTP workflow.
- `/admin/permissions`: permission catalog with the backend `module` filter.

## Endpoint coverage

ADMIN takes priority over any CUSTOMER/PROVIDER role for frontend navigation. Normal sign-in lands on `/admin`; a requested admin deep link is retained, while a customer return path is ignored. Existing `/management/*`, record-detail and own-account URLs redirect to their admin equivalents with query filters preserved. Admin lists/details link only within `/admin`, and do not expose customer checkout/rebooking actions. Sign-out, password changes and own-role permission changes return to `/admin/login`.

Delegated staff keep their existing permission-based identity access. Only the actual ADMIN role grants the operational booking/payment routes. API authorization remains enforced by the backend; UI separation does not grant additional permissions.

Paths are relative to `/api/v1`.

| Method | Endpoint                                   | Frontend consumer                         |
| ------ | ------------------------------------------ | ----------------------------------------- |
| POST   | `/auth/register`                           | Registration form                         |
| GET    | `/auth/verify-email?token=…`               | Verification page                         |
| POST   | `/auth/resend-verification`                | Resend form                               |
| POST   | `/auth/login`                              | Existing login form                       |
| POST   | `/auth/refresh`                            | Session restore and single-flight refresh |
| POST   | `/auth/logout`                             | Existing current-device logout            |
| POST   | `/auth/logout-all`                         | Confirmed account-security action         |
| POST   | `/auth/forgot-password`                    | Forgot-password email form                |
| POST   | `/auth/reset-password`                     | Email, OTP and new-password form          |
| POST   | `/auth/change-password/request-otp`        | Current-password verification             |
| POST   | `/auth/change-password`                    | OTP and new-password form                 |
| GET    | `/users/me`                                | Account page                              |
| PATCH  | `/users/me`                                | Own-profile editor                        |
| POST   | `/users`                                   | Admin create-user form                    |
| GET    | `/users`                                   | Admin list, status and page filters       |
| GET    | `/users/{id}`                              | Admin user detail                         |
| PATCH  | `/users/{id}`                              | Admin profile editor                      |
| PUT    | `/users/{id}/roles`                        | Confirmed user-role replacement           |
| POST   | `/users/{id}/lock`                         | Confirmed lock                            |
| POST   | `/users/{id}/unlock`                       | Confirmed unlock                          |
| POST   | `/users/{id}/disable`                      | Confirmed disable                         |
| GET    | `/roles`                                   | Role catalog and user role pickers        |
| GET    | `/roles/{code}`                            | Role detail                               |
| POST   | `/roles/{code}/permissions/change-request` | OTP for a fixed permission selection      |
| PUT    | `/roles/{code}/permissions`                | Confirm OTP and apply selection           |
| GET    | `/permissions`                             | Permission catalog and role editor        |

## Authorization and concurrency

Navigation and direct routes check actual permission codes. An `ADMIN` label alone does not bypass checks. User actions require their corresponding `USER_*` authority; role edits require `ROLE_MANAGE`. Backend authorization remains authoritative.

Role pickers need `ROLE_READ`. Users with a mutation permission but no catalog permission receive an explanation instead of a fabricated role list. Users cannot lock, disable or replace roles on their own account. CUSTOMER permissions are read-only; ADMIN retains the backend's required management permissions.

Profile edits, role replacement and user lifecycle actions send the returned `version`. A `409 OPTIMISTIC_LOCK_CONFLICT` blocks more writes until explicit reload. The refreshed form then uses the new version.

Permission-change requests retain a snapshot of codes and version in memory. The selection is frozen while pending; confirmation sends that same snapshot with the OTP. Expiry follows the server's `expiresInSeconds`. Expiry or a version conflict requires a fresh request. These forms do not persist passwords, OTPs or activation tokens.

Successful password changes and logout-all clear the local session and cache. Updating your own role's permissions returns to login because the backend revokes those sessions. Session ID checks prevent late profile or logout-all responses from replacing a newer login, including sign-in from another tab. Authenticated auth commands can refresh access tokens; public auth requests cannot trigger refresh or clear an unrelated session on failure.

## Backend configuration

Set `APP_FRONTEND_BASE_URL` on the backend to the actual frontend origin, for example `http://localhost:5173`. Its default is `http://localhost:3000`. The default paths `/verify-email` and `/login` match the new frontend routes.

Real email delivery requires working notification/outbox processing and email-provider configuration. The frontend never generates OTPs or provides a fallback code. Keep email credentials in backend configuration.

## Verification

`npm run check` checks formatting, lint, types, unit tests and the production build. `npm run test:e2e` exercises browser workflows and request payloads with deterministic responses matching the latest backend contract. Browser mocks do not verify actual email delivery.

Set `E2E_PORT=5183` to test independently of an existing local Vite server; CI keeps its default port. Install Chromium using `npx playwright install chromium` first.

Before release, also exercise real backend and email flows: activation, forgotten/changed passwords, role-change OTP, two-session version conflicts and session revocation. Never commit real OTPs, credentials or tokens.
