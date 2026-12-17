# Unlock Paradise staging

The client demo uses the Vercel project `unlockparadise-staging` and the client
Supabase project `namkxlsdjnopixhzrvyl`. The existing WordPress site is separate.

## Release configuration

- Framework: Next.js; install with the pinned npm 11.6.2 clean install in
  `vercel.json`, build with `npm run build`. The package manager matches the
  verified lockfile generator across Windows and Linux.
- Set `APP_URL` to the exact HTTPS hostname assigned to this staging project.
- Keep `UPD_ENVIRONMENT=staging` and `UPD_DATA_MODE=supabase`.
- Configure the Supabase URL and publishable key for both build and runtime.
  The Supabase secret key and recovery secret are server-only Vercel Secrets.
- Keep `LEGACY_PRIVATE_MEDIA_MODE=unavailable`. Destination images are served
  from verified client Storage; bundled fonts, branding and merchandise artwork
  are deployed with the app.
- Keep Xendit in test mode, with only the approved demo user UUIDs in
  `XENDIT_TEST_USER_IDS`. Live payment keys are rejected by the application.
- Email registration remains limited to the owner's explicitly approved inboxes.
  Demo identities are preconfirmed without sending email.
- Add the staging `/auth/confirm/` URL to the Supabase Auth redirect allowlist.
  Keep the local callbacks for local development.
- Xendit's test webhook endpoint is `/api/payments/xendit/`. Successful HTTPS
  checkout sessions return to this site's checkout and reconcile with Xendit.

## Demo access

Demo credentials are provided privately to the owner and are never committed.
The demo administrator uses the existing staging-only private MFA exception,
which also requires a server-managed claim and an active admin role. Other staff
accounts keep their MFA requirements. Explorer accounts have free access;
Explorer+ accounts have explicit demo entitlements.

## Files excluded from releases

`.env*`, private credentials, migration backups, the original image library,
test artifacts and local private destination fixtures are excluded by Git and/or
`.vercelignore`. Never commit a Vercel environment pull or a database export.

See `CLIENT_SUPABASE_MIGRATION.md` for migration verification and rollback notes.

## Managed discovery areas

Apply `20261217061831_managed_discovery_areas.sql` after the category display migration and before deploying the map API. It stores the opening zoom and original coordinates for reset, adds Busuanga, Coron and Balabac, and counts all published destinations. The server reads the aggregate using its existing server-side Supabase client.

In **Admin Studio → Areas & categories → Areas**, edit a pin or add one. Enter both coordinates or place the pin on the satellite map. **Preview zoom** shows the flight. **Reset to defaults** restores the first saved location and zoom in the form. Save to publish. Clear **Show map pin** to hide the area from discovery.

In **Categories by area**, select the area and turn on its categories. An enabled category appears once a published destination belongs to both that category and area. Each area can override the default photo. The preview uses unsaved settings and published counts. Empty areas open a short message with a way back to the map. Existing WordPress areas retain their original category rules.

## Category photos and visibility

Apply `20261207103827_area_category_display.sql` to enable the per-area editor under **Admin Studio → Areas & categories → Categories by area**. The public map uses the global category defaults until the migration is available. Category photos work best at 1600 × 1200 px (4:3 landscape) with the subject near the center.

## Mobile push delivery

The notification migration adds opt-in preferences, per-trip schedule controls,
campaigns, and private delivery records to the existing project. New accounts
start with travel inspiration off. The campaign editor is under Admin Studio →
Notifications. The two-per-week default can be raised to three. The limit is
applied per traveler over a rolling seven-day window.

1. Apply the push migration and deploy the web API for the intended environment.
   Set a dedicated server-only `PUSH_CRON_SECRET` and, if the existing Expo
   project uses enhanced push security, `EXPO_PUSH_ACCESS_TOKEN`.
2. Enable Supabase Cron and pg_net. Store the deployed HTTPS
   `/api/internal/push/` URL and the matching secret in Vault as
   `push_worker_url` and `push_worker_secret`. Run
   `select private.configure_push_cron();` as the database owner. The idempotent
   named job runs once a minute. It reads Vault at dispatch time.
3. In the mobile build, set `EXPO_PUBLIC_EAS_PROJECT_ID` to the existing Expo
   project UUID. Provide the package-matched Android `google-services.json`
   through the ignored local file or the EAS `GOOGLE_SERVICES_JSON` file
   variable. Configure the project's FCM v1 and APNs credentials in EAS and
   rebuild both native apps.
4. Enable notifications on a controlled device, then use **Send me a test**
   from Admin Studio. Verify tap routing and push receipts on Android and iOS.
   Receipt acceptance confirms provider acceptance. The open count records
   signed-in notification taps.

Trip reminders use the latest saved itinerary and Philippine time. Every alert
uses remote push. Delivery to a phone that is offline resumes only while the
alert is still relevant. The app's Trip Mode also displays the plan and stop
timer on screen.
