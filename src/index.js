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
function rowsFromSheet(wb, names) {
  const target = wb.SheetNames.find(n => names.some(x => norm(n) === norm(x)));
  if (!target) return [];
  return XLSX.utils.sheet_to_json(wb.Sheets[target], {defval:"", raw:false});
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
  const expenses = rowsFromSheet(finWb,["Expenses","Expense"]);
  const incomeRows = rowsFromSheet(finWb,["Income"]);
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
  const collectionRows = payments.filter(r =>
    monthMatches(get(r,"Fee For Month"),today.monthName) &&
    num(get(r,"Fee For Year"))===today.year &&
    ["monthly fee","enrollment fee"].includes(norm(get(r,"Fee Type")))
  );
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
    const v=get(r,"Payment Date");
    const d=v instanceof Date?v:new Date(String(v));
    return !Number.isNaN(d.getTime()) && d.getFullYear()===today.year && d.getMonth()+1===today.month && d.getDate()===today.day;
  });
  const todayCollection=todayRows.reduce((s,r)=>s+num(get(r,"Amount (BDT) incl. VAT","Amount (BDT)","Amount")),0);
  const expenseRecorded=expenses.length>0;
  return {
    updatedAt:new Date().toISOString(),period:today.monthName+" "+today.year,
    totalStudents:totalStudents||null,activeStudents:active.length||null,
    mathStudents:subjectCounts.math||null,englishStudents:subjectCounts.english||null,
    monthlyCollection:collectionRows.length?monthlyCollection:null,
    dueAmount:null,royalty:collectionRows.length?monthlyCollection*0.42:null,
    monthlyExpenses:expenseRecorded?monthlyExpenses:null,todayCollection:todayRows.length?todayCollection:0,
    source:"Dropbox Excel",notes:{dueAmount:"Due calculation needs the workbook's fee report structure to be mapped.",employees:empWb.SheetNames.length}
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
