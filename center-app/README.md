# Kallyanpur Center — App v2

This is a new, isolated application in the `kallyanpur-center-app-v2` branch. The old website and its production branch were not changed. The four original Excel workbooks were not modified.

## Built
- Mobile-first, installable Android PWA.
- Supabase email/password login.
- Server-managed Admin and Instructor roles.
- Admin workspaces: Overview, Students, Student History, Admission Register, Student Attendance, Class & Progress, Instructor Assignments, Employees, Employee Attendance, Leave Management, Fee Tracker, Financial Management, Reports, Center Notices and Settings.
- Instructor workspaces: Overview, My Students, Student Attendance, Class & Progress, Class Schedule and Center Notices.
- Student profile with side-by-side profile/history view.
- Student monthly attendance calendar shows scheduled class dates only.
- Employee attendance status is Present/Absent; Late Status is separate; an in-time records Present.
- Employee Inactive Date is retained; importer excludes future attendance after the inactive date.
- Admin account manager can create, update, deactivate and delete team accounts.
- Fee Tracker includes payments, fee students, subject changes and fee rates.
- Financial Management includes income, expenses and office cash in/out.
- No sample financial or student totals are fabricated.

## Security
- Every v2 table has Row Level Security enabled.
- Instructors can see only assigned student records, attendance, progress and their assigned schedule.
- Employee, salary, leave, fee, finance and office-cash tables are admin-only.
- Browser contains only the Supabase publishable key. The service-role key is never stored in this repository or frontend.
- RLS tests confirmed Instructor claims cannot read financial, employee or unassigned student rows; Admin claims can read administrative data.
- Admin account management runs through a server-side Edge Function and checks the caller's Admin role.
- Supabase leaked-password protection is still disabled; enable it before production rollout.

## Workbook sync

Dropbox is the master source. The cloud worker reads the four exact Excel files from `/Daily Tracker/` every 30 minutes using Dropbox's read-only content and metadata scopes. It runs on GitHub Actions, so the office PC can be off. The importer reads files in memory, validates all required sheets and records before database writes, and never modifies the original workbooks.

Required GitHub Actions secrets:
- `DROPBOX_APP_KEY`
- `DROPBOX_APP_SECRET`
- `DROPBOX_REFRESH_TOKEN`
- `SUPABASE_SERVICE_ROLE_KEY`

The Dropbox app must have `files.metadata.read` and `files.content.read` only, with offline access enabled. The refresh token stays in GitHub Secrets and is never committed or sent in chat. See [the one-time setup guide](sync/SETUP.md).

**Current status:** importer code and scheduled workflow are prepared for Dropbox. The first live import is pending private Dropbox API credentials and the Supabase server key in GitHub Actions. The ChatGPT Dropbox connection can read files in this conversation, but it does not expose its private OAuth token to GitHub Actions. Dashboard edits currently save in Supabase only; automatic writeback to Excel is not enabled.

## Deployment
- Vercel project: `kallyanpur-center-v2`
- App URL: https://kallyanpur-center-v2.vercel.app
- Vercel access protection is enabled.
- Supabase uses the existing project; no new paid database project was created.
