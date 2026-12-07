# Student Workplace Prep

University students lose hours every week to the gaps between classes, and graduate without ever practising the workplace skills employers actually test for. **Student Workplace Prep** fixes both: it reads your real class timetable, finds your free gaps, and fits a curated study plan into them — then coaches you through realistic workplace scenarios with scored AI feedback.

**Live app:** https://student-prep-wbat.vercel.app

## Features

- **Timetable import three ways** — paste the text (parsed on your device, no AI), upload a screenshot (read by an AI vision model), or tap cells / add classes manually in the list and grid views.
- **Gap-aware plan** — a 4-week plan placed into your actual free gaps, paced to your weekly hours with a flexible daily cap (3–6h depending on your weekly target), 45-minute minimum sessions and a 2-hour session max. Saved profile changes regenerate the plan automatically.
- **Weekends & public holidays by Malaysian state** — optionally use Saturday/Sunday and your state's public holidays (dates vary by state) as study time, spread evenly across the week.
- **Dashboard** — progress bar, today's tasks with Mark Done, upcoming 7 days, regenerate and reschedule.
- **Roadmap** — the 4-week plan grouped by week with per-week progress.
- **AI coach** — reply to a bank of role-specific workplace scenarios or AI-generated ones (signature-verified so text can't be tampered with), get an honest 1–10 score, specific feedback and a professional rewrite; recent attempts are kept.
- **Role-specific resources first** — each track starts with content picked for your target role before shared fundamentals.
- **Level badge** — Beginner → Intermediate → Advanced based on done hours and coach scores.
- **Calendar export** — download your upcoming tasks as an `.ics` file that imports into Google Calendar, Apple Calendar and Outlook.
- **Email my plan** — today's and the next 3 days' tasks emailed to your registered address.
- **Accounts** — email + password, with delete-my-data (removes your profile, timetable, plan and coach history).
- **Fast and close to you** — one shared session request per page load, cached page data for instant return visits, and Vercel's Singapore region (closest to Malaysian users and the Supabase project).

## Tech stack

Next.js (App Router, TypeScript) · Tailwind CSS · Supabase Postgres · Vercel · Brevo (email) · ILMU AI models

## How the AI is used

- **AI coach** (ILMU chat model): scores your reply 1–10 and writes feedback and a professional rewrite. Your reply is treated as data to evaluate, never as instructions.
- **Screenshot reading** (ILMU vision model): transcribes class times from your timetable screenshot. The result is always shown for your review and editing **before anything is saved**.
- Pasted timetable text is parsed entirely in your browser with no AI.

## Running locally

```bash
npm install
npm run dev
```

Set these environment variables in `.env.local` (names only — see `.env.example`):

- `ILMU_API_KEY`, `ILMU_BASE_URL`, `ILMU_MODEL`, `ILMU_VISION_MODEL`
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
- `BREVO_API_KEY`, `EMAIL_FROM`, `EMAIL_FROM_NAME`
- `NEXT_PUBLIC_SITE_URL`

Create the database by running `supabase/schema.sql` and `supabase/seed.sql` in the Supabase SQL editor. Run the tests with `npm test`.

## Known limitations

- **No password reset, by design.** Passwords are hashed (scrypt) and unrecoverable; if you lose yours you must create a new account.
- Screenshot reading can occasionally miss a class, so results are always listed for your review before anything is saved.
- Email sending depends on a third-party provider (Brevo) and a verified sender.
- Plans cover 4 weeks from a curated resource list (20 free resources across the four tracks).
- Auth is signed HttpOnly session cookies with a server-side `session_version` (logout invalidates copied cookies); the edge middleware only does a fast cookie-shape check, with full verification in every API route.

---

Built with ILMUcode for **ILMUcode: Jom Bina**.
