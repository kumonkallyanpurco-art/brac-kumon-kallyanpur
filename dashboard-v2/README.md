# Kallyanpur Center — Read-only Dashboard V2

This is an isolated V2 workspace on the `readonly-dashboard-v2` branch. It does not replace the current production app.

## Selected workbook sections

- Attendance, Leave & Salary: Daily Attendance, Monthly Report
- Student History Tracker: Student Profile, Class Schedule, New Students
- Monthly Fee Tracking: Fee Tracker, Report, Daily Collection
- Financial Management: Dashboard, Report (Admin only)

## Security and data rules

- Never commit workbook contents, credentials, access tokens, or private financial data to this public repository.
- Financial Management must be protected by server-side Admin authentication. Hiding a button in the browser is not sufficient.
- Instructor responses must not contain Admin-only finance data.
- The UI must be read-only.
- Cloud data should refresh from the cloud-synced Excel source; it must not depend on the office PC being online.

## Current status

The responsive section-navigation shell is in place. The secure role-aware API, workbook sheet mapping, live data rendering, and deployment are not yet complete. No sample figures are presented as real data.
