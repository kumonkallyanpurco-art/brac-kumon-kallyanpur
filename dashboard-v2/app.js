const $=s=>document.querySelector(s);
const state={token:"",role:"",cache:{},activeBook:"",activeSheet:"",periodMode:"month"};
const AUTH_KEY="kallyanpur_dashboard_session_v2";
const VIEW_KEY="kallyanpur_dashboard_view";
function saveView(){try{localStorage.setItem(VIEW_KEY,JSON.stringify({book:state.activeBook,sheet:state.activeSheet,home:!state.activeBook}))}catch{}}
function restoreView(){try{const v=JSON.parse(localStorage.getItem(VIEW_KEY)||"null");if(v&&v.home){state.activeBook="";state.activeSheet="";return}if(v&&bookMeta[v.book]&&bookMeta[v.book].sheets.includes(v.sheet)){state.activeBook=v.book;state.activeSheet=v.sheet}}catch{}}
function saveSession(){try{localStorage.setItem(AUTH_KEY,JSON.stringify({token:state.token,role:state.role,savedAt:Date.now()}))}catch{}}
function clearSession(preserveView=false){state.token="";state.role="";state.cache={};try{localStorage.removeItem(AUTH_KEY);if(!preserveView)localStorage.removeItem(VIEW_KEY)}catch{}}
function restoreSession(){try{const s=JSON.parse(localStorage.getItem(AUTH_KEY)||"null");if(!s||!s.token||!["admin","instructor"].includes(s.role)||Date.now()-Number(s.savedAt)>43200000){clearSession(true);return false}state.token=s.token;state.role=s.role;return true}catch{clearSession(true);return false}}
const bookMeta={employees:{title:"People & Attendance",subtitle:"Team attendance and monthly overview",sheets:["Daily Attendance","Monthly Report"],icon:"◷"},students:{title:"Student Hub",subtitle:"Student records, schedules and admissions",sheets:["Student Profile","New Students"],icon:"◉"},fees:{title:"Fee & Collection",subtitle:"Monthly fee tracking and daily collection",sheets:["Fee Tracker","Report","Daily Collection"],icon:"৳"},finance:{title:"Financial Overview",subtitle:"Center income, expenses and balance",sheets:["Dashboard","Report"],icon:"▥"}};
const money=v=>{const n=number(v);return n===null?"—":"৳ "+n.toLocaleString("en-BD",{maximumFractionDigits:0})};
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function number(v){if(typeof v==="number"&&Number.isFinite(v))return v;const s=String(v??"").replace(/[৳,$,\s]/g,"").replace(/,/g,"");if(!s||!/-?\d/.test(s))return null;const n=Number(s.replace(/[^\d.-]/g,""));return Number.isFinite(n)?n:null}
function cleanRows(rows){return (rows||[]).map(r=>(r||[]).map(x=>String(x??"").trim())).filter(r=>r.some(Boolean))}
function headerIndex(rows){let best=0,score=-1;rows.slice(0,15).forEach((r,i)=>{const filled=r.filter(Boolean).length;const words=r.filter(x=>/[a-z]/i.test(x)).length;const s=filled+words*.4;if(filled>=2&&s>score){score=s;best=i}});return best}
function normalize(rows){const data=cleanRows(rows);if(!data.length)return {headers:[],records:[],raw:[]};const hi=headerIndex(data),headers=data[hi].map((x,i)=>x||"Field "+(i+1));const records=data.slice(hi+1).filter(r=>r.some(Boolean)).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]||""]).filter(([k,v])=>k&&v!=="")));return {headers,records,raw:data,headerRow:hi}}
function keyOf(s){return String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"")}
function findColumn(headers,patterns){return headers.find(h=>patterns.some(p=>keyOf(h).includes(p)))}
function sumColumn(records,headers,patterns){const col=findColumn(headers,patterns);if(!col)return null;const vals=records.map(r=>number(r[col])).filter(v=>v!==null);return vals.length?vals.reduce((a,b)=>a+b,0):null}
function metric(label,value,sub,icon,accent="blue"){return {label,value,sub,icon,accent}}
function renderLogin(){ $("#app").innerHTML='<main class="login-wrap"><section class="login-card"><div class="logo-mark">K</div><p class="eyebrow">KALLYANPUR CENTER</p><h1>Welcome</h1><p class="muted">View the center dashboard. No password is required right now.</p><form id="login-form"><button class="primary" type="submit">Continue to Dashboard <span>→</span></button><p class="error" id="error"></p></form></section><p class="login-foot">Temporary access · View only</p></main>';$("#login-form").addEventListener("submit",login)}
async function login(e){e.preventDefault();const b=$("#login-form button");b.disabled=true;b.textContent="Opening dashboard…";try{const r=await fetch("/api/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({})});const d=await r.json();if(!r.ok)throw Error(d.error||"Unable to open dashboard.");state.token=d.token;state.role="instructor";saveSession();restoreView();renderHome();loadOverview();if(state.activeBook&&state.activeSheet)selectBook(state.activeBook,state.activeSheet)}catch(err){$("#error").textContent=err.message}finally{b.disabled=false;b.innerHTML='Continue to Dashboard <span>→</span>'}}
function api(path){return fetch(path,{headers:{authorization:"Bearer "+state.token}}).then(async r=>{const d=await r.json();if(!r.ok){if(r.status===401){clearSession(true);renderLogin()}throw Error(d.error||"Request failed")}return d})}
async function dropboxStatus(){const el=$("#dropbox-state");if(!el)return;try{const d=await api("/api/dropbox/status");el.textContent=d.connected?"Dropbox connected":"Dropbox not connected";el.className="dropbox-state "+(d.connected?"connected":"disconnected");const b=$("#connect-dropbox");if(b)b.textContent=d.connected?"Reconnect":"Connect Dropbox"}catch{el.textContent="Dropbox status unavailable"}}
async function connectDropbox(){const w=window.open("about:blank","_blank");const b=$("#connect-dropbox");if(b){b.disabled=true;b.textContent="Starting…"}try{const d=await api("/api/dropbox/connect");if(w)w.location=d.authorizationUrl;else window.location=d.authorizationUrl;$("#dropbox-connect-panel").hidden=false;$("#dropbox-code").focus()}catch(e){if(w)w.close();alert(e.message)}finally{if(b){b.disabled=false;b.textContent="Connect Dropbox"}}}
async function exchangeDropboxCode(e){e.preventDefault();const b=$("#dropbox-exchange"),code=$("#dropbox-code").value.trim();if(!code)return;b.disabled=true;b.textContent="Connecting…";try{const r=await fetch("/api/dropbox/exchange",{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+state.token},body:JSON.stringify({code})});const d=await r.json();if(!r.ok)throw Error(d.error||"Dropbox connection failed.");$("#dropbox-connect-panel").hidden=true;$("#dropbox-code").value="";await dropboxStatus();alert("Dropbox connected successfully.");loadOverview()}catch(e){alert(e.message)}finally{b.disabled=false;b.textContent="Verify code"}}
function renderHome(){
const skeleton=Array.from({length:9},() => '<article class="kpi-card skeleton"><span></span><b></b><small></small></article>').join("");
$("#app").innerHTML='<div class="app-shell"><aside class="side-menu" id="side-menu"><div class="side-brand"><div class="logo-mark">K</div><div><p class="eyebrow">KALLYANPUR CENTER</p><b>Center Workspace</b></div><button class="menu-close" id="menu-close" aria-label="Close menu">×</button></div><p class="menu-caption">MAIN MENU</p><button class="side-link active" data-view="home"><span>⌂</span><b>Home Dashboard</b></button><p class="menu-caption">EXCEL WORKBOOKS</p><div class="menu-group"><button class="side-link" data-book="students" aria-expanded="false"><span>◉</span><b>Student Records</b><i>⌄</i></button><div class="menu-submenu" data-submenu="students"><button class="submenu-link" data-book="students" data-sheet="Student Profile">Student Profile</button><button class="submenu-link" data-book="students" data-sheet="New Students">New Students</button></div></div><div class="menu-group"><button class="side-link" data-book="employees" aria-expanded="false"><span>◷</span><b>Employee Attendance & Leave</b><i>⌄</i></button><div class="menu-submenu" data-submenu="employees"><button class="submenu-link" data-book="employees" data-sheet="Daily Attendance">Daily Attendance</button><button class="submenu-link" data-book="employees" data-sheet="Monthly Report">Monthly Report</button></div></div><div class="menu-group"><button class="side-link" data-book="fees" aria-expanded="false"><span>৳</span><b>Fee Management</b><i>⌄</i></button><div class="menu-submenu" data-submenu="fees"><button class="submenu-link" data-book="fees" data-sheet="Fee Tracker">Fee Tracker</button><button class="submenu-link" data-book="fees" data-sheet="Report">Report</button><button class="submenu-link" data-book="fees" data-sheet="Daily Collection">Daily Collection</button></div></div><div class="menu-group"><button class="side-link" data-book="finance" aria-expanded="false"><span>▥</span><b>Financial Management</b><i>⌄</i></button><div class="menu-submenu" data-submenu="finance"><button class="submenu-link" data-book="finance" data-sheet="Dashboard">Dashboard</button><button class="submenu-link" data-book="finance" data-sheet="Report">Report</button></div></div><div class="menu-bottom"><span class="live-dot"></span> Dropbox Excel data <small>Read only</small></div></aside><div class="menu-scrim" id="menu-scrim"></div><div class="main-column"><header class="home-header"><div class="header-left"><button class="menu-toggle" id="menu-toggle" aria-label="Open menu">☰</button><div class="brand"><div class="logo-mark">K</div><div><p class="eyebrow">CENTER DASHBOARD</p><h1>Kallyanpur Center</h1></div></div></div><div class="period-switch" id="period-switch"><button type="button" data-period="month" class="'+(state.periodMode==="month"?"active":"")+'">Monthly</button><button type="button" data-period="all" class="'+(state.periodMode==="all"?"active":"")+'">All-time</button></div>'+(state.role==="admin"?'<button class="quiet assistant-open" id="assistant-open">AI Assistant</button>':'')+'<button class="quiet logout" id="logout">Sign out</button></header><main class="home-only" id="home-view"><section class="kpi-grid" id="kpi-grid">'+skeleton+'</section><p class="updated" id="overview-updated">Loading latest data…</p></main><main class="section-view" id="section-view" hidden><div class="workspace-tabs" id="workspace-tabs"></div><section class="workspace panel" id="workspace"><div class="empty-state compact"><h3>Choose a section</h3><p>Excel information will appear here.</p></div></section></main></div></div>';
const openMenu=()=>{$("#side-menu").classList.add("open");$("#menu-scrim").classList.add("show")};
const closeMenu=()=>{$("#side-menu").classList.remove("open");$("#menu-scrim").classList.remove("show")};
$("#menu-toggle").onclick=openMenu;$("#menu-close").onclick=closeMenu;$("#menu-scrim").onclick=closeMenu;
document.querySelectorAll(".side-link").forEach(b=>b.onclick=()=>{const book=b.dataset.book;if(!book){closeMenu();document.querySelectorAll(".side-link").forEach(x=>x.classList.toggle("active",x===b));$("#home-view").hidden=false;$("#section-view").hidden=true;$("#period-switch").hidden=false;state.activeBook="";state.activeSheet="";saveView();return}const group=b.closest(".menu-group");const opening=!group.classList.contains("expanded");document.querySelectorAll(".menu-group").forEach(g=>{g.classList.remove("expanded");const trigger=g.querySelector(".side-link");if(trigger)trigger.setAttribute("aria-expanded","false")});if(opening){group.classList.add("expanded");b.setAttribute("aria-expanded","true")} });document.querySelectorAll(".submenu-link").forEach(b=>b.onclick=()=>{closeMenu();selectBook(b.dataset.book,b.dataset.sheet)});
$("#logout").onclick=()=>{clearSession();renderLogin()};const ai=$("#assistant-open");if(ai)ai.onclick=openAssistant;document.querySelectorAll("[data-period]").forEach(b=>b.onclick=()=>setPeriodMode(b.dataset.period));
}
function selectBook(book,initialSheet){
state.activeBook=book;const meta=bookMeta[book];if(!meta)return;
document.querySelectorAll(".side-link").forEach(b=>b.classList.toggle("active",b.dataset.book===book));
$("#home-view").hidden=true;$("#section-view").hidden=false;$("#period-switch").hidden=true;
const tabs=$("#workspace-tabs");tabs.innerHTML="";tabs.hidden=true;
const w=$("#workspace");
w.innerHTML=(book==="students"||book==="employees"||book==="fees"?"":'<div class="section-cards">'+meta.sheets.map((s,i)=>'<button class="section-card '+(i===0?"selected":"")+'" data-sheet="'+escapeHtml(s)+'"><span class="section-card-icon">'+["◫","◷","◉"][i%3]+'</span><span><b>'+escapeHtml(s)+'</b><small>View organized summary</small></span><i>→</i></button>').join("")+'</div>')+'<div id="sheet-content" class="sheet-content"><div class="empty-state compact"><div class="empty-symbol">✦</div><h3>Choose a view</h3><p>Information will appear as easy-to-read cards.</p></div></div>';w.querySelectorAll(".section-card").forEach(b=>b.onclick=()=>{w.querySelectorAll(".section-card").forEach(x=>x.classList.remove("selected"));b.classList.add("selected");document.querySelectorAll(".submenu-link").forEach(x=>x.classList.toggle("active",x.dataset.book===book&&x.dataset.sheet===b.dataset.sheet));loadSheet(book,b.dataset.sheet)});const chosen=initialSheet&&meta.sheets.includes(initialSheet)?initialSheet:meta.sheets[0];state.activeSheet=chosen;saveView();const chosenCard=[...w.querySelectorAll(".section-card")].find(x=>x.dataset.sheet===chosen);if(chosenCard)chosenCard.classList.add("selected");document.querySelectorAll(".submenu-link").forEach(x=>x.classList.toggle("active",x.dataset.book===book&&x.dataset.sheet===chosen));loadSheet(book,chosen);
}
function rowsOf(key){return cleanRows(state.cache[key]?.rows||[])}
function rowLastNumericValue(rows,label){
 const target=keyOf(label);
 for(const row of cleanRows(rows)){
  if(keyOf(row[0])!==target)continue;
  const values=row.slice(1).map(number).filter(v=>v!==null);
  return values.length?values[values.length-1]:null;
 }
 return null;
}
function collectionExpectedByToday(period,totalWithVat){
 if(!period||totalWithVat===null)return null;
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Dhaka",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const dueDate=new Date(Date.UTC(period.year,period.month-2,20));
 const dueKey=dueDate.getUTCFullYear()+"-"+String(dueDate.getUTCMonth()+1).padStart(2,"0")+"-"+String(dueDate.getUTCDate()).padStart(2,"0");
 return today>=dueKey?totalWithVat:0;
}
function labelValue(rows,label){const target=keyOf(label);for(let ri=0;ri<rows.length;ri++){const row=rows[ri];for(let ci=0;ci<row.length;ci++){if(keyOf(row[ci])===target){const same=number(row[ci+1]);if(same!==null)return same;for(let rj=ri+1;rj<Math.min(rows.length,ri+4);rj++){const v=number(rows[rj][ci]);if(v!==null)return v;}}}}return null}
function exactRowLabelValue(rows,label){
 const target=keyOf(label);
 for(const row of cleanRows(rows)){
  for(let ci=0;ci<row.length;ci++){
   if(keyOf(row[ci])!==target)continue;
   for(let vi=ci+1;vi<row.length;vi++){
    const value=number(row[vi]);
    if(value!==null)return value;
   }
  }
 }
 return null;
}
function netNewSubjectCount(reportRows,trackerRows,period){
 if(!period)return null;
 const current=labelValue(trackerRows,"Total Subject Count");
 if(current===null)return null;
 const rows=cleanRows(reportRows);
 const monthNames=["January","February","March","April","May","June","July","August","September","October","November","December"];
 const previousMonth=period.month===1?12:period.month-1;
 const previousYear=period.month===1?period.year-1:period.year;
 const monthColName=keyOf("Month"),subjectColName=keyOf("Total subjects");
 const headerAt=rows.findIndex(r=>r.some(v=>keyOf(v)===monthColName)&&r.some(v=>keyOf(v)===subjectColName));
 if(headerAt<0)return null;
 const header=rows[headerAt];
 const monthCol=header.findIndex(v=>keyOf(v)===monthColName);
 const subjectCol=header.findIndex(v=>keyOf(v)===subjectColName);
 const data=rows.slice(headerAt+1);
 const valueFor=m=>{
  const row=data.find(r=>String(r[monthCol]||"").trim().toLowerCase()===monthNames[m-1].toLowerCase());
  return row?number(row[subjectCol]):null;
 };
 const previous=valueFor(previousMonth);
 if(previous===null)return null;
 return current-previous;
}
function tableRecords(rows,required){const i=rows.findIndex(r=>required.every(x=>r.some(v=>keyOf(v)===keyOf(x))));if(i<0)return {headers:[],records:[]};const headers=rows[i].map(v=>String(v||"").trim());const records=[];for(let j=i+1;j<rows.length;j++){const r=rows[j];if(!r.some(Boolean))break;const idCol=headers.findIndex(h=>keyOf(h)==="studentid");if(idCol>=0&&!/^\d{8,}$/.test(String(r[idCol]||"").replace(/\.0$/,"")))continue;records.push(Object.fromEntries(headers.map((h,k)=>[h,r[k]||""]).filter(([h,v])=>h&&v!=="")));}return {headers,records}}
function dailyCollectionAmount(rows){const data=cleanRows(rows);if(!data.length)return null;const table=tableRecords(data,["Date"]);const headers=table.headers,records=table.records;const dateCol=findColumn(headers,["date"]),amountCol=findColumn(headers,["amount","paid","collection","received"]);if(dateCol&&amountCol&&records.length){const now=new Date(),today=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");const sameDay=v=>{const s=String(v||"").trim();let m=s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);if(m)return m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0");m=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);if(m)return m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");const d=new Date(s);return Number.isNaN(d.getTime())?"":d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};const vals=records.filter(r=>sameDay(r[dateCol])===today).map(r=>number(r[amountCol])).filter(v=>v!==null);if(vals.length)return vals.reduce((a,b)=>a+b,0)}return labelValue(data,"Total Collection")??labelValue(data,"Daily Collection")??labelValue(data,"Total Amount")??null}
function dailyCollectionLedgerAmount(rows,noIdRows=[]){
 const fee=tableRecords(rows,["Payment Date","Student ID","Student Name","Fee Type","Amount (BDT)\nincl. VAT"]);
 const dateCol=findColumn(fee.headers,["paymentdate"]),amountCol=findColumn(fee.headers,["amountbdtinclvat"]);
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Dhaka",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const feeTotal=dateCol&&amountCol?fee.records.filter(r=>dateIso(r[dateCol])===today).reduce((s,r)=>s+(number(r[amountCol])||0),0):0;
 const noIdTotal=noIdPaymentRecords(noIdRows).filter(r=>r.date===today).reduce((s,r)=>s+r.amount,0);
 return fee.headers.length||noIdRows.length?feeTotal+noIdTotal:null;
}
function noIdPaymentRecords(rows){
 const data=cleanRows(rows);let at=-1,headers=[];
 for(let i=0;i<Math.min(data.length,35);i++){const h=data[i].map(keyOf);if(h.includes("studentname")&&h.includes("paymentdate")&&h.includes("amountpaidbdt")){at=i;headers=data[i].map(x=>String(x||"").trim());break}}
 if(at<0)return [];
 const idx=(...names)=>headers.findIndex(h=>names.includes(keyOf(h)));
 const c={name:idx("studentname"),date:idx("paymentdate"),amount:idx("amountpaidbdt"),type:idx("paymenttypeauto"),excl:idx("amountexclvatauto"),vat:idx("vatauto")};
 return data.slice(at+1).map(row=>({id:"",name:String(row[c.name]||"").trim(),date:dateIso(row[c.date]),amount:number(row[c.amount]),method:"Not recorded",type:String(row[c.type]||"Enrollment Fee").trim(),withoutVat:number(row[c.excl]),vat:number(row[c.vat])})).filter(r=>r.name&&r.date&&r.amount!==null);
}
function feeLedgerTotals(rows,noIdRows=[]){
 const table=tableRecords(rows,["Payment Date","Student ID","Student Name","Fee Type","Amount (BDT)\nincl. VAT"]);
 const headers=table.headers,records=table.records;
 const sum=patterns=>{const col=findColumn(headers,patterns);return col?records.reduce((s,r)=>s+(number(r[col])||0),0):0};
 const noId=noIdPaymentRecords(noIdRows);
 return {withVat:sum(["amountbdtinclvat"])+noId.reduce((s,r)=>s+r.amount,0),withoutVat:sum(["amountexclvat"])+noId.reduce((s,r)=>s+(r.withoutVat||0),0),vat:sum(["vat"])+noId.reduce((s,r)=>s+(r.vat||0),0)};
}
function financialLedgerTotals(incomeRows,expenseRows){
 const income=tableRecords(incomeRows,["Date","Income Type","Amount (BDT)"]);
 const amountCol=findColumn(income.headers,["amountbdt"]);
 const royaltyCol=findColumn(income.headers,["kumonroyalty"]);
 const revenueCol=findColumn(income.headers,["revenue"]);
 const totalIncome=amountCol?income.records.reduce((s,r)=>s+(number(r[amountCol])||0),0):null;
 const royalty=royaltyCol?income.records.reduce((s,r)=>s+(number(r[royaltyCol])||0),0):null;
 const revenue=revenueCol?income.records.reduce((s,r)=>s+(number(r[revenueCol])||0),0):null;
 const data=cleanRows(expenseRows);let at=-1,headers=[];
 for(let i=0;i<Math.min(data.length,35);i++){const h=data[i].map(keyOf);if(h.includes("date")&&h.includes("category")&&h.includes("salaryyear")&&h.includes("salaryformonth")){at=i;headers=data[i].map(x=>String(x||"").trim());break}}
 let expenseTotal=0;
 if(at>=0){
  const dateCol=headers.findIndex(h=>keyOf(h)==="date"),categoryCol=headers.findIndex(h=>keyOf(h)==="category"),amountCol=headers.findIndex(h=>keyOf(h)==="amountbdt");
  const salaryYearCol=headers.findIndex(h=>keyOf(h)==="salaryyear"),salaryMonthCol=headers.findIndex(h=>keyOf(h)==="salaryformonth");
  const salaryAmountCol=headers.findIndex((h,i)=>i>salaryYearCol&&keyOf(h)==="amountbdt");
  for(const row of data.slice(at+1)){
   if(row[dateCol]&&row[categoryCol]&&amountCol>=0){const n=number(row[amountCol]);if(n!==null)expenseTotal+=n}
   if(row[salaryYearCol]&&row[salaryMonthCol]&&salaryAmountCol>=0){const n=number(row[salaryAmountCol]);if(n!==null)expenseTotal+=n}
  }
 }
 return {income:totalIncome,royalty,revenue,expenses:expenseTotal,net:totalIncome===null||royalty===null?null:totalIncome-royalty-expenseTotal};
}

function selectedFeePeriod(rows){
 const data=cleanRows(rows);const row=data.find(r=>r.some(v=>keyOf(v)==="selectmonth")&&r.some(v=>keyOf(v)==="selectyear"));
 if(!row)return null;
 const mi=row.findIndex(v=>keyOf(v)==="selectmonth"),yi=row.findIndex(v=>keyOf(v)==="selectyear");
 const month=String(row[mi+1]||"").trim(),year=String(row[yi+1]||"").trim();
 const monthNo=month?new Date(month+" 1, 2000").getMonth()+1:0;
 return monthNo&&year.length===4&&Number.isInteger(Number(year))?{month:monthNo,year:Number(year)}:null;
}
function newEnrollmentSubjectCount(rows,period){
 const table=tableRecords(rows,["Student ID","Student Name","Subject","Admission Date"]);
 if(!table.records.length)return null;
 const dateCol=findColumn(table.headers,["admissiondate"]),subjectCol=findColumn(table.headers,["subject"]),excludeCol=findColumn(table.headers,["notcountedinsubjecttotals"]);
 if(!dateCol||!subjectCol)return null;
 let count=0,found=false;
 for(const r of table.records){
  const date=dateIso(r[dateCol]);if(!date)continue;
  const d=new Date(date+"T12:00:00Z");
  if(period&&(d.getUTCFullYear()!==period.year||d.getUTCMonth()+1!==period.month))continue;
  if(excludeCol&&/^yes$/i.test(String(r[excludeCol]||"").trim()))continue;
  const subject=String(r[subjectCol]||"").trim().toLowerCase();
  if(subject==="both"){count+=2;found=true}else if(subject==="math"||subject==="english"){count+=1;found=true}
 }
 return found?count:0;
}
function financialPeriodTotals(rows,period,allMode){
 const table=tableRecords(rows,["Date","Income Type","Amount (BDT)"]);
 const dateCol=findColumn(table.headers,["date"]),royaltyCol=findColumn(table.headers,["kumonroyalty"]),revenueCol=findColumn(table.headers,["revenue"]);
 if(!dateCol||!royaltyCol||!revenueCol||!table.records.length)return {royalty:null,revenue:null};
 let royalty=0,revenue=0,found=false;
 for(const r of table.records){
  const date=dateIso(r[dateCol]);if(!date)continue;
  if(!allMode&&period){const d=new Date(date+"T12:00:00Z");if(d.getUTCFullYear()!==period.year||d.getUTCMonth()+1!==period.month)continue}
  const rv=number(r[revenueCol]),ry=number(r[royaltyCol]);
  if(rv!==null||ry!==null){revenue+=rv||0;royalty+=ry||0;found=true}
 }
 return found?{royalty,revenue}:{royalty:null,revenue:null};
}
function feeTrackerMoneyTotals(rows){
 const data=cleanRows(rows);let at=-1,headers=[];
 for(let i=0;i<Math.min(data.length,40);i++){
  const h=data[i].map(keyOf);
  if(h[0]==="item"&&h.includes("monthlyfee")&&h.includes("enrollmentfeenewstudents")&&h.includes("total")){at=i;headers=h;break}
 }
 const empty={monthlyWithVat:null,enrollmentWithVat:null,totalWithVat:null,monthlyWithoutVat:null,enrollmentWithoutVat:null,totalWithoutVat:null,monthlyVat:null,enrollmentVat:null,totalVat:null};
 if(at<0)return empty;
 const col={monthly:headers.indexOf("monthlyfee"),enrollment:headers.indexOf("enrollmentfeenewstudents"),total:headers.indexOf("total")};
 const find=label=>data.slice(at+1,at+10).find(r=>keyOf(r[0])===keyOf(label))||[];
 const get=(row,index)=>index>=0?number(row[index]):null;
 const fee=find("Fee (excl. VAT)"),vat=find("VAT"),parent=find("Parents pay (Fee + VAT)");
 return {
  monthlyWithVat:get(parent,col.monthly),enrollmentWithVat:get(parent,col.enrollment),totalWithVat:get(parent,col.total),
  monthlyWithoutVat:get(fee,col.monthly),enrollmentWithoutVat:get(fee,col.enrollment),totalWithoutVat:get(fee,col.total),
  monthlyVat:get(vat,col.monthly),enrollmentVat:get(vat,col.enrollment),totalVat:get(vat,col.total)
 };
}
async function setPeriodMode(mode){
 if(!["month","all"].includes(mode))return;state.periodMode=mode;
 document.querySelectorAll("[data-period]").forEach(b=>b.classList.toggle("active",b.dataset.period===mode));
 renderKpis();renderCollectionInsight();
}
function metricsFromCache(){
 const feeRows=rowsOf("fees|Report"),trackerRows=rowsOf("fees|Fee Tracker"),dailyRows=rowsOf("fees|Daily Collection");
 const period=selectedFeePeriod(trackerRows),allMode=state.periodMode==="all";
 const newSubjects=allMode?null:exactRowLabelValue(feeRows,"New subjects this month");
 const financial=financialPeriodTotals(rowsOf("finance|Income"),period,allMode);
 const studentTable=tableRecords(rowsOf("students|Student Profile"),["Student ID","Student Name"]);
 const totalStudents=studentTable.records.length||null;
 const subjectCount=labelValue(trackerRows,"Total Subject Count");
 const activeCol=findColumn(studentTable.headers,["status"]);
 const activeStudents=activeCol?studentTable.records.filter(r=>/^active$/i.test(String(r[activeCol]||"").trim())).length:null;
 const feeTable=tableRecords(trackerRows,["Student ID","Student Name","Subject (this month)","Fee Due (incl. VAT)","Paid","Status"]);
 const statusCol=findColumn(feeTable.headers,["status"]),balanceCol=findColumn(feeTable.headers,["balance","due"]);
 const paidStudents=feeTable.records.length?feeTable.records.filter(r=>/^paid$/i.test(String(r[statusCol]||""))).length:labelValue(trackerRows,"Paid Students");
 const dueStudents=feeTable.records.length?feeTable.records.filter(r=>/partial|unpaid|due/i.test(String(r[statusCol]||""))||(balanceCol&&number(r[balanceCol])>0)).length:(labelValue(trackerRows,"Due Students")??labelValue(trackerRows,"Unpaid Students"));
 const collection=labelValue(feeRows,"Monthly Fee collected (incl. VAT)")??labelValue(trackerRows,"Monthly Fee collected (incl. VAT)");
 const due=labelValue(feeRows,"Balance Due (monthly fee)")??labelValue(trackerRows,"Total Due (monthly fee, with VAT)");
 const collectionRate=labelValue(trackerRows,"Collection Rate")??labelValue(feeRows,"Collection Rate");
 const dailyCollection=dailyCollectionLedgerAmount(rowsOf("fees|Fee Payments"),rowsOf("fees|No ID Students"))??dailyCollectionAmount(dailyRows);
 const monthFeeTotals=feeTrackerMoneyTotals(trackerRows);
 const allFeeTotals=allMode?feeLedgerTotals(rowsOf("fees|Fee Payments"),rowsOf("fees|No ID Students")):{};
 const monthlyCollected=labelValue(feeRows,"Monthly Fee collected (incl. VAT)");
 const enrollmentCollected=rowLastNumericValue(feeRows,"Enrollment Fee (received this month)");
 const actualMonthCollection=monthlyCollected===null&&enrollmentCollected===null?null:(monthlyCollected||0)+(enrollmentCollected||0);
 const expectedMonthCollection=collectionExpectedByToday(period,monthFeeTotals.totalWithVat);
 const collectionDifference=actualMonthCollection===null||expectedMonthCollection===null?null:actualMonthCollection-expectedMonthCollection;
 const totalVat=allMode?allFeeTotals.vat:monthFeeTotals.totalVat;
 const incomeWithoutVat=allMode?allFeeTotals.withoutVat:monthFeeTotals.totalWithoutVat;
 return [
  metric("Active Students This Month",activeStudents===null?"—":activeStudents.toLocaleString("en-BD"),"Student Profile · current Active status","◉","blue"),
  metric("Total Subject Count",subjectCount===null?"—":subjectCount.toLocaleString("en-BD"),"Fee Tracker · selected month","▦","purple"),
  metric("New Enrollment Subject Count",newSubjects===null?"—":newSubjects.toLocaleString("en-BD"),allMode?"Fee Tracker · monthly figure only":"Fee Report · new subjects this month","＋","purple"),
  metric("Total Fee Collection (incl. VAT)",(allMode?allFeeTotals.withVat:actualMonthCollection)===null?"—":money(allMode?allFeeTotals.withVat:actualMonthCollection),allMode?"Actual collection · all-time total":(expectedMonthCollection===null?"Expected by today: —":"Expected by today: "+money(expectedMonthCollection))+(collectionDifference===null?"":" · "+(collectionDifference<0?"Short by ":"Above by ")+money(Math.abs(collectionDifference))),"৳","green"),
  metric("Total Income (excl. VAT)",incomeWithoutVat===null?"—":money(incomeWithoutVat),"Fee Tracker · selected month","↗","blue"),
  metric("Total VAT",totalVat===null?"—":money(totalVat),"Fee Tracker · selected month","＋","orange"),
  metric("Center Revenue",financial.revenue===null?"—":money(financial.revenue),allMode?"Financial Management · all income records":"Financial Management · selected month","↗","blue"),
  metric("Kumon Royalty",financial.royalty===null?"—":money(financial.royalty),allMode?"Financial Management · all income records":"Financial Management · selected month","％","orange")
 ];
}async function loadOverview(){const jobs=[["students","Student Profile"],["finance","Income"],["fees","Fee Tracker"],["fees","Report"],["fees","Daily Collection"],["fees","Fee Payments"],["fees","No ID Students"],["employees","Daily Attendance"]];await Promise.all(jobs.map(async([b,s])=>{try{const d=await api("/api/sheet?book="+b+"&sheet="+encodeURIComponent(s));state.cache[b+"|"+s]=d;renderKpis();renderCollectionInsight()}catch{}}));renderKpis();renderCollectionInsight();const u=$("#overview-updated");if(u)u.textContent="Updated "+new Date().toLocaleTimeString("en-BD",{hour:"numeric",minute:"2-digit"})}
function renderKpis(){const grid=$("#kpi-grid");if(!grid)return;grid.innerHTML=metricsFromCache().map(m=>'<article class="kpi-card '+m.accent+'"><div class="kpi-top"><span>'+m.label+'</span><i>'+m.icon+'</i></div><strong>'+m.value+'</strong><small>'+m.sub+'</small></article>').join("")}
function renderCollectionInsight(){}
function cardRecords(n,book,sheet){const headers=n.headers,records=n.records;const nameCol=findColumn(headers,["studentname","name","employee","instructor","particular","description","item"]);const statusCol=findColumn(headers,["status","attendance"]);const dateCol=findColumn(headers,["date"]);const phoneCol=findColumn(headers,["phone","mobile","contact"]);const amountCols=headers.filter(h=>["amount","fee","paid","due","balance","salary","collection","total"].some(p=>keyOf(h).includes(p)));const useful=headers.filter(h=>h&&records.some(r=>r[h]));if(!records.length)return '<div class="empty-state compact"><div class="empty-symbol">∅</div><h3>No records found</h3><p>This section does not contain any displayable entries.</p></div>';const shown=records.slice(0,250);return '<div class="data-toolbar"><div><b>'+records.length.toLocaleString("en-BD")+' records</b><small>Organized view · '+escapeHtml(sheet)+'</small></div><input class="record-search" id="record-search" placeholder="Search records…" type="search"></div><div class="record-grid" id="record-grid">'+shown.map((r,i)=>{const title=(nameCol&&r[nameCol])||((dateCol&&r[dateCol])||("Record "+(i+1)));const status=statusCol?r[statusCol]:"";return '<article class="record-card"><div class="record-title"><div><span class="record-index">'+String(i+1).padStart(2,"0")+'</span><h4>'+escapeHtml(title)+'</h4></div>'+(status?'<span class="status-pill '+(/active|present|paid|complete/i.test(status)?"positive":/absent|due|inactive|hold/i.test(status)?"warning":"")+'">'+escapeHtml(status)+'</span>':'')+'</div><div class="record-fields">'+useful.filter(h=>h!==nameCol&&h!==statusCol&&r[h]).slice(0,8).map(h=>'<div class="record-field"><span>'+escapeHtml(h)+'</span><b>'+escapeHtml(r[h])+'</b></div>').join("")+'</div>'+(phoneCol&&r[phoneCol]?'<div class="record-foot">Contact · '+escapeHtml(r[phoneCol])+'</div>':'')+'</article>'}).join("")+'</div>'+(records.length>250?'<p class="muted">Showing first 250 records. Search is available within the loaded list.</p>':'')}
function keyValueView(rows){const data=cleanRows(rows);if(!data.length)return "";const pairs=data.filter(r=>r.length>=2&&r[0]&&r[1]!==undefined);if(pairs.length<2)return "";return '<div class="summary-tiles">'+pairs.slice(0,30).map(r=>'<article class="summary-tile"><span>'+escapeHtml(r[0])+'</span><strong>'+escapeHtml(r[1])+'</strong></article>').join("")+'</div>'}
function studentProfileView(rows,historyRows=[],feeTrackerRows=[]){
const data=cleanRows(rows);let headerAt=-1,headers=[];
for(let i=0;i<Math.min(data.length,30);i++){const hs=data[i].map(x=>keyOf(x));const hasName=hs.some(x=>x==="studentname"||x==="name");const hasId=hs.some(x=>x==="studentid"||x==="id");if(hasName&&hasId){headerAt=i;headers=data[i].map((x,j)=>String(x||"Field "+(j+1)).trim());break}}
if(headerAt<0)return "";
const nameCol=headers.find(h=>["studentname","name"].includes(keyOf(h)));
const idCol=headers.find(h=>["studentid","id"].includes(keyOf(h)));
const statusCol=findColumn(headers,["status"]);
const records=data.slice(headerAt+1).map(row=>Object.fromEntries(headers.map((h,i)=>[h,String(row[i]||"").trim()]).filter(([h,v])=>h&&v))).filter(r=>r[nameCol]&&!/^(total|grand total|active students|student name)$/i.test(r[nameCol]));
if(!records.length)return '<div class="empty-state compact"><h3>No student records found</h3><p>Check the Student Profile sheet data.</p></div>';
const active=records.filter(r=>statusCol&&/^active$/i.test(String(r[statusCol]||"").trim())).length;
 const admissionCol=findColumn(headers,["admissiondate"]);
 const admitted=admissionCol?records.filter(r=>Boolean(String(r[admissionCol]||"").trim())).length:records.length;
 const monthKey=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Dhaka",year:"numeric",month:"2-digit"}).format(new Date());
 const admittedThisMonth=admissionCol?records.filter(r=>dateIso(r[admissionCol]).slice(0,7)===monthKey).length:null;
const deactivated=records.filter(r=>statusCol&&/(deactivated|discontinued|inactive|disconnected)/i.test(String(r[statusCol]||""))).length;
 const history=cleanRows(historyRows);let transferIds=new Set();
 for(let i=0;i<Math.min(history.length,40);i++){const h=history[i].map(keyOf);const eventCol=h.findIndex(x=>x.includes("eventtype")||x==="event"||x.includes("changetype"));const idCol=h.findIndex(x=>x==="studentid");if(eventCol>=0&&idCol>=0){for(const row of history.slice(i+1)){const event=String(row[eventCol]||"").toLowerCase(),id=String(row[idCol]||"").trim();if(id&&/transfer\s*out|transfer out|transferred out|transfer/i.test(event))transferIds.add(id)}break}}
 const subjectCount=labelValue(feeTrackerRows,"Total Subject Count");
 return '<section class="student-summary"><article class="student-kpi"><span>Total Students</span><strong>'+records.length.toLocaleString("en-BD")+'</strong><small>Current master records</small></article><article class="student-kpi"><span>Total Admissions</span><strong>'+admitted.toLocaleString("en-BD")+'</strong><small>Admission Date recorded</small></article><article class="student-kpi active"><span>Admitted This Month</span><strong>'+(admittedThisMonth===null?"—":admittedThisMonth.toLocaleString("en-BD"))+'</strong><small>Current Bangladesh month</small></article><article class="student-kpi"><span>Active Students</span><strong>'+active.toLocaleString("en-BD")+'</strong><small>Current status</small></article><article class="student-kpi"><span>Deactivated</span><strong>'+deactivated.toLocaleString("en-BD")+'</strong><small>Inactive / discontinued status</small></article><article class="student-kpi"><span>Transferred</span><strong>'+transferIds.size.toLocaleString("en-BD")+'</strong><small>Unique IDs in Student History</small></article><article class="student-kpi"><span>Total Subject Count</span><strong>'+(subjectCount===null?"—":subjectCount.toLocaleString("en-BD"))+'</strong><small>Fee Tracker selected month</small></article></section><div class="student-directory-head"><div><b>Student Directory</b><small>'+records.length.toLocaleString("en-BD")+' students</small></div><label class="student-search-wrap"><span>⌕</span><input id="student-search" type="search" placeholder="Search student name…" autocomplete="off"></label></div><div class="student-list" id="student-list">'+records.map((r,i)=>{const status=statusCol?r[statusCol]:"";return '<button type="button" class="student-row" data-student-index="'+i+'"><span class="student-avatar">'+escapeHtml(String(r[nameCol]).trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase())+'</span><span class="student-row-main"><b>'+escapeHtml(r[nameCol])+'</b><small>'+(idCol&&r[idCol]?'ID · '+escapeHtml(r[idCol]):'Student record')+'</small></span>'+(status?'<span class="student-status '+(/^active$/i.test(status)?"is-active":"")+'">'+escapeHtml(status)+'</span>':'')+'<span class="student-chevron">›</span></button><section class="student-detail" data-student-detail="'+i+'" hidden><div class="student-detail-grid">'+headers.filter(h=>r[h]).map(h=>'<div class="student-detail-field"><span>'+escapeHtml(h)+'</span><b>'+escapeHtml(r[h])+'</b></div>').join("")+'</div></section>'}).join("")+'</div><p class="student-no-results" id="student-no-results" hidden>No matching student found.</p>';
}
function bindStudentDirectory(){
const search=$("#student-search"),list=$("#student-list"),empty=$("#student-no-results");if(!search||!list)return;
search.addEventListener("input",()=>{const q=search.value.trim().toLowerCase();let visible=0;list.querySelectorAll(".student-row").forEach(row=>{const match=row.textContent.toLowerCase().includes(q);row.hidden=!match;const detail=list.querySelector('[data-student-detail="'+row.dataset.studentIndex+'"]');if(detail)detail.hidden=true;if(match)visible++});if(empty)empty.hidden=visible!==0});
list.addEventListener("click",e=>{const row=e.target.closest(".student-row");if(!row)return;const detail=list.querySelector('[data-student-detail="'+row.dataset.studentIndex+'"]');if(!detail)return;const wasOpen=!detail.hidden;list.querySelectorAll(".student-detail").forEach(x=>x.hidden=true);detail.hidden=wasOpen});
}

function scheduleListView(rows,sheet){
const data=cleanRows(rows);let at=-1,headers=[];
for(let i=0;i<Math.min(data.length,35);i++){const h=data[i].map(keyOf);if(h.includes("studentname")&&h.includes("classtime")&&(h.includes("classdays")||h.includes("startday"))){at=i;headers=data[i].map(x=>String(x||"").trim());break}}
if(at<0)return '<div class="schedule-empty">No student list is available.</div>';
const col=(...names)=>headers.find(h=>names.includes(keyOf(h)));
const nameCol=col("studentname"),dayCol=col("classdays","startday"),timeCol=col("classtime");
const records=data.slice(at+1).map(row=>({name:String(row[headers.indexOf(nameCol)]||"").trim(),day:String(row[headers.indexOf(dayCol)]||"").trim(),time:String(row[headers.indexOf(timeCol)]||"").trim()})).filter(r=>r.name&&!/^(total|grand total|student name)$/i.test(r.name));
const days=[...new Set(records.map(r=>r.day).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
const times=[...new Set(records.map(r=>r.time).filter(Boolean))].sort((a,b)=>{const toMin=v=>{const m=v.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);if(!m)return 0;let h=Number(m[1])%12;if(m[3].toUpperCase()==="PM")h+=12;return h*60+Number(m[2])};return toMin(a)-toMin(b)});
const options=(values,label)=>'<option value="">All '+label+'</option>'+values.map(v=>'<option value="'+escapeHtml(v)+'">'+escapeHtml(v)+'</option>').join("");
return '<section class="schedule-kpis"><article class="student-kpi"><span>Total Class Count</span><strong>'+new Set(records.map(r=>r.day+"|"+r.time).filter(x=>x!=="|")).size.toLocaleString("en-BD")+'</strong><small>Unique class day/time slots</small></article><article class="student-kpi active"><span>Total Students</span><strong>'+records.length.toLocaleString("en-BD")+'</strong><small>From Class Schedule</small></article></section><div class="schedule-list-wrap"><label class="schedule-search"><span>⌕</span><input id="schedule-search" type="search" placeholder="Search student name…" autocomplete="off"></label><div class="schedule-filters"><label class="schedule-filter"><span>Day</span><select id="schedule-day-filter">'+options(days,"days")+'</select></label><label class="schedule-filter"><span>Time</span><select id="schedule-time-filter">'+options(times,"times")+'</select></label></div><div class="schedule-list" id="schedule-list">'+records.map((r,i)=>'<article class="schedule-item" data-name="'+escapeHtml(r.name.toLowerCase())+'" data-day="'+escapeHtml(r.day)+'" data-time="'+escapeHtml(r.time)+'"><span class="schedule-number">'+String(i+1).padStart(2,"0")+'</span><div class="schedule-person"><b>'+escapeHtml(r.name)+'</b><div class="schedule-meta"><span class="schedule-day">◷ '+escapeHtml(r.day||"Day not set")+'</span><span class="schedule-time">'+escapeHtml(r.time||"Time not set")+'</span></div></div></article>').join("")+'</div><p class="schedule-empty" id="schedule-empty" hidden>No matching student found.</p></div>';
}
function bindScheduleSearch(){
const input=$("#schedule-search"),day=$("#schedule-day-filter"),time=$("#schedule-time-filter"),list=$("#schedule-list"),empty=$("#schedule-empty");
if(!list)return;
const apply=()=>{const q=input?input.value.trim().toLowerCase():"",d=day?day.value:"",t=time?time.value:"";let count=0;list.querySelectorAll(".schedule-item").forEach(item=>{const show=item.dataset.name.includes(q)&&(!d||item.dataset.day===d)&&(!t||item.dataset.time===t);item.hidden=!show;if(show)count++});if(empty)empty.hidden=count!==0};
if(input)input.addEventListener("input",apply);
if(day)day.addEventListener("change",apply);
if(time)time.addEventListener("change",apply);
}
function dailyAttendanceView(rows){
const data=cleanRows(rows);let at=-1,headers=[];
for(let i=0;i<Math.min(data.length,40);i++){const h=data[i].map(keyOf);if(h.includes("employeeid")&&h.includes("employeename")&&h.includes("designation")&&h.includes("intime")&&h.includes("outtime")&&h.includes("attendancestatus")){at=i;headers=data[i].map(x=>String(x||"").trim());break}}
if(at<0)return '<div class="empty-state compact"><h3>Attendance data not found</h3><p>Daily Attendance sheet headers could not be identified.</p></div>';
const col=(...names)=>headers.find(h=>names.includes(keyOf(h)));
const idCol=col("employeeid"),nameCol=col("employeename"),designationCol=col("designation"),inCol=col("intime"),outCol=col("outtime"),statusCol=col("attendancestatus"),lateCol=col("latestatus");
const records=data.slice(at+1).map(row=>Object.fromEntries(headers.map((h,i)=>[h,String(row[i]||"").trim()]))).filter(r=>r[idCol]&&r[nameCol]&&!/^total$/i.test(r[idCol]));
const status=r=>String(r[statusCol]||"").trim().toLowerCase();
const isLate=r=>String(lateCol?r[lateCol]:"").trim().toLowerCase().includes("late")||status(r).includes("late");
const present=records.filter(r=>Boolean(String(r[inCol]||"").trim())).length;
const absent=records.filter(r=>status(r)==="absent"&&!String(r[inCol]||"").trim()).length;
const incomplete=records.filter(r=>status(r).includes("incomplete")||(Boolean(String(r[inCol]||"").trim())!==Boolean(String(r[outCol]||"").trim()))).length;
const late=records.filter(isLate).length;
return '<section class="attendance-kpis"><article class="attendance-kpi present"><span>Present Today</span><strong>'+present+'</strong><small>In Time recorded</small></article><article class="attendance-kpi absent"><span>Absent Today</span><strong>'+absent+'</strong><small>Employees absent</small></article><article class="attendance-kpi incomplete"><span>Incomplete</span><strong>'+incomplete+'</strong><small>Only one time recorded</small></article><article class="attendance-kpi late"><span>Late Today</span><strong>'+late+'</strong><small>Late arrivals</small></article></section><div class="attendance-table-head"><div><b>Today\'s Employee Attendance</b><small>'+records.length+' active employees</small></div><span class="attendance-date">'+escapeHtml(new Date().toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}))+'</span></div><div class="attendance-table-wrap"><table class="attendance-table"><thead><tr><th>Employee Name</th><th>Designation</th><th>In Time</th><th>Out Time</th></tr></thead><tbody>'+records.map(r=>{const lateRow=isLate(r);return '<tr class="'+(lateRow?"is-late":"")+'"><td><div class="attendance-employee"><b>'+escapeHtml(r[nameCol])+'</b>'+(lateRow?'<span class="late-tag">LATE</span>':'')+'</div></td><td>'+escapeHtml(r[designationCol]||"—")+'</td><td>'+escapeHtml(r[inCol]||"—")+'</td><td>'+escapeHtml(r[outCol]||"—")+'</td></tr>'}).join("")+'</tbody></table></div>'+(records.length?'':'<p class="muted">No active employees are listed for this date.</p>');
}
function salaryPaymentTotals(rows,period){
 const data=cleanRows(rows);let at=-1,headers=[];
 for(let i=0;i<Math.min(data.length,35);i++){const h=data[i].map(keyOf);if(h.includes("salaryyear")&&h.includes("salaryformonth")&&h.includes("amountbdt")&&h.some(x=>x.includes("paidon"))){at=i;headers=data[i].map(x=>String(x||"").trim());break}}
 if(at<0)return {paid:null,due:null};
 const yearCol=headers.findIndex(h=>keyOf(h)==="salaryyear"),monthCol=headers.findIndex(h=>keyOf(h)==="salaryformonth"),amountCol=headers.findIndex((h,i)=>i>yearCol&&keyOf(h)==="amountbdt"),paidCol=headers.findIndex(h=>keyOf(h).includes("paidon"));
 const match=String(period||"").match(/([A-Za-z]+)\\s+(\\d{4})/),wantedMonth=match?keyOf(match[1]):"",wantedYear=match?match[2]:"";
 let paid=0,due=0,has=false;
 for(const row of data.slice(at+1)){const year=String(row[yearCol]||"").replace(/\\.0$/,"").trim(),month=keyOf(row[monthCol]);if(!year||!month||year!==wantedYear||month!==wantedMonth)continue;const amount=number(row[amountCol]);if(amount===null)continue;has=true;if(String(row[paidCol]||"").trim())paid+=amount;else due+=amount}
 return has?{paid,due}:{paid:null,due:null};
}
function monthlySalaryReportView(rows,attendanceSummary=[],financeExpenseRows=[]){
const data=cleanRows(rows),norm=v=>keyOf(v);
const valueBelow=label=>{for(let r=0;r<data.length;r++){const c=data[r].findIndex(v=>norm(v).includes(label));if(c>=0){const v=data[r+1]?.[c];if(v!==undefined&&v!=="")return v;}}return "—"};
const periodCell=data.flat().find(v=>/salary period/i.test(String(v||"")));
const period=String(periodCell||"").replace(/^.*Salary Period:\s*/i,"").split("|")[0].trim()||"Selected Month";
const cards=[
{label:"Total Active Employees",value:valueBelow("totalactiveemployees"),kind:"people"},
{label:"Total Monthly Salary",value:money(valueBelow("totalmonthlysalary")),kind:"salary"},
{label:"Total Deduction",value:money(valueBelow("totalsalarydeduction")!=="—"?valueBelow("totalsalarydeduction"):valueBelow("totaldeduction")),kind:"deduction"},
{label:"Total Payable Salary",value:money(valueBelow("totalpayablesalary")),kind:"payable"},
{label:"Salary Paid",value:money(salaryPaymentTotals(financeExpenseRows,period).paid),kind:"paid"},
{label:"Salary Due",value:money(salaryPaymentTotals(financeExpenseRows,period).due),kind:"deduction"}
];

const headerAt=data.findIndex(r=>{const h=r.map(norm);return h.some(v=>v.includes("employeeid"))&&h.some(v=>v.includes("employeename"))&&h.some(v=>v.includes("presentdays"))&&h.some(v=>v.includes("absentdays"))});
const header=headerAt>=0?data[headerAt]:[];
const idx=(...keys)=>header.findIndex(v=>keys.some(k=>norm(v).includes(k)));
const c={id:idx("employeeid"),name:idx("employeename"),present:idx("presentdays"),absent:idx("absentdays"),late:idx("latedays"),incomplete:idx("incompletedays"),leave:idx("leavetaken")};
const fromSummary=headerAt>=0?data.slice(headerAt+1).map(r=>({id:String(r[c.id]||"").trim(),name:String(r[c.name]||"").trim(),present:c.present>=0?String(r[c.present]||"0"):"0",absent:c.absent>=0?String(r[c.absent]||"0"):"0",late:c.late>=0?String(r[c.late]||"0"):"—",incomplete:c.incomplete>=0?String(r[c.incomplete]||"0"):"—",leave:c.leave>=0?String(r[c.leave]||"0"):"0"})).filter(e=>/^EMP-\d{3}$/i.test(e.id)&&e.name):[];
const registers=(attendanceSummary||[]).filter(e=>e.id&&e.name);
const periodKey=keyOf(period);
const registersMatch=registers.length>0&&registers.every(e=>e.period&&keyOf(e.period)===periodKey);
const periodMismatch=registers.some(e=>e.period&&keyOf(e.period)!==periodKey);
const source=registersMatch?registers:fromSummary;
const registerPeriods=[...new Set(registers.map(e=>e.period).filter(Boolean))].join(", ");
const periodNote=periodMismatch?'<p class="period-warning">Employee registers are set to '+escapeHtml(registerPeriods||"another period")+', while this Summary is '+escapeHtml(period)+'. Attendance figures are not mixed across different months.</p>':"";
const employeeSummary='<section class="employee-summary"><div class="employee-summary-head"><div><h3>Employee-wise Summary</h3><small>'+source.length+' employees · '+escapeHtml(period)+'</small></div></div>'+periodNote+(source.length?'<div class="employee-summary-table-wrap"><table class="employee-summary-table"><thead><tr><th>Employee</th><th>Present</th><th>Absent</th><th>Leave</th></tr></thead><tbody>'+source.map(e=>'<tr><td><b>'+escapeHtml(e.name)+'</b><small>'+escapeHtml(e.id)+'</small></td><td>'+escapeHtml(e.present||"0")+'</td><td>'+escapeHtml(e.absent||"0")+'</td><td>'+escapeHtml(e.leave||"0")+'</td></tr>').join("")+'</tbody></table></div>':'<p class="muted">Employee-wise details are not available in the loaded Summary sheet.</p>')+'</section>';
return '<div class="salary-report-head"><div><span>EMPLOYEE ATTENDANCE & LEAVE</span><h2>Monthly Report</h2><small>'+escapeHtml(period)+'</small></div><span class="salary-period">'+escapeHtml(period)+'</span></div><section class="salary-kpis">'+cards.map(k=>'<article class="salary-kpi salary-kpi-'+k.kind+'"><span>'+k.label+'</span><strong>'+escapeHtml(String(k.value))+'</strong></article>').join("")+'</section>'+employeeSummary;
}
function feePaymentLedgerView(paymentRows,noIdRows=[]){
 const data=cleanRows(paymentRows||[]);
 const headerAt=data.findIndex(r=>{const h=r.map(keyOf);return h.includes("paymentdate")&&h.includes("studentid")&&h.includes("studentname")&&h.includes("feetype")&&h.includes("feeformonth")&&h.includes("feeforyear")});
 const payments=[];
 if(headerAt>=0){
  const headers=data[headerAt].map(x=>String(x||"").trim());
  const col=(...names)=>headers.findIndex(h=>names.includes(keyOf(h)));
  const c={date:col("paymentdate"),id:col("studentid"),name:col("studentname"),type:col("feetype"),month:col("feeformonth"),year:col("feeforyear"),amount:col("amountbdtinclvat"),method:col("method"),receipt:col("receiptno"),timing:col("paymenttimingauto")};
  for(const row of data.slice(headerAt+1)){
   const date=dateIso(row[c.date]),name=String(row[c.name]||"").trim(),amount=number(row[c.amount]);
   if(!date||!name||amount===null)continue;
   payments.push({date,id:String(row[c.id]||"").trim(),name,type:String(row[c.type]||"").trim(),period:[row[c.month],row[c.year]].filter(Boolean).join(" "),amount,method:String(row[c.method]||"").trim(),receipt:String(row[c.receipt]||"").trim(),timing:String(row[c.timing]||"").trim()});
  }
 }
 for(const r of noIdPaymentRecords(noIdRows||[])){
  if(!payments.some(p=>p.date===r.date&&p.name.toLowerCase()===r.name.toLowerCase()&&p.amount===r.amount&&p.type===r.type))
   payments.push({date:r.date,id:"",name:r.name,type:r.type,period:"",amount:r.amount,method:r.method,receipt:"",timing:""});
 }
 const total=payments.reduce((sum,p)=>sum+p.amount,0);
 return '<section class="fee-payment-ledger"><div class="fee-section-title"><div><b>All Payment Records</b><small>Every payment entry from the Excel Fee Payments sheet</small></div><strong>'+payments.length.toLocaleString("en-BD")+' payments · '+money(total)+'</strong></div><div class="fee-ledger-toolbar"><input id="fee-payment-search" type="search" placeholder="Search student, ID, date or receipt…"><span>Read only · Excel source</span></div><div class="fee-ledger-scroll"><table class="fee-ledger-table"><thead><tr><th>#</th><th>Payment Date</th><th>Student Name</th><th>Student ID</th><th>Fee Type</th><th>Fee For</th><th>Amount (incl. VAT)</th><th>Method</th><th>Receipt No.</th><th>Timing</th></tr></thead><tbody id="fee-payment-rows">'+payments.map((p,i)=>'<tr data-search="'+escapeHtml([p.date,p.id,p.name,p.type,p.period,p.method,p.receipt,p.timing].join(" ").toLowerCase())+'"><td>'+String(i+1)+'</td><td>'+escapeHtml(p.date)+'</td><td><b>'+escapeHtml(p.name)+'</b></td><td>'+escapeHtml(p.id||"—")+'</td><td>'+escapeHtml(p.type||"—")+'</td><td>'+escapeHtml(p.period||"—")+'</td><td class="fee-ledger-amount">'+money(p.amount)+'</td><td>'+escapeHtml(p.method||"—")+'</td><td>'+escapeHtml(p.receipt||"—")+'</td><td>'+escapeHtml(p.timing||"—")+'</td></tr>').join("")+'</tbody></table></div><p class="fee-ledger-empty" id="fee-payment-empty" hidden>No matching payment found.</p></section>';
}
function feeTrackerView(rows,paymentRows=[],noIdRows=[]){
const data=cleanRows(rows);
const norm=v=>keyOf(v);
const findRow=(test,limit=data.length)=>{for(let i=0;i<Math.min(limit,data.length);i++)if(test(data[i].map(norm),data[i]))return i;return -1};
const value=(r,i)=>number(r?.[i]);
const moneyText=v=>v===null||v===undefined?"—":money(v);
const summaryHeader=findRow(h=>h.some(x=>x==="studentsbilled")&&h.some(x=>x==="paidstudents"));
const summaryValues=summaryHeader>=0?data[summaryHeader+1]||[]:[];
const summary={};
if(summaryHeader>=0)data[summaryHeader].forEach((h,i)=>summary[h]=value(summaryValues,i));
const headerAt=findRow(h=>h.includes("studentid")&&h.includes("studentname")&&h.includes("subjectthismonth")&&h.includes("feedueinclvat")&&h.includes("paid")&&h.includes("status"));
if(headerAt<0)return cardRecords(normalize(data),"fees","Fee Tracker");
const headers=data[headerAt].map(x=>String(x||"").trim());
const col=(...names)=>{const wanted=names.map(norm);return headers.findIndex(h=>wanted.includes(norm(h)))};
const c={id:col("Student ID"),name:col("Student Name"),subject:col("Subject (this month)"),fee:col("Fee Due (incl. VAT)"),paid:col("Paid"),due:col("Balance"),status:col("Status"),advance:col("Advance Paid (this month, for later months)"),enrollment:col("Enrollment Fee Paid (to date)")};
const records=data.slice(headerAt+1).map(row=>({row,id:String(row[c.id]||"").trim(),name:String(row[c.name]||"").trim(),subject:String(row[c.subject]||"").trim(),fee:number(row[c.fee]),paid:number(row[c.paid]),due:number(row[c.due]),status:String(row[c.status]||"").trim(),advance:number(row[c.advance]),enrollment:number(row[c.enrollment])})).filter(r=>r.name&&/^\d{8,}$/.test(r.id.replace(/\.0$/,""))&&!/^(total|grand total|subtotal)$/i.test(r.name));
const paymentStatus=r=>{const s=r.status.toLowerCase();if(/^paid$/.test(s))return "Paid";if(/partial/.test(s))return "Partial";if(/unpaid|due/.test(s))return "Unpaid";if(r.paid!==null&&r.fee!==null&&r.paid>=r.fee)return "Paid";if(r.paid!==null&&r.paid>0&&r.due!==null&&r.due>0)return "Partial";if(r.fee!==null&&r.paid!==null&&r.paid<=0&&r.fee>0)return "Unpaid";return "Other"};
const counts={Paid:0,Partial:0,Unpaid:0};records.forEach(r=>{const s=paymentStatus(r);if(counts[s]!==undefined)counts[s]++});
const status=state.feeStudentTab||"";
if(status){
 const shown=records.filter(r=>status==="All"?true:paymentStatus(r)===status);
 const heading=status==="All"?"All Student Entries":status+" Students";
 return '<div class="fee-detail-page"><button class="fee-back" id="fee-detail-back"><span>←</span> Back to Fee Tracker</button><div class="fee-detail-heading"><div><p class="eyebrow">FEE & COLLECTION</p><h2>'+escapeHtml(heading)+'</h2><small>'+shown.length.toLocaleString("en-BD")+' students · Read only</small></div><span class="fee-detail-pill '+status.toLowerCase()+'">'+escapeHtml(status)+'</span></div><div class="fee-directory-head"><div><b>Student List</b><small>Search by name or ID</small></div><input class="fee-search" id="fee-detail-search" type="search" placeholder="Search student name or ID…" autocomplete="off"></div><div class="fee-list-labels"><span>Name</span><span>ID</span><span>Subjects</span><span>Fee</span><span>Paid</span><span>Due</span><span>Advance</span></div><div class="fee-student-list fee-rows" id="fee-detail-list">'+shown.map((r,i)=>'<article class="fee-student-card fee-list-row" data-search="'+escapeHtml([r.name,r.id,r.subject].join(" ").toLowerCase())+'"><div class="fee-cell fee-name-cell"><span class="fee-row-number">'+String(i+1).padStart(2,"0")+'</span><b>'+escapeHtml(r.name)+'</b></div><span class="fee-cell fee-id-cell">'+escapeHtml(r.id)+'</span><span class="fee-cell fee-subject-cell">'+escapeHtml(r.subject||"—")+'</span><span class="fee-cell fee-money-cell">'+escapeHtml(moneyText(r.fee))+'</span><span class="fee-cell fee-done-cell">'+escapeHtml(moneyText(r.paid))+'</span><span class="fee-cell fee-due-cell">'+escapeHtml(moneyText(r.due))+'</span><span class="fee-cell fee-advance-cell">'+escapeHtml(moneyText(r.advance))+'</span></article>').join("")+'</div><p class="fee-no-results" id="fee-detail-empty" hidden>No matching student found.</p></div>';
}
const moneyHeader=findRow(h=>h[0]==="item"&&h.includes("monthlyfee")&&h.includes("enrollmentfeenewstudents"));
const moneyRows={};
if(moneyHeader>=0){for(let i=moneyHeader+1;i<data.length&&i<moneyHeader+8;i++){const label=String(data[i][0]||"").trim().toLowerCase();if(label)moneyRows[label]=data[i]}}
const feeRow=moneyRows["fee (excl. vat)"]||[],vatRow=moneyRows["vat"]||[],parentRow=moneyRows["parents pay (fee + vat)"]||[];
const selectedMonth=(()=>{for(let i=0;i<Math.min(12,data.length);i++){const j=data[i].findIndex(v=>norm(v)==="selectmonth");if(j>=0)return String(data[i][j+1]||"")+" "+String(data[i][j+3]||"")}return "Selected month"})();
const cash=summary["totalcashreceivedbypaymentdate"],due=summary["totalduemonthlyfeewithvat"],advanceId=summary["advancereceivedidstudentsthis month"]??summary["advancereceivedidstudentsthis month".replace(/\s/g,"")],advanceNoId=summary["advancereceivednoidstudentsthis month"],advanceTotal=summary["totaladvancereceivedthismonth"];
const getMoney=(r,i)=>number(r[i]);
const monthFee=getMoney(feeRow,1),enrollFee=getMoney(feeRow,2),totalFee=getMoney(feeRow,3),totalVat=getMoney(vatRow,3),parentsPay=getMoney(parentRow,3),collectedWith=getMoney(parentRow,4),collectedWithout=getMoney(feeRow,4);
const advId=advanceId??summary[Object.keys(summary).find(k=>k.includes("advancereceivedidstudents"))];
const advNo=advanceNoId??summary[Object.keys(summary).find(k=>k.includes("advancereceivednoidstudents"))];
const advAll=advanceTotal??summary[Object.keys(summary).find(k=>k.includes("totaladvancereceived"))];
const billed=summary["studentsbilled"]??records.filter(r=>r.fee!==null&&r.fee>0).length;
return '<section class="fee-payment-overview"><div class="fee-overview-heading"><div><p class="eyebrow">MONTHLY COLLECTION</p><h2>Fee Tracker</h2><small>'+escapeHtml(selectedMonth)+' · Student payment overview</small></div><span class="fee-readonly">Excel · Read only</span></div><section class="fee-financial-summary"><div class="fee-section-title"><div><b>Monthly Fee Summary</b><small>Fee, VAT & parents payable · Excel values</small></div></div><div class="fee-financial-grid"><article class="fee-financial-card"><span>Monthly Fee (excl. VAT)</span><strong>'+moneyText(monthFee)+'</strong></article><article class="fee-financial-card"><span>Enrollment Fee</span><strong>'+moneyText(enrollFee)+'</strong></article><article class="fee-financial-card"><span>Total Fee (excl. VAT)</span><strong>'+moneyText(totalFee)+'</strong></article><article class="fee-financial-card"><span>Total VAT</span><strong>'+moneyText(totalVat)+'</strong></article><article class="fee-financial-card fee-total-payable"><span>Parents Pay (Fee + VAT)</span><strong>'+moneyText(parentsPay)+'</strong></article></div><div class="fee-section-title"><div><b>Monthly Fee Collection</b><small>Monthly fee received</small></div></div><div class="fee-financial-grid fee-collection-grid"><article class="fee-financial-card"><span>Collected — with VAT</span><strong>'+moneyText(collectedWith)+'</strong></article><article class="fee-financial-card"><span>Collected — without VAT</span><strong>'+moneyText(collectedWithout)+'</strong></article></div><div class="fee-section-title"><div><b>Cash & Advance Summary</b><small>Read directly from the selected Excel month</small></div></div><div class="fee-financial-grid"><article class="fee-financial-card"><span>Total Cash Received</span><strong>'+moneyText(cash)+'</strong></article><article class="fee-financial-card"><span>Total Due (monthly fee, with VAT)</span><strong>'+moneyText(due)+'</strong></article><article class="fee-financial-card"><span>Advance — ID Students (this month)</span><strong>'+moneyText(advId)+'</strong></article><article class="fee-financial-card"><span>Advance — No-ID Students (this month)</span><strong>'+moneyText(advNo)+'</strong></article><article class="fee-financial-card fee-total-advance"><span>Total Advance Received (this month)</span><strong>'+moneyText(advAll)+'</strong></article></div></section><div class="fee-section-title fee-student-status-title"><div><b>Student Payment Status</b><small>Tap a KPI to view the complete matching student list</small></div></div><div class="fee-status-kpis">'+[{key:"Paid",label:"PAID",value:counts.Paid,style:"paid"},{key:"Partial",label:"PARTIAL",value:counts.Partial,style:"partial"},{key:"Unpaid",label:"UNPAID",value:counts.Unpaid,style:"unpaid"}].map(k=>'<button class="fee-status-kpi '+k.style+'" data-fee-status="'+k.key+'"><span>'+k.label+'</span><strong>'+k.value.toLocaleString("en-BD")+'</strong><small>Students · View list →</small></button>').join("")+'</div><p class="fee-record-note">'+records.length.toLocaleString("en-BD")+' student entries loaded from Excel · '+billed.toLocaleString("en-BD")+' billed</p></section>'+feePaymentLedgerView(paymentRows,noIdRows);
}
function bindFeeTracker(){
const paymentSearch=$("#fee-payment-search"),paymentRows=$("#fee-payment-rows"),paymentEmpty=$("#fee-payment-empty");if(paymentSearch&&paymentRows)paymentSearch.addEventListener("input",()=>{const q=paymentSearch.value.trim().toLowerCase();let count=0;paymentRows.querySelectorAll("tr").forEach(row=>{const show=row.dataset.search.includes(q);row.hidden=!show;if(show)count++});if(paymentEmpty)paymentEmpty.hidden=count!==0});
const search=$("#fee-search"),list=$("#fee-student-list"),empty=$("#fee-no-results");if(list&&search)search.addEventListener("input",()=>{const q=search.value.trim().toLowerCase();let count=0;list.querySelectorAll(".fee-student-card").forEach(card=>{const show=card.dataset.search.includes(q);card.hidden=!show;if(show)count++});if(empty)empty.hidden=count!==0});
document.querySelectorAll("[data-fee-status]").forEach(btn=>btn.addEventListener("click",()=>{state.feeStudentTab=btn.dataset.feeStatus;const rows=rowsOf("fees|Fee Tracker");const d=state.cache["fees|Fee Tracker"];if(d)renderSheet(d)}));
const back=$("#fee-detail-back");if(back)back.addEventListener("click",()=>{state.feeStudentTab="";const d=state.cache["fees|Fee Tracker"];if(d)renderSheet(d)});
const ds=$("#fee-detail-search"),dl=$("#fee-detail-list"),de=$("#fee-detail-empty");if(ds&&dl)ds.addEventListener("input",()=>{const q=ds.value.trim().toLowerCase();let count=0;dl.querySelectorAll(".fee-student-card").forEach(card=>{const show=card.dataset.search.includes(q);card.hidden=!show;if(show)count++});if(de)de.hidden=count!==0});
}
function dateIso(value){
 const s=String(value??"").trim();if(!s)return "";
 let m=s.match(/^(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})/);if(m)return m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0");
 m=s.match(/^(\\d{1,2})[-/ ]([A-Za-z]{3,})[-/ ](\\d{4})$/);if(m){const mo=new Date(m[2]+" 1, 2000").getMonth()+1;return mo?m[3]+"-"+String(mo).padStart(2,"0")+"-"+m[1].padStart(2,"0"):""}
 m=s.match(/^(\\d{1,2})[-/.](\\d{1,2})[-/.](\\d{4})$/);if(m)return m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");
 const d=new Date(s);return Number.isNaN(d.getTime())?"":d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
}
function excelSheetRows(rows){return (rows||[]).map(r=>(r||[]).map(v=>String(v??"").trim()))}
function excelCell(rows,row,col){return rows[row-1]?.[col-1]||""}
function excelPrintActions(){return '<div class="excel-report-actions"><span>Excel layout · Print ready</span><button type="button" class="primary" id="excel-print-button">Print / Save PDF</button></div>'}
function bindExcelPrint(){const b=$("#excel-print-button");if(b)b.onclick=()=>window.print()}
function excelSectionTitle(label){return '<tr class="excel-section-title"><th colspan="4">'+escapeHtml(label)+'</th></tr>'}

function feeReportView(sourceRows,selectedMonth,selectedYear){
 const rows=excelSheetRows(sourceRows),cell=(r,c)=>excelCell(rows,r,c),v=(r,c)=>escapeHtml(cell(r,c));
 const pairRows=[6,7,8,9,10,11,12].map(r=>'<tr><td colspan="3">'+v(r,1)+'</td><td class="excel-value">'+v(r,5)+'</td></tr>').join("");
 const moneyRows=[16,17,18].map(r=>'<tr class="'+(r===18?"excel-total-row":"")+'"><td>'+v(r,1)+'</td><td class="excel-value">'+v(r,4)+'</td><td class="excel-value">'+v(r,5)+'</td><td class="excel-value">'+v(r,6)+'</td></tr>').join("");
 const collectionRows=[20,21,22].map(r=>'<tr><td colspan="3">'+v(r,1)+'</td><td class="excel-value">'+v(r,5)+'</td></tr>').join("");
 const advanceRows=[26,27,28,29].map(r=>'<tr class="'+(r===28?"excel-total-row":"")+'"><td colspan="3">'+v(r,1)+'</td><td class="excel-value">'+v(r,5)+'</td></tr>').join("");
 const grandRows=[31,32,33].map(r=>'<tr class="'+(r===33?"excel-total-row":"")+'"><td colspan="3">'+v(r,1)+'</td><td class="excel-value">'+v(r,5)+'</td></tr>').join("");
 return excelPrintActions()+'<article class="excel-print-root excel-fee-report"><header class="excel-doc-header"><h1>'+v(1,1)+'</h1><h2>'+v(2,1)+'</h2><p>'+v(3,1)+'</p><div class="excel-period"><span><b>'+v(4,1)+'</b> '+v(4,2)+'</span><span><b>'+v(4,4)+'</b> '+v(4,5)+'</span></div></header><table class="excel-report-table"><tbody>'+excelSectionTitle(cell(5,1))+pairRows+excelSectionTitle(cell(14,1))+'<tr class="excel-column-head"><th>'+v(15,1)+'</th><th>'+v(15,4)+'</th><th>'+v(15,5)+'</th><th>'+v(15,6)+'</th></tr>'+moneyRows+collectionRows+excelSectionTitle(cell(24,1))+'<tr class="excel-column-head"><th colspan="3">'+v(25,1)+'</th><th>'+v(25,5)+'</th></tr>'+advanceRows+grandRows+'</tbody></table><footer class="excel-signatures"><div><span></span><b>'+v(37,1)+'</b></div><div><span></span><b>'+v(37,3)+'</b></div><div><span></span><b>'+v(37,5)+'</b></div></footer></article>';
}
function dailyCollectionExcelView(sourceRows,selectedMonth,selectedYear){
 const rows=excelSheetRows(sourceRows),cell=(r,c)=>excelCell(rows,r,c),v=(r,c)=>escapeHtml(cell(r,c));
 const dataRows=Array.from({length:31},(_,i)=>7+i).filter(r=>cell(r,1)).map(r=>'<tr>'+Array.from({length:9},(_,i)=>'<td class="'+(i>=2&&i<=7?"excel-value":"")+'">'+v(r,i+1)+'</td>').join("")+'</tr>').join("");
 const total='<tr class="excel-total-row">'+Array.from({length:9},(_,i)=>'<td>'+v(38,i+1)+'</td>').join("")+'</tr>';
 const shares='<tr class="excel-share-row">'+Array.from({length:9},(_,i)=>'<td>'+v(39,i+1)+'</td>').join("")+'</tr>';
 return excelPrintActions()+'<article class="excel-print-root excel-daily-collection"><header class="excel-doc-header"><h1>'+v(1,1)+'</h1><h2>'+v(2,1)+'</h2><div class="excel-period"><span><b>'+v(4,1)+'</b> '+v(4,2)+'</span><span><b>'+v(4,3)+'</b> '+v(4,4)+'</span><span class="excel-printed">'+v(4,8)+'</span></div></header><table class="excel-daily-table"><thead><tr>'+Array.from({length:9},(_,i)=>'<th>'+v(6,i+1)+'</th>').join("")+'</tr></thead><tbody>'+dataRows+total+shares+'</tbody></table><p class="excel-footnote">* '+escapeHtml("No-ID student receipts are included in the collection totals.")+'</p><footer class="excel-signatures"><div><span></span><b>'+v(45,1)+'</b></div><div><span></span><b>'+v(45,4)+'</b></div><div><span></span><b>'+v(45,7)+'</b></div></footer></article>';
}
function dailyCollectionView(rows,noIdRows=[]){
 const data=cleanRows(rows);let at=-1,headers=[];
 for(let i=0;i<Math.min(data.length,35);i++){const h=data[i].map(keyOf);if(h.includes("paymentdate")&&h.includes("studentid")&&h.includes("studentname")){at=i;headers=data[i].map(x=>String(x||"").trim());break}}
 const noId=noIdPaymentRecords(noIdRows);
 if(at<0&&!noId.length)return '<div class="empty-state compact"><h3>Payment ledger not available</h3><p>Could not identify Payment Date, Student ID and Student Name columns in Fee Payments or No ID Students.</p></div>';
 const idx=(...names)=>headers.findIndex(h=>names.includes(keyOf(h)));
 const c={date:idx("paymentdate"),id:idx("studentid"),name:idx("studentname"),amount:idx("amountbdtinclvat","amountbdt","amount","paid"),method:idx("paymentmethod","method","paymentmode","paymenttype"),type:idx("feetype")};
 const feeRecords=at<0?[]:data.slice(at+1).map(row=>({date:dateIso(row[c.date]),id:String(row[c.id]||"").trim(),name:String(row[c.name]||"").trim(),amount:number(row[c.amount]),method:String(row[c.method]||"").trim(),type:String(row[c.type]||"").trim()})).filter(r=>r.date&&r.name&&r.amount!==null);
 const records=feeRecords.concat(noId);
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Dhaka",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const selected=state.dailyCollectionDate||today;state.dailyCollectionDate=selected;
 const list=records.filter(r=>r.date===selected),unique=new Set(list.map(r=>r.id||r.name));
 const total=list.reduce((s,r)=>s+r.amount,0),cash=list.filter(r=>/cash/i.test(r.method)).reduce((s,r)=>s+r.amount,0),bank=list.filter(r=>/bank|transfer/i.test(r.method)).reduce((s,r)=>s+r.amount,0),online=list.filter(r=>/online|bkash|bikash|nagad|rocket|card|mobile/i.test(r.method)).reduce((s,r)=>s+r.amount,0),other=Math.max(0,total-cash-bank-online);
 return '<div class="daily-collection-head"><div><p class="eyebrow">PAYMENT DATE · FEE PAYMENTS + NO ID STUDENTS</p><h2>Daily Collection</h2><small>All actual receipts · part-payments included · No-ID provisional receipts included</small></div><label class="daily-date-filter"><span>Select Date</span><input type="date" id="daily-collection-date" value="'+escapeHtml(selected)+'"></label></div><section class="daily-collection-kpis"><article class="student-kpi active"><span>Total Collection</span><strong>'+money(total)+'</strong><small>All payments received on selected date</small></article><article class="student-kpi"><span>Students Paid</span><strong>'+unique.size.toLocaleString("en-BD")+'</strong><small>Unique Student IDs / names</small></article><article class="student-kpi"><span>Cash</span><strong>'+money(cash)+'</strong><small>Cash method</small></article><article class="student-kpi"><span>Bank</span><strong>'+money(bank)+'</strong><small>Bank / transfer</small></article><article class="student-kpi"><span>Online</span><strong>'+money(online)+'</strong><small>Mobile / online / card</small></article>'+(other>0?'<article class="student-kpi"><span>Other / Not Recorded</span><strong>'+money(other)+'</strong><small>Includes No-ID payments without a method</small></article>':'')+'</section><div class="data-toolbar"><div><b>'+list.length.toLocaleString("en-BD")+' payment entries</b><small>Unpaid students are intentionally not shown here.</small></div></div><div class="daily-payment-list">'+list.map((r,i)=>'<article class="daily-payment-row"><span class="schedule-number">'+String(i+1).padStart(2,"0")+'</span><div><b>'+escapeHtml(r.name)+'</b><small>'+escapeHtml(r.id||"No Student ID")+' · '+escapeHtml(r.type||"Payment")+' · '+escapeHtml(r.method||"Method not recorded")+'</small></div><strong>'+money(r.amount)+'</strong></article>').join("")+'</div>'+(list.length?"":'<p class="muted">No payments recorded for this date.</p>');
}
function bindDailyCollection(){
 const input=$("#daily-collection-date");if(input)input.addEventListener("change",()=>{state.dailyCollectionDate=input.value;const d=state.cache["fees|Fee Payments"];if(d)$("#sheet-content").innerHTML=dailyCollectionView(d.rows,state.cache["fees|No ID Students"]?.rows||[]),bindDailyCollection()});
}
function renderSheet(d){const target=$("#sheet-content");if(!target)return;const rows=cleanRows(d.rows);const n=normalize(rows);const kv=keyValueView(rows);let html="";if(d.book==="fees"&&d.sheet==="Report"){html=feeReportView(d.rows)}else if(d.book==="fees"&&d.sheet==="Daily Collection"){html=dailyCollectionExcelView(d.rows)}else if(d.book==="fees"&&d.sheet==="Fee Tracker"){html=feeTrackerView(rows,state.cache["fees|Fee Payments"]?.rows||[],state.cache["fees|No ID Students"]?.rows||[])}else if(d.book==="employees"&&d.sheet==="Daily Attendance"){html=dailyAttendanceView(rows)}else if(d.book==="employees"&&d.sheet==="Monthly Report"){html=monthlySalaryReportView(rows,d.attendanceSummary||[],state.cache["finance|Expenses"]?.rows||[])}else if(d.book==="students"&&(d.sheet==="Class Schedule"||d.sheet==="New Students")){html=scheduleListView(rows,d.sheet)}else if(d.book==="students"&&d.sheet==="Student Profile"){html=studentProfileView(rows,state.cache["students|Student History"]?.rows||[],state.cache["fees|Fee Tracker"]?.rows||[])||cardRecords(n,d.book,d.sheet)}else if(d.sheet==="Dashboard"||d.sheet==="Report"||n.records.length===0){html=kv||cardRecords(n,d.book,d.sheet)}else{html=cardRecords(n,d.book,d.sheet)}target.innerHTML=html;if(d.book==="fees"&&(d.sheet==="Daily Collection"||d.sheet==="Report")){bindExcelPrint();return}if(d.book==="fees"&&d.sheet==="Fee Tracker"){bindFeeTracker();return}if(d.book==="students"&&(d.sheet==="Class Schedule"||d.sheet==="New Students")){bindScheduleSearch();return}if(d.book==="students"&&d.sheet==="Student Profile"){bindStudentDirectory();return}const search=$("#record-search");if(search)search.addEventListener("input",()=>{const q=search.value.toLowerCase();document.querySelectorAll(".record-card").forEach(card=>card.hidden=!card.textContent.toLowerCase().includes(q))})}
async function loadSheet(book,sheet){state.activeSheet=sheet;saveView();const target=$("#sheet-content");if(!target)return;target.innerHTML='<div class="loading-state"><div class="spinner"></div><p>Loading '+escapeHtml(sheet)+'…</p></div>';try{let d=state.cache[book+"|"+sheet];if(!d){d=await api("/api/sheet?book="+encodeURIComponent(book)+"&sheet="+encodeURIComponent(sheet));state.cache[book+"|"+sheet]=d}if(book==="fees"&&sheet==="Fee Tracker"){for(const extra of [["fees","Fee Payments"],["fees","No ID Students"]]){const key=extra[0]+"|"+extra[1];if(!state.cache[key])try{state.cache[key]=await api("/api/sheet?book="+extra[0]+"&sheet="+encodeURIComponent(extra[1]))}catch{}}}if(book==="students"&&sheet==="Student Profile"){for(const extra of [["students","Student History"],["fees","Fee Tracker"]]){const key=extra[0]+"|"+extra[1];if(!state.cache[key])try{state.cache[key]=await api("/api/sheet?book="+extra[0]+"&sheet="+encodeURIComponent(extra[1]))}catch{}}}if(book==="employees"&&sheet==="Monthly Report"&&!state.cache["finance|Expenses"])state.cache["finance|Expenses"]=await api("/api/sheet?book=finance&sheet=Expenses");if(book==="fees"&&sheet==="Daily Collection"){if(!state.cache["fees|Fee Payments"])state.cache["fees|Fee Payments"]=await api("/api/sheet?book=fees&sheet=Fee%20Payments");if(!state.cache["fees|No ID Students"])state.cache["fees|No ID Students"]=await api("/api/sheet?book=fees&sheet=No%20ID%20Students");}d.book=book;renderSheet(d)}catch(e){target.innerHTML='<div class="empty-state compact"><h3>Could not load this section</h3><p>'+escapeHtml(e.message)+'</p></div>'}}
if(restoreSession()){restoreView();renderHome();loadOverview();if(state.activeBook&&state.activeSheet)selectBook(state.activeBook,state.activeSheet)}else{renderLogin()}
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
let assistantPrevious="",assistantPending="",assistantPoll=null;
function openAssistant(){
 if(state.role!=="admin")return;
 let panel=$("#assistant-panel");
 if(!panel){
  panel=document.createElement("aside");panel.id="assistant-panel";panel.className="assistant-panel";
  panel.innerHTML='<div class="assistant-head"><div><p class="eyebrow">ADMIN WORKSPACE</p><h2>Kumon AI Assistant</h2><small>বাংলা · Banglish · English</small></div><button type="button" class="assistant-close" aria-label="Close">×</button></div><div class="assistant-messages" id="assistant-messages"><div class="assistant-welcome">আসসালামু আলাইকুম! Excel থেকে তথ্য জানতে বা কোনো পরিবর্তনের Preview তৈরি করতে বলুন। অনুমোদন ছাড়া Excel পরিবর্তন হবে না।</div></div><div class="assistant-status" id="assistant-status">Admin only · Excel source of truth</div><form class="assistant-composer" id="assistant-form"><input id="assistant-input" maxlength="1000" autocomplete="off" placeholder="আপনার নির্দেশ লিখুন…" required><button type="submit">Send</button></form>';
  document.body.appendChild(panel);
  panel.querySelector(".assistant-close").onclick=()=>{panel.classList.remove("open");if(assistantPoll)clearInterval(assistantPoll);assistantPoll=null};
  $("#assistant-form").onsubmit=async e=>{e.preventDefault();await sendAssistantMessage($("#assistant-input").value)};
 }
 panel.classList.add("open");if(assistantPending)pollAssistant(assistantPending);$("#assistant-input").focus();
}
function assistantBubble(value,who){
 const box=$("#assistant-messages");if(!box)return;
 const el=document.createElement("div");el.className="assistant-bubble "+who;el.textContent=String(value??"");box.appendChild(el);box.scrollTop=box.scrollHeight;
}
async function sendAssistantMessage(value,approveId=""){
 if(state.role!=="admin")return;
 const message=String(value||"").trim();if(!message)return;
 assistantBubble(message,"user");$("#assistant-input").value="";$("#assistant-status").textContent="Excel থেকে তথ্য যাচাই করছি…";
 const button=$("#assistant-form button");button.disabled=true;
 try{
  const body={message,previous_message:assistantPrevious};assistantPrevious=message;
  if(approveId)body.approve_request_id=approveId;
  if(assistantPending)body.pending_request_id=assistantPending;
  const r=await fetch("/api/chat",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+state.token},body:JSON.stringify(body)});
  const d=await r.json();if(!r.ok)throw Error(d.error||"Assistant request failed.");
  if(d.answer)assistantBubble(d.answer,"assistant");
  if(d.pending_request_id){assistantPending=d.pending_request_id;$("#assistant-status").textContent="PC Preview তৈরি হচ্ছে…";pollAssistant(assistantPending)}
  else if(approveId){assistantPending=approveId;$("#assistant-status").textContent="Admin approved · PC worker processing…";pollAssistant(assistantPending)}
  else if(d.mode==="read_only")$("#assistant-status").textContent="Read-only answer · Excel অপরিবর্তিত";
 }catch(e){assistantBubble("তথ্য পাওয়া যায়নি: "+e.message,"assistant");$("#assistant-status").textContent=e.message}
 finally{button.disabled=false;$("#assistant-input").focus()}
}
function pollAssistant(id){
 if(assistantPoll)clearInterval(assistantPoll);
 const check=async()=>{
  if(state.role!=="admin"||!$("#assistant-panel")?.classList.contains("open"))return;
  try{
   const r=await fetch("/api/chat",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+state.token},body:JSON.stringify({action:"status",request_id:id})});
   const d=await r.json();if(!r.ok||!d.request)return;const q=d.request;
   if(q.status==="pending_approval"&&q.preview){
    clearInterval(assistantPoll);assistantPoll=null;
    assistantBubble("Preview তৈরি হয়েছে:\n"+q.workbook+" · "+q.record_key+"\n"+JSON.stringify(q.preview,null,2),"assistant");
    const box=$("#assistant-messages"),wrap=document.createElement("div");wrap.className="assistant-approval";
    const approve=document.createElement("button");approve.textContent="Preview Approve করুন";approve.onclick=async()=>{approve.disabled=true;await sendAssistantMessage("Approve",id)};
    const cancel=document.createElement("button");cancel.textContent="Cancel";cancel.onclick=()=>{assistantPending="";$("#assistant-status").textContent="অনুমোদন দেওয়া হয়নি · Excel অপরিবর্তিত";wrap.remove()};
    wrap.append(approve,cancel);box.appendChild(wrap);box.scrollTop=box.scrollHeight;$("#assistant-status").textContent="Preview ready · Admin approval required";
   }else if(q.status==="completed"){clearInterval(assistantPoll);assistantPoll=null;assistantPending="";assistantBubble("পরিবর্তন সম্পন্ন হয়েছে। Worker status: completed","assistant");$("#assistant-status").textContent="Completed"}
   else if(q.status==="failed"||q.status==="conflict"){clearInterval(assistantPoll);assistantPoll=null;assistantPending="";assistantBubble("Request "+q.status+" · Excel নিরাপদ রাখা হয়েছে।","assistant");$("#assistant-status").textContent="Request "+q.status}
   else $("#assistant-status").textContent=q.status==="approved"||q.status==="processing"?"Admin approved · PC worker processing…":"PC Preview তৈরি হচ্ছে…";
  }catch{$("#assistant-status").textContent="Queue status সাময়িকভাবে পাওয়া যাচ্ছে না।"}
 };
 check();assistantPoll=setInterval(check,5000);
}
