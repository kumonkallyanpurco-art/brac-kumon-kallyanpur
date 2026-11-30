import unittest
from openpyxl import Workbook

from sync_dashboard import as_number, count_active_students, label_value, norm, selected_period


class DashboardParsingTests(unittest.TestCase):
    def test_normalizes_labels(self):
        self.assertEqual(norm("NET PROFIT / (LOSS)"), "net profit loss")
        self.assertEqual(norm("Collected (this month's fee)"), "collected this months fee")
        self.assertEqual(norm("Revenue (Income − Royalty)"), "revenue income royalty")

    def test_parses_currency_values(self):
        self.assertEqual(as_number("55,068.30"), 55068.3)
        self.assertEqual(as_number("(1,250.00)"), -1250.0)
        self.assertEqual(as_number("—"), 0.0)
        self.assertIsNone(as_number(""))
        self.assertIsNone(as_number("N/A"))

    def test_skips_blank_adjacent_cell_and_reads_value_below(self):
        wb = Workbook()
        ws = wb.active
        ws["A1"] = "Total Expenses"
        ws["B1"] = ""
        ws["A2"] = 44920
        self.assertEqual(label_value(ws, "Total Expenses"), 44920.0)

    def test_reads_metric_to_right_of_label(self):
        wb = Workbook()
        ws = wb.active
        ws["A1"] = "Total Expenses"
        ws["B1"] = 44920
        self.assertEqual(label_value(ws, "Total Expenses"), 44920.0)

    def test_prefers_summary_value_over_repeated_month_table_heading(self):
        wb = Workbook()
        ws = wb.active
        ws["A1"] = "Kumon Royalty"
        ws["B1"] = 55068.30
        ws["G1"] = "Kumon Royalty"
        ws["G2"] = "-"
        self.assertEqual(label_value(ws, "Kumon Royalty"), 55068.30)

    def test_reads_selected_period(self):
        wb = Workbook()
        ws = wb.active
        ws["A1"] = "Select Month"
        ws["B1"] = "November"
        ws["C1"] = "Select Year"
        ws["D1"] = 2026
        self.assertEqual(selected_period(ws), {"month": "November", "year": 2026})

    def test_counts_active_and_blank_status_only(self):
        wb = Workbook()
        ws = wb.active
        ws.title = "Student Database"
        ws.append(["Student ID", "Student Name", "Status"])
        ws.append(["S001", "Example One", "Active"])
        ws.append(["S002", "Example Two", "On Hold"])
        ws.append(["S003", "Example Three", None])
        self.assertEqual(count_active_students(wb), 2)


if __name__ == "__main__":
    unittest.main()
