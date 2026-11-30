from __future__ import annotations

import json
import os
import re
import sys
from datetime import datetime, timezone
from io import BytesIO
from typing import Any

import firebase_admin
import requests
from firebase_admin import credentials, firestore
from openpyxl import load_workbook

DROPBOX_FILES = {
    "financial": "/Daily Tracker/Kumon_Kallyanpur_Financial_Management.xlsx",
    "students": "/Daily Tracker/Kallyanpur_Student_History_Tracker.xlsx",
    "attendance": "/Daily Tracker/BRAC_Kumon_Kallyanpur_Attendance_Leave_Salary_System.xlsx",
    "fees": "/Daily Tracker/BRAC_Kumon_Kallyanpur_Monthly_Fee_Tracking.xlsx",
}
TIMEOUT = (20, 90)


def required_env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing required GitHub Actions secret/variable: {name}")
    return value


def get_dropbox_access_token() -> str:
    response = requests.post(
        "https://api.dropbox.com/oauth2/token",
        auth=(required_env("DROPBOX_APP_KEY"), required_env("DROPBOX_APP_SECRET")),
        data={
            "grant_type": "refresh_token",
            "refresh_token": required_env("DROPBOX_REFRESH_TOKEN"),
        },
        timeout=TIMEOUT,
    )
    response.raise_for_status()
    token = response.json().get("access_token")
    if not token:
        raise RuntimeError("Dropbox did not return an access token.")
    return token


def download_workbook(token: str, path: str):
    response = requests.post(
        "https://content.dropboxapi.com/2/files/download",
        headers={
            "Authorization": f"Bearer {token}",
            "Dropbox-API-Arg": json.dumps({"path": path}),
        },
        timeout=TIMEOUT,
    )
    response.raise_for_status()
    content = response.content
    if not content.startswith(b"PK"):
        raise RuntimeError(f"Dropbox returned an unexpected file for {path}.")
    # Keep the workbook in memory. Never save or modify the source workbook.
    return load_workbook(BytesIO(content), data_only=True, read_only=True)


def norm(value: Any) -> str:
    if value is None:
        return ""
    text = str(value).strip().lower()
    text = text.replace("’", "'").replace("–", "-").replace("—", "-").replace("−", "-")
    text = re.sub(r"[\s:_/()]+", " ", text)
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9% ]", "", text)).strip()


def as_number(value: Any) -> float | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    text = str(value).strip().replace(",", "").replace("৳", "").replace("BDT", "").strip()
    if text in {"-", "—", "–"}:
        return 0.0
    if text in {"", "n/a", "na"}:
        return None
    negative = text.startswith("(") and text.endswith(")")
    text = text.strip("() ")
    try:
        number = float(text)
        return -number if negative else number
    except ValueError:
        return None


def find_sheet(workbook, *names: str):
    by_norm = {norm(sheet.title): sheet for sheet in workbook.worksheets}
    for name in names:
        found = by_norm.get(norm(name))
        if found is not None:
            return found
    raise RuntimeError(f"Required worksheet not found. Expected one of: {', '.join(names)}")


def find_label_cell(sheet, labels: tuple[str, ...]):
    wanted = {norm(label) for label in labels}
    for row in sheet.iter_rows():
        for cell in row:
            value = norm(cell.value)
            if value in wanted:
                return cell
    return None


def label_value(sheet, *labels: str) -> float:
    # Prefer the exact, specific label and inspect every occurrence. Some Dashboard
    # sheets repeat headings in the month-wise table to the right of the summary.
    saw_dash = False
    for label in labels:
        wanted = norm(label)
        matches = []
        for row in sheet.iter_rows():
            for cell in row:
                if norm(cell.value) == wanted:
                    matches.append(cell)
        matches.sort(key=lambda cell: (cell.column, cell.row))
        for cell in matches:
            # Most summary blocks put the result to the right; Fee Tracker puts it below.
            candidates = [
                sheet.cell(cell.row, cell.column + 1).value,
                sheet.cell(cell.row + 1, cell.column).value,
                sheet.cell(cell.row + 1, cell.column + 1).value,
            ]
            for candidate in candidates:
                if candidate is None:
                    continue
                if str(candidate).strip() in {"-", "—", "–"}:
                    saw_dash = True
                    continue
                number = as_number(candidate)
                if number is not None:
                    return number
    if saw_dash:
        return 0.0
    raise RuntimeError(f"Could not find a cached numeric metric in '{sheet.title}': {labels}")


def selected_period(sheet) -> dict[str, int | str]:
    month_cell = find_label_cell(sheet, ("Select Month", "Selected Month"))
    year_cell = find_label_cell(sheet, ("Select Year", "Selected Year"))
    month = None
    year = None
    if month_cell:
        month = sheet.cell(month_cell.row, month_cell.column + 1).value
        if month is None or not str(month).strip():
            month = sheet.cell(month_cell.row + 1, month_cell.column).value
    if year_cell:
        year = sheet.cell(year_cell.row, year_cell.column + 1).value
        if year is None or not str(year).strip():
            year = sheet.cell(year_cell.row + 1, year_cell.column).value
    month_text = str(month).strip() if month is not None else ""
    year_number = as_number(year)
    if not month_text or year_number is None:
        raise RuntimeError(f"Could not read selected month/year from '{sheet.title}'.")
    return {"month": month_text, "year": int(year_number)}


def count_active_students(workbook) -> int:
    sheet = find_sheet(workbook, "Student Database", "Student Profile", "Student Summary")
    header_row = None
    id_col = None
    status_col = None
    for row_index, row in enumerate(sheet.iter_rows(min_row=1, max_row=min(sheet.max_row, 80)), start=1):
        headers = {norm(cell.value): cell.column for cell in row if cell.value is not None}
        id_col = next((headers[key] for key in ("student id", "id", "student code") if key in headers), None)
        status_col = next((headers[key] for key in ("status", "student status") if key in headers), None)
        if id_col is not None:
            header_row = row_index
            break
    if header_row is None or id_col is None:
        raise RuntimeError(f"Could not identify Student ID column in '{sheet.title}'.")
    total = 0
    for row in sheet.iter_rows(min_row=header_row + 1):
        student_id = row[id_col - 1].value
        if student_id is None or str(student_id).strip() == "":
            continue
        if status_col is None:
            total += 1
        else:
            status = norm(row[status_col - 1].value)
            if status in {"active", ""}:
                total += 1
    return total


def extract_dashboard_metrics(workbooks: dict[str, Any]) -> dict[str, Any]:
    financial = find_sheet(workbooks["financial"], "Dashboard")
    fee_tracker = find_sheet(workbooks["fees"], "Fee Tracker")
    student_count = count_active_students(workbooks["students"])

    financial_period = selected_period(financial)
    fee_period = selected_period(fee_tracker)

    monthly_collection = label_value(
        fee_tracker,
        "Collected (this month's fee)",
        "Collected (this month’s fee)",
        "Collected this month's fee",
    )
    due_amount = label_value(fee_tracker, "Balance Due", "Balance Due (BDT)")

    monthly_expenses = label_value(financial, "Total Expenses")
    royalty = label_value(financial, "Kumon Royalty")
    center_share = label_value(financial, "Revenue (Income - Royalty)", "Revenue")
    net_balance = label_value(financial, "NET PROFIT / (LOSS)", "Net Profit / (Loss)")

    # Publish aggregate numbers only. No student names, IDs, payment rows, or staff data.
    return {
        "totalStudents": student_count,
        "monthlyCollection": round(monthly_collection, 2),
        "dueAmount": round(due_amount, 2),
        "monthlyExpenses": round(monthly_expenses, 2),
        "royalty42": round(royalty, 2),
        "centerShare58": round(center_share, 2),
        "netBalance": round(net_balance, 2),
        "feePeriod": fee_period,
        "financialPeriod": financial_period,
        "currency": "BDT",
        "readOnly": True,
    }


def publish_to_firestore(payload: dict[str, Any]) -> None:
    raw_service_account = required_env("FIREBASE_SERVICE_ACCOUNT_JSON")
    service_account_info = json.loads(raw_service_account)
    project_id = required_env("FIREBASE_PROJECT_ID")
    credential = credentials.Certificate(service_account_info)
    if not firebase_admin._apps:
        firebase_admin.initialize_app(credential, {"projectId": project_id})
    client = firestore.client()
    document = {
        **payload,
        "updatedAt": firestore.SERVER_TIMESTAMP,
        "syncStatus": "success",
    }
    client.collection("dashboard").document("current").set(document)


def main() -> int:
    token = get_dropbox_access_token()
    workbooks = {}
    try:
        for key, path in DROPBOX_FILES.items():
            workbooks[key] = download_workbook(token, path)
            print(f"Read-only workbook check passed: {key} ({len(workbooks[key].sheetnames)} sheets)")
        # Required-sheet checks make missing/renamed workbooks fail closed.
        find_sheet(workbooks["financial"], "Dashboard")
        find_sheet(workbooks["financial"], "Income")
        find_sheet(workbooks["financial"], "Expenses")
        find_sheet(workbooks["students"], "Student Database", "Student Profile", "Student Summary")
        find_sheet(workbooks["fees"], "Fee Tracker")
        find_sheet(workbooks["fees"], "Fee Payments")
        find_sheet(workbooks["attendance"], "Employee Master")
        find_sheet(workbooks["attendance"], "Daily Attendance")
        find_sheet(workbooks["attendance"], "Leave Tracker")

        payload = extract_dashboard_metrics(workbooks)
        payload["syncedAt"] = datetime.now(timezone.utc).isoformat()
        publish_to_firestore(payload)
        print(
            "Dashboard updated successfully. "
            f"Students={payload['totalStudents']}; "
            f"fee period={payload['feePeriod']['month']} {payload['feePeriod']['year']}; "
            f"financial period={payload['financialPeriod']['month']} {payload['financialPeriod']['year']}."
        )
        return 0
    finally:
        for workbook in workbooks.values():
            try:
                workbook.close()
            except Exception:
                pass


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        # Do not print request headers, credentials, tokens, or workbook contents.
        print(f"SYNC FAILED: {type(exc).__name__}: {exc}", file=sys.stderr)
        raise
