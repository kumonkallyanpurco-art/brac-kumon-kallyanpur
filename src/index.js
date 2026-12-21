import * as XLSX from "xlsx";
import { handleSync } from "./sync.js";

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
  if (!sheet) return [];
  const ref = sheet["!ref"];
  if (!ref) return [];
  const range = XLSX.utils.decode_range(ref);
  range.e.r = Math.min(range.e.r, 9999);
  range.e.c = Math.min(range.e.c, 39);
  return XLSX.utils.sheet_to_json(sheet, {header:1, defval:"", raw:false, range});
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
  const required = ["DROPBOX_APP_KEY","DROPBOX_APP_SECRET","DROPBOX_REFRESH_TOKEN"];
  const missing = required.filter(k => !env[k]);
  if (missing.length) throw new Error("Dropbox setup missing: " + missing.join(", "));
  const body = new URLSearchParams({grant_type:"refresh_token",refresh_token:env.DROPBOX_REFRESH_TOKEN});
  const auth = btoa(env.DROPBOX_APP_KEY + ":" + env.DROPBOX_APP_SECRET);
  const r = await fetch("https://api.dropbox.com/oauth2/token",{method:"POST",headers:{authorization:"Basic "+auth,"content-type":"application/x-www-form-urlencoded"},body});
  const payload = await r.json().catch(()=>({}));
  if (!r.ok) {
    const code = payload.error || "unknown_error";
    const detail = payload.error_description || "";
    throw new Error("Dropbox authentication failed ("+r.status+"): "+code+(detail ? " — "+detail : ""));
  }
  if (!payload.access_token) throw new Error("Dropbox authentication response did not include an access token.");
  return payload.access_token;
}
async function loadWorkbook(token, filename, sheetNames) {
  const r = await fetch("https://content.dropboxapi.com/2/files/download",{method:"POST",headers:{authorization:"Bearer "+token,"Dropbox-API-Arg":JSON.stringify({path:FOLDER+filename})}});
  if (!r.ok) {
    const raw = await r.text().catch(() => "");
    let detail = "";
    try {
      const payload = JSON.parse(raw);
      detail = payload.error_summary || (payload.error && payload.error[".tag"]) || payload.error || "";
    } catch {
      detail = raw.slice(0,180);
    }
    if (typeof detail !== "string") detail = JSON.stringify(detail);
    detail = detail.replace(/[\r\n]+/g," ").slice(0,180);
    throw new Error("Dropbox file access failed: "+filename+" ("+r.status+")"+(detail ? " — "+detail : ""));
  }
  const bytes = await r.arrayBuffer();
  return XLSX.read(bytes,{type:"array",cellDates:true,sheets:sheetNames});
}
function monthMatches(value, monthName) { return norm(value) === norm(monthName); }
function allTables(wb) {
  const out=[];
  for (const name of wb.SheetNames) {
    const matrix=matrixFromSheet(wb,[name]);
    let best=null, scoreBest=0;
    for(let i=0;i<Math.min(matrix.length,35);i++){
      const cells=(matrix[i]||[]).map(norm);
      const score=cells.filter(x=>x && !/^unnamed/.test(x)).length;
      if(score>scoreBest && score>=3){scoreBest=score;best=i;}
    }
    if(best===null) continue;
    const headers=(matrix[best]||[]).map((h,i)=>norm(h)||"column_"+i);
    const rows=[];
    for(let i=best+1;i<matrix.length;i++){
      const vals=matrix[i]||[];
      if(!vals.some(v=>String(v??"").trim())) continue;
      const row={}; headers.forEach((h,j)=>row[h]=vals[j]??"");
      rows.push(row);
    }
    out.push({sheet:name,matrix,headers,rows});
  }
  return out;
}
function findTable(tables, requiredGroups) {
  let best=null, bestScore=0;
  for(const t of tables){
    const h=t.headers;
    const score=requiredGroups.reduce((s,aliases)=>s+(h.some(x=>aliases.some(a=>x===norm(a)||x.includes(norm(a))))?1:0),0);
    if(score>bestScore){bestScore=score;best=t;}
  }
  return bestScore===requiredGroups.length ? best : null;
}
function field(row, aliases) {
  for(const [k,v] of Object.entries(row||{})){
    if(aliases.some(a=>norm(k)===norm(a)||norm(k).includes(norm(a)))) return v;
  }
  return "";
}
function scanSummary(tables, labels) {
  for(const t of tables){
    for(let i=0;i<t.matrix.length;i++){
      const row=t.matrix[i]||[];
      for(let j=0;j<row.length;j++){
        if(labels.some(label=>norm(row[j])===norm(label))){
          const candidates=[row[j+1],(t.matrix[i+1]||[])[j],(t.matrix[i+1]||[])[j+1]];
          for(const v of candidates){
            if(v!==undefined && v!=="" && Number.isFinite(num(v))) return num(v);
          }
        }
      }
    }
  }
  return null;
}
async function readFeeData(token) {
  // Only parse the three tabs used by the dashboard; ignore reports and history tabs.
  const wb = await loadWorkbook(token, FILES.fee, ["Students","Fee Payments","Fee Tracker"]);
  const tables = allTables(wb);
  const paymentTable = findTable(tables,[["payment date"],["fee type"],["amount (bdt)","amount"]]);
  const feeStudentTable = findTable(tables,[["student id"],["student name"],["status"]]);
  const due = scanSummary(tables,["Total Due (monthly fee, with VAT)"]);
  return {payments:paymentTable?.rows||[], students:feeStudentTable?.rows||[], due};
}
async function readFinanceData(token) {
  // The Dashboard and Report tabs are formula-heavy; only Expenses is required here.
  const wb = await loadWorkbook(token, FILES.finance, ["Expenses"]);
  const tables = allTables(wb);
  const expenseTable = findTable(tables,[["date","expense date"],["category"],["amount (bdt)","amount"]]);
  const expenses = expenseTable?.rows || [];
  return {expenses, summary:null};
}
async function dashboardData(env) {
  const token = await dropboxToken(env);
  const today = currentDhaka();

  // Process one workbook at a time to reduce peak memory usage.
  const feeData = await readFeeData(token);
  const financeData = await readFinanceData(token);

  const active = feeData.students.filter(r=>{
    const status=norm(field(r,["current status","status"]));
    return (status===""||status==="active") && field(r,["student id"]) && field(r,["student name"]);
  });
  const subjectCounts=active.reduce((a,r)=>{
    const s=norm(field(r,["current subject","subject (at enrolment)","subject"]));
    if(s.includes("math"))a.math++;
    if(s.includes("english"))a.english++;
    if(s==="both"){a.math++;a.english++;}
    return a;
  },{math:0,english:0});

  const collectionRows=feeData.payments.filter(r=>{
    const d=dateParts(field(r,["payment date"]));
    return d&&d.year===today.year&&d.month===today.month&&
      ["monthly fee","enrollment fee"].includes(norm(field(r,["fee type"])));
  });
  const amount=r=>num(field(r,["amount (bdt) incl. vat","amount (bdt)","amount"]));
  const monthlyCollection=collectionRows.reduce((s,r)=>s+amount(r),0);
  const todayCollection=collectionRows.filter(r=>{
    const d=dateParts(field(r,["payment date"]));
    return d&&d.day===today.day;
  }).reduce((s,r)=>s+amount(r),0);

  const monthlyExpenses=financeData.expenses.reduce((s,r)=>{
    const d=dateParts(field(r,["date","expense date"]));
    return d&&d.year===today.year&&d.month===today.month?s+num(field(r,["amount (bdt)","amount"])):s;
  },0);

  return {
    updatedAt:new Date().toISOString(),period:today.monthName+" "+today.year,
    totalStudents:active.length||null,activeStudents:active.length||null,
    mathStudents:subjectCounts.math||null,englishStudents:subjectCounts.english||null,
    monthlyCollection:collectionRows.length?monthlyCollection:null,
    dueAmount:feeData.due,royalty:collectionRows.length?monthlyCollection*0.42:null,
    monthlyExpenses:financeData.expenses.length?monthlyExpenses:financeData.summary,
    todayCollection,
    source:"Dropbox Excel",
    notes:{
      mapping:"Scans fee, student and finance workbooks sequentially to reduce Worker memory use.",
      payments:collectionRows.length?"Payment table detected":"Payment table not found",
      students:active.length?"Student table detected":"Student table not found",
      expenses:financeData.expenses.length?"Expense table detected":"Expense table not found",
      due:"Detected from Total Due (monthly fee, with VAT)."
    }
  };
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/sync/")) return handleSync(request, env);
    if (url.pathname.startsWith("/api/")) {
      const supplied = request.headers.get("authorization") || "";
      const pass = supplied.startsWith("Bearer ") ? supplied.slice(7) : url.searchParams.get("password");
      if (!env.DASHBOARD_PASSWORD || pass !== env.DASHBOARD_PASSWORD) return json({error:"Unauthorized"},401);
      if (url.pathname === "/api/dashboard") {
        try { return json(await dashboardData(env)); }
        catch(e) { const message = e && typeof e.message === "string" ? e.message : String(e || "Unknown dashboard error"); return json({error:message || "Dashboard data unavailable"},502); }
      }
      return json({error:"Not found"},404);
    }
    return env.ASSETS.fetch(request);
  }
};
