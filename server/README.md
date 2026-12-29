# MD Bot Server

Backend runtime for MD Bot. The server is now organized into:

- `core/` for shared runtime concerns: config, Google access, email, DB, HTTP composition, logging, scheduling, and utilities
- `modules/` for business features: `pw`, `celestial`, `hgh-selection`, `hgh-gap`, and `zamar`

## Commands

- `npm run dev` starts the API in development mode on port `5001` by default
- `npm run build` compiles the server into `dist/server`
- `npm run start` runs the compiled API in production mode
- `npm run check` runs TypeScript without emitting files
- `npm run security:check` runs tracked-file + git-history secret checks before publishing

## GitHub Publishing Safety

- Copy root `.env.example` to local `.env` and fill your own values.
- Keep `.env` and local credential JSON files untracked; do not commit them.
- Run `npm run security:check` before your first public push.

## Environment Variables

Required for normal operation:

- `GOOGLE_SERVICE_ACCOUNT_JSON`
- `DATABASE_URL`

Required for HGH gap tracking:

- `YOUTUBE_API_KEY`

Required for email delivery, choose one:

- `RESEND_API_KEY` and `RESEND_FROM_EMAIL`
- `GMAIL_USER` and `GMAIL_APP_PASSWORD`

Optional:

- `PORT` default `5001`
- `EMAIL_PROVIDER` set to `resend` or `gmail`; if omitted, MD Bot auto-detects `resend` first, then Gmail SMTP
- `DASHBOARD_PIN` protects `/api/test/*`
- `ADMIN_EMAIL` always appended to every group recipient list and used by `/api/test/send-email`
- `CELESTIAL_CHOIR_EMAILS` comma-separated recipients for Celestial missing-hymn alerts; `ADMIN_EMAIL` is always appended automatically
- `HIS_GLORY_HERALDS_EMAILS` comma-separated recipients for HGH selection reminders; `ADMIN_EMAIL` is always appended automatically
- `PRAISE_AND_WORSHIP_EMAILS` comma-separated recipients for Shekinah Praise missing-leader alerts; `ADMIN_EMAIL` is always appended automatically
- `ZAMAR_BAND_EMAILS` comma-separated recipients for Zamar prep emails; `ADMIN_EMAIL` is always appended automatically

Required for SMS delivery (all optional — SMS is silently skipped when unset):

- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_FROM_NUMBER` E.164 format e.g. `+1XXXXXXXXXX`
- `ADMIN_PHONE` E.164 format; receives SMS directly for all modules without a DB lookup

## Railway Note

- Railway `Hobby`, `Trial`, and `Free` environments should use an HTTPS email API such as Resend instead of SMTP
- Gmail SMTP is best kept for local development unless your Railway workspace supports outbound SMTP

## Email Delivery Behavior

- `server/core/email/mailer.ts` is the single shared delivery path for all outgoing ministry emails
- shared outgoing HTML email templates are written to render cleanly in modern mobile clients such as Gmail mobile and iOS Mail
- manual `/api/test/*` routes and scheduled cron runs both call the same mailer
- if Railway is configured with `EMAIL_PROVIDER=resend`, scheduled production jobs will also send through Resend
- if `EMAIL_PROVIDER` is omitted, the mailer auto-selects `resend` when `RESEND_API_KEY` exists, otherwise Gmail SMTP when Gmail credentials exist
- Gmail SMTP now uses short connection timeouts so broken SMTP config fails quickly instead of hanging request routes

## Railway Deployment Checklist

1. Push or merge the code branch that contains the current server changes.
2. In Railway, set:
   - `NODE_ENV=production`
   - `DATABASE_URL`
   - `GOOGLE_SERVICE_ACCOUNT_JSON`
   - `YOUTUBE_API_KEY`
   - `ADMIN_EMAIL`
   - `ADMIN_PHONE` (E.164, for SMS)
   - `CELESTIAL_CHOIR_EMAILS`
   - `HIS_GLORY_HERALDS_EMAILS`
   - `PRAISE_AND_WORSHIP_EMAILS`
   - `ZAMAR_BAND_EMAILS`
   - `DASHBOARD_PIN`
   - `EMAIL_PROVIDER=resend`
   - `RESEND_API_KEY`
   - `RESEND_FROM_EMAIL`
   - `TWILIO_ACCOUNT_SID`
   - `TWILIO_AUTH_TOKEN`
   - `TWILIO_FROM_NUMBER`
3. Redeploy the service after changing environment variables.
4. Verify:
   - `GET /health`
   - `POST /api/test/send-email`
   - one representative manual module route such as `POST /api/test/hgh-gap-tracker`
5. Confirm the scheduler starts in logs after boot.

## Runtime Behavior

- `server/index.ts` boots Express, request logging, route registration, and cron startup
- cron jobs only register when `NODE_ENV === "production"`
- all times are Central wall-clock time (`America/Chicago`), DST-aware: cron jobs are
  registered with `timezone: 'America/Chicago'`, and date math goes through
  `core/scheduling/central-time.ts`. A job set for 9 AM runs at 9 AM local in both
  CST and CDT. Never hardcode a UTC offset.
- in production, the server also serves `client/dist` after API route registration
- most modules use the shared target-Sunday rule in `core/scheduling/target-sunday.ts`.
  One Sunday is collected for at a time, on a **Thursday→Wednesday** window in Central
  time:
  - the window **opens Thursday**, 17 days before its service
  - it **closes at the music deadline**: Wednesday `12 PM CT`, 11 days before the
    service, when the Zamar band rehearses and the setlist locks
  - the team then rehearses that set on the Sunday 7 days before the service
  Placing the whole of Wednesday inside the window it belongs to means the noon
  Zamar run always compiles the Sunday whose deadline it is, with no dependence on
  whether the roll happens before or after the cron fires.
- `GET /api/schedule` reports this as two cycles: `collecting` (the Sunday leaders
  are being reminded about, `null` between the Wednesday deadline and Thursday) and
  `locked` (the Sunday already with the band).
- successful outgoing ministry emails are persisted in the shared `email_history` table

## Core API Surface

- `GET /health`
- `GET /api/auth/config`
- `GET /api/schedule`
- `GET /api/pw/status`
- `GET /api/celestial/status`
- `GET /api/hgh-selection/status`
- `GET /api/hgh/status`
- `GET /api/zamar/status`
- `POST /api/test/send-email`
- `POST /api/test/pw-reminder`
- `POST /api/test/celestial-reminder`
- `POST /api/test/hgh-selection-reminder`
- `POST /api/test/hgh-gap-tracker`
- `POST /api/test/zamar-prep`

## Schedule

- Mon–Sat `9 AM CT`: Shekinah Praise validation, Celestial check, HGH selection check
- Mon–Sat `5 PM CT`: Shekinah Praise validation, Celestial check, HGH selection check
- Monday `9 AM CT`: HGH gap report
- Wednesday `12 PM CT`: Zamar prep — the music deadline

The three leader-facing checks are skipped once the Wednesday deadline has passed,
so in practice the Wednesday `5 PM` run does not send. Manual `/api/test/*` routes
are not gated and can still force a send.

Every scheduled run above uses the same mailer configuration as the manual dashboard trigger for that module.
