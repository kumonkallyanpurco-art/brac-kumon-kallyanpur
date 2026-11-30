# BRAC Kumon Kallyanpur — Read-only Financial Dashboard

A separate Android-installable PWA that displays aggregate financial and student metrics from four Dropbox Excel workbooks. It never edits, uploads, or writes back to the source workbooks.

## Architecture

- Dropbox is the only source of truth for the four Excel workbooks.
- GitHub Actions runs a Python read-only sync every 30 minutes (and can be run manually).
- Python downloads the four workbooks in memory, reads cached Excel values with `openpyxl`, and publishes aggregate metrics only.
- Firebase Authentication protects the dashboard; Cloud Firestore stores one aggregate document. Client writes are denied by Firestore rules.
- GitHub Pages serves the static PWA. The public repository contains code only; no workbook or financial data is committed.

## Dashboard mapping

- **Total Students:** active students in `Student History Tracker`.
- **Monthly Collection / Due Amount:** the selected month summary in `Monthly Fee Tracking` (`Fee Tracker` sheet).
- **Monthly Expenses / 42% Royalty / 58% Center Share / Net Balance:** the selected month summary in `Financial Management` (`Dashboard` sheet). Center Share is the workbook's 58% revenue; Net Balance is after expenses.
- The attendance/leave/salary workbook is checked as a required source workbook. Salary is not added again from it, because Financial Management already includes the expense total; this avoids double-counting.

The month displayed by the Fee Tracker and Financial Management workbooks is included separately in the published data. If their selected months differ, the UI shows both periods instead of pretending they match.

## One-time setup required

See [SETUP.md](SETUP.md). The app cannot connect to Dropbox or Firebase until the account owner creates the Dropbox API app, Firebase project, and adds the required GitHub Actions secrets/variables.

## Safety

- Source files are downloaded to memory only and opened with `data_only=True, read_only=True`.
- No Excel save/write calls exist in the sync script.
- No student names, IDs, payment rows, or employee details are sent to Firestore.
- Firestore client rules allow only email addresses listed in the private allowlist to read the aggregate dashboard document. All client writes are denied.
- Never put Dropbox tokens, Firebase service-account JSON, or actual Excel files in this repository.

## Local validation

```bash
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
```
