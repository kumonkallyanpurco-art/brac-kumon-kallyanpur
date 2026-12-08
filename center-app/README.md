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
The importer and scheduled GitHub Actions workflow are in place. The workflow reads all four Dropbox workbooks in memory, validates required sheets and records before publishing, and never writes to the source Excel files.

The workflow currently skips safely because these four GitHub Actions secrets are not configured:
- `DROPBOX_APP_KEY`
- `DROPBOX_APP_SECRET`
- `DROPBOX_REFRESH_TOKEN`
- `SUPABASE_SERVICE_ROLE_KEY`

The Dropbox app needs the `files.content.read` scope. No credential values belong in GitHub source code or ChatGPT messages.

**Important:** Excel-to-dashboard import is prepared but not yet running. Dashboard edits currently save to Supabase; automatic dashboard-to-Excel writeback is not yet implemented. That requires Dropbox `files.content.write` authorization and a separate writeback queue.

## Deployment
- Vercel project: `kallyanpur-center-v2`
- App URL: https://kallyanpur-center-v2.vercel.app
- Vercel access protection is enabled.
- Supabase uses the existing project; no new paid database project was created.
