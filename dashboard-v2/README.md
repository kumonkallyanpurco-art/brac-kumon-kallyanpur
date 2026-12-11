# Kallyanpur Center — Read-only Dashboard V2

This is an isolated V2 workspace on the `readonly-dashboard-v2` branch. It does not replace the existing production website.

## Workbook sections
- Attendance, Leave & Salary: `Daily Attendance`, `Monthly Report`
- Student History Tracker: `Student Profile`, `Class Schedule`, `New Students`
- Monthly Fee Tracking: `Fee Tracker`, `Report`, `Daily Collection`
- Financial Management: `Dashboard`, `Report` (Admin only)

## Security
- No workbook data, passwords, refresh tokens, or private finance data are committed to GitHub.
- Admin and Instructor sign-in is checked server-side.
- Financial workbook routes reject Instructor access server-side.
- Dropbox refresh/access tokens are encrypted with the server-only session key before being stored in a Supabase table protected by RLS and a server-only request header.
- Dropbox authorization uses OAuth 2.0 PKCE; the app key is public, and no Dropbox App Secret is needed.
- The browser receives only read-only sheet data; no edit endpoints are provided.

## Deployment
- Vercel project: `kallyanpur-center-dashboard`
- Root directory: `dashboard-v2`
- Git branch: `readonly-dashboard-v2`
- Static PWA shell and Vercel API routes are configured.

## Remaining first-time setup
The Dropbox App Key must be added to Vercel as `DROPBOX_APP_KEY`. Then Admin signs in, selects **Connect Dropbox**, authorizes the app in Dropbox, and pastes the one-time authorization code. The refresh token is then stored centrally so the office PC does not need to remain online and instructors do not need their own Dropbox connection.
