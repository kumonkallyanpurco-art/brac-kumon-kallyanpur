# One-time Dropbox cloud sync authorization

The sync worker runs on GitHub Actions, not on the office PC. It reads the four master Excel workbooks from Dropbox every 30 minutes. The PC can be off.

## 1. Create or use a Dropbox API app

1. Open the [Dropbox App Console](https://www.dropbox.com/developers/apps).
2. Create an app with **Full Dropbox** access (the files are in `/Daily Tracker/`), or use the existing app if it has equivalent access.
3. In Permissions, enable only:
   - `files.metadata.read`
   - `files.content.read`
4. Enable offline access / refresh-token support for OAuth.
5. Copy the app's **App key** and **App secret**.
6. Generate an OAuth refresh token for the Dropbox account that owns the four Excel files. Do not paste the token into ChatGPT or commit it to GitHub.

The worker reads these exact files from `/Daily Tracker/`:
- `BRAC_Kumon_Kallyanpur_Attendance_Leave_Salary_System.xlsx`
- `BRAC_Kumon_Kallyanpur_Monthly_Fee_Tracking.xlsx`
- `Kallyanpur_Student_History_Tracker.xlsx`
- `Kumon_Kallyanpur_Financial_Management.xlsx`

## 2. Add private GitHub Actions secrets

In the repository, open **Settings → Secrets and variables → Actions → New repository secret** and add:

- `DROPBOX_APP_KEY` — Dropbox App key
- `DROPBOX_APP_SECRET` — Dropbox App secret
- `DROPBOX_REFRESH_TOKEN` — long-lived OAuth refresh token
- `SUPABASE_SERVICE_ROLE_KEY` — server-side Supabase service-role key from Project Settings → API Keys

Do not use the Supabase publishable/anon key for the server secret. Never place any of these values in source code, a public file, or ChatGPT messages.

## 3. Run and verify

Open **Actions → Kallyanpur Center Workbook Sync → Run workflow**. The workflow checks that all four secrets exist, runs importer tests, downloads the four workbooks into memory, validates the workbook structure, and only then imports records into Supabase. It repeats every 30 minutes. The original Excel files are read-only to this worker and are never modified.

If a workbook cannot be found, the worker stops rather than selecting a similarly named file. Keep exactly one copy of each required filename in `/Daily Tracker/`.

## Current limitations

- The ChatGPT Dropbox connection is separate from the GitHub cloud worker; it cannot automatically share its private OAuth credentials with GitHub Actions.
- Excel-to-app sync is read-only. App edits currently save in Supabase and do not write back to the master Excel files.
- Keep the Dropbox app's permissions read-only. Do not enable write scopes for this importer.
