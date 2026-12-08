# Kallyanpur Center — App v2

This is a new, isolated application in the v2 branch. The existing website and its production branch remain untouched.

## Implemented foundation
- Responsive, installable Android PWA shell.
- Supabase email/password authentication.
- Role resolution from server-managed Auth app_metadata.
- Separate Admin and Instructor navigation.
- Instructor navigation excludes employee management, salaries, fees and finance.
- Supabase Postgres schema created for student, attendance, progress, employee, leave, fees, finance, notices and audit data.
- Row Level Security enabled on every v2 table.
- No sample student or financial figures.
- Offline shell caching only; private records are not cached by the service worker.

## Security model
- Admin and Instructor roles are read from server-managed app_metadata, never user-editable user_metadata.
- Instructors can read only assigned student records and their own class/progress data.
- Financial, fee, employee, salary, leave and cash tables are admin-only.
- Browser uses only the Supabase publishable key. Never put a service-role key in the browser or this public repository.
- RLS test queries confirmed an Instructor claim sees zero financial, employee or unassigned-student rows, while an Admin claim can read finance rows.
- Supabase's leaked-password protection setting is still disabled and should be enabled before production use.

## Data source and sync
The four Dropbox workbooks remain the source of truth. The importer must read them in memory, validate all four, then publish a complete normalized snapshot. If any workbook fails validation, retain the last successful snapshot. The original Excel files must not be modified by sync.

The data model is documented in DATA_MODEL.md. The current page is still a sign-in and role-aware shell; the module CRUD screens, workbook importer, scheduled sync, audit workflows and complete role-management flow are not yet finished.

## Deployment
- Preview project: Vercel project kallyanpur-center-v2.
- Public code branch: kallyanpur-center-app-v2.
- Supabase project uses the existing free organization and its existing project; no new database project was created.
