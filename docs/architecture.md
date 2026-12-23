# Vehicle washing platform design

This is a starter design, not a production-ready implementation. There is no partner portal: admins manage partners, shifts, assignments, proof, and payouts. A field webhook is optional and must authenticate a specific integration, not act as a partner login.

```mermaid
flowchart LR
  A[Admin panel] --> API[Next.js route handlers /api/v1]
  W[Customer web] --> API
  M[Customer iOS / Android] --> API
  API --> DB[(PostgreSQL + PostGIS)]
  API --> OBJ[Private object storage]
  API --> PAY[Payment provider]
  DB -->|Transactional outbox| Q[Queue]
  Q --> WK[Worker with retries and DLQ]
  WK --> N[FCM / APNs / SMS / WhatsApp / email]
  PAY -->|Signed webhook| API
  F[Optional field integration] -->|Signed webhook| API
```

## Model and invariants

Run `db/001_schema.sql` in a PostgreSQL database with PostGIS and btree_gist installed. All timestamps are UTC; each zone has an IANA timezone for evaluating local hours, weekday, holiday, and DST. Database roles should separate migration owner, restricted application, and worker; the application role must not own tables or bypass row-level security. Enforce customer ownership and admin permissions in every handler and database query; if using RLS, use `SET LOCAL` in each transaction with a trusted server-derived identity, never a client-provided role. Do not grant mobile clients direct database access. The migration is a foundation: production needs RLS policies, grants, migrations for holiday calendars, media metadata, provider reconciliation, payout-to-ledger allocation, promotion redemption and limits, richer service pricing, and check constraints for JSON rule schemas.

A point on a polygon boundary is covered (`ST_Covers(area.boundary::geometry, point::geometry)`). If several active polygons cover a point, choose explicit configured priority, then stable ID; add that priority to the schema. Pincode is a fallback only when no polygon matches and the verified address has an unambiguous configured pincode; a pincode must not override a polygon denial. Require a validated address and store selection method for audit. Check service waterless compatibility and area hours on both quote and booking; area hour exceptions and holidays need a separate dated exceptions table. Closed means no new work may start or finish outside hours. Overnight shifts/hours are represented as two intervals. Validate polygon geometry and SRID on write. Reject overlapping ambiguous service areas unless priority is explicit.

Statuses normally progress PENDING ? ASSIGNED ? EN_ROUTE ? IN_PROGRESS ? COMPLETED; cancellation is permitted from nonterminal states subject to policy. Reassignment keeps the status appropriate to the operation and requires an audit reason. Terminal transitions are immutable except via an explicit audited correction workflow. Lock the booking row before checking its current state, append a booking_event, update the status, and insert an outbox event in one transaction. Require verified before/after media and any applicable completion checks before completing. Arrival OTP should be short-lived, rate-limited, stored as a keyed hash, single-use, and never logged. Cancellation releases a live assignment atomically. A quote alone does not reserve capacity.

## Slots, allocation and concurrency

For each candidate instant in the requested zone and local business hours, compute service + add-on duration, filter verified active partners by category, area, equipment, recurring shift effective dates, blackout overlap, and waterless rules. Expand weekly shifts in the area's local timezone, resolve nonexistent/ambiguous DST instants explicitly, and compare actual UTC intervals. Reject a candidate if its interval including travel/buffer overlaps a live reservation. Use estimated travel plus configured buffer conservatively on both sides; reserve `[start - pre_buffer, end + post_buffer)` and avoid double-counting any travel already included in a predecessor reservation. Availability is advisory and does not promise a slot. Filter on zone concurrency for every instant of the actual work interval, not merely the number of bookings that overlap it anywhere; use an interval sweep of start/end events with ends ordered before starts for half-open ranges.

Example partner candidate predicate (the application has already expanded local shifts into concrete UTC `:shift_start`, `:shift_end` intervals):

```sql
SELECT p.id FROM partners p
JOIN partner_areas pa ON pa.partner_id=p.id AND pa.service_area_id=:area
JOIN partner_categories pc ON pc.partner_id=p.id AND pc.category=:category
WHERE p.active AND p.kyc_status='VERIFIED'
  AND :reserved_start >= :shift_start AND :reserved_end <= :shift_end
  AND NOT EXISTS (SELECT 1 FROM partner_blackouts x WHERE x.partner_id=p.id
    AND x.period && tstzrange(:reserved_start,:reserved_end,'[)'))
  AND NOT EXISTS (SELECT 1 FROM assignments a WHERE a.partner_id=p.id AND a.released_at IS NULL
    AND a.reserved_period && tstzrange(:reserved_start,:reserved_end,'[)'))
ORDER BY p.id;
```

Shift bounds must belong to the same candidate partner; perform expansion per partner, not once globally. Candidate matching also checks equipment and service constraints. In the booking/dispatch transaction acquire `pg_advisory_xact_lock` for the zone using a collision-safe, consistently assigned lock key, then lock the booking and any old assignment. Re-evaluate area capacity, shift, blackout, partner coverage, and quote under the lock. Insert or replace assignment; the partial GiST exclusion constraint is the final arbiter of partner overlap even across zones. On conflict roll back or retry another candidate. All booking creation, rescheduling, cancellation, and status transitions affecting capacity must take the same zone lock, with multiple zone locks acquired in sorted order. PENDING bookings count toward zone capacity; define a short expiry or allocate immediately to avoid indefinite holds. Manual dispatch uses identical checks; overrides of policy require explicit scoped permission and must never override the exclusion constraint. Lock ordering and integration tests are mandatory. Changes to shifts, blackouts, area boundaries and capacity must use the same locking discipline and reject or explicitly resolve affected future reservations.

## Fares and payment

`src/lib/fare.ts` defines the ordered, deterministic minor-unit calculation and snapshot; it rounds each basis-point multiplication to the nearest minor unit, applies discount before tax and caps the total after tax. Store currency, rule version, input and exact breakdown. The cap adjustment is explicit; confirm local tax rules before adopting this order. Rule selection is deterministic: active zone and service, local time window, weekend/holiday, utilization threshold, and priority/version. Utilization is a specified measurement window and numerator/denominator, persisted in the quote. Snapshot the distance source and weather/demand inputs; no external calls inside the calculation. Reject negative amounts other than adjustment, malformed rules, unsafe integers, and invalid cap ordering. Use integer arithmetic or decimal for larger amounts; do not use binary floating point currency. Promo eligibility, per-user/global redemption limits and atomic consumption are verified at checkout. Example tests cover arithmetic, discount clamp, caps and invalid inputs; production tests must cover rounding boundaries, holiday/DST, surge thresholds, overflow, promo races and quote expiry.

The quote endpoint validates customer ownership, location, service, vehicle, add-ons, availability inputs and rules, then creates a short-lived (e.g. 5 minute) immutable quote with customer and complete request snapshot. Checkout locks the quote, compares all booking inputs to the snapshot, verifies expiry and unconsumed state using database time, and consumes it atomically with booking creation. Retries return the original idempotent result even after expiry. Expired or changed inputs require a new quote. A quote is not a guarantee of availability.

For booking and payment mutations require `Idempotency-Key`, scoped by principal and operation. Atomically insert key plus canonical request hash; concurrent duplicate requests wait for the first transaction and return its saved response, while a different hash returns 409. Persist errors carefully and recover abandoned in-progress operations. Never call a provider while holding a long database transaction: create an intent and outbox task, call the provider using a stable provider idempotency key, then reconcile signed provider webhooks and polling against the provider. Do not mark paid based on a client callback. Refunds cannot exceed captured amount less prior refunds; lock payment and refund rows. Ledger entries are append-only, payouts allocate ledger entries exactly once, and provider settlement is reconciled daily.

## API contract

All bodies are JSON; times are RFC 3339 with offset; coordinates are `{ "lat": number, "lng": number }`; money is integer minor units plus ISO currency. Authenticated responses use `{data,request_id}`; errors use `{error:{code,message,details},request_id}` with 400/401/403/404/409/422/429 as appropriate. Zod validates every request, rejects unknown fields where appropriate and bounds pagination and uploads. Mobile uses short-lived signed JWT access tokens and opaque rotating refresh tokens; store only refresh token hashes, revoke the family on replay, rate-limit login/refresh, support logout and session revocation. Admin uses secure HttpOnly SameSite session cookies, CSRF/origin checks and MFA; server-side session and RBAC checks are mandatory in each handler. Middleware is only a routing convenience, never the authorization boundary. Customer queries always filter by authenticated customer ID. Super Admin manages roles, Ops manages operations, Finance manages refunds/payouts; least privilege and explicit read permissions apply.

| Method and path (prefix `/api/v1/mobile`) | Request ? response |
|---|---|
| POST `/auth/login`, `/auth/refresh`, `/auth/logout` | credentials / refresh token ? access token, rotated refresh token and expiry; logout revokes session |
| GET/POST `/vehicles`; PATCH/DELETE `/vehicles/{id}` | `{category,plate_number,color,notes}` ? vehicle or list; ownership enforced |
| GET `/service-areas/resolve?lat=&lng=&pincode=` | ? `{id,name,waterless_only}` or out-of-area error |
| GET `/services?area_id=` | ? services, add-ons, durations and eligibility |
| GET `/slots?area_id=&service_id=&vehicle_id=&date=` | ? `{slots:[{start,end,available}]}`; advisory only |
| POST `/fare/quote` | `{vehicle_id,service_id,addon_ids,location,address,slot_start,promo_code?}` ? `{quote_id,expires_at,currency,breakdown}` |
| POST `/bookings` | `Idempotency-Key`; `{quote_id}` ? `{id,status,scheduled_period,fare_snapshot}` |
| GET `/bookings`, GET `/bookings/{id}` | ? paginated bookings or booking with timeline and authorized proof URLs |
| POST `/bookings/{id}/cancel` | `{reason}` ? booking and applicable cancellation/refund outcome |
| POST `/bookings/{id}/rating` | `{score:1..5,comment?}` ? rating, only after completion |
| POST `/payments/intents` | `Idempotency-Key`; `{booking_id}` ? provider client parameters and payment ID |
| GET `/notifications`; PATCH `/notifications/{id}/read` | ? customer-scoped notification center |
| GET/PUT `/notification-preferences` | `{preferences:[{event_type,channel,enabled}]}` ? updated preferences |
| POST `/devices` | `{platform,token}` ? registered push device; revoke on logout |

| Method and path (prefix `/api/v1/admin`) | Request ? response |
|---|---|
| GET/POST `/partners`; GET/PATCH `/partners/{id}` | `{name,phone,active,kyc_status,categories,equipment,area_ids}` ? partner; KYC approval requires specific permission and audit |
| GET/PUT `/partners/{id}/shifts` | `{weekly:[{weekday,starts,ends,valid_from,valid_until,buffer_min}],blackouts:[{start,end}]}` ? saved schedule |
| GET/POST `/service-areas`; GET/PATCH `/service-areas/{id}` | `{name,city,tier,timezone,polygon_geojson,pincodes,hours,max_concurrent,waterless_only}` ? area |
| GET/POST `/service-areas/{id}/pricing` | versioned `{currency,effective_from,rules}` ? rule version; no in-place historical changes |
| GET `/slots?area_id=&service_id=&category=&date=` | ? availability and eligible partner count |
| GET `/bookings`; GET `/bookings/{id}` | ? operational queue and details |
| POST `/bookings/{id}/assign` | `{partner_id?,mode:"MANUAL"|"AUTO",reason?}` ? assignment; omission selects eligible partner only in AUTO |
| POST `/bookings/{id}/status` | `{status,reason?,arrival_otp?}` ? booking and event |
| POST `/bookings/{id}/media` | `{kind,content_type,size,checksum}` ? restricted presigned upload URL and media ID; finalize verifies object |
| GET/POST/PATCH `/services`, `/addons`, `/promos` | validated catalog and promotion objects ? versioned records |
| GET/POST `/disputes`; POST `/disputes/{id}/resolve` | `{resolution,reason}` ? dispute and audit event |
| POST `/payments/{id}/refunds` | `Idempotency-Key`; `{amount_minor,reason}` ? pending refund |
| GET `/partners/{id}/ledger`; POST `/payouts` | `{partner_id,ledger_entry_ids}` ? payout; finance authorization |
| POST `/notifications` | `{recipient_type,recipient_id,event_type,template_data}` ? queued notification |
| GET `/analytics`; GET `/audit-logs` | filters and pagination ? aggregated metrics or immutable audit records |

`POST /api/v1/webhooks/payments/{provider}` and `/api/v1/webhooks/field/{provider}` verify signatures on raw bytes, timestamp/replay window and event ID; deduplicate before applying allowed transitions. Field events must identify a pre-authorized integration and assigned job, not trust arbitrary partner IDs. Provider callbacks are not mobile JWT endpoints. Publish machine-readable OpenAPI 3.1 generated from the same Zod schemas, including bearer/cookie schemes, idempotency header, pagination, errors and webhook signatures; verify compatibility in CI.

## Notifications and operations

Write an outbox event in the same transaction as each business change. A worker claims rows with `FOR UPDATE SKIP LOCKED`, publishes at least once, and consumers deduplicate by stable event/recipient/channel key. Triggers include confirmation, assignment/en-route, arrival OTP, wash start/completion, payment/refund, admin partner job alerts, shift reminders and eligible surge/promo alerts. Resolve preferences and permitted channels at send time; transactional/security messages follow configured mandatory policy and marketing requires consent. FCM/APNs targets registered customer devices; SMS/WhatsApp can target customers and centrally managed partners; email and in-app target supported recipients. Store sanitized delivery logs, provider message IDs, attempts and next retry; retry transient errors with exponential backoff and jitter, move exhausted/permanent failures to a monitored DLQ, and provide authorized replay with deduplication. Avoid sensitive data in push payloads and logs.

Use TLS, secret manager and rotation, encrypted storage/backups, object storage private by default with short-lived scoped upload/download URLs, MIME/size checks, malware scanning and retention rules. Restrict KYC access and audit reads; encrypt sensitive PII, define deletion/retention and backup restoration. Limit login, OTP, quotes and webhooks; verify proxy headers only from trusted proxies. Use CSP, CSRF defenses, parameterized SQL, dependency scanning, database migrations, backups and restore drills. Monitor booking conflicts, outbox lag, worker DLQ, payment reconciliation, provider errors and audit anomalies. Audit actor, action, before/after, reason and request ID without secrets. Use correlation IDs and redacted structured logs. Payments use provider-hosted collection/tokenization; never store card details. Validate authorization, concurrency, webhook replay, DST, and recovery with integration tests against real PostGIS and provider sandboxes.

## Suggested Next.js layout and UI skeleton

```text
src/app/(admin)/admin/{partners,shifts,areas,pricing,bookings}/page.tsx
src/app/api/v1/mobile/{auth,vehicles,slots,fare/quote,bookings}/route.ts
src/app/api/v1/admin/{partners,service-areas,bookings}/route.ts
src/app/api/v1/webhooks/{payments,field}/[provider]/route.ts
src/lib/{auth,rbac,db,fare,slots,dispatch,notifications}.ts
src/components/admin/{partner-form,shift-calendar,area-editor,pricing-form}.tsx
src/middleware.ts
worker/{outbox,notifications,payments}.ts
```

Each admin page should be a server component requiring a verified session and permission, with a client form calling the corresponding authorized route. Partner form fields: identity, KYC, active state, categories, equipment and areas. Shift calendar: weekly rows, effective dates, timezone, travel buffers and dated blackouts; show conflicts before saving. Area editor: map polygon, pin codes, timezone, hours, capacity and waterless toggle. Pricing form: versioned base, multipliers, windows, holidays, surge thresholds, caps and preview. All writes validate Zod schemas, authorize server-side, enforce optimistic version checks, and audit. These UI components, route handlers, provider integrations, OpenAPI generation, queue worker, and production migrations remain to be implemented; this repository supplies the schema and fare starter, not a working application.

## Current implementation and modular tree

The earlier sections describe the intended API and operational design. The implemented code is deliberately narrower: the login/logout routes, demo seed, protected admin shell, calculation helper and interval helper are present; operational APIs, provider integrations, mobile authentication, full availability and RBAC policies remain work to implement. The requested lifecycle is `PENDING_PAYMENT → PENDING_ASSIGNMENT → ASSIGNED → EN_ROUTE → ARRIVED → IN_PROGRESS → COMPLETED`, with cancellation governed by policy; references to the earlier PENDING lifecycle above are superseded by this sequence. Seed data is for local use only. The demo JWT cookie is stateless and cannot be individually revoked; production requires server-side sessions, MFA, distributed login rate limiting and a session revocation strategy.

```text
src/
  app/ (auth)/admin/login, admin/{partners,shifts,areas,pricing}, api/v1/auth/{login,logout}
  components/admin/ sidebar.tsx
  models/ db.ts, admin.model.ts
  services/ fare.service.ts, slot.service.ts
  helpers/ auth.helper.ts, admin-auth.helper.ts, response.helper.ts, geo.helper.ts, date.helper.ts, money.helper.ts
  templates/ email/, whatsapp/, push/
  types/ index.ts
  middleware.ts
```

Future modules include `components/ui`, `components/maps`, dispatch and notification services, versioned admin/mobile APIs, and document templates. The slot helper accepts precomputed intervals and must not be confused with the transaction protocol described above. Add actual database tests, RLS, complete constraints and robust financial arithmetic before production.

## Customer and partner mobile data model

`db/004_mobile_apps.sql` adds a shared, additive schema for both sides of the React Native prototype. Admin remains responsible for partner onboarding, KYC, area assignments, shifts, dispatch and payouts. The mobile app's existing partner screens are prototypes; the schema does not grant mobile access or enable partner sign-in.

| App feature | Storage |
| --- | --- |
| Customer account and garage | `users`, `customer_profiles`, `vehicles` (including make and model) |
| Saved locations | `customer_addresses`, with optional PostGIS point and service-area reference |
| Plans, subscriptions and pauses | `subscription_plans`, `subscriptions`, `subscription_pauses` |
| Customer booking, ratings and proof | `bookings`, `booking_events`, `booking_ratings`, `media` |
| Wallet, support and alerts | `customer_wallet_entries`, `support_requests`, `notifications`, `customer_devices` |
| Partner mobile identity | `partner_accounts`, linking a user to one admin-managed partner; disabled until provisioned |
| Partner jobs, proof and concerns | `assignments`, `bookings`, `media`, `partner_job_concerns` |
| Partner training and supplies | `training_modules`, `partner_training_progress`, `supply_products`, `supply_requests`, `supply_request_items` |
| Partner earnings and payouts | `partner_ledger`, `payouts` |

Subscriptions use composite foreign keys to ensure their vehicle and address belong to their customer; pause ranges cannot overlap. These constraints do not replace authenticated, ownership-scoped APIs. A production implementation must check that booking ratings, concerns and proof belong to the authenticated customer or the partner currently assigned to the booking, validate all status transitions, enforce wallet balance and payout invariants under concurrency, and audit admin writes. Device tokens and identity documents require suitable privacy and retention controls. The partner app may display or submit job-related data only after an explicit authentication/authorization implementation; assignment and management stay with Admin.

Apply `npm run db:migrate:mobile-apps` after the initial schema. The migration is additive and repeatable; it does not create demo subscriptions or partners. These tables are a foundation, not complete feature implementations: mobile JWT/OTP authentication, customer/partner APIs, admin screens for these new entities, actual payment and notification providers, and mobile app integration are still required.
