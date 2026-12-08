from __future__ import annotations

import json
import hashlib
import os
import re
import sys
from datetime import date, datetime, time
from difflib import SequenceMatcher
from io import BytesIO
from typing import Any

import requests
from openpyxl import load_workbook
from openpyxl.utils.datetime import from_excel

TIMEOUT = (20, 120)
DROPBOX_FOLDER = os.environ.get("DROPBOX_FOLDER", "/Daily Tracker").strip() or "/Daily Tracker"
DROPBOX_FILES = {
    "financial": "Kumon_Kallyanpur_Financial_Management.xlsx",
    "students": "Kallyanpur_Student_History_Tracker.xlsx",
    "attendance": "BRAC_Kumon_Kallyanpur_Attendance_Leave_Salary_System.xlsx",
    "fees": "BRAC_Kumon_Kallyanpur_Monthly_Fee_Tracking.xlsx",
}
VALID_STUDENT_STATUS = {"active", "on hold", "disconnected", "discontinued"}
MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"]


def required_env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing required secret or variable: {name}")
    return value


def norm(value: Any) -> str:
    if value is None:
        return ""
    text = str(value).strip().lower()
    text = text.replace("’", "'").replace("–", "-").replace("—", "-").replace("−", "-")
    text = re.sub(r"[\s:_/()?!.,]+", " ", text)
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9% ৳]+", "", text)).strip()


def text(value: Any) -> str | None:
    if value is None:
        return None
    result = str(value).strip()
    return result if result else None


def number(value: Any) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    raw = str(value).strip().replace(",", "").replace("৳", "").replace("BDT", "").strip()
    if raw in {"", "-", "—", "–", "N/A", "n/a"}:
        return None
    negative = raw.startswith("(") and raw.endswith(")")
    try:
        result = float(raw.strip("() "))
        return -result if negative else result
    except ValueError:
        return None


def iso_date(value: Any) -> str | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, (int, float)):
        try:
            converted = from_excel(value)
            if isinstance(converted, datetime):
                return converted.date().isoformat()
            if isinstance(converted, date):
                return converted.isoformat()
        except Exception:
            return None
    raw = str(value).strip()
    for fmt in ("%d-%b-%Y", "%d-%b-%y", "%d/%m/%Y", "%d/%m/%y", "%m/%d/%y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(raw, fmt).date().isoformat()
        except ValueError:
            pass
    try:
        return datetime.fromisoformat(raw).date().isoformat()
    except ValueError:
        return None


def iso_time(value: Any) -> str | None:
    if value is None or value == "":
        return None
    if isinstance(value, datetime):
        return value.time().replace(microsecond=0).isoformat()
    if isinstance(value, time):
        return value.replace(microsecond=0).isoformat()
    raw = str(value).strip()
    for fmt in ("%I:%M %p", "%I:%M:%S %p", "%H:%M", "%H:%M:%S"):
        try:
            return datetime.strptime(raw, fmt).time().isoformat()
        except ValueError:
            pass
    return raw if re.match(r"^\d{1,2}:\d{2}", raw) else None


def boolean(value: Any) -> bool | None:
    if value is None or value == "":
        return None
    if isinstance(value, bool):
        return value
    raw = norm(value)
    if raw in {"yes", "y", "true", "1", "checked"}:
        return True
    if raw in {"no", "n", "false", "0", "unchecked"}:
        return False
    return None


def find_sheet(workbook, *names: str):
    by_norm = {norm(sheet.title): sheet for sheet in workbook.worksheets}
    for name in names:
        if norm(name) in by_norm:
            return by_norm[norm(name)]
    raise RuntimeError("Required worksheet missing: " + " / ".join(names))


def header_row(sheet, required: tuple[str, ...], max_rows: int = 120) -> tuple[int, dict[str, int]]:
    wanted = {norm(x) for x in required}
    for row_index, row in enumerate(sheet.iter_rows(min_row=1, max_row=min(sheet.max_row, max_rows)), start=1):
        headers = {norm(cell.value): cell.column - 1 for cell in row if cell.value is not None}
        if wanted.issubset(headers.keys()):
            return row_index, headers
    raise RuntimeError(f"Could not identify header row in sheet '{sheet.title}': {required}")


def table_rows(sheet, required: tuple[str, ...]):
    row_index, headers = header_row(sheet, required)
    for cells in sheet.iter_rows(min_row=row_index + 1):
        values = {key: cells[col].value if col < len(cells) else None for key, col in headers.items()}
        if not any(value not in (None, "") for value in values.values()):
            continue
        yield cells[0].row, values


def pick(row: dict[str, Any], *aliases: str) -> Any:
    for alias in aliases:
        key = norm(alias)
        if key in row and row[key] not in (None, ""):
            return row[key]
    return None


def student_status(value: Any) -> str:
    raw = norm(value)
    if raw in {"active", ""}:
        return "Active"
    if raw in {"on hold", "hold"}:
        return "On Hold"
    if raw in {"disconnected", "discontinued", "left", "transfer out"}:
        return "Disconnected"
    return "Disconnected"


def subject(value: Any) -> str | None:
    raw = norm(value)
    if raw in {"math", "mathematics"}:
        return "Math"
    if raw in {"english", "eng"}:
        return "English"
    if raw in {"both", "math english", "math and english"}:
        return "Both"
    return None


def get_dropbox_access_token() -> str:
    response = requests.post(
        "https://api.dropbox.com/oauth2/token",
        data={
            "grant_type": "refresh_token",
            "refresh_token": required_env("DROPBOX_REFRESH_TOKEN"),
        },
        auth=(required_env("DROPBOX_APP_KEY"), required_env("DROPBOX_APP_SECRET")),
        timeout=TIMEOUT,
    )
    if not response.ok:
        raise RuntimeError(f"Dropbox token refresh failed ({response.status_code}): {response.text[:300]}")
    token = response.json().get("access_token")
    if not token:
        raise RuntimeError("Dropbox did not return an access token.")
    return token


def dropbox_api(token: str, endpoint: str, payload: dict[str, Any]) -> dict[str, Any]:
    response = requests.post(
        "https://api.dropboxapi.com/2/" + endpoint,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        json=payload,
        timeout=TIMEOUT,
    )
    if not response.ok:
        raise RuntimeError(f"Dropbox API {endpoint} failed ({response.status_code}): {response.text[:400]}")
    return response.json()


def find_dropbox_file(token: str, filename: str) -> dict[str, Any]:
    folder = DROPBOX_FOLDER.rstrip("/") or ""
    result = dropbox_api(token, "files/list_folder", {
        "path": folder,
        "recursive": False,
        "include_deleted": False,
        "limit": 2000,
    })
    matches = [item for item in result.get("entries", [])
               if item.get(".tag") == "file" and item.get("name") == filename]
    while result.get("has_more"):
        result = dropbox_api(token, "files/list_folder/continue", {"cursor": result["cursor"]})
        matches.extend(item for item in result.get("entries", [])
                       if item.get(".tag") == "file" and item.get("name") == filename)
    if not matches:
        raise RuntimeError(f"Dropbox workbook not found in {DROPBOX_FOLDER}: {filename}")
    if len(matches) != 1:
        raise RuntimeError(f"More than one exact-name workbook exists in {DROPBOX_FOLDER}: {filename}")
    return matches[0]


def download_workbook(token: str, dropbox_file: dict[str, Any]):
    response = requests.post(
        "https://content.dropboxapi.com/2/files/download",
        headers={
            "Authorization": f"Bearer {token}",
            "Dropbox-API-Arg": json.dumps({"path": dropbox_file["id"]}, separators=(",", ":")),
        },
        timeout=TIMEOUT,
    )
    response.raise_for_status()
    content = response.content
    if not content.startswith(b"PK"):
        raise RuntimeError(f"Dropbox returned an unexpected Excel file for {dropbox_file.get('name')}.")
    metadata = {
        "id": dropbox_file.get("id"),
        "name": dropbox_file.get("name"),
        "path_display": dropbox_file.get("path_display"),
        "server_modified": dropbox_file.get("server_modified"),
        "size": dropbox_file.get("size"),
        "rev": dropbox_file.get("rev"),
        "modifiedTime": dropbox_file.get("server_modified"),
    }
    return load_workbook(BytesIO(content), data_only=True, read_only=True), metadata


def parse_students(workbook, modified_at: str | None):
    sheet = find_sheet(workbook, "Student Database")
    result, schedules = [], []
    for row_num, row in table_rows(sheet, ("Student ID","Student Name","Subject")):
        sid = text(pick(row,"Student ID"))
        name = text(pick(row,"Student Name"))
        if not sid or not name or norm(sid) in {"no id","student id","none"}:
            continue
        raw_status=pick(row,"Current Status")
        if norm(raw_status) not in VALID_STUDENT_STATUS:raw_status=pick(row,"Student Status")
        status = student_status(raw_status)
        subj = subject(pick(row,"Subject")) or text(pick(row,"Subject")) or "Math"
        item = {
            "student_id":sid,"student_name":name,"subject":subj,
            "admission_date":iso_date(pick(row,"Admission Date")),
            "class_start_date":iso_date(pick(row,"Class Start Date")),
            "school_class":text(pick(row,"School Class")),"medium":text(pick(row,"Medium")),
            "class_days":text(pick(row,"Class Days")),"class_time":text(pick(row,"Class Time")),
            "consent_from":boolean(pick(row,"Consent From")),"zunzun":boolean(pick(row,"ZnZn","ZunZun")),
            "student_status":status,"math_starting_level":text(pick(row,"Math Starting Level")),
            "math_current_level":text(pick(row,"Math Current Level")),
            "english_starting_level":text(pick(row,"English Starting Level")),
            "english_current_level":text(pick(row,"English Current Level")),
            "remarks":text(pick(row,"Remarks")),"current_class_days":text(pick(row,"Current Class Days")),
            "current_class_time":text(pick(row,"Current Class Time")),
            "status_effective_date":iso_date(pick(row,"On Hold / Discontinued from (date)")),
            "source_updated_at":modified_at,
        }
        result.append(item)
        current_days = item["current_class_days"] or item["class_days"]
        current_time = item["current_class_time"] or item["class_time"]
        if current_days or current_time:
            schedules.append({"student_id":sid,"subject":subj,"class_days":current_days or "","class_time":current_time or "","active":status=="Active"})
    unique_keys([x["student_id"] for x in result],"Student ID")
    return result,schedules


def parse_student_history(workbook):
    sheet = find_sheet(workbook,"Student History")
    result=[]
    for row_num,row in table_rows(sheet,("Student ID","Event Type")):
        sid=text(pick(row,"Student ID"));event=text(pick(row,"Event Type"))
        if not sid or not event: continue
        result.append({
            "event_date":iso_date(pick(row,"Date","Test Date","Test Date for tests")),
            "student_id":sid,"event_type":event,"subject":subject(pick(row,"Subject")),
            "previous_level":text(pick(row,"Previous Level")),"new_level":text(pick(row,"New Level")),
            "test_level":text(pick(row,"Test Level")),"test_result":text(pick(row,"Test Result")),
            "previous_class_days":text(pick(row,"Previous Class Days")),"new_class_days":text(pick(row,"New Class Days")),
            "previous_class_time":text(pick(row,"Previous Class Time")),"new_class_time":text(pick(row,"New Class Time")),
            "previous_status":text(pick(row,"Previous Status")),"new_status":text(pick(row,"New Status")),
            "previous_subject":subject(pick(row,"Previous Subject")),"new_subject":subject(pick(row,"New Subject")),
            "reason_or_transfer_centre":text(pick(row,"Discontinued Reason / Transfer Centre","Transfer Centre","Reason")),
            "remarks":text(pick(row,"Remarks")),"source_key":stable_key("student-history",sid,iso_date(pick(row,"Date","Test Date","Test Date for tests")),event,subject(pick(row,"Subject")),pick(row,"Previous Level"),pick(row,"New Level"),pick(row,"Test Level"),pick(row,"Test Result"),pick(row,"Remarks")),
        })
    return [x for x in result if x["event_date"]]


def parse_student_attendance(workbook):
    sheet = find_sheet(workbook,"Attendance")
    result,holidays=[],[]
    for row_num,row in table_rows(sheet,("Class Date","Student ID","Attendance")):
        class_date=iso_date(pick(row,"Class Date"));sid=text(pick(row,"Student ID"))
        attendance=norm(pick(row,"Attendance"))
        if class_date and sid and attendance in {"present","absent","leave"}:
            result.append({"class_date":class_date,"student_id":sid,"attendance":attendance.title(),"remarks":text(pick(row,"Remarks"))})
        holiday_date=iso_date(pick(row,"Holiday Date"));holiday_name=text(pick(row,"Holiday Name"))
        if holiday_date and holiday_name: holidays.append({"holiday_date":holiday_date,"holiday_name":holiday_name})
    unique_keys([x["class_date"]+"|"+x["student_id"] for x in result],"Student attendance date/student")
    unique_keys([x["holiday_date"] for x in holidays],"Student holiday date")
    return result,holidays


def parse_fee_students(workbook):
    sheet=find_sheet(workbook,"Students")
    result=[]
    for _,row in table_rows(sheet,("Student ID","Student Name","Class Start Date")):
        sid=text(pick(row,"Student ID"));name=text(pick(row,"Student Name"))
        if not sid or not name: continue
        result.append({
            "student_id":sid,"student_name":name,"subject":text(pick(row,"Subject","Subject (at enrolment)")) or "",
            "class_start_date":iso_date(pick(row,"Class Start Date")),
            "student_status":text(pick(row,"Status")) or "Active",
            "stop_billing_from":iso_date(pick(row,"Stop Billing From")),
            "no_fee":boolean(pick(row,"No Fee?","No Fee")) is True,
            "remarks":text(pick(row,"Remarks")),
        })
    unique_keys([x["student_id"] for x in result],"Fee student ID")
    return result


def parse_no_id_students(workbook):
    sheet=find_sheet(workbook,"No ID Students")
    result=[]
    for row_num,row in table_rows(sheet,("Student Name","Subject","Payment Date","Amount Paid (BDT)")):
        name=text(pick(row,"Student Name"));payment_date=iso_date(pick(row,"Payment Date"))
        amount=number(pick(row,"Amount Paid (BDT)"))
        if not name or amount is None: continue
        result.append({
            "student_name":name,"subject":subject(pick(row,"Subject")),
            "class_start_date":iso_date(pick(row,"Class Start Date")),"amount_paid":amount,
            "payment_date":payment_date,"fee_month":text(pick(row,"Fee Month (only if class date not fixed)","Fee Month")),
            "remarks":text(pick(row,"Remarks / ID (when created)","Remarks")),
            "converted_student_id":text(pick(row,"Remarks / ID (when created)")) if text(pick(row,"Remarks / ID (when created)")) and re.match(r"^\d{6,}$",text(pick(row,"Remarks / ID (when created)"))) else None,
            "source_key":stable_key("no-id",name,payment_date,amount,iso_date(pick(row,"Class Start Date")),pick(row,"Fee Month (only if class date not fixed)","Fee Month")),
        })
    return result


def parse_fee_payments(workbook):
    sheet=find_sheet(workbook,"Fee Payments")
    result=[]
    for row_num,row in table_rows(sheet,("Payment Date","Fee Type","Fee For Month","Fee For Year")):
        payment_date=iso_date(pick(row,"Payment Date"));fee_type=text(pick(row,"Fee Type"))
        amount=number(pick(row,"Amount (BDT)","Amount (BDT) incl. VAT","Amount"))
        if not payment_date or not fee_type or amount is None: continue
        sid=text(pick(row,"Student ID"))
        if norm(sid) in {"no id","none",""}: sid=None
        result.append({
            "payment_date":payment_date,"student_id":sid,"_student_name":text(pick(row,"Student Name")),
            "payment_type":fee_type,"fee_month":text(pick(row,"Fee For Month")),
            "fee_year":int(number(pick(row,"Fee For Year")) or 0),"amount_incl_vat":amount,
            "payment_method":text(pick(row,"Method")),"reference":text(pick(row,"Receipt No.")),
            "remarks":text(pick(row,"Remarks")),"source_key":stable_key("fee-payment",payment_date,sid or pick(row,"Student Name"),fee_type,pick(row,"Fee For Month"),pick(row,"Fee For Year"),amount,pick(row,"Receipt No.")),
        })
    return result


def parse_subject_changes(workbook):
    sheet=find_sheet(workbook,"Subject Changes")
    result=[]
    for row_num,row in table_rows(sheet,("Change Date","Student ID","New Subject")):
        d=iso_date(pick(row,"Change Date"));sid=text(pick(row,"Student ID"));new_subject=subject(pick(row,"New Subject"))
        if not d or not sid or not new_subject:continue
        result.append({"change_date":d,"student_id":sid,
                       "previous_subject":subject(pick(row,"Previous Subject")),
                       "new_subject":new_subject,
                       "charged_from_month":text(pick(row,"Charged From (month)")),
                       "remarks":text(pick(row,"Remarks")),"source_key":stable_key("subject-change",sid,d,pick(row,"Previous Subject"),new_subject,pick(row,"Charged From (month)"),pick(row,"Remarks"))})
    return result


def parse_fee_rates(workbook):
    sheet=find_sheet(workbook,"Fee Rates")
    result=[]
    for row_num,row in table_rows(sheet,("Item","Amount excl. VAT (BDT)","VAT (BDT)","Amount incl. VAT (BDT)")):
        item=text(pick(row,"Item"));incl=number(pick(row,"Amount incl. VAT (BDT)"))
        excl=number(pick(row,"Amount excl. VAT (BDT)"))
        if not item or incl is None or excl is None: continue
        n=norm(item)
        subj="Both" if "both" in n or "2 subjects" in n else ("Enrollment Fee" if "enrollment" in n else "Math or English")
        result.append({"subject":subj,"fee_type":item,"amount_excl_vat":excl,
                       "vat_amount":number(pick(row,"VAT (BDT)")) or 0,
                       "amount_incl_vat":incl,"active":True,"source_key":stable_key("fee-rate",item)})
    return result


def find_label_value(sheet, labels: tuple[str,...]) -> float:
    wanted={norm(x) for x in labels};saw_dash=False
    for row in sheet.iter_rows():
        for cell in row:
            if norm(cell.value) not in wanted: continue
            for candidate in (sheet.cell(cell.row,cell.column+1).value,
                              sheet.cell(cell.row+1,cell.column).value,
                              sheet.cell(cell.row+1,cell.column+1).value):
                if candidate is None: continue
                if str(candidate).strip() in {"-","—","–"}: saw_dash=True;continue
                value=number(candidate)
                if value is not None:return value
    if saw_dash:return 0.0
    raise RuntimeError(f"Dashboard metric not found: {labels}")



def optional_label_value(sheet, labels: tuple[str,...]) -> float:
    try:
        return find_label_value(sheet,labels)
    except RuntimeError:
        return 0.0


def selected_period(sheet) -> dict[str,Any]:
    month_cell=None;year_cell=None
    for row in sheet.iter_rows():
        for cell in row:
            key=norm(cell.value)
            if key in {norm("Select Month"),norm("Selected Month")} and month_cell is None:month_cell=cell
            if key in {norm("Select Year"),norm("Selected Year")} and year_cell is None:year_cell=cell
    if month_cell:
        month=sheet.cell(month_cell.row,month_cell.column+1).value or sheet.cell(month_cell.row+1,month_cell.column).value
    else: month=None
    if year_cell:
        year=sheet.cell(year_cell.row,year_cell.column+1).value or sheet.cell(year_cell.row+1,year_cell.column).value
    else: year=None
    year_number=number(year);month_text=text(month)
    if not month_text or year_number is None:
        raise RuntimeError(f"Could not read selected month/year from '{sheet.title}'.")
    month_text=next((m for m in MONTHS if norm(m)==norm(month_text)),month_text)
    return {"month_name":month_text,"year":int(year_number)}


def parse_fee_monthly(workbook):
    sheet=find_sheet(workbook,"Fee Tracker")
    period=selected_period(sheet)
    return [{
        **period,
        "total_collection":find_label_value(sheet,("Total Cash Received in the month (by payment date)","Total Cash Received (by payment date)","Collected (this month's fee)","Collected this month's fee")),
        "due_amount":find_label_value(sheet,("Total Due (monthly fee, with VAT)","Balance Due")),
        "students_billed":int(number(optional_label_value(sheet,("Students Billed",))) or 0),
        "paid_students":int(number(optional_label_value(sheet,("Paid (students)",))) or 0),
        "partial_students":int(number(optional_label_value(sheet,("Partial (students)",))) or 0),
        "unpaid_students":int(number(optional_label_value(sheet,("Unpaid (students)",))) or 0),
        "total_advance":optional_label_value(sheet,("Total Advance Received (this month)",)),
    }]


def parse_financial_monthly(workbook):
    sheet=find_sheet(workbook,"Dashboard")
    period=selected_period(sheet)
    return [{
        **period,
        "total_income":find_label_value(sheet,("Total Income (received)","Total Income")),
        "royalty_amount":find_label_value(sheet,("Kumon Royalty",)),
        "center_revenue":find_label_value(sheet,("Revenue (Income - Royalty)","Revenue (Income − Royalty)","Revenue")),
        "total_expenses":find_label_value(sheet,("Total Expenses",)),
        "net_balance":find_label_value(sheet,("NET PROFIT / (LOSS)","Net Profit / (Loss)")),
    }]


def parse_income(workbook):
    sheet=find_sheet(workbook,"Income")
    result=[]
    for row_num,row in table_rows(sheet,("Date","Income Type","Amount (BDT)")):
        d=iso_date(pick(row,"Date"));kind=text(pick(row,"Income Type"));amount=number(pick(row,"Amount (BDT)"))
        if not d or not kind or amount is None:continue
        result.append({"income_date":d,"income_type":kind,"amount":amount,
                       "payment_method":text(pick(row,"Method")),"reference":text(pick(row,"Reference / Remarks","Reference")),
                       "royalty_amount":number(pick(row,"Kumon Royalty")),"center_revenue":number(pick(row,"Revenue")),
                       "remarks":text(pick(row,"Reference / Remarks","Remarks")),"source_key":stable_key("income",d,kind,amount,pick(row,"Method"),pick(row,"Reference / Remarks","Reference"))})
    return result


def header_positions(sheet, required: tuple[str,...], max_rows: int = 120):
    wanted={norm(x) for x in required}
    for row_index,row in enumerate(sheet.iter_rows(min_row=1,max_row=min(sheet.max_row,max_rows)),start=1):
        positions={}
        for cell in row:
            key=norm(cell.value)
            if key:positions.setdefault(key,[]).append(cell.column-1)
        if wanted.issubset(positions.keys()):
            return row_index,positions
    raise RuntimeError(f"Could not identify header row in sheet '{sheet.title}': {required}")


def parse_expenses(workbook):
    sheet=find_sheet(workbook,"Expenses")
    result=[]
    header,cols=header_positions(sheet,("Date","Category","Paid To / Details","Amount (BDT)"))
    def value_at(cells,col):
        return cells[col].value if col is not None and col<len(cells) else None
    date_col=cols[norm("Date")][0];category_col=cols[norm("Category")][0]
    details_col=cols[norm("Paid To / Details")][0];amount_col=cols[norm("Amount (BDT)")][0]
    method_col=cols.get(norm("Method"),[None])[0];voucher_col=cols.get(norm("Voucher No."),[None])[0]
    remarks_col=cols.get(norm("Remarks"),[None])[0]
    for cells in sheet.iter_rows(min_row=header+1):
        d=iso_date(value_at(cells,date_col));category=text(value_at(cells,category_col));amount=number(value_at(cells,amount_col))
        if d and category and amount is not None:
            result.append({"expense_date":d,"category":category,"paid_to_details":text(value_at(cells,details_col)),
                           "amount":amount,"payment_method":text(value_at(cells,method_col)),
                           "voucher_no":text(value_at(cells,voucher_col)),"remarks":text(value_at(cells,remarks_col)),
                           "source_key":stable_key("expense",d,category,value_at(cells,details_col),amount,value_at(cells,voucher_col),value_at(cells,remarks_col))})
    salary_header,salary_cols=header_positions(sheet,("Salary Year","Salary For Month","Amount (BDT)"))
    year_col=salary_cols[norm("Salary Year")][0];month_col=salary_cols[norm("Salary For Month")][0]
    amount_candidates=salary_cols[norm("Amount (BDT)")]
    salary_amount_col=next((c for c in amount_candidates if c>month_col),amount_candidates[-1])
    paid_col=next((c for c in salary_cols.get(norm("Paid On (optional)"),[]) if c>salary_amount_col),None)
    salary_remarks_col=next((c for c in salary_cols.get(norm("Remarks"),[]) if c>salary_amount_col),None)
    for cells in sheet.iter_rows(min_row=salary_header+1):
        year=int(number(value_at(cells,year_col)) or 0);month=text(value_at(cells,month_col));amount=number(value_at(cells,salary_amount_col))
        if not year or not month or amount is None:continue
        paid_on=iso_date(value_at(cells,paid_col))
        month_name=next((m for m in MONTHS if norm(m)==norm(month)),month)
        month_number=MONTHS.index(month_name)+1 if month_name in MONTHS else 1
        remarks=text(value_at(cells,salary_remarks_col))
        result.append({"expense_date":paid_on or f"{year:04d}-{month_number:02d}-01","category":"Salary",
                       "paid_to_details":remarks or "Employee salary","amount":amount,
                       "payment_method":None,"voucher_no":None,"remarks":remarks,
                       "salary_for_month":month_name,"salary_for_year":year,"source_key":stable_key("salary",year,month_name,amount,paid_on,remarks)})
    unique_keys([x["source_key"] for x in result],"Financial expense source key")
    return result

def parse_office_cash(workbook):
    sheet=find_sheet(workbook,"Office Cash")
    header_index=None;date_cols=[];amount_cols=[]
    for i,row in enumerate(sheet.iter_rows(min_row=1,max_row=min(sheet.max_row,80)),start=1):
        ds=[c.column-1 for c in row if norm(c.value)=="date"]
        am=[c.column-1 for c in row if norm(c.value) in {norm("Amount (BDT)"),norm("Amount")}]
        if len(ds)>=2 and len(am)>=2:
            header_index=i;date_cols=ds;amount_cols=am;break
    if header_index is None:return []
    result=[]
    for cells in sheet.iter_rows(min_row=header_index+1):
        values=[c.value for c in cells]
        def at(col):return values[col] if col<len(values) else None
        in_date=iso_date(at(date_cols[0]));in_amount=number(at(amount_cols[0]))
        out_date=iso_date(at(date_cols[1]));out_amount=number(at(amount_cols[1]))
        if in_date and in_amount is not None and in_amount>0:
            result.append({"cash_date":in_date,"direction":"In","details":"Office cash received","amount":in_amount,"source_key":stable_key("office-cash-in",in_date,in_amount)})
        if out_date and out_amount is not None and out_amount>0:
            result.append({"cash_date":out_date,"direction":"Out","details":text(at(date_cols[1]+1)),
                           "voucher_no":text(at(date_cols[1]+2)),"amount":out_amount,
                           "source_key":stable_key("office-cash-out",out_date,at(date_cols[1]+1),at(date_cols[1]+2),out_amount)})
    return result


def parse_employees(workbook):
    sheet=find_sheet(workbook,"Employee Master")
    result=[]
    for _,row in table_rows(sheet,("Employee ID","Employee Name","Joining Date","Monthly Salary (৳)")):
        eid=text(pick(row,"Employee ID"));name=text(pick(row,"Employee Name"))
        if not eid or not name:continue
        raw_status=norm(pick(row,"Employee Status"))
        status="Inactive" if raw_status=="inactive" else "Active"
        result.append({
            "employee_id":eid,"employee_name":name,"designation":text(pick(row,"Designation")),
            "joining_date":iso_date(pick(row,"Joining Date")),
            "monthly_salary":number(pick(row,"Monthly Salary (৳)")) or 0,
            "office_in_time":iso_time(pick(row,"Office In Time")),"office_out_time":iso_time(pick(row,"Office Out Time")),
            "employee_status":status,"inactive_date":iso_date(pick(row,"Inactive Date")),
            "remarks":None,
        })
    unique_keys([x["employee_id"] for x in result],"Employee ID")
    return result


def match_employee(sheet_title: str, employees: list[dict[str,Any]]) -> dict[str,Any] | None:
    title=norm(sheet_title)
    if not title or title in {"daily attendance","employee master","holiday list","leave tracker","monthly report","summary","instructions"}:
        return None
    exact=[e for e in employees if title==norm(e["employee_id"]) or title in norm(e["employee_name"])]
    if len(exact)==1:return exact[0]
    if len(exact)>1:return None
    if title=="amy":
        matches=[e for e in employees if norm(e["employee_name"]).split()[-1:] == ["ami"]]
        return matches[0] if len(matches)==1 else None
    if title=="instructor":
        matches=[e for e in employees if norm(e.get("designation"))=="instructor"]
        return matches[0] if len(matches)==1 else None
    scored=[]
    for employee in employees:
        name=norm(employee["employee_name"])
        tokens=name.split()
        score=max([SequenceMatcher(None,title,token).ratio() for token in tokens]+[SequenceMatcher(None,title,name).ratio()])
        if score>=0.78:scored.append((score,employee))
    scored.sort(key=lambda x:x[0],reverse=True)
    if scored and (len(scored)==1 or scored[0][0]>scored[1][0]+0.08):return scored[0][1]
    return None


def parse_employee_attendance(workbook, employees):
    result=[]
    for sheet in workbook.worksheets:
        employee=match_employee(sheet.title,employees)
        if not employee:continue
        try:
            rows=table_rows(sheet,("Date","In Time","Out Time","Attendance Status"))
            for row_num,row in rows:
                d=iso_date(pick(row,"Date"))
                if not d:continue
                if employee["joining_date"] and d<employee["joining_date"]:continue
                if employee["inactive_date"] and d>employee["inactive_date"]:continue
                in_time=iso_time(pick(row,"In Time"));out_time=iso_time(pick(row,"Out Time"))
                raw_status=norm(pick(row,"Attendance Status"))
                if raw_status in {"leave","weekly holiday","public holiday","holiday","not joined"}:continue
                status="Present" if in_time or raw_status=="present" else "Absent"
                incomplete=raw_status=="incomplete" or (in_time is not None and out_time is None)
                late_raw=norm(pick(row,"Late Status"))
                early_raw=norm(pick(row,"Early Departure"))
                result.append({
                    "employee_id":employee["employee_id"],"attendance_date":d,
                    "in_time":in_time,"out_time":out_time,"attendance_status":status,
                    "late_status":"late" in late_raw or late_raw in {"yes","true"},
                    "early_departure":"early" in early_raw or early_raw in {"yes","true"},
                    "incomplete_entry":incomplete,"remarks":text(pick(row,"Remarks")),
                })
        except RuntimeError:
            continue
    unique_keys([x["employee_id"]+"|"+x["attendance_date"] for x in result],"Employee attendance employee/date")
    return result


def parse_employee_leave(workbook):
    sheet=find_sheet(workbook,"Leave Tracker")
    result=[]
    for row_num,row in table_rows(sheet,("Employee ID","Leave Date","Leave Type","Approval Status")):
        eid=text(pick(row,"Employee ID"));d=iso_date(pick(row,"Leave Date"));kind=text(pick(row,"Leave Type"))
        if not eid or not d or not kind:continue
        days=number(pick(row,"Counted Days","Number of Leave Days"))
        if days is None:
            full=norm(pick(row,"Full Day / Half Day"))
            days=0.5 if "half" in full else (0 if "official duty" in norm(kind) else 1)
        days=max(0,min(1,days))
        result.append({"employee_id":eid,"leave_date":d,"leave_type":kind,"day_fraction":days,
                       "approval_status":text(pick(row,"Approval Status")) or "Pending",
                       "remarks":text(pick(row,"Remarks"))})
    return result


def parse_employee_holidays(workbook):
    sheet=find_sheet(workbook,"Holiday List")
    result=[]
    try: rows=table_rows(sheet,("Date","Holiday Name"))
    except RuntimeError: rows=table_rows(sheet,("Holiday Date","Holiday Name"))
    for _,row in rows:
        d=iso_date(pick(row,"Date"));name=text(pick(row,"Holiday Name"))
        if d and name:result.append({"holiday_date":d,"holiday_name":name,"holiday_type":None})
    return result


def parse_employee_settings(workbook):
    sheet=find_sheet(workbook,"Employee Master")
    settings={}
    aliases={
        "grace_period_minutes":["Grace Period","Grace Period (minutes)"],
        "weekly_holidays":["Weekly Holidays","Weekly Holiday"],
        "annual_leave_entitlement":["Annual Leave Entitlement","Annual Leave"],
        "sick_leave_entitlement":["Sick Leave Entitlement","Sick Leave"],
        "sick_leave_limit":["Sick Leave Limit"],
        "deduct_prejoining_days":["Deduct pre-joining days","Deduct Pre-joining Days"],
    }
    for key,names in aliases.items():
        wanted={norm(x) for x in names}
        for row in sheet.iter_rows():
            for cell in row:
                if norm(cell.value) in wanted:
                    value=sheet.cell(cell.row,cell.column+1).value
                    if value is None:value=sheet.cell(cell.row+1,cell.column).value
                    if value is not None:settings[key]=value
                    break
    return [{"setting_key":"employee_rules","setting_value":settings}] if settings else []



def stable_key(prefix: str, *parts: Any) -> str:
    raw=json.dumps([norm(part) for part in parts],ensure_ascii=False,separators=(",",":"))
    return prefix+":"+hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]


def unique_keys(values, label):
    seen=set()
    for value in values:
        if value in seen:raise RuntimeError(f"Duplicate {label}: {value}")
        seen.add(value)


def rest_request(method: str, path: str, *, params=None, payload=None, prefer=None):
    base=required_env("SUPABASE_URL").rstrip("/")
    key=required_env("SUPABASE_SERVICE_ROLE_KEY")
    headers={"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"}
    if prefer:headers["Prefer"]=prefer
    response=requests.request(method,base+"/rest/v1/"+path,headers=headers,params=params,json=payload,timeout=TIMEOUT)
    if not response.ok:
        message=response.text[:700]
        raise RuntimeError(f"Supabase {method} {path} failed ({response.status_code}): {message}")
    if response.content:
        try:return response.json()
        except ValueError:return None
    return None


def upsert(table: str, rows: list[dict[str,Any]], conflict: str):
    if not rows:return []
    conflict_columns=[part.strip() for part in conflict.split(",")]
    deduplicated={}
    for row in rows:
        key=tuple(row.get(column) for column in conflict_columns)
        deduplicated[key]=row
    rows=list(deduplicated.values())
    returned=[]
    for start in range(0,len(rows),500):
        chunk=rows[start:start+500]
        data=rest_request("POST",table,params={"on_conflict":conflict},payload=chunk,
                          prefer="resolution=merge-duplicates,return=representation")
        if isinstance(data,list):returned.extend(data)
    return returned


def import_all(workbooks, metadata):
    students,schedules=parse_students(workbooks["students"],metadata["students"].get("modifiedTime"))
    student_history=parse_student_history(workbooks["students"])
    student_attendance,class_holidays=parse_student_attendance(workbooks["students"])
    fee_students=parse_fee_students(workbooks["fees"])
    no_id_students=parse_no_id_students(workbooks["fees"])
    fee_payments=parse_fee_payments(workbooks["fees"])
    fee_rates=parse_fee_rates(workbooks["fees"])
    subject_changes=parse_subject_changes(workbooks["fees"])
    fee_monthly=parse_fee_monthly(workbooks["fees"])
    employees=parse_employees(workbooks["attendance"])
    employee_attendance=parse_employee_attendance(workbooks["attendance"],employees)
    employee_leave=parse_employee_leave(workbooks["attendance"])
    employee_holidays=parse_employee_holidays(workbooks["attendance"])
    employee_settings=parse_employee_settings(workbooks["attendance"])
    financial_income=parse_income(workbooks["financial"])
    financial_expenses=parse_expenses(workbooks["financial"])
    financial_monthly=parse_financial_monthly(workbooks["financial"])
    office_cash=parse_office_cash(workbooks["financial"])

    student_ids={x["student_id"] for x in students}
    employee_ids={x["employee_id"] for x in employees}
    for row in student_history+student_attendance+subject_changes:
        if row["student_id"] not in student_ids:raise RuntimeError("Student history/attendance/subject changes reference an unknown Student ID.")
    for row in employee_attendance+employee_leave:
        if row["employee_id"] not in employee_ids:raise RuntimeError("Employee attendance/leave references an unknown Employee ID.")
    for row in fee_payments:
        if row["student_id"] and row["student_id"] not in student_ids:
            raise RuntimeError("A fee payment references a Student ID missing from Student History Tracker.")

    # All four files are parsed and validated before the first database write.
    upsert("students",students,"student_id")
    upsert("student_history",student_history,"source_key")
    upsert("student_attendance",student_attendance,"class_date,student_id")
    upsert("class_holidays",class_holidays,"holiday_date")
    upsert("employees",employees,"employee_id")
    upsert("employee_attendance",employee_attendance,"employee_id,attendance_date")
    upsert("employee_leave",employee_leave,"employee_id,leave_date")
    upsert("employee_holidays",employee_holidays,"holiday_date")
    upsert("fee_students",fee_students,"student_id")
    no_id_saved=upsert("no_id_students",no_id_students,"source_key")
    no_id_map={}
    for row in no_id_saved:
        if row.get("source_key"):no_id_map[row["source_key"]]=row.get("id")
    no_id_lookup={}
    for source in no_id_students:
        key=(norm(source["student_name"]),source.get("payment_date"),round(source["amount_paid"],2))
        if source["source_key"] in no_id_map:no_id_lookup[key]=no_id_map[source["source_key"]]
    for payment in fee_payments:
        if not payment["student_id"]:
            key=(norm(payment.get("_student_name")),payment["payment_date"],round(payment["amount_incl_vat"],2))
            payment["no_id_student_id"]=no_id_lookup.get(key)
            if not payment["no_id_student_id"]:
                raise RuntimeError("A No-ID payment could not be matched to the No ID Students sheet.")
        payment.pop("_student_name",None)
    upsert("fee_payments",fee_payments,"source_key")
    upsert("fee_rates",fee_rates,"source_key")
    upsert("student_subject_changes",subject_changes,"source_key")
    upsert("fee_monthly",fee_monthly,"month_name,year")
    upsert("financial_income",financial_income,"source_key")
    upsert("financial_expenses",financial_expenses,"source_key")
    upsert("financial_monthly",financial_monthly,"month_name,year")
    upsert("office_cash_transactions",office_cash,"source_key")
    upsert("center_settings",employee_settings,"setting_key")

    # Keep administrator-made instructor assignments when refreshing class schedules.
    existing=rest_request("GET","class_schedule",params={"select":"student_id,subject,instructor_uid"})
    assigned={(x["student_id"],x["subject"]):x.get("instructor_uid") for x in (existing or [])}
    for row in schedules:row["instructor_uid"]=assigned.get((row["student_id"],row["subject"]))
    upsert("class_schedule",schedules,"student_id,subject")

    return {
        "students":len(students),"student_history":len(student_history),"student_attendance":len(student_attendance),
        "employees":len(employees),"employee_attendance":len(employee_attendance),"employee_leave":len(employee_leave),
        "fee_students":len(fee_students),"fee_payments":len(fee_payments),"no_id_students":len(no_id_students),
        "financial_income":len(financial_income),"financial_expenses":len(financial_expenses),
        "class_schedule":len(schedules),"office_cash":len(office_cash),"subject_changes":len(subject_changes),
    }


def main() -> int:
    run=rest_request("POST","sync_runs",payload=[{"status":"partial","message":"Workbook import started."}],
                     prefer="return=representation")
    run_id=run[0]["id"] if run else None
    workbooks={};metadata={}
    try:
        token=get_dropbox_access_token()
        for key,filename in DROPBOX_FILES.items():
            dropbox_file=find_dropbox_file(token,filename)
            workbooks[key],metadata[key]=download_workbook(token,dropbox_file)
            print(f"Dropbox workbook validated for reading: {key} ({len(workbooks[key].sheetnames)} sheets)")
        # Required sheets are checked before parsing or publishing any rows.
        find_sheet(workbooks["financial"],"Dashboard");find_sheet(workbooks["financial"],"Income");find_sheet(workbooks["financial"],"Expenses");find_sheet(workbooks["financial"],"Office Cash")
        find_sheet(workbooks["students"],"Student Database");find_sheet(workbooks["students"],"Student History");find_sheet(workbooks["students"],"Attendance")
        find_sheet(workbooks["fees"],"Students");find_sheet(workbooks["fees"],"Fee Payments");find_sheet(workbooks["fees"],"Fee Tracker");find_sheet(workbooks["fees"],"Fee Rates");find_sheet(workbooks["fees"],"No ID Students");find_sheet(workbooks["fees"],"Subject Changes")
        find_sheet(workbooks["attendance"],"Employee Master");find_sheet(workbooks["attendance"],"Leave Tracker");find_sheet(workbooks["attendance"],"Holiday List")
        counts=import_all(workbooks,metadata)
        rest_request("PATCH","sync_runs",params={"id":f"eq.{run_id}"},
                     payload={"status":"success","finished_at":datetime.utcnow().isoformat()+"+00:00",
                              "source_metadata":metadata,"message":json.dumps(counts,ensure_ascii=False)})
        print("Workbook import completed:",json.dumps(counts,ensure_ascii=False))
        return 0
    except Exception as exc:
        if run_id:
            try:rest_request("PATCH","sync_runs",params={"id":f"eq.{run_id}"},
                             payload={"status":"failed","finished_at":datetime.utcnow().isoformat()+"+00:00",
                                      "source_metadata":metadata,"message":type(exc).__name__+": "+str(exc)[:400]})
            except Exception:pass
        raise
    finally:
        for workbook in workbooks.values():
            try:workbook.close()
            except Exception:pass


if __name__=="__main__":
    try:raise SystemExit(main())
    except Exception as exc:
        print(f"WORKBOOK SYNC FAILED: {type(exc).__name__}: {exc}",file=sys.stderr)
        raise
