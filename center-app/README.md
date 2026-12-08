# Kallyanpur Center — App v2

An isolated v2 workspace branch. The existing dashboard and its production branch are untouched.

## Implemented foundation
- Responsive, installable PWA shell.
- Firebase email/password sign-in.
- Role lookup from users/{uid}.
- Separate Admin and Instructor navigation.
- Instructor navigation excludes employee management, salaries, fees and finance.
- No fabricated student or financial figures.
- Offline shell caching only; private records are not cached by the service worker.

## Required before launch
Firestore rules must enforce role checks server-side. Hiding menu items is not security. Admin-only collections must reject instructor reads and writes. Instructor access must be limited to assigned student IDs and class records. Never store private workbook files, student data, credentials or tokens in this public repository.

## Remaining development
1. Validate exact header/column layouts and formula outputs in all four Dropbox workbooks.
2. Build a read-only importer that downloads the four files in memory and validates the complete source before publishing.
3. Publish normalized, permission-separated records to the database. Never publish salary or financial collections to instructor-readable paths.
4. Implement admin write workflows and audit logs without changing the original Excel workbooks unless an explicit write-back design is approved.
5. Add strict database rules, account provisioning, tests and deployment checks.
6. Verify Android install, responsive layout, data freshness and role-isolation tests.

This is a working sign-in and role-aware shell, not a completed production app. It requires private Firebase configuration and a secured backend before use.