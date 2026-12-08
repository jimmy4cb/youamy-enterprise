# Supabase PostgreSQL setup

Use Supabase's **Transaction pooler** connection string as the server-only `DATABASE_URL` in Vercel and local development. Copy it from the selected project's Dashboard > **Connect**; do not construct the pooler hostname manually. Confirm the connection string and migration target belong to the same project. Direct database endpoints are IPv6-only by default and may not work from IPv4-only networks or serverless deployments. The app still accepts `SUPABASE_DB_URL` as a backward-compatible fallback when `DATABASE_URL` is unset.

After setting `DATABASE_URL` in `frontend/.env`, run `npm run db:check`. This performs read-only queries to verify the database connection and check for `yel.admin_users`; it does not apply migrations. For a fresh project, apply [`backend/supabase/migrations/20261127011201_yel_platform_baseline.sql`](backend/supabase/migrations/20261127011201_yel_platform_baseline.sql) as the baseline. Alternatively, apply [`backend/database/migrations/202611250001_platform_postgres.sql`](backend/database/migrations/202611250001_platform_postgres.sql) in the Supabase SQL Editor. These are equivalent baselines; apply only one.

After the baseline and admin-role migrations, apply [`backend/supabase/migrations/20261128192657_add_product_images.sql`](backend/supabase/migrations/20261128192657_add_product_images.sql) and [`supabase/migrations/20261208190000_admin_password_resets.sql`](supabase/migrations/20261208190000_admin_password_resets.sql) in the Supabase SQL Editor. Admin listing photos are stored in the database; uploads accept JPEG, PNG, WebP and GIF files up to 5 MB each.

Admin sign-in and customer authentication use the server-side `pg` connection; neither flow uses Supabase Auth. The `SUPABASE_URL`, publishable key, secret key, and JWKS URL are not used by the app's database code; never expose the secret key in a `NEXT_PUBLIC_` variable. Copy the pooler URL from Supabase's Connect dialog rather than composing it manually.

Set `ADMIN_BOOTSTRAP_EMAIL` and a fresh, unique `ADMIN_BOOTSTRAP_PASSWORD` (at least 12 characters) in Vercel for first-admin creation. The first request creates the `super_admin` if the private `yel.admin_users` table is empty. Remove the bootstrap credentials after the first successful login and TOTP setup.

Staff password recovery emails use Resend. Set the server-only `RESEND_API_KEY`, `ADMIN_RESET_EMAIL_FROM`, and canonical `NEXT_PUBLIC_SITE_URL` in Vercel; the sender address must belong to a domain verified with Resend. Reset links expire after one hour, are single-use, and signing in after a reset requires the new password and any enabled TOTP code.

## Customer sign-up and sign-in after deployment

Customer accounts use the app's database-backed auth at `/sign-in`, not Supabase Auth. Sign-up and sign-in are available by default through `/api/shop/auth/register` and `/api/shop/auth/login`. For production, add the valid Transaction pooler connection string as the server-only `DATABASE_URL` in Vercel's Production environment, then redeploy. Do not copy the password into source control or a `NEXT_PUBLIC_` variable. Verify the deployed connection with `npm run db:check` before testing account creation and sign-in.

Set `NEXT_PUBLIC_SITE_URL` to the canonical deployed site URL. Checkout payments are collected in person after the admin team arranges a visit. M-Pesa and Flutterwave callbacks remain available only to reconcile transactions already in progress; keep their credentials server-only if those callbacks are still needed. Resend and Twilio credentials are optional integrations and should also remain server-only.

## Mapping existing catalog SQL

The app uses its private `yel` schema rather than the separate `public` tables in older SQL snippets:

- Jobs and applications map to `yel.jobs` and `yel.job_applications`.
- Vehicles, properties, and shop products share `yel.products`, differentiated by `division` and `listing_kind`.
- Sanitation bookings map to `yel.appointment_requests`; inquiries map to `yel.inquiries`.
- The current migration includes the matching catalog entries and adds the additional septic, skip-bin, inspection, and attestation products using the app's product format.

Do not also apply the older `public` table definitions: they create parallel data stores that the app does not query. Keep job applications and booking details private. In particular, policies such as `USING (true)` on public application or booking tables would expose personal data to every API visitor. This app handles public submissions and tracking through its server routes instead of direct public table access.

This creates a fresh application schema; it does not migrate existing MySQL or public-schema data. Export/import any records you need before switching production traffic. Never put the PostgreSQL connection string in a `NEXT_PUBLIC_` variable or commit it to source control.
