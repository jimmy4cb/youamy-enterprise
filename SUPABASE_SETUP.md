# Supabase PostgreSQL setup

Use Supabase's **Transaction pooler** connection string as the server-only `DATABASE_URL` in Vercel and local development. Copy it from the selected project's Dashboard > **Connect**; do not construct the pooler hostname manually. Confirm the connection string and migration target belong to the same project. Direct database endpoints are IPv6-only by default and may not work from IPv4-only networks or serverless deployments. The app still accepts `SUPABASE_DB_URL` as a backward-compatible fallback when `DATABASE_URL` is unset.

After setting `DATABASE_URL` in `frontend/.env`, run `npm run db:check`. This performs read-only queries to verify the database connection and check for `yel.admin_users`; it does not apply migrations. For a fresh project, apply [`backend/supabase/migrations/20261127011201_yel_platform_baseline.sql`](backend/supabase/migrations/20261127011201_yel_platform_baseline.sql) as the baseline. Alternatively, apply [`backend/database/migrations/202611250001_platform_postgres.sql`](backend/database/migrations/202611250001_platform_postgres.sql) in the Supabase SQL Editor. These are equivalent baselines; apply only one.

After the baseline and admin-role migrations, apply [`backend/supabase/migrations/20261128192657_add_product_images.sql`](backend/supabase/migrations/20261128192657_add_product_images.sql) and [`supabase/migrations/20261208162218_admin_password_resets.sql`](supabase/migrations/20261208162218_admin_password_resets.sql) in the Supabase SQL Editor. The password-reset table is retained for migration history; staff password recovery now uses Supabase Auth. Admin listing photos are stored in the database; uploads accept JPEG, PNG, WebP and GIF files up to 5 MB each.

## Staff Supabase Auth cutover

Staff passwords, recovery, and optional TOTP use Supabase Auth. Staff roles and active status remain in the private `yel.admin_users` table and are looked up server-side; never use user-editable Auth metadata for authorization.

Configure these environment variables for the application:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only; never prefix it with `NEXT_PUBLIC_`)
- `NEXT_PUBLIC_SITE_URL` (canonical HTTPS site URL in production)
- `DATABASE_URL` (server-only PostgreSQL connection string, as above)

In Supabase Authentication settings, set the production Site URL to `NEXT_PUBLIC_SITE_URL`, configure SMTP/email delivery, and allow `${NEXT_PUBLIC_SITE_URL}/auth/callback` as a redirect URL. Add localhost and preview callback URLs only when those environments are used. Do not configure Auth Hooks for staff sign-in or recovery.

Cutover sequence:

1. Apply [`supabase/migrations/20261208202227_staff_supabase_auth.sql`](supabase/migrations/20261208202227_staff_supabase_auth.sql) to the same database used by `DATABASE_URL`. This adds the nullable Auth user mapping, allows legacy password hashes to be cleared, and removes custom admin sessions, pending logins, and reset tokens.
2. Deploy the application with the Auth environment variables above.
3. Run `npm run admin:link-staff-auth` with database access, the Supabase service-role key, and the canonical site URL. It creates Auth invitations for unlinked staff, maps the Auth IDs, and clears legacy password/TOTP data. Existing Auth users with matching staff emails are deliberately not auto-linked; review and resolve those cases manually rather than linking by email alone.
4. Staff follow the email invitation to set a new password. Any previous custom TOTP enrollment must be set up again in the staff settings.

For an empty database, run `npm run admin:bootstrap` once with `ADMIN_BOOTSTRAP_EMAIL`, a fresh `ADMIN_BOOTSTRAP_PASSWORD` (at least 12 characters), and the Supabase service-role key. Bootstrap creates the first confirmed Auth user and the `super_admin` row. Remove the bootstrap password from the deployment environment after first use; the application no longer creates database-only admin passwords automatically.

Forgotten-password emails are sent by Supabase Auth using the configured SMTP provider. Recovery links use `/auth/callback` and require that redirect to be allowlisted.

## Customer Supabase Auth cutover

Customer email accounts use Supabase Auth for sign-up, sign-in, and password recovery. Phone-only accounts retain the database-backed password flow and can add an email from their profile by confirming their current password; Supabase sends an invitation that verifies the email and requires them to set a new password. Email accounts can continue signing in with their registered phone number and Supabase password. Customer profile data and authorization stay in the private `yel.customers` table; never use user-editable Auth metadata for authorization.

Before enabling customer email auth:

1. Apply [`supabase/migrations/20261208223723_customer_supabase_auth.sql`](supabase/migrations/20261208223723_customer_supabase_auth.sql) to the same database used by `DATABASE_URL`. It adds the nullable Auth user mapping and allows migrated email customers to clear their legacy password hashes. Phone-only accounts remain unchanged.
2. Deploy the application with the Supabase environment variables in the staff section. Set the Supabase Auth Site URL to the canonical `NEXT_PUBLIC_SITE_URL`, configure a production SMTP provider, and allow `${NEXT_PUBLIC_SITE_URL}/auth/callback` in the redirect URL allowlist. Confirm the recovery and confirmation email templates use Supabase's confirmation URL so the requested callback is preserved.
3. Run `npm run client:link-auth` with database access, the service-role key, and the canonical site URL. The script sends an invitation to each existing email customer who has no Auth mapping, maps the new Auth ID, clears the legacy password hash, and deletes that customer's old sessions. Customers set a new password from the email link. Existing Auth users with matching customer emails and duplicate customer email rows are deliberately not auto-linked; resolve those cases manually only after verifying ownership.
4. Verify an email signup/confirmation, email and phone sign-in for a migrated email customer, phone-only sign-in, adding and confirming an email from a phone-only account, password recovery, and protected customer APIs before routing production traffic.

The client sign-in page is `/sign-in`; password recovery starts at `/client/forgot-password`. Customer recovery links use `/auth/callback` and return to `/client/reset-password`. The same callback handles staff invitations and recovery. Supabase's default email sender has restrictive rate limits; production delivery requires a configured custom SMTP provider.

For production, add the valid Transaction pooler connection string as the server-only `DATABASE_URL` in Vercel's Production environment, then redeploy. Do not copy the password into source control or a `NEXT_PUBLIC_` variable. Verify the deployed connection with `npm run db:check` before testing account creation and sign-in.

Checkout payments are collected in person after the admin team arranges a visit. M-Pesa and Flutterwave callbacks remain available only to reconcile transactions already in progress; keep their credentials server-only if those callbacks are still needed. Resend and Twilio credentials are optional integrations and should also remain server-only.

## Mapping existing catalog SQL

The app uses its private `yel` schema rather than the separate `public` tables in older SQL snippets:

- Jobs and applications map to `yel.jobs` and `yel.job_applications`.
- Vehicles, properties, and shop products share `yel.products`, differentiated by `division` and `listing_kind`.
- Sanitation bookings map to `yel.appointment_requests`; inquiries map to `yel.inquiries`.
- The current migration includes the matching catalog entries and adds the additional septic, skip-bin, inspection, and attestation products using the app's product format.

Do not also apply the older `public` table definitions: they create parallel data stores that the app does not query. Keep job applications and booking details private. In particular, policies such as `USING (true)` on public application or booking tables would expose personal data to every API visitor. This app handles public submissions and tracking through its server routes instead of direct public table access.

This creates a fresh application schema; it does not migrate existing MySQL or public-schema data. Export/import any records you need before switching production traffic. Never put the PostgreSQL connection string in a `NEXT_PUBLIC_` variable or commit it to source control.
