# One-time setup

The code is prepared, but automated live data cannot start until these account-side settings are completed. Do not send secrets in this chat or commit them to GitHub files.

## 1. Dropbox API app (read-only)

1. Open the [Dropbox App Console](https://www.dropbox.com/developers/apps) and create an app with **Scoped access** and **Full Dropbox**.
2. Enable only the `files.content.read` permission. Do not enable write permissions.
3. In OAuth settings, request offline access (`token_access_type=offline`) and complete OAuth once for the Dropbox account containing the workbooks.
4. Under OAuth 2 → Redirect URIs, add exactly `http://localhost:8765/callback`. Under Permissions, enable only `files.content.read`, then submit/save the permission changes.\n\n5. On a Windows PC with Python, download/clone this code repository, open Command Prompt in its folder, and run:\n   ```bat\n   py -m pip install requests\n   py tools\\get_dropbox_refresh_token.py\n   ```\n   Sign in to the Dropbox account that owns the workbooks and approve read-only access. The script prints a refresh token once.\n6. Save the app key, app secret, and refresh token privately. Add them to GitHub Actions Secrets as described below. Never paste them into chat or commit them to files.
7. Confirm the four files are still under `/Daily Tracker/` with these exact names:
   - `Kumon_Kallyanpur_Financial_Management.xlsx`
   - `Kallyanpur_Student_History_Tracker.xlsx`
   - `BRAC_Kumon_Kallyanpur_Attendance_Leave_Salary_System.xlsx`
   - `BRAC_Kumon_Kallyanpur_Monthly_Fee_Tracking.xlsx`

Dropbox offline/background access requires a refresh token. See [Dropbox OAuth documentation](https://docs.dropboxapi.com/dropbox-api/docs/oauth).

## 2. Firebase project (Spark / no-cost plan)

1. Create a Firebase project at [Firebase Console](https://console.firebase.google.com/) and keep it on the **Spark** plan. Do not add a billing account or upgrade to Blaze.
2. Add a Web App and copy its web configuration values into the GitHub repository **Variables** (not Secrets): `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_APP_ID`.
3. Enable **Authentication → Email/Password**.
4. Create the authorized user account(s) in Authentication. Do not add public sign-up to the dashboard.
5. Create a **Cloud Firestore** database in production mode.
6. In Firestore, create document `config/access` with field `allowedEmails` as an array containing only the exact email address(es) of the users you created in Authentication. Use lowercase email addresses.
7. Publish the rules from `firestore.rules` in this repository using Firestore → Rules.
8. In Project settings → Service accounts, generate a private key for the Firebase Admin SDK. Store the full JSON privately; it will be added as a GitHub Actions secret. Do not commit it.

Firestore Spark currently has no-cost quotas (including 50,000 document reads/day and 20,000 writes/day); if a quota is exceeded, that product can be paused for the rest of the month on Spark. Keep the app on Spark and check current Firebase pricing before changing plans.

## 3. GitHub repository settings

This repository is public, so **only code and configuration templates belong here**. Public GitHub Actions standard runners are free, but scheduled runs can be delayed and public-repository schedules may be disabled after 60 days without repository activity.

### Actions secrets

Open repository **Settings → Secrets and variables → Actions → Secrets** and add:

- `DROPBOX_APP_KEY`
- `DROPBOX_APP_SECRET`
- `DROPBOX_REFRESH_TOKEN`
- `FIREBASE_SERVICE_ACCOUNT_JSON` (paste the entire downloaded service-account JSON)

### Actions variables

Under **Settings → Secrets and variables → Actions → Variables**, add:

- `FIREBASE_API_KEY`
- `FIREBASE_AUTH_DOMAIN`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_APP_ID`

### GitHub Pages

Open **Settings → Pages → Build and deployment → Source**, select **GitHub Actions**. The Pages workflow will then publish the PWA from `web/`.

## 4. First test

1. Run **Actions → Dropbox to Firebase Dashboard Sync → Run workflow**.
2. Confirm the run succeeds. It must fail closed and leave the previous dashboard document untouched if any workbook cannot be read.
3. Run **Deploy Read-only Dashboard → Run workflow** or push a code change.
4. Open the Pages URL, sign in with an approved Firebase account, and add the page to the Android Home Screen.

## Update timing and limits

The sync is scheduled every 30 minutes (at minute 7 and 37, Dhaka time). GitHub scheduled events are best-effort, not guaranteed real-time. If the office PC is off, that does not matter: the GitHub-hosted runner reads Dropbox directly. If Dropbox or the internet is unavailable, the last successfully published dashboard remains visible.

## Important data-period note

The two Excel workbooks currently have their own selected month controls. The dashboard reports each period separately. If you want one shared month selector that calculates due balances for any historical month, that requires a separately validated fee-calculation model; this initial release deliberately uses the workbook's own calculated summary instead of guessing or rewriting formulas.
