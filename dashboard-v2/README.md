# Kumon Cloud Sync Dashboard

The dashboard is a single-purpose control panel for the Kumon Cloud Excel Sync workflow. The previous Student Records, Fee Management, Attendance, and Financial Management screens are not shown in this UI.

## Dashboard functions
- PC Agent online/offline status and last heartbeat
- Request queue and request status
- Create supported change requests
- Show the PC-generated Excel preview before approval
- Require an explicit Admin approval before the PC agent writes to a Master workbook
- Show a request lifecycle Activity Log from the timestamps returned by the protected status API

## Supported request operations
- Student attendance
- Employee attendance
- Add finance income
- Add finance expense

Other workbook operations are not enabled yet. Do not represent unsupported operations as available.

## Safety
- The PC agent reads the local Master Excel files and generates a preview first.
- The dashboard does not write to Excel directly.
- Approval is explicit and server-validated; the PC agent revalidates before writing.
- Backups and local audit logging are handled by the PC agent.
- The Admin Sync Token is entered in the browser session and stored only in sessionStorage.
- The public Supabase publishable key is not a secret; Admin and PC API tokens remain private.
- No Master Excel files or workbook contents are committed to GitHub.

## Deployment
- Vercel project: `kallyanpur-center-dashboard`
- Root directory: `dashboard-v2`
- Production branch remains `readonly-dashboard-v2` until the preview is validated and the change is merged.
- The current UI change is developed on `kumon-sync-only-dashboard`.
