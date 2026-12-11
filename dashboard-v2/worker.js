import * as XLSX from "xlsx";

const BOOKS = {
  employees: {
    file: "BRAC_Kumon_Kallyanpur_Attendance_Leave_Salary_System.xlsx",
    sheets: ["Daily Attendance", "Monthly Report"]
  },
  students: {
    file: "Kallyanpur_Student_History_Tracker.xlsx",
    sheets: ["Student Profile", "Class Schedule", "New Students"]
  },
  fees: {
    file: "BRAC_Kumon_Kallyanpur_Monthly_Fee_Tracking.xlsx",
    sheets: ["Fee Tracker", "Report", "Daily Collection"]
  },
  finance: {
    file: "Kumon_Kallyanpur_Financial_Management.xlsx",
    sheets: ["Dashboard", "Report"],
    adminOnly: true
  }
};
const FOLDER = "/Daily Tracker/";
const cors = {"access-control-allow-origin":"same-origin","access-control-allow-headers":"authorization,content-type","access-control-allow-methods":"GET,POST,OPTIONS","vary":"Origin"};
function reply(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store",...cors}})}
function b64url(bytes){let s="";for(const b of new Uint8Array(bytes))s+=String.fromCharCode(b);return btoa(s).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_")}
function fromB64url(s){return Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")+"===".slice((s.length+3)%4)),c=>c.charCodeAt(0))}
async function hmac(secret,data){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return b64url(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(data)))}
async function issueToken(role,env){const payload=b64url(new TextEncoder().encode(JSON.stringify({role,exp:Math.floor(Date.now()/1000)+60*60*12,iss:"kallyanpur-center"})));const sig=await hmac(env.SESSION_SECRET,payload);return payload+"."+sig}
async function getRole(request,env){const h=request.headers.get("authorization")||"";if(!h.startsWith("Bearer "))return null;const token=h.slice(7).split(".");if(token.length!==2)return null;const expected=await hmac(env.SESSION_SECRET,token[0]);if(expected!==token[1])return null;try{const p=JSON.parse(new TextDecoder().decode(fromB64url(token[0])));if(p.iss!=="kallyanpur-center"||p.exp<Date.now()/1000||!["admin","instructor"].includes(p.role))return null;return p.role}catch{return null}}
async function getDropboxToken(env){for(const k of ["DROPBOX_APP_KEY","DROPBOX_APP_SECRET","DROPBOX_REFRESH_TOKEN","SESSION_SECRET"])if(!env[k])throw new Error("Server configuration missing: "+k);const body=new URLSearchParams({grant_type:"refresh_token",refresh_token:env.DROPBOX_REFRESH_TOKEN});const auth=btoa(env.DROPBOX_APP_KEY+":"+env.DROPBOX_APP_SECRET);const r=await fetch("https://api.dropbox.com/oauth2/token",{method:"POST",headers:{authorization:"Basic "+auth,"content-type":"application/x-www-form-urlencoded"},body});const j=await r.json().catch(()=>({}));if(!r.ok||!j.access_token)throw new Error("Dropbox authentication failed ("+r.status+"). Check Dropbox credentials and refresh token.");return j.access_token}
async function readBook(token,key){const cfg=BOOKS[key];if(!cfg)throw new Error("Unknown workbook");const r=await fetch("https://content.dropboxapi.com/2/files/download",{method:"POST",headers:{authorization:"Bearer "+token,"Dropbox-API-Arg":JSON.stringify({path:FOLDER+cfg.file})}});if(!r.ok)throw new Error("Dropbox could not download "+cfg.file+" ("+r.status+").");const wb=XLSX.read(await r.arrayBuffer(),{type:"array",cellDates:true,sheets:cfg.sheets});return {cfg,wb}}
function getSheetData(wb,name){const actual=wb.SheetNames.find(n=>n.trim().toLowerCase()===name.trim().toLowerCase());if(!actual)return null;const ws=wb.Sheets[actual];if(!ws||!ws["!ref"])return {name:actual,headers:[],rows:[],range:""};const range=XLSX.utils.decode_range(ws["!ref"]);range.e.r=Math.min(range.e.r,4999);range.e.c=Math.min(range.e.c,79);const matrix=XLSX.utils.sheet_to_json(ws,{header:1,defval:"",raw:false,range});return {name:actual,rows:matrix,range:ws["!ref"]}}
export default {
 async fetch(request,env){
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  const url=new URL(request.url);
  if(url.pathname==="/api/login"&&request.method==="POST"){
   let body;try{body=await request.json()}catch{return reply({error:"Invalid request."},400)}
   const role=body.role==="admin"?"admin":"instructor";const expected=role==="admin"?env.DASHBOARD_ADMIN_PASSWORD:env.DASHBOARD_INSTRUCTOR_PASSWORD;
   if(!expected||typeof body.password!=="string"||body.password.length>200||body.password!==expected)return reply({error:"Incorrect login details."},401);
   return reply({token:await issueToken(role,env),role,expiresIn:43200});
  }
  if(url.pathname.startsWith("/api/")){
   const role=await getRole(request,env);if(!role)return reply({error:"Please sign in again."},401);
   if(url.pathname==="/api/workbooks")return reply({workbooks:Object.entries(BOOKS).filter(([k,v])=>!v.adminOnly||role==="admin").map(([key,v])=>({key,title:key==="employees"?"Attendance, Leave & Salary":key==="students"?"Student History Tracker":key==="fees"?"Monthly Fee Tracking":"Financial Management",sheets:v.sheets}))});
   if(url.pathname==="/api/sheet"){
    const key=url.searchParams.get("book"),sheet=url.searchParams.get("sheet"),cfg=BOOKS[key];
    if(!cfg||!cfg.sheets.includes(sheet))return reply({error:"Section not available."},404);
    if(cfg.adminOnly&&role!=="admin")return reply({error:"Admin access required."},403);
    try{const token=await getDropboxToken(env);const {wb}=await readBook(token,key);const data=getSheetData(wb,sheet);if(!data)return reply({error:"The requested sheet was not found in the source workbook."},404);return reply({book:key,sheet:data.name,rows:data.rows,range:data.range,updatedAt:new Date().toISOString(),source:"Dropbox-synced Excel"})}catch(e){return reply({error:e.message||"Unable to load Excel data."},502)}
   }
   return reply({error:"Not found."},404)
  }
  return env.ASSETS.fetch(request);
 }
};
