# Kallyanpur Center — Kumon AI Assistant

This branch contains the Bengali conversational Kumon Assistant for BRAC Kumon Kallyanpur Center.

## Access and roles
- Temporary access mode is password-free: visitors continue directly into the dashboard with **Instructor (read-only)** permissions. Admin role/password login is intentionally paused until the owner adds passwords later.
- Admin and Instructor can view all dashboard KPI sections and all four Excel workbooks, including Finance, Fee, Payroll, Leave and Royalty.
- The **AI Assistant is Admin-only** in both the interface and API. Instructor cannot open or call the Assistant.
- Instructor is completely read-only: no Edit, change-request, Approval or AI Assistant access.
- Temporary signed read-only sessions use `SESSION_SECRET`, expire after 12 hours, and are stored in browser local storage. Token versioning invalidates sessions created before the temporary-access switch. Restore password-protected Admin/Instructor login before enabling privileged access.

- Dropbox connection management (OAuth connect, code exchange and connection status) remains Admin-only and is unavailable in temporary read-only mode. An already connected Dropbox source can still be read.

## Android app
- The Assistant is an installable Progressive Web App (PWA), not a separate native APK.
- Android Chrome can install it from the browser's **Install app** prompt/menu; it opens in standalone app mode from the phone Home Screen.
- The PWA caches only the static app shell. API responses and Excel data are never cached by the service worker.
- The permanent web address remains `https://kallyanpur-center-dashboard.vercel.app`; do not change or reassign this alias without the user's explicit approval.

## Excel source and privacy
- The four Dropbox-backed Excel workbooks remain the source of truth.
- Excel records, student/employee identifiers, payments, payroll and financial transactions stay server-side. Gemini receives workbook sheet names, column labels and the user's question, not Excel record rows.
- For record-level questions, the server searches the four workbooks' worksheets privately and returns matching rows to the signed-in user. Matching Excel rows are never sent to Gemini; Gemini is used only for workbook-structure/procedure questions.
- Dropbox access tokens are encrypted server-side before storage in Supabase.
- The browser receives only the data needed to answer the authenticated user's request.

## Safe Excel changes
- Every supported write follows: request → PC-generated Preview → explicit Admin Approval → Backup → Write → Verification → Activity/Audit Log.
- No Admin approval means no Excel write.
- Current PC-worker supported operations: Student Attendance, Employee Attendance, Finance Income and Finance Expense.
- Student Profile/admission, Level, Schedule, Fee/Payment/Subject Change, Leave, Salary and other unsupported operations must not be represented as completed writes.
- PC worker reads the four master files from `E:\\Daily  Tracker` and maintains the Dropbox mirror at `%USERPROFILE%\\Dropbox\\Daily Tracker`.
- PC device heartbeat and sync request lifecycle are tracked in Supabase. The worker must be online to preview and apply approved Excel changes; read-only cloud workbook questions can work while the PC is offline if Dropbox has synced the latest file.

## Deployment and release safety
- Vercel project: `kallyanpur-center-dashboard`
- Vercel root directory: `dashboard-v2`
- Git branch: `kumon-conversational-agent`
- Keep this pull request in draft until temporary read-only access, Android install flow, Dropbox read path, and PC Preview/Approval cycle have been tested. Restore password-protected Admin/Instructor login before production use of privileged features.
- Do not merge or deploy to the permanent production alias without explicit user approval.

## Automated checks
- Run `npm run check` from this directory to syntax-check the browser app and service worker.
- Run `npm test` to execute Admin/Instructor authentication, Dropbox OAuth, private workbook-search, unsupported-edit and PWA tests.
- GitHub Actions runs both checks for updates to the conversational-assistant branch.

## KPI dashboard
- The overview has **Monthly** and **All-time** modes. Monthly formula-based figures follow the selected periods in the source Excel sheets; all-time totals are aggregated from the relevant transaction ledgers.
- Student KPIs include current student count, all-time admissions, current-month admissions, active/deactivated status and transfer events. Total Subject Count is read from **Fee Tracker**, never recalculated from Student Database.
- Class KPIs show unique class day/time slots and student count from **Class Schedule**.
- Payment KPIs show Paid/Due students, collection rate and the selected-month unpaid/partial student list from **Fee Tracker**.
- Daily Collection is based on actual **Payment Date** in **Fee Payments** plus provisional receipts in **No ID Students**. No-ID receipts are included until they are transferred into Fee Payments and cleared from the provisional sheet, preventing double counting. It includes part-payments, counts each student once, provides a date filter and Cash/Bank/Online breakdown (unrecorded methods appear as Other), and does not show an unpaid list.
- Employee KPIs show Present, Absent, Incomplete and Late, with daily In/Out times. Monthly Report shows employee-wise Present/Absent/Late/Incomplete/Leave days and salary totals; Salary Paid/Due is read from the Financial Management salary ledger using Salary For Month and Paid On. Individual register Late/Incomplete figures are used only when their Register Month/Year matches the Summary period; otherwise the dashboard warns and does not mix periods.
- Financial KPIs read Income, Royalty, Expenses and Net Balance from the Financial Management workbook. Fee Collection incl. VAT, excl. VAT and VAT are shown separately from the Financial Income ledger to avoid double-counting manually entered receipts.
- VAT is taken from the workbook's existing Fee Tracker / Fee Payments formula columns; the dashboard does not invent or apply a new VAT rate. **Office Cash is excluded** from dashboard KPIs.
- Both Admin and Instructor can view all dashboard sections. Instructor remains view-only.
