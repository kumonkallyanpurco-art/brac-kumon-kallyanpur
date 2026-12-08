# One-time cloud sync authorization

The cloud worker runs on GitHub Actions, not on the office PC. It reads the four Excel files directly from Google Drive every 30 minutes. No folder is required; the worker searches for the exact workbook filenames.

## 1. Create a read-only Google service account

1. Open Google Cloud Console and create/select a project.
2. Enable **Google Drive API** for that project.
3. Open **IAM & Admin → Service Accounts** and create a service account, for example `kallyanpur-excel-reader`.
4. Open the service account → **Keys → Add Key → Create new key → JSON**.
5. Download the JSON key. Do not upload it to the public repository or paste it into ChatGPT.
6. Open the JSON file locally and copy its full contents into a GitHub repository secret named `GOOGLE_SERVICE_ACCOUNT_JSON`.
7. Copy the `client_email` value from that JSON file. In Google Drive, share each of these four Excel files with that email as **Viewer**:
   - `BRAC_Kumon_Kallyanpur_Attendance_Leave_Salary_System.xlsx`
   - `BRAC_Kumon_Kallyanpur_Monthly_Fee_Tracking.xlsx`
   - `Kallyanpur_Student_History_Tracker.xlsx`
   - `Kumon_Kallyanpur_Financial_Management.xlsx`

The service account has read-only Drive scope. It cannot change or delete the original Excel files.

## 2. Add the Supabase server key

1. Open the existing Supabase project.
2. Go to **Project Settings → API Keys**.
3. Copy the server-side `service_role` key (not the publishable/anon key).
4. Add it to GitHub Actions Secrets as `SUPABASE_SERVICE_ROLE_KEY`.

## 3. Run the first sync

In GitHub, open **Actions → Kallyanpur Center Workbook Sync → Run workflow**. After a successful first run, the workflow repeats every 30 minutes. The PC can be off.

Never send either secret through ChatGPT messages. If either key is exposed, rotate it immediately.

## Current limitation

This worker is read-only: Google Drive → Supabase → dashboard. Dashboard edits currently save in Supabase only. Writing app edits back into the Excel master files needs a separately authorized writeback workflow and has not been enabled.
