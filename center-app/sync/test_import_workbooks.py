from datetime import date, time
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
from io import BytesIO

from openpyxl import Workbook

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "sync"))
import import_workbooks as sync


class ImportWorkbookTests(unittest.TestCase):
    def test_dropbox_exact_filename_lookup(self):
        entry = {".tag": "file", "name": "master.xlsx", "id": "id:abc", "path_display": "/Daily Tracker/master.xlsx"}
        with patch.object(sync, "dropbox_api", return_value={"entries": [entry], "has_more": False}):
            self.assertEqual(sync.find_dropbox_file("token", "master.xlsx")["id"], "id:abc")

    def test_dropbox_rejects_duplicate_exact_filenames(self):
        entries = [
            {".tag": "file", "name": "master.xlsx", "id": "id:abc"},
            {".tag": "file", "name": "master.xlsx", "id": "id:def"},
        ]
        with patch.object(sync, "dropbox_api", return_value={"entries": entries, "has_more": False}):
            with self.assertRaisesRegex(RuntimeError, "More than one exact-name workbook"):
                sync.find_dropbox_file("token", "master.xlsx")

    def test_dropbox_workbook_download_is_read_only(self):
        wb = Workbook()
        wb.active["A1"] = "source"
        stream = BytesIO()
        wb.save(stream)
        class Response:
            content = stream.getvalue()
            def raise_for_status(self):
                return None
        with patch.object(sync.requests, "post", return_value=Response()) as post:
            workbook, metadata = sync.download_workbook(
                "token", {"id": "id:abc", "name": "master.xlsx", "server_modified": "2026-12-08T00:00:00Z"}
            )
        self.assertEqual(workbook.active["A1"].value, "source")
        self.assertEqual(metadata["modifiedTime"], "2026-12-08T00:00:00Z")
        self.assertEqual(post.call_args.args[0], "https://content.dropboxapi.com/2/files/download")
        workbook.close()

    def test_normalization_and_dates(self):
        self.assertEqual(sync.norm(" Student ID "), "student id")
        self.assertEqual(sync.iso_date(date(2026, 12, 8)), "2026-12-08")
        self.assertEqual(sync.iso_time(time(10, 5)), "10:05:00")

    def test_stable_source_keys(self):
        first = sync.stable_key("payment", "260001", "2026-12-08", 1500)
        second = sync.stable_key("payment", "260001", "2026-12-08", 1500)
        changed = sync.stable_key("payment", "260001", "2026-12-09", 1500)
        self.assertEqual(first, second)
        self.assertNotEqual(first, changed)

    def test_student_status_mapping(self):
        self.assertEqual(sync.student_status("Active"), "Active")
        self.assertEqual(sync.student_status("On Hold"), "On Hold")
        self.assertEqual(sync.student_status("Discontinued"), "Disconnected")

    def test_fee_students_subject_header_variant(self):
        wb = Workbook()
        ws = wb.active
        ws.title = "Students"
        ws.append(["Student ID", "Student Name", "Subject (at enrolment)", "Class Start Date", "Status", "Stop Billing From", "Remarks", "No Fee?"])
        ws.append(["260001", "Sample Student", "Both", date(2026, 12, 1), "Active", None, "Test", "No"])
        rows = sync.parse_fee_students(wb)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["subject"], "Both")
        self.assertEqual(rows[0]["student_id"], "260001")

    def test_expenses_and_salary_side_by_side(self):
        wb = Workbook()
        ws = wb.active
        ws.title = "Expenses"
        ws.append(["Date", "Category", "Paid To / Details", "Amount (BDT)", "Method", "Voucher No.", "Remarks", None, None,
                   "Salary Year", "Salary For Month", "Amount (BDT)", "Paid On (optional)", "Remarks", "Key (auto)"])
        ws.append([date(2026, 12, 2), "Rent", "Office rent", 25000, "Bank", "V-01", "Rent", None, None,
                   2026, "December", 12000, date(2026, 12, 5), "Instructor salary", "2026|December"])
        rows = sync.parse_expenses(wb)
        self.assertEqual(len(rows), 2)
        rent = next(x for x in rows if x["category"] == "Rent")
        salary = next(x for x in rows if x["category"] == "Salary")
        self.assertEqual(rent["amount"], 25000)
        self.assertEqual(salary["amount"], 12000)
        self.assertEqual(salary["salary_for_month"], "December")

    def test_inactive_employee_attendance_stops_after_inactive_date(self):
        wb = Workbook()
        ws = wb.active
        ws.title = "Mim"
        ws.append(["Date", "Day", "In Time", "Out Time", "Attendance Status", "Late Status", "Early Departure", "Leave / Absence Type", "Remarks"])
        ws.append([date(2026, 11, 30), "Monday", time(10, 5), time(18, 0), "Present", "Late", "OK", None, None])
        ws.append([date(2026, 12, 2), "Wednesday", time(10, 5), time(18, 0), "Present", "Late", "OK", None, None])
        employees = [{
            "employee_id": "EMP-002", "employee_name": "Nazia Farzana Mim",
            "designation": "Assistant", "joining_date": "2026-10-07",
            "inactive_date": "2026-12-01"
        }]
        rows = sync.parse_employee_attendance(wb, employees)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["attendance_date"], "2026-11-30")
        self.assertTrue(rows[0]["late_status"])

    def test_amy_sheet_matches_ami_employee(self):
        employee = {"employee_id":"EMP-003","employee_name":"Nishat Tammana Ami","designation":"Assistant"}
        self.assertEqual(sync.match_employee("Amy",[employee])["employee_id"],"EMP-003")


if __name__ == "__main__":
    unittest.main()
