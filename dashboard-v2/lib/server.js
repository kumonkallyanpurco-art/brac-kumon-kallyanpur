import * as XLSX from "xlsx";
import { createHmac, timingSafeEqual, createCipheriv, createDecipheriv, randomBytes, createHash } from "node:crypto";

export const BOOKS = {
  employees: { file: "BRAC_Kumon_Kallyanpur_Attendance_Leave_Salary_System.xlsx", sheets: ["Daily Attendance", "Monthly Report"], title: "Attendance, Leave & Salary" },
  students: { file: "Kallyanpur_Student_History_Tracker.xlsx", sheets: ["Student Profile", "Class Schedule", "New Students"], title: "Student History Tracker" },
  fees: { file: "BRAC_Kumon_Kallyanpur_Monthly_Fee_Tracking.xlsx", sheets: ["Fee Tracker", "Report", "Daily Collection"], title: "Monthly Fee Tracking" },
  finance: { file: "Kumon_Kallyanpur_Financial_Management.xlsx", sheets: ["Dashboard", "Report"], title: "Financial Management", adminOnly: true }
};
const FOLDER = "/Daily Tracker/";
export function send(res,status,data){res.status(status).setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","no-store");return res.json(data)}
export function cookie(req,name){const raw=req.headers.cookie||"";for(const p of raw.split(";")){const i=p.indexOf("=");if(i>0&&p.slice(0,i).trim()===name)return decodeURIComponent(p.slice(i+1).trim())}return ""}
export function setCookie(res,name,value,maxAge){res.setHeader("Set-Cookie",name+"="+encodeURIComponent(value)+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age="+maxAge)}
export function clearCookie(res,name){res.setHeader("Set-Cookie",name+"=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0")}
function signature(payload,secret){return createHmac("sha256",secret).update(payload).digest("base64url")}
export function issueToken(role){const secret=process.env.SESSION_SECRET;if(!secret)throw new Error("Server configuration is incomplete.");const payload=Buffer.from(JSON.stringify({role,exp:Math.floor(Date.now()/1000)+43200,iss:"kallyanpur-center"})).toString("base64url");return payload+"."+signature(payload,secret)}
export function getRole(req){const secret=process.env.SESSION_SECRET;const auth=req.headers.authorization||"";if(!secret||!auth.startsWith("Bearer "))return null;const parts=auth.slice(7).split(".");if(parts.length!==2)return null;const expected=Buffer.from(signature(parts[0],secret)),actual=Buffer.from(parts[1]);if(expected.length!==actual.length||!timingSafeEqual(expected,actual))return null;try{const p=JSON.parse(Buffer.from(parts[0],"base64url").toString("utf8"));if(p.iss!=="kallyanpur-center"||p.exp<Date.now()/1000||!["admin","instructor"].includes(p.role))return null;return p.role}catch{return null}}
function encKey(){const s=process.env.SESSION_SECRET;if(!s)throw new Error("Server configuration is incomplete.");return createHash("sha256").update(s).digest()}
export function seal(value){const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",encKey(),iv);const body=Buffer.concat([cipher.update(JSON.stringify(value),"utf8"),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),body]).toString("base64url")}
export function unseal(value){try{const b=Buffer.from(value,"base64url");if(b.length<29)return null;const d=createDecipheriv("aes-256-gcm",encKey(),b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]).toString("utf8"))}catch{return null}}
export function oauthRedirectUri(req){const host=req.headers["x-forwarded-host"]||req.headers.host;const proto=req.headers["x-forwarded-proto"]||"https";return proto+"://"+host+"/api/dropbox/callback"}
export async function dropboxAccessToken(req){
  const saved=unseal(cookie(req,"kc_dropbox"));
  if(!saved?.refresh_token||!process.env.DROPBOX_APP_KEY)throw new Error("Dropbox has not been connected yet.");
  if(saved.access_token&&saved.expires_at>Date.now()+60000)return saved.access_token;
  const body=new URLSearchParams({grant_type:"refresh_token",refresh_token:saved.refresh_token,client_id:process.env.DROPBOX_APP_KEY});
  const r=await fetch("https://api.dropbox.com/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body});
  const j=await r.json().catch(()=>({}));
  if(!r.ok||!j.access_token)throw new Error("Dropbox connection expired. Please reconnect Dropbox.");
  const next={refresh_token:saved.refresh_token,access_token:j.access_token,expires_at:Date.now()+(j.expires_in||14400)*1000};
  return {token:j.access_token,cookie:seal(next)};
}
export async function readSheet(req,book,sheet){
 const cfg=BOOKS[book];if(!cfg||!cfg.sheets.includes(sheet))throw new Error("Section not available.");
 const auth=await dropboxAccessToken(req);const access=typeof auth==="string"?auth:auth.token;
 const r=await fetch("https://content.dropboxapi.com/2/files/download",{method:"POST",headers:{Authorization:"Bearer "+access,"Dropbox-API-Arg":JSON.stringify({path:FOLDER+cfg.file})}});
 if(!r.ok)throw new Error("Dropbox workbook download failed ("+r.status+").");
 const wb=XLSX.read(Buffer.from(await r.arrayBuffer()),{type:"buffer",cellDates:true});
 const actual=wb.SheetNames.find(n=>n.trim().toLowerCase()===sheet.trim().toLowerCase());if(!actual)throw new Error("The requested sheet was not found in the source workbook.");
 const ws=wb.Sheets[actual];if(!ws||!ws["!ref"])return {rows:[],range:""};
 const range=XLSX.utils.decode_range(ws["!ref"]);range.e.r=Math.min(range.e.r,4999);range.e.c=Math.min(range.e.c,79);
 return {rows:XLSX.utils.sheet_to_json(ws,{header:1,defval:"",raw:false,range}),range:ws["!ref"],auth};
}
