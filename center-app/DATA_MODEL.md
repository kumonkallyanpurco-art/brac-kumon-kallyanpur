# Workbook-to-app data contract

The four files in Dropbox /Daily Tracker remain the business source. Never put workbook binaries or real records in this repository.

## 1. Student History Tracker
Source sheets:
- Student Database: one row per Student ID. Core fields are Student ID, Student Name, Subject, Admission Date, Class Start Date, School Class, Medium, Class Days, Class Time, Consent From, ZnZn, Student Status, Math/English Starting Level, Math/English Current Level, Remarks, Current Class Days, Current Class Time, Current Status and status-effective date.
- Student History: append-only event log. Event types include Level Change, Achievement Test, Schedule Change, Status Change, Transfer In and Transfer Out. Preserve event date, student ID, subject, previous/new level, test/result, previous/new class days/time, previous/new status, reason/transfer centre and remarks.
- Attendance: one row per student/class date with Present, Absent or Leave. Holiday dates/names are stored alongside the attendance log.
- Class Schedule: derived view; do not treat it as the editable master.
- Student Summary, Student Profile and New Students: report/output sheets, not source tables.

## 2. Monthly Fee Tracking
- Students: Student ID, name, subject, class start date, status, stop-billing date, remarks, current subject and No Fee flag.
- Fee Payments: append-only payment rows. Preserve payment date, student ID or No-ID reference, payment type, fee month/year, amount actually received including VAT, method, reference and remarks. Do not infer a fee month from payment date.
- No ID Students: admission-only records until a Student ID is assigned. Keep separate from regular monthly-fee students.
- Fee Rates: reference table for fee and VAT calculations.
- Fee Tracker, Report, Daily Collection, Yearly Summary, Subject Changes and Advance Summary are calculated/report sheets.

## 3. Financial Management
- Income: one receipt per row, with date, income type, amount, method and reference/remarks. Kumon royalty and center revenue are derived from the configured royalty percentage.
- Expenses: one payment per row, with date, category, payee/details, amount, method, voucher and remarks.
- Salary expense rows are recorded by salary-for month; avoid double-counting salary from the employee workbook.
- Dashboard, Report, Month Expenses and Royalty are calculated/report sheets. Office Cash is a separate cash-control record and must not be counted as income/expense unless the workbook logic explicitly includes it.

## 4. Employee Attendance, Leave & Salary
- Employee Master: employee ID, name, designation, joining date, monthly salary, office hours, status and inactive date.
- Daily Attendance and employee registers: daily in/out times, attendance status, late/early indicators and remarks.
- Leave Tracker: leave date/type, full/half day, approval status and remarks. Only approved leave counts. Official Duty is zero leave days.
- Holiday List: public/special holidays. Weekly holidays are Thursday and Friday.
- Summary and Monthly Report are calculated sheets.
- Inactive employees must not generate future attendance or salary after the Inactive Date; preserve all historical records.

## Permission boundary
Admin may access all four workbook domains. Instructor may access only assigned student profiles, class schedule, student attendance, learning progress and center notices. Instructor-readable documents must never contain salary, employee personal data, fee/payment, income, expense, royalty or cash fields—not even hidden fields in a shared document.

## Sync integrity rules
1. Read all four source files in memory; never overwrite originals during import.
2. Validate required sheets, unique student/employee IDs, dates, enumerated statuses and duplicate keys before publishing.
3. Import only complete snapshots. If any source is missing or invalid, keep the last known-good published snapshot and mark sync failure.
4. Store source modified timestamps, sync timestamp, source file identity and a checksum for each workbook.
5. Keep history/event/payment/attendance records append-only; corrections are explicit, audited events.
6. Keep admin and instructor collections physically separated and protected by server-side database rules.
7. Admin changes must be written through a trusted server workflow with audit records. Never permit direct browser writes to master financial or employee collections.
8. Do not claim live sync: scheduled cloud sync is periodic and may be delayed. Show the last successful sync time.
