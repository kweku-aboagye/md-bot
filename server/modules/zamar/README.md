# Zamar Module

## Purpose

Compiles the target Sunday songs from Shekinah Praise, HGH, and Celestial, exposes that combined list to the dashboard, and emails the prep list on demand or on schedule.

## Source Files

- `service.ts` compiles songs and sends the prep email
- `email.ts` renders the prep list email
- `routes.ts` mounts Zamar endpoints

## Inputs

- Shekinah Praise songs from the target Sunday week in the Google Doc
- at most one HGH song from the target Sunday row in the HGH sheet
- at most one Celestial song from the target Sunday row in the Celestial sheet

## Routes

- `GET /api/zamar/status`
- `POST /api/test/zamar-prep`

## Schedule

- Wednesday `12 PM CT` — this is the music deadline for the target Sunday, 11
  days out. The list compiled here is final; leader reminders stop at this point.
- the prep email names any group that submitted nothing, since after the deadline
  an empty section is a gap to chase rather than one still filling in.

## Email Delivery

- prep emails use the shared mailer in `server/core/email/mailer.ts`
- prep email HTML is mobile-friendly and rendered in `email.ts`
- manual and scheduled Zamar runs use the same provider configuration
- on Railway, that should normally be `Resend`
- recipients: `ZAMAR_BAND_EMAILS` (comma-separated) + `ADMIN_EMAIL` always appended

## SMS Delivery

- sent after a successful email delivery
- group members: phone numbers looked up from the `phone_contacts` DB table by matching each `ZAMAR_BAND_EMAILS` address
- admin: `ADMIN_PHONE` env var used directly (no DB lookup required)
- SMS is silently skipped when Twilio env vars are not configured

## Manual Testing

- `npm run dev`
- `GET /api/zamar/status`
- verify songs are grouped across Shekinah Praise, HGH, and Celestial
- `POST /api/test/zamar-prep`
