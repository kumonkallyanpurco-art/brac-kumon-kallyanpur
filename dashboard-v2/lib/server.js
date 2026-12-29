import * as XLSX from "xlsx";
import { createHmac, timingSafeEqual, createCipheriv, createDecipheriv, randomBytes, createHash } from "node:crypto";

export const BOOKS = {
  employees: { file: "BRAC_Kumon_Kallyanpur_Attendance_Leave_Salary_System.xlsx", sheets: ["Employee Master", "Daily Attendance", "Monthly Report", "Salary History"], title: "Attendance, Leave & Salary" },
  students: { file: "Kallyanpur_Student_History_Tracker.xlsx", sheets: ["Student Profile", "Student Database", "Student History", "Class Schedule", "New Students", "Achievements Test"], title: "Student History Tracker" },
  fees: { file: "BRAC_Kumon_Kallyanpur_Monthly_Fee_Tracking.xlsx", sheets: ["Students", "Fee Tracker", "Report", "Daily Collection", "Yearly Summary", "Fee Payments", "No ID Students", "Advance Summary", "Subject Changes", "Fee Rates"], title: "Monthly Fee Tracking" },
  finance: { file: "Kumon_Kallyanpur_Financial_Management.xlsx", sheets: ["Dashboard", "Report", "Income", "Expenses", "Month Expenses", "Royalty"], title: "Financial Management" }
};
const FOLDER = "/Daily Tracker/";
let tokenMemo = null;
let tokenMemoUntil = 0;
let tokenPromise = null;
const workbookMemo = new Map();
const workbookPromises = new Map();
const WORKBOOK_CACHE_MS = 45000;
export function send(res,status,data){res.status(status).setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","no-store");return res.json(data)}
export function cookie(req,name){const raw=req.headers.cookie||"";for(const p of raw.split(";")){const i=p.indexOf("=");if(i>0&&p.slice(0,i).trim()===name)return decodeURIComponent(p.slice(i+1).trim())}return ""}
export function setCookie(res,name,value,maxAge){res.setHeader("Set-Cookie",name+"="+encodeURIComponent(value)+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+maxAge)}
export function clearCookie(res,name){res.setHeader("Set-Cookie",name+"=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0")}
function signature(payload,secret){return createHmac("sha256",secret).update(payload).digest("base64url")}
export function issueToken(role){const secret=process.env.SESSION_SECRET;if(!secret)throw new Error("Server configuration is incomplete.");const payload=Buffer.from(JSON.stringify({role,exp:Math.floor(Date.now()/1000)+43200,iss:"kallyanpur-center"})).toString("base64url");return payload+"."+signature(payload,secret)}
export function getRole(req){const secret=process.env.SESSION_SECRET;const auth=req.headers.authorization||"";const token=auth.startsWith("Bearer ")?auth.slice(7):cookie(req,"kc_session");if(!secret||!token)return null;const parts=token.split(".");if(parts.length!==2)return null;const expected=Buffer.from(signature(parts[0],secret)),actual=Buffer.from(parts[1]);if(expected.length!==actual.length||!timingSafeEqual(expected,actual))return null;try{const p=JSON.parse(Buffer.from(parts[0],"base64url").toString("utf8"));if(p.iss!=="kallyanpur-center"||p.exp<Date.now()/1000||!["admin","instructor"].includes(p.role))return null;return p.role}catch{return null}}
function encKey(){const s=process.env.SESSION_SECRET;if(!s)throw new Error("Server configuration is incomplete.");return createHash("sha256").update(s).digest()}
export function seal(value){const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",encKey(),iv);const body=Buffer.concat([cipher.update(JSON.stringify(value),"utf8"),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),body]).toString("base64url")}
export function unseal(value){try{const b=Buffer.from(value,"base64url");if(b.length<29)return null;const d=createDecipheriv("aes-256-gcm",encKey(),b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]).toString("utf8"))}catch{return null}}
export function oauthRedirectUri(req){const host=req.headers["x-forwarded-host"]||req.headers.host;const proto=req.headers["x-forwarded-proto"]||"https";return proto+"://"+host+"/api/dropbox/callback"}
async function supabaseRequest(path,options={}){
 const url=process.env.SUPABASE_URL,anon=process.env.SUPABASE_ANON_KEY,secret=process.env.DASHBOARD_DATA_SECRET;
 if(!url||!anon||!secret)throw new Error("Secure cloud token storage is not configured.");
 const headers={apikey:anon,Authorization:"Bearer "+anon,"x-kallyanpur-dashboard-secret":secret,...(options.headers||{})};
 const r=await fetch((url.endsWith("/")?url.slice(0,-1):url)+"/rest/v1/"+path,{...options,headers});
 if(!r.ok)throw new Error("Secure Dropbox token storage unavailable ("+r.status+").");
 return r;
}
export async function getStoredDropbox(){
 const r=await supabaseRequest("dashboard_private_config?id=eq.1&select=dropbox_refresh_token,dropbox_access_token,access_expires_at");
 const rows=await r.json();const row=rows?.[0];if(!row)return null;const refresh=unseal(row.dropbox_refresh_token),access=row.dropbox_access_token?unseal(row.dropbox_access_token):null;return {dropbox_refresh_token:refresh?.value||"",dropbox_access_token:access?.value||"",access_expires_at:row.access_expires_at};
}
export async function storeDropboxToken(refresh,access,expires){
 await supabaseRequest("dashboard_private_config?on_conflict=id",{method:"POST",headers:{"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({id:1,dropbox_refresh_token:seal({value:refresh}),dropbox_access_token:seal({value:access}),access_expires_at:expires,updated_at:new Date().toISOString()})});
}
export async function dropboxAccessToken(){
 if(tokenMemo&&Date.now()<tokenMemoUntil)return tokenMemo;
 if(tokenPromise)return tokenPromise;
 tokenPromise=(async()=>{
  const saved=await getStoredDropbox();
  if(!saved?.dropbox_refresh_token)throw new Error("Dropbox has not been connected by the Admin yet.");
  if(saved.dropbox_access_token&&Number(saved.access_expires_at)>Date.now()+60000){
   tokenMemo=saved.dropbox_access_token;tokenMemoUntil=Number(saved.access_expires_at)-60000;return tokenMemo;
  }
  if(!process.env.DROPBOX_APP_KEY)throw new Error("Dropbox App Key is not configured.");
  const body=new URLSearchParams({grant_type:"refresh_token",refresh_token:saved.dropbox_refresh_token,client_id:process.env.DROPBOX_APP_KEY});
  const r=await fetch("https://api.dropbox.com/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||!j.access_token)throw new Error("Dropbox authorization expired. Admin must reconnect Dropbox.");
  const expiry=Date.now()+(j.expires_in||14400)*1000;
  await storeDropboxToken(saved.dropbox_refresh_token,j.access_token,expiry);
  tokenMemo=j.access_token;tokenMemoUntil=expiry-60000;return tokenMemo;
 })();
 try{return await tokenPromise}finally{tokenPromise=null}
}
async function getDropboxFileMetadata(access,path){
 const r=await fetch("https://api.dropboxapi.com/2/files/get_metadata",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({path})});
 if(!r.ok)throw new Error("Dropbox file revision check failed ("+r.status+").");
 return await r.json();
}
async function downloadWorkbook(access,path,expectedRev){
 let lastError=null;
 for(let attempt=0;attempt<2;attempt++){
  const r=await fetch("https://content.dropboxapi.com/2/files/download",{method:"POST",headers:{Authorization:"Bearer "+access,"Dropbox-API-Arg":JSON.stringify({path})}});
  if(!r.ok)throw new Error("Dropbox workbook download failed ("+r.status+").");
  let sourceFileMeta=null;
  try{sourceFileMeta=JSON.parse(r.headers.get("Dropbox-API-Result")||"null")}catch{}
  const bytes=Buffer.from(await r.arrayBuffer());
  if(expectedRev&&sourceFileMeta?.rev!==expectedRev){lastError=new Error("Dropbox workbook changed during download; retrying with the newest revision.");continue}
  const wb=XLSX.read(bytes,{type:"buffer",cellDates:true});
  return {wb,sourceFileMeta,expiresAt:Date.now()+WORKBOOK_CACHE_MS};
 }
 throw lastError||new Error("Unable to obtain a consistent Dropbox workbook revision.");
}
function excelMonthKey(value){
 if(value instanceof Date&&!Number.isNaN(value.getTime()))return value.getUTCFullYear()+"-"+String(value.getUTCMonth()+1).padStart(2,"0");
 if(typeof value==="number"&&Number.isFinite(value)){
  const d=XLSX.SSF.parse_date_code(value);
  if(d)return d.y+"-"+String(d.m).padStart(2,"0");
 }
 const s=String(value??"").trim();
 const m=s.match(/^(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{4})$/i);
 if(m){const names=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];return m[2]+"-"+String(names.indexOf(m[1].slice(0,3).toLowerCase())+1).padStart(2,"0")}
 const d=new Date(s);return Number.isNaN(d.getTime())?"":d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0");
}
function numericCell(sheet,address){
 const v=sheet?.[address]?.v;
 if(typeof v==="number"&&Number.isFinite(v))return v;
 const n=Number(String(v??"").replace(/,/g,"").trim());
 return Number.isFinite(n)?n:0;
}
function setNumericCell(sheet,address,value){
 const cell=sheet[address]||{t:"n"};
 cell.t="n";cell.v=value;if(!cell.z)cell.z="#,##0";delete cell.w;
 cell.w=XLSX.utils.format_cell(cell);sheet[address]=cell;
}
function repairFeeTrackerFormulaCache(wb){
 const fee=wb.Sheets["Fee Tracker"],payments=wb.Sheets["Fee Payments"],noId=wb.Sheets["No ID Students"];
 if(!fee||!payments||!noId)return;
 // Excel formulas on empty No-ID rows explicitly return blank when Student Name is blank.
 // Some overwritten XLSX files retain old cached values for those formula cells.
 for(let row=5;row<=302;row++){
  const name=noId["B"+row]?.v;
  if(name===undefined||name===null||String(name).trim()===""){
   for(const col of ["A","K","L","M","N","O"]){
    const cell=noId[col+row];
    if(cell?.f){cell.v="";cell.w="";cell.t="s";}
   }
  }
 }
 const f8=String(fee.E8?.f||""),f9=String(fee.E9?.f||""),f10=String(fee.E10?.f||"");
 const formulasMatch=f8.includes("'Fee Payments'!$L$")&&f8.includes("'No ID Students'!$M$")&&
  f9.includes("'Fee Payments'!$M$")&&f9.includes("'No ID Students'!$N$")&&
  f10.includes("'Fee Payments'!$G$")&&f10.includes("'No ID Students'!$E$");
 if(!formulasMatch)return;
 const month=String(fee.B2?.v??"").trim().toLowerCase(),year=String(fee.D2?.v??"").trim(),targetMonth=excelMonthKey(fee.M2?.v);
 let paymentExcl=0,paymentVat=0,paymentGross=0,noIdExcl=0,noIdVat=0,noIdGross=0;
 for(let row=5;row<=4003;row++){
  if(String(payments["D"+row]?.v??"").trim().toLowerCase()!=="enrollment fee")continue;
  if(String(payments["E"+row]?.v??"").trim().toLowerCase()!==month)continue;
  if(String(payments["F"+row]?.v??"").trim()!==year)continue;
  paymentExcl+=numericCell(payments,"L"+row);
  paymentVat+=numericCell(payments,"M"+row);
  paymentGross+=numericCell(payments,"G"+row);
 }
 for(let row=5;row<=302;row++){
  if(!targetMonth||excelMonthKey(noId["K"+row]?.v)!==targetMonth)continue;
  noIdExcl+=numericCell(noId,"M"+row);
  noIdVat+=numericCell(noId,"N"+row);
  noIdGross+=numericCell(noId,"E"+row);
 }
 const enrollmentExcl=paymentExcl+noIdExcl,enrollmentVat=paymentVat+noIdVat,enrollmentGross=paymentGross+noIdGross;
 setNumericCell(fee,"E8",enrollmentExcl);setNumericCell(fee,"E9",enrollmentVat);setNumericCell(fee,"E10",enrollmentGross);
 setNumericCell(fee,"G8",numericCell(fee,"C8")+enrollmentExcl);
 setNumericCell(fee,"G9",numericCell(fee,"C9")+enrollmentVat);
 setNumericCell(fee,"G10",numericCell(fee,"C10")+enrollmentGross);
}
export async function readSheet(req,book,sheet,forceRefresh=false){
 const cfg=BOOKS[book];if(!cfg||!cfg.sheets.includes(sheet))throw new Error("Section not available.");
 const access=await dropboxAccessToken();
 const filePath=FOLDER+cfg.file;
 // Check Dropbox's current revision on every read. A time-only cache can serve an old
 // workbook after an overwrite, so the cached workbook is valid only for the exact rev.
 const latestMeta=await getDropboxFileMetadata(access,filePath);
 let cached=workbookMemo.get(book);
 if(forceRefresh||!cached||cached.sourceFileMeta?.rev!==latestMeta.rev){
  if(forceRefresh||cached?.sourceFileMeta?.rev!==latestMeta.rev)workbookMemo.delete(book);
  let pending=workbookPromises.get(book);
  if(!pending){
   pending=downloadWorkbook(access,filePath,latestMeta.rev).then(entry=>{workbookMemo.set(book,entry);return entry});
   workbookPromises.set(book,pending);
  }
  try{cached=await pending}finally{workbookPromises.delete(book)}
 }
 if(cached.sourceFileMeta?.rev!==latestMeta.rev){
  workbookMemo.delete(book);
  throw new Error("Dropbox workbook revision changed while loading. Please retry.");
 }
 const wb=cached.wb;
 if(book==="fees"&&!cached.formulaCacheRepaired){repairFeeTrackerFormulaCache(wb);cached.formulaCacheRepaired=true;}
 const requested=(book==="employees"&&sheet==="Monthly Report")?"Summary":sheet;const actual=wb.SheetNames.find(n=>n.trim().toLowerCase()===requested.trim().toLowerCase());if(!actual&&book==="students"&&sheet==="Achievements Test")return {rows:[["Date","Student Name","Student ID","Subject","Test Level","Achieve Level"]],range:""};if(!actual)throw new Error("The requested sheet was not found in the source workbook.");
 const ws=wb.Sheets[actual];if(!ws||!ws["!ref"])return {rows:[],range:""};
 const range=XLSX.utils.decode_range(ws["!ref"]);range.e.r=Math.min(range.e.r,4999);range.e.c=Math.min(range.e.c,79);
 const rows=XLSX.utils.sheet_to_json(ws,{header:1,defval:"",raw:false,range});
 let attendanceSummary=[];
 if(book==="employees"&&sheet==="Monthly Report"){
  const norm=v=>String(v??"").toLowerCase().replace(/[^a-z0-9]/g,"");
  const master=wb.Sheets["Employee Master"];
  const masterRows=master?XLSX.utils.sheet_to_json(master,{header:1,defval:"",raw:false,range:"A1:Z60"}):[];
  const masterHeaderIndex=masterRows.findIndex(row=>["employeeid","employeename","employeestatus"].every(k=>row.map(norm).includes(k)));
  const activeEmployees=[];
  if(masterHeaderIndex>=0){
   const headers=masterRows[masterHeaderIndex].map(norm);
   const idCol=headers.indexOf("employeeid"),nameCol=headers.indexOf("employeename"),statusCol=headers.indexOf("employeestatus");
   for(const row of masterRows.slice(masterHeaderIndex+1)){
    const id=String(row[idCol]||"").trim().toUpperCase(),name=String(row[nameCol]||"").trim(),status=String(row[statusCol]||"").trim();
    if(/^EMP-\d{3}$/.test(id)&&name&&/^active$/i.test(status))activeEmployees.push({id,name});
   }
  }
  const summaryHeaderIndex=rows.findIndex(row=>["employeeid","employeename","presentdays","absentdays"].every(k=>row.map(norm).includes(k)));
  const summaryHeaders=summaryHeaderIndex>=0?rows[summaryHeaderIndex].map(norm):[];
  const summaryRows=summaryHeaderIndex>=0?rows.slice(summaryHeaderIndex+1):[];
  const leaveCol=summaryHeaders.findIndex(k=>k==="leavetaken"||k==="totalleavetaken");
  for(const employee of activeEmployees){
   const tab=wb.Sheets[employee.id];
   const top=tab?XLSX.utils.sheet_to_json(tab,{header:1,defval:"",raw:false,range:"A1:Z30"}):[];
   const h=top.findIndex(row=>row.map(norm).includes("presentdays")&&row.map(norm).includes("absentdays"));
   let present="0",absent="0",late="0",leave="0";
   if(h>=0){
    const head=top[h].map(norm),vals=top[h+1]||[];
    const get=k=>{const i=head.indexOf(k);return i>=0?String(vals[i]??"0").trim():"0"};
    present=get("presentdays");absent=get("absentdays");late=get("latedays");
   }else if(summaryHeaderIndex>=0){
    const idCol=summaryHeaders.indexOf("employeeid"),record=summaryRows.find(row=>String(row[idCol]||"").trim().toUpperCase()===employee.id);
    if(record){present=String(record[summaryHeaders.indexOf("presentdays")]??"0");absent=String(record[summaryHeaders.indexOf("absentdays")]??"0");}
   }
   if(summaryHeaderIndex>=0&&leaveCol>=0){
    const idCol=summaryHeaders.indexOf("employeeid");
    const record=summaryRows.find(row=>String(row[idCol]||"").trim().toUpperCase()===employee.id);
    if(record)leave=String(record[leaveCol]??"0").trim()||"0";
   }
   attendanceSummary.push({id:employee.id,name:employee.name,present,absent,late,leave});
  }
 }
 return {rows,attendanceSummary,range:ws["!ref"],sourceFileMeta:cached.sourceFileMeta||null};
}
