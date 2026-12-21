import test from "node:test";
import assert from "node:assert/strict";
import { findWorkbookHeaderRow, rangeStartRow, searchWorkbookRows } from "../lib/workbook-search.js";

const aliases = { betan: "salary", beton: "salary", chuti: "leave", fee: "fee" };
const normalize = (value) => {
  const raw = String(value ?? "").toLowerCase().normalize("NFKC").replace(/[’']/g, "");
  const compact = raw.replace(/[^a-z0-9\u0980-\u09ff]/g, "");
  return aliases[compact] || compact;
};

const books = [
  {
    key: "employees",
    title: "Attendance, Leave & Salary",
    sheets: [
      {
        name: "Employee Master",
        rows: [
          ["Employee ID", "Employee Name", "Designation", "Monthly Salary"],
          ["EMP-001", "Rumpa", "Instructor", "20000"],
          ["EMP-002", "Mim", "Instructor", "18000"]
        ]
      },
      {
        name: "Leave Tracker",
        rows: [
          ["Employee ID", "Employee Name", "Leave Taken", "Leave Balance"],
          ["EMP-001", "Rumpa", "2", "16"],
          ["EMP-002", "Mim", "4", "14"]
        ]
      }
    ]
  },
  {
    key: "fees",
    title: "Monthly Fee Tracking",
    sheets: [
      {
        name: "Fee Payments",
        rows: [
          ["Payment Date", "Student ID", "Student Name", "Fee For Month", "Amount"],
          ["2026-12-01", "10000001", "Umar Ibne Arif", "December 2026", "2500"],
          ["2026-12-02", "10000002", "Mim Akter", "December 2026", "2200"]
        ]
      }
    ]
  }
];

test("header detection selects column labels, not title or data rows", () => {
  const rows = [
    ["Employee Master", "", "", ""],
    ["Instructions: select Employee ID, Name and Salary", "", "", ""],
    ["EMP-001", "Rumpa", "Instructor", "20000"],
    ["Employee ID", "Employee Name", "Designation", "Monthly Salary"],
    ["EMP-002", "Mim", "Instructor", "18000"]
  ];
  assert.equal(findWorkbookHeaderRow(rows, normalize), 3);
});

test("finds a named employee's salary from the matching sheet", () => {
  const matches = searchWorkbookRows(books, "Rumpa salary", normalize, 8);
  assert.ok(matches.length > 0);
  assert.equal(matches[0].sheet, "Employee Master");
  assert.equal(matches[0].record["Employee Name"], "Rumpa");
  assert.equal(matches[0].record["Monthly Salary"], "20000");
});

test("finds leave balance rows from header terms without sending data to Gemini", () => {
  const matches = searchWorkbookRows(books, "leave balance", normalize, 8);
  assert.ok(matches.length >= 2);
  assert.ok(matches.every((match) => match.sheet === "Leave Tracker"));
  assert.equal(matches[0].record["Leave Balance"], "16");
});

test("Banglish aliases can locate salary and fee-payment rows", () => {
  const salary = searchWorkbookRows(books, "Rumpa betan", normalize, 8);
  assert.ok(salary.some((match) => match.record["Monthly Salary"] === "20000"));
  const payment = searchWorkbookRows(books, "Umar fee payment", normalize, 8);
  assert.ok(payment.some((match) => match.record["Student Name"] === "Umar Ibne Arif"));
});

test("single attendance-column keywords find the relevant register", () => {
  const attendanceBooks = [{
    key: "employees",
    title: "Attendance, Leave & Salary",
    sheets: [{
      name: "Monthly Report",
      rows: [
        ["Employee ID", "Employee Name", "Present", "Absent", "Leave"],
        ["EMP-001", "Rumpa", "24", "1", "0"],
        ["EMP-002", "Mim", "22", "2", "1"]
      ]
    }]
  }];
  const matches = searchWorkbookRows(attendanceBooks, "absent", normalize, 8);
  assert.equal(matches.length, 2);
  assert.equal(matches[0].record["Absent"], "1");
});

test("can find a record beyond the former 5,000-row read limit", () => {
  const rows = [
    ["Employee ID", "Employee Name", "Monthly Salary"],
    ...Array.from({ length: 5000 }, (_, index) => ["EMP-" + String(index + 1).padStart(3, "0"), "Other " + index, "1000"]),
    ["EMP-999", "Umar Ibne Arif", "25000"]
  ];
  const matches = searchWorkbookRows([{
    key: "employees", title: "Attendance, Leave & Salary",
    sheets: [{ name: "Employee Master", rows }]
  }], "Umar salary", normalize, 8);
  assert.ok(matches.some((match) => match.record["Employee Name"] === "Umar Ibne Arif"));
  assert.equal(matches.find((match) => match.record["Employee Name"] === "Umar Ibne Arif").rowNumber, 5002);
});

test("reports the actual Excel row when the used range starts below row one", () => {
  assert.equal(rangeStartRow("B5:E10"), 4);
  const matches = searchWorkbookRows([{
    key: "employees", title: "Attendance, Leave & Salary",
    sheets: [{
      name: "Employee Master",
      range: "B5:E10",
      rows: [
        ["Employee ID", "Employee Name", "Designation", "Monthly Salary"],
        ["EMP-001", "Rumpa", "Instructor", "20000"]
      ]
    }]
  }], "Rumpa salary", normalize, 8);
  assert.equal(matches[0].rowNumber, 6);
});

test("returns no unrelated records when there is no match", () => {
  const matches = searchWorkbookRows(books, "NoSuchPerson987", normalize, 8);
  assert.deepEqual(matches, []);
});
