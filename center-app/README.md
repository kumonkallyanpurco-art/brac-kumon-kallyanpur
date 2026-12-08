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

Google Drive is the intended master source. The importer searches the connected Drive by the four exact workbook filenames; it does not require a folder and does not depend on the office PC being on. Each file must be shared as Viewer with the Google service-account email. If more than one exact-name copy exists, the importer stops rather than guessing.

The importer and scheduled GitHub Actions workflow are prepared. The workflow reads all four Excel files in memory, validates required sheets and records, then imports normalized records into Supabase. It never modifies the source workbooks.

The workflow currently skips safely because these two GitHub Actions secrets are not configured:
- `GOOGLE_SERVICE_ACCOUNT_JSON`
- `SUPABASE_SERVICE_ROLE_KEY`

The Google service account needs only the Drive API read-only scope. The ChatGPT Google Drive connector is currently unavailable in this account, so a service account is used for the cloud worker. Create a Google Cloud project, enable the Google Drive API, create a service account and JSON key, then share the four Excel files with that service-account email as Viewer. Store the JSON key as a GitHub secret; never commit or paste it into chat.

**Important:** Excel-to-dashboard import is prepared but not yet running. Dashboard edits currently save to Supabase; automatic dashboard-to-Excel writeback is not yet implemented. That requires granting the service account Drive Editor access and adding a separate writeback queue.

## Deployment
- Vercel project: `kallyanpur-center-v2`
- App URL: https://kallyanpur-center-v2.vercel.app
- Vercel access protection is enabled.
- Supabase uses the existing project; no new paid database project was created.
