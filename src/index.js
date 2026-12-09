import * as XLSX from "xlsx";

const FILES = {
  fee: "BRAC_Kumon_Kallyanpur_Monthly_Fee_Tracking.xlsx",
  finance: "Kumon_Kallyanpur_Financial_Management.xlsx",
  students: "Kallyanpur_Student_History_Tracker.xlsx",
  employees: "BRAC_Kumon_Kallyanpur_Attendance_Leave_Salary_System.xlsx"
};
const FOLDER = "/Daily Tracker/";

function json(data, status=200) {
  return new Response(JSON.stringify(data), {status, headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
}
function norm(v) { return String(v ?? "").trim().toLowerCase().replace(/\s+/g," "); }
function num(v) {
  if (typeof v === "number") return v;
  const n = Number(String(v ?? "").replace(/[,৳\s]/g,""));
  return Number.isFinite(n) ? n : 0;
}
function findSheet(wb, names) {
  const target = wb.SheetNames.find(n => names.some(x => norm(n) === norm(x)));
  return target ? wb.Sheets[target] : null;
}
function rowsFromSheet(wb, names) {
  const sheet = findSheet(wb, names);
  if (!sheet) return [];
  return XLSX.utils.sheet_to_json(sheet, {defval:"", raw:false});
}
function matrixFromSheet(wb, names) {
  const sheet = findSheet(wb, names);
  return sheet ? XLSX.utils.sheet_to_json(sheet, {header:1, defval:"", raw:false}) : [];
}
function selectedPeriod(matrix) {
  for (const row of matrix) {
    const monthIndex = row.findIndex(v => norm(v) === "select month");
    const yearIndex = row.findIndex(v => norm(v) === "select year");
    if (monthIndex >= 0 && yearIndex >= 0) {
      return {month:String(row[monthIndex+1] || ""), year:Number(row[yearIndex+1] || 0)};
    }
  }
  return null;
}
function summaryValue(matrix, label) {
  const wanted = norm(label);
  for (let i=0;i<matrix.length;i++) {
    const row = matrix[i] || [];
    const index = row.findIndex(v => norm(v) === wanted);
    if (index < 0) continue;
    const sameRow = row[index+1];
    if (sameRow !== undefined && sameRow !== "" && Number.isFinite(num(sameRow))) return num(sameRow);
    const nextRow = matrix[i+1] || [];
    if (nextRow[index] !== undefined && nextRow[index] !== "" && Number.isFinite(num(nextRow[index]))) return num(nextRow[index]);
  }
  return null;
}
function dateParts(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return {year:value.getFullYear(), month:value.getMonth()+1, day:value.getDate()};
  }
  const s=String(value ?? "").trim();
  let m=s.match(/^(\\d{1,2})[-/ ]([A-Za-z]{3,})[-/ ](\\d{4})$/);
  if (m) {
    const month=new Date(m[2]+" 1, 2000").getMonth()+1;
    return month ? {day:Number(m[1]),month,year:Number(m[3])} : null;
  }
  const d=new Date(s);
  return Number.isNaN(d.getTime()) ? null : {year:d.getFullYear(),month:d.getMonth()+1,day:d.getDate()};
}
function samePeriod(period, today) {
  return !!period && norm(period.month)===norm(today.monthName) && Number(period.year)===today.year;
}
function get(row, ...keys) {
  const wanted = keys.map(norm);
  const k = Object.keys(row || {}).find(x => wanted.includes(norm(x)));
  return k === undefined ? "" : row[k];
}
function currentDhaka() {
  const p = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Dhaka",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const o = Object.fromEntries(p.map(x=>[x.type,x.value]));
  return {year:Number(o.year),month:Number(o.month),day:Number(o.day),monthName:new Date(Date.UTC(Number(o.year),Number(o.month)-1,1)).toLocaleString("en",{month:"long",timeZone:"UTC"})};
}
async function dropboxToken(env) {
  const body = new URLSearchParams({grant_type:"refresh_token",refresh_token:env.DROPBOX_REFRESH_TOKEN});
  const auth = btoa(env.DROPBOX_APP_KEY + ":" + env.DROPBOX_APP_SECRET);
  const r = await fetch("https://api.dropbox.com/oauth2/token",{method:"POST",headers:{authorization:"Basic "+auth,"content-type":"application/x-www-form-urlencoded"},body});
  if (!r.ok) throw new Error("Dropbox authentication failed ("+r.status+")");
  return (await r.json()).access_token;
}
async function loadWorkbook(token, filename) {
  const r = await fetch("https://content.dropboxapi.com/2/files/download",{method:"POST",headers:{authorization:"Bearer "+token,"Dropbox-API-Arg":JSON.stringify({path:FOLDER+filename})}});
  if (!r.ok) throw new Error("Dropbox file access failed: "+filename+" ("+r.status+")");
  const bytes = await r.arrayBuffer();
  return XLSX.read(bytes,{type:"array",cellDates:true});
}
function monthMatches(value, monthName) { return norm(value) === norm(monthName); }
async function dashboardData(env) {
  const token = await dropboxToken(env);
  const [feeWb, finWb, studentWb, empWb] = await Promise.all([
    loadWorkbook(token,FILES.fee),loadWorkbook(token,FILES.finance),
    loadWorkbook(token,FILES.students),loadWorkbook(token,FILES.employees)
  ]);
  const today = currentDhaka();
  const feeStudents = rowsFromSheet(feeWb,["Students"]);
  const payments = rowsFromSheet(feeWb,["Fee Payments"]);
  const profiles = rowsFromSheet(studentWb,["Student Profile"]);
  const feeTrackerMatrix = matrixFromSheet(feeWb,["Fee Tracker"]);
  const financeDashboardMatrix = matrixFromSheet(finWb,["Dashboard"]);
  const feeTrackerPeriod = selectedPeriod(feeTrackerMatrix);
  const financePeriod = selectedPeriod(financeDashboardMatrix);
  const dueFromTracker = samePeriod(feeTrackerPeriod,today) ? summaryValue(feeTrackerMatrix,"Total Due (monthly fee, with VAT)") : null;
  const expensesFromDashboard = samePeriod(financePeriod,today) ? summaryValue(financeDashboardMatrix,"Total Expenses") : null;
  const expenses = rowsFromSheet(finWb,["Expenses","Expense"]);
  const active = feeStudents.filter(r => {
    const status = norm(get(r,"Status"));
    return status === "" || status === "active";
  });
  const subjectCounts = active.reduce((a,r)=>{
    const s=norm(get(r,"Current Subject","Subject (at enrolment)","Subject"));
    if(s.includes("math")) a.math++;
    if(s.includes("english")) a.english++;
    if(s==="both"){a.math++;a.english++;}
    return a;
  },{math:0,english:0});
  // Collection is cash received this month, not the month the fee was assigned to.
  const collectionRows = payments.filter(r => {
    const d=dateParts(get(r,"Payment Date"));
    return !!d && d.year===today.year && d.month===today.month &&
      ["monthly fee","enrollment fee"].includes(norm(get(r,"Fee Type")));
  });
  const monthlyCollection = collectionRows.reduce((s,r)=>s+num(get(r,"Amount (BDT) incl. VAT","Amount (BDT)","Amount")),0);
  const monthlyExpenses = expenses.reduce((s,r)=>{
    const d=String(get(r,"Date","Expense Date"));
    const match=d.match(/(\d{1,2})[-/ ]([A-Za-z]{3,})[-/ ](\d{4})/);
    if(!match) return s;
    const m=new Date(match[2]+" 1, 2000").getMonth()+1;
    return Number(match[3])===today.year && m===today.month ? s+num(get(r,"Amount (BDT)","Amount")) : s;
  },0);
  const totalStudents = profiles.length || feeStudents.filter(r=>get(r,"Student ID")).length;
  const todayRows = payments.filter(r=>{
    const d=dateParts(get(r,"Payment Date"));
    return !!d && d.year===today.year && d.month===today.month && d.day===today.day;
  });
  const todayCollection=todayRows.reduce((s,r)=>s+num(get(r,"Amount (BDT) incl. VAT","Amount (BDT)","Amount")),0);
  const expenseRecorded=expensesFromDashboard !== null || expenses.length>0;
  return {
    updatedAt:new Date().toISOString(),period:today.monthName+" "+today.year,
    totalStudents:totalStudents||null,activeStudents:active.length||null,
    mathStudents:subjectCounts.math||null,englishStudents:subjectCounts.english||null,
    monthlyCollection:collectionRows.length?monthlyCollection:null,
    dueAmount:dueFromTracker,royalty:collectionRows.length?monthlyCollection*0.42:null,
    monthlyExpenses:expenseRecorded?monthlyExpenses:null,todayCollection:todayRows.length?todayCollection:0,
    source:"Dropbox Excel",notes:{
      dueAmount:dueFromTracker===null ? "Fee Tracker must be set to "+today.monthName+" "+today.year+" to show the current month's due." : "Mapped from Fee Tracker → Total Due (monthly fee, with VAT).",
      expenses:expensesFromDashboard===null && financePeriod ? "Financial Dashboard is set to "+financePeriod.month+" "+financePeriod.year+"; select the current month to show current expenses." : "Mapped from Financial Management → Dashboard → Total Expenses.",
      employees:empWb.SheetNames.length
    }
  };
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      const supplied = request.headers.get("authorization") || "";
      const pass = supplied.startsWith("Bearer ") ? supplied.slice(7) : url.searchParams.get("password");
      if (!env.DASHBOARD_PASSWORD || pass !== env.DASHBOARD_PASSWORD) return json({error:"Unauthorized"},401);
      if (url.pathname === "/api/dashboard") {
        try { return json(await dashboardData(env)); }
        catch(e) { return json({error:e.message || "Dashboard data unavailable"},502); }
      }
      return json({error:"Not found"},404);
    }
    return env.ASSETS.fetch(request);
  }
};
