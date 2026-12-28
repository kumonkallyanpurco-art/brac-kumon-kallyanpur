const $=s=>document.querySelector(s);
const state={token:"",role:"",cache:{},activeBook:"",activeSheet:"",feeStudentTab:"",period:currentBangladeshPeriod(),financePeriod:null,financeRoyaltyPeriod:null,dailyIncomeDate:currentBangladeshDate()};
const VIEW_KEY="kallyanpur_dashboard_view";
function saveView(){try{localStorage.setItem(VIEW_KEY,JSON.stringify({book:state.activeBook,sheet:state.activeSheet,home:!state.activeBook,feeStudentTab:state.feeStudentTab||""}))}catch{}}
function restoreView(){try{const v=JSON.parse(localStorage.getItem(VIEW_KEY)||"null");if(v&&v.home){state.activeBook="";state.activeSheet="";state.feeStudentTab="";return}if(v&&bookMeta[v.book]&&bookMeta[v.book].sheets.includes(v.sheet)){state.activeBook=v.book;state.activeSheet=v.sheet;state.feeStudentTab=["All","Paid","Partial","Unpaid"].includes(v.feeStudentTab)?v.feeStudentTab:""}}catch{}}
const bookMeta={employees:{title:"People & Attendance",subtitle:"Team attendance and monthly overview",sheets:["Daily Attendance","Monthly Report"],icon:"◷"},students:{title:"Student Hub",subtitle:"Student records, schedules and admissions",sheets:["Student Profile","New Students"],icon:"◉"},fees:{title:"Fee & Collection",subtitle:"Monthly fee tracking and daily collection",sheets:["Fee Tracker","Report","Daily Collection"],icon:"৳"},finance:{title:"Financial Management",subtitle:"Financial overview and monthly expenses",sheets:["Dashboard","Monthly Expenses","Royalty"],icon:"▥"}};
const money=v=>{const n=number(v);return n===null?"—":"৳ "+n.toLocaleString("en-US",{maximumFractionDigits:0})};
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function number(v){if(typeof v==="number"&&Number.isFinite(v))return v;const s=String(v??"").replace(/[৳,$,\s]/g,"").replace(/,/g,"");if(!s||!/-?\d/.test(s))return null;const n=Number(s.replace(/[^\d.-]/g,""));return Number.isFinite(n)?n:null}
function cleanRows(rows){return (rows||[]).map(r=>(r||[]).map(x=>String(x??"").trim())).filter(r=>r.some(Boolean))}
function headerIndex(rows){let best=0,score=-1;rows.slice(0,15).forEach((r,i)=>{const filled=r.filter(Boolean).length;const words=r.filter(x=>/[a-z]/i.test(x)).length;const s=filled+words*.4;if(filled>=2&&s>score){score=s;best=i}});return best}
function normalize(rows){const data=cleanRows(rows);if(!data.length)return {headers:[],records:[],raw:[]};const hi=headerIndex(data),headers=data[hi].map((x,i)=>x||"Field "+(i+1));const records=data.slice(hi+1).filter(r=>r.some(Boolean)).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]||""]).filter(([k,v])=>k&&v!=="")));return {headers,records,raw:data,headerRow:hi}}
function keyOf(s){return String(s||"").toLowerCase().replace(/[^a-z0-9]/g,"")}
function findColumn(headers,patterns){return headers.find(h=>patterns.some(p=>keyOf(h).includes(p)))}
function sumColumn(records,headers,patterns){const col=findColumn(headers,patterns);if(!col)return null;const vals=records.map(r=>number(r[col])).filter(v=>v!==null);return vals.length?vals.reduce((a,b)=>a+b,0):null}
function metric(label,value,sub,icon,accent="blue"){return {label,value,sub,icon,accent}}
function api(path){return fetch(path,{credentials:"same-origin"}).then(async r=>{const d=await r.json();if(!r.ok){if(r.status===401){state.role="";state.cache={};renderLogin()}throw Error(d.error||"Request failed")}return d})}
function renderLogin(){
 $("#app").innerHTML='<main class="login-screen"><section class="login-card"><div class="logo-mark">K</div><p class="eyebrow">KALLYANPUR CENTER</p><h1>Center Workspace</h1><p class="login-subtitle">Sign in to access the BRAC Kumon dashboard.</p><form id="login-form"><label>Access type<select id="login-role"><option value="admin">Admin</option><option value="instructor">Instructor</option></select></label><label>Password<input id="login-password" type="password" autocomplete="current-password" required maxlength="256" placeholder="Enter your password"></label><button class="primary" type="submit">Sign in <span>→</span></button><p class="login-error" id="login-error" role="alert"></p></form><p class="login-foot">Authorized center staff only</p></section></main>';
 $("#login-form").addEventListener("submit",login);
}
async function login(e){
 e.preventDefault();const button=$("#login-form button"),role=$("#login-role").value,password=$("#login-password").value;
 button.disabled=true;button.textContent="Signing in…";$("#login-error").textContent="";
 try{
  const r=await fetch("/api/login",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({role,password})});
  const d=await r.json();if(!r.ok)throw Error(d.error||"Unable to sign in.");
  state.role=d.role;state.cache={};restoreView();renderHome();loadOverview();if(state.activeBook&&state.activeSheet)selectBook(state.activeBook,state.activeSheet);
 }catch(err){$("#login-error").textContent=err.message;$("#login-password").value="";$("#login-password").focus()}
 finally{if(button){button.disabled=false;button.innerHTML='Sign in <span>→</span>'}}
}
async function logout(){
 try{await fetch("/api/logout",{method:"POST",credentials:"same-origin"})}catch{}
 state.role="";state.token="";state.cache={};renderLogin();
}

async function dropboxStatus(){const el=$("#dropbox-state");if(!el)return;try{const d=await api("/api/dropbox/status");el.textContent=d.connected?"Dropbox connected":"Dropbox not connected";el.className="dropbox-state "+(d.connected?"connected":"disconnected");const b=$("#connect-dropbox");if(b)b.textContent=d.connected?"Reconnect":"Connect Dropbox"}catch{el.textContent="Dropbox status unavailable"}}
async function connectDropbox(){if(state.role!=="admin")return;const w=window.open("about:blank","_blank");const b=$("#connect-dropbox");if(b){b.disabled=true;b.textContent="Starting…"}try{const d=await api("/api/dropbox/connect");if(w)w.location=d.authorizationUrl;else window.location=d.authorizationUrl;$("#dropbox-connect-panel").hidden=false;$("#dropbox-code").focus()}catch(e){if(w)w.close();alert(e.message)}finally{if(b){b.disabled=false;b.textContent="Connect Dropbox"}}}
async function exchangeDropboxCode(e){e.preventDefault();if(state.role!=="admin")return;const b=$("#dropbox-exchange"),code=$("#dropbox-code").value.trim();if(!code)return;b.disabled=true;b.textContent="Connecting…";try{const r=await fetch("/api/dropbox/exchange",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({code})});const d=await r.json();if(!r.ok)throw Error(d.error||"Dropbox connection failed.");$("#dropbox-connect-panel").hidden=true;$("#dropbox-code").value="";await dropboxStatus();alert("Dropbox connected successfully.");loadOverview()}catch(e){alert(e.message)}finally{b.disabled=false;b.textContent="Verify code"}}
function renderHome(){
const skeleton=Array.from({length:9},() => '<article class="kpi-card skeleton"><span></span><b></b><small></small></article>').join("");
$("#app").innerHTML='<div class="app-shell"><aside class="side-menu" id="side-menu"><div class="side-brand"><div class="logo-mark">K</div><div><p class="eyebrow">KALLYANPUR CENTER</p><b>Center Workspace</b></div><button class="menu-close" id="menu-close" aria-label="Close menu">×</button></div><p class="menu-caption">MAIN MENU</p><button class="side-link active" data-view="home"><span>⌂</span><b>Home Dashboard</b></button>'+(state.role==="admin"?'<button class="side-link system-ai-link" data-view="ai"><span>✦</span><b>System AI</b><i>Admin</i></button>':'')+'<p class="menu-caption">EXCEL WORKBOOKS</p><div class="menu-group"><button class="side-link" data-book="students" aria-expanded="false"><span>◉</span><b>Student Records</b><i>⌄</i></button><div class="menu-submenu" data-submenu="students"><button class="submenu-link" data-book="students" data-sheet="Student Profile">Student Profile</button><button class="submenu-link" data-book="students" data-sheet="New Students">New Students</button></div></div><div class="menu-group"><button class="side-link" data-book="employees" aria-expanded="false"><span>◷</span><b>Employee Attendance & Leave</b><i>⌄</i></button><div class="menu-submenu" data-submenu="employees"><button class="submenu-link" data-book="employees" data-sheet="Daily Attendance">Daily Attendance</button><button class="submenu-link" data-book="employees" data-sheet="Monthly Report">Monthly Report</button></div></div><div class="menu-group"><button class="side-link" data-book="fees" aria-expanded="false"><span>৳</span><b>Fee Management</b><i>⌄</i></button><div class="menu-submenu" data-submenu="fees"><button class="submenu-link" data-book="fees" data-sheet="Fee Tracker">Fee Tracker</button><button class="submenu-link" data-book="fees" data-sheet="Daily Collection">Daily Collection</button></div></div><div class="menu-group"><button class="side-link" data-book="finance" aria-expanded="false"><span>▥</span><b>Financial Management</b><i>⌄</i></button><div class="menu-submenu" data-submenu="finance"><button class="submenu-link" data-book="finance" data-sheet="Dashboard">Dashboard</button><button class="submenu-link" data-book="finance" data-sheet="Monthly Expenses">Monthly Expenses</button><button class="submenu-link" data-book="finance" data-sheet="Royalty">Royalty</button></div></div><div class="menu-bottom"><span class="live-dot"></span> Dropbox Excel data <small>Read only</small></div></aside><div class="menu-scrim" id="menu-scrim"></div><div class="main-column"><header class="home-header"><div class="header-left"><button class="menu-toggle" id="menu-toggle" aria-label="Open menu">☰</button><div class="brand" id="home-brand"><div class="logo-mark">K</div><div><p class="eyebrow">CENTER DASHBOARD</p><h1>Kallyanpur Center</h1></div></div><div class="section-page-title" id="section-page-title" hidden><p class="eyebrow">KALLYANPUR CENTER</p><h1 id="section-page-name">Student Profile</h1></div></div><div class="period-filters" id="period-switch"><label><span>Month</span><select id="period-month">'+Array.from({length:12},(_,i)=>'<option value="'+(i+1)+'"'+(state.period.month===i+1?" selected":"")+' >'+monthName(i+1)+'</option>').join("")+'</select></label><label><span>Year</span><select id="period-year"><option value="'+state.period.year+'">'+state.period.year+'</option></select></label></div><span class="bangladesh-clock" id="bangladesh-clock" aria-live="off"></span><span class="role-badge">'+(state.role==="admin"?"Admin":"Instructor · View only")+'</span><button type="button" class="quiet logout" id="logout">Sign out</button></header><main class="home-only" id="home-view"><section class="kpi-grid" id="kpi-grid">'+skeleton+'</section><section class="daily-income-panel" id="daily-income-panel"><div class="daily-income-heading"><div><p class="eyebrow">COLLECTION OVERVIEW</p><h2>Daily Income</h2><small>Payment Date · VAT included</small></div><label class="daily-income-date"><span>Select date</span><input type="date" id="daily-income-date" value="'+state.dailyIncomeDate+'"></label></div><div id="daily-income-content"><p class="updated">Loading daily income…</p></div></section><p class="updated" id="overview-updated">Loading latest data…</p></main><main class="section-view" id="section-view" hidden><div class="workspace-tabs" id="workspace-tabs"></div><section class="workspace panel" id="workspace"><div class="empty-state compact"><h3>Choose a section</h3><p>Excel information will appear here.</p></div></section></main><main class="ai-view" id="ai-view" hidden><section class="ai-panel"><div class="ai-panel-head"><div><p class="eyebrow">ADMIN WORKSPACE</p><h2>System AI</h2><p>Ask questions about the center\u2019s Excel workbooks in Bangla or English.</p></div><span class="ai-status"><i></i> Excel-connected</span></div><div class="ai-safety-note">Read-only assistant · Uses workbook values as recorded in Excel · No workbook changes are made</div><div class="ai-messages" id="ai-messages" aria-live="polite"></div><div class="ai-quick-prompts"><button type="button" data-ai-prompt="এই মাসের Fee Tracker অনুযায়ী collection ও due বুঝিয়ে দাও।">Fee collection</button><button type="button" data-ai-prompt="Student Taif-এর রেকর্ডগুলো Excel থেকে খুঁজে দেখাও।">Find a student</button><button type="button" data-ai-prompt="Financial Management-এর Royalty sheet-এর তথ্য বুঝিয়ে দাও।">Royalty details</button><button type="button" data-ai-prompt="এই মাসের employee attendance ও salary report বুঝিয়ে দাও।">Attendance & salary</button></div><form class="ai-composer" id="ai-form"><textarea id="ai-input" rows="2" maxlength="2000" placeholder="তোমার প্রশ্ন লিখো… (Bangla / Banglish / English)" required></textarea><button class="primary" id="ai-send" type="submit">Send <span>↑</span></button></form><p class="ai-footnote">AI answers are based on the selected live Excel sheets. If a sheet is missing or data is incomplete, it will say so.</p></section></main></div></div>';
updateBangladeshDate();
bindSystemAI();
const logoutButton=$("#logout");if(logoutButton)logoutButton.onclick=logout;
const monthSelect=$("#period-month"),yearSelect=$("#period-year"),dailyDate=$("#daily-income-date");if(monthSelect)monthSelect.onchange=()=>{state.period.month=Number(monthSelect.value);renderKpis();renderCollectionInsight()};if(yearSelect)yearSelect.onchange=()=>{state.period.year=Number(yearSelect.value);renderKpis();renderCollectionInsight()};if(dailyDate)dailyDate.onchange=()=>{state.dailyIncomeDate=dailyDate.value||currentBangladeshDate();renderDailyIncome()};
const openMenu=()=>{$("#side-menu").classList.add("open");$("#menu-scrim").classList.add("show")};
const closeMenu=()=>{$("#side-menu").classList.remove("open");$("#menu-scrim").classList.remove("show")};
$("#menu-toggle").onclick=openMenu;$("#menu-close").onclick=closeMenu;$("#menu-scrim").onclick=closeMenu;
document.querySelectorAll(".side-link").forEach(b=>b.onclick=()=>{const book=b.dataset.book;if(!book){closeMenu();if(b.dataset.view==="ai"){openSystemAI();return}document.querySelectorAll(".side-link").forEach(x=>x.classList.toggle("active",x===b));$("#home-view").hidden=false;$("#section-view").hidden=true;$("#ai-view").hidden=true;$("#period-switch").hidden=false;$("#home-brand").hidden=false;$("#section-page-title").hidden=true;$("#bangladesh-clock").hidden=false;$(".logout").hidden=false;state.activeBook="";state.activeSheet="";saveView();return}const group=b.closest(".menu-group");const opening=!group.classList.contains("expanded");document.querySelectorAll(".menu-group").forEach(g=>{g.classList.remove("expanded");const trigger=g.querySelector(".side-link");if(trigger)trigger.setAttribute("aria-expanded","false")});if(opening){group.classList.add("expanded");b.setAttribute("aria-expanded","true")} });document.querySelectorAll(".submenu-link").forEach(b=>b.onclick=()=>{closeMenu();selectBook(b.dataset.book,b.dataset.sheet)});

}

const aiState={messages:[],busy:false};
function openSystemAI(){
 if(state.role!=="admin")return;
 $("#side-menu")?.classList.remove("open");$("#menu-scrim")?.classList.remove("show");
 document.querySelectorAll(".side-link").forEach(x=>x.classList.toggle("active",x.dataset.view==="ai"));
 $("#home-view").hidden=true;$("#section-view").hidden=true;$("#ai-view").hidden=false;
 $("#period-switch").hidden=true;$("#home-brand").hidden=true;$("#section-page-title").hidden=false;
 $("#section-page-name").textContent="System AI";$("#bangladesh-clock").hidden=true;$(".logout").hidden=false;
 state.activeBook="";state.activeSheet="";
 renderSystemAI();
 const input=$("#ai-input");if(input)input.focus();
}
function renderSystemAI(){
 const host=$("#ai-messages");if(!host)return;
 if(!aiState.messages.length){
  host.innerHTML='<div class="ai-welcome"><div class="ai-welcome-icon">✦</div><h3>কী জানতে চাও?</h3><p>আমি Dropbox-এর Master Excel workbook থেকে তথ্য খুঁজে বুঝিয়ে দিতে পারি। Bangla, Banglish বা English-এ প্রশ্ন করো।</p><small>আমি Excel-এর হিসাব নিজে থেকে বদলাব বা নতুন formula বানাব না।</small></div>';
  return;
 }
 host.innerHTML=aiState.messages.map(m=>'<article class="ai-message '+(m.role==="user"?"user":"assistant")+'"><div class="ai-message-label">'+(m.role==="user"?"You":"System AI")+'</div><div class="ai-message-body">'+escapeHtml(m.text).replace(/\n/g,"<br>")+'</div>'+(m.sources?.length?'<div class="ai-sources">'+m.sources.map(s=>'<span>'+escapeHtml(s)+'</span>').join("")+'</div>':"")+'</article>').join("");
 host.scrollTop=host.scrollHeight;
}
async function sendSystemAI(question){
 if(state.role!=="admin"||aiState.busy)return;
 const q=String(question||"").trim();if(!q)return;
 aiState.messages.push({role:"user",text:q});aiState.busy=true;renderSystemAI();
 const input=$("#ai-input"),send=$("#ai-send");if(input)input.value="";if(send){send.disabled=true;send.textContent="Thinking…"}
 const pending={role:"assistant",text:"Excel workbook পরীক্ষা করছি…"};aiState.messages.push(pending);renderSystemAI();
 try{
  const r=await fetch("/api/assistant",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},body:JSON.stringify({question:q,history:aiState.messages.filter(m=>m!==pending).slice(-8).map(m=>({role:m.role,text:m.text}))})});
  const d=await r.json();if(!r.ok)throw Error(d.error||"System AI request failed.");
  pending.text=d.answer||"এই প্রশ্নের নির্ভরযোগ্য উত্তর পাওয়া যায়নি।";pending.sources=d.sources||[];
 }catch(e){pending.text="দুঃখিত, উত্তর তৈরি করা যায়নি: "+e.message}
 finally{aiState.busy=false;if(send){send.disabled=false;send.innerHTML='Send <span>↑</span>'}renderSystemAI();if(input)input.focus()}
}
function bindSystemAI(){
 const form=$("#ai-form"),input=$("#ai-input");
 if(form)form.onsubmit=e=>{e.preventDefault();sendSystemAI(input?.value)};
 document.querySelectorAll("[data-ai-prompt]").forEach(b=>b.onclick=()=>sendSystemAI(b.dataset.aiPrompt));
}

function selectBook(book,initialSheet){
state.activeBook=book;const meta=bookMeta[book];if(!meta)return;
document.querySelectorAll(".side-link").forEach(b=>b.classList.toggle("active",b.dataset.book===book));
$("#home-view").hidden=true;$("#section-view").hidden=false;$("#ai-view").hidden=true;$("#period-switch").hidden=true;$("#home-brand").hidden=true;$("#section-page-title").hidden=false;$("#bangladesh-clock").hidden=true;$(".logout").hidden=true;$("#section-page-name").textContent=initialSheet||meta.title;
const tabs=$("#workspace-tabs");tabs.innerHTML="";tabs.hidden=true;
const w=$("#workspace");
w.innerHTML=(book==="students"||book==="employees"||book==="fees"||book==="finance"?"":'<div class="section-cards">'+meta.sheets.map((s,i)=>'<button class="section-card '+(i===0?"selected":"")+'" data-sheet="'+escapeHtml(s)+'"><span class="section-card-icon">'+["◫","◷","◉"][i%3]+'</span><span><b>'+escapeHtml(s)+'</b><small>View organized summary</small></span><i>→</i></button>').join("")+'</div>')+'<div id="sheet-content" class="sheet-content"><div class="empty-state compact"><div class="empty-symbol">✦</div><h3>Choose a view</h3><p>Information will appear as easy-to-read cards.</p></div></div>';w.querySelectorAll(".section-card").forEach(b=>b.onclick=()=>{w.querySelectorAll(".section-card").forEach(x=>x.classList.remove("selected"));b.classList.add("selected");document.querySelectorAll(".submenu-link").forEach(x=>x.classList.toggle("active",x.dataset.book===book&&x.dataset.sheet===b.dataset.sheet));loadSheet(book,b.dataset.sheet)});const chosen=initialSheet&&meta.sheets.includes(initialSheet)?initialSheet:meta.sheets[0];$("#section-page-title").hidden=book==="finance"&&chosen==="Dashboard";state.activeSheet=chosen;saveView();const chosenCard=[...w.querySelectorAll(".section-card")].find(x=>x.dataset.sheet===chosen);if(chosenCard)chosenCard.classList.add("selected");document.querySelectorAll(".submenu-link").forEach(x=>x.classList.toggle("active",x.dataset.book===book&&x.dataset.sheet===chosen));loadSheet(book,chosen);
}
function rowsOf(key){return cleanRows(state.cache[key]?.rows||[])}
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
 const c={name:idx("studentname"),date:idx("paymentdate"),amount:idx("amountpaidbdt"),classStart:idx("classstartdate"),timing:idx("paymenttypeauto"),excl:idx("amountexclvatauto"),vat:idx("vatauto"),feeMonth:idx("feemonthauto")};
 return data.slice(at+1).map(row=>{
  const start=dateIso(row[c.classStart]);
  const derivedMonth=start?monthName(Number(start.slice(5,7)))+" "+start.slice(0,4):"";
  return {id:"",name:String(row[c.name]||"").trim(),date:dateIso(row[c.date]),amount:number(row[c.amount]),method:"Not recorded",type:"Enrollment Fee",timing:String(row[c.timing]||"").trim(),feeMonth:String(row[c.feeMonth]||"").trim()||derivedMonth,withoutVat:number(row[c.excl]),vat:number(row[c.vat])};
 }).filter(r=>r.name&&r.date&&r.amount!==null);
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
function reportNewSubjectCount(rows,period){
 const data=cleanRows(rows);
 if(!period||!data.length)return null;
 // Read the Report sheet's own selected period, then its displayed Excel result.
 const selection=data.find(r=>{
  const keys=r.map(keyOf),mi=keys.indexOf("selectmonth");
  return mi>=0&&keys.slice(mi+1).includes("year");
 });
 if(!selection)return null;
 const keys=selection.map(keyOf),mi=keys.indexOf("selectmonth"),yi=keys.findIndex((v,i)=>i>mi&&v==="year");
 const month=String(selection[mi+1]||"").trim(),year=Number(selection[yi+1]);
 if(month.toLowerCase()!==monthName(period.month).toLowerCase()||year!==period.year)return null;
 const row=data.find(r=>r.some(v=>keyOf(v)==="newsubjectsthismonth"));
 if(!row)return null;
 const labelIndex=row.findIndex(v=>keyOf(v)==="newsubjectsthismonth");
 for(let i=labelIndex+1;i<row.length;i++){
  const value=number(row[i]);
  if(value!==null)return value;
 }
 return null;
}
function reportPeriodValue(rows,period,label){
 const data=cleanRows(rows);
 if(!period||!data.length)return null;
 const selection=data.find(r=>{
  const keys=r.map(keyOf),mi=keys.indexOf("selectmonth");
  return mi>=0&&keys.slice(mi+1).includes("year");
 });
 if(!selection)return null;
 const keys=selection.map(keyOf),mi=keys.indexOf("selectmonth"),yi=keys.findIndex((v,i)=>i>mi&&v==="year");
 const month=String(selection[mi+1]||"").trim(),year=Number(selection[yi+1]);
 if(month.toLowerCase()!==monthName(period.month).toLowerCase()||year!==period.year)return null;
 const row=data.find(r=>keyOf(r[0])===keyOf(label));
 if(!row)return null;
 for(let i=1;i<row.length;i++){const value=number(row[i]);if(value!==null)return value}
 return null;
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
function currentBangladeshDate(){return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Dhaka",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())}
function currentBangladeshPeriod(){
 const parts=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Dhaka",year:"numeric",month:"numeric",day:"numeric"}).formatToParts(new Date());
 let year=Number(parts.find(p=>p.type==="year")?.value),month=Number(parts.find(p=>p.type==="month")?.value),day=Number(parts.find(p=>p.type==="day")?.value);
 if(day>=20){month++;if(month===13){month=1;year++}}
 return {year,month};
}
function updateBangladeshDate(){
 const el=$("#bangladesh-clock");if(!el)return;
 el.textContent=new Intl.DateTimeFormat("en-BD",{timeZone:"Asia/Dhaka",weekday:"short",day:"2-digit",month:"short",year:"numeric"}).format(new Date());
}
function monthName(n){return ["January","February","March","April","May","June","July","August","September","October","November","December"][n-1]||""}
function feeTrackerPeriodSummary(rows,period){
 const data=cleanRows(rows);
 const selected=data.find(r=>r.some(v=>keyOf(v)==="selectmonth")&&r.some(v=>keyOf(v)==="selectyear"));
 if(!selected)return null;
 const monthIndex=selected.findIndex(v=>keyOf(v)==="selectmonth"),yearIndex=selected.findIndex(v=>keyOf(v)==="selectyear");
 const selectedMonth=String(selected[monthIndex+1]||"").trim(),selectedYear=Number(selected[yearIndex+1]);
 if(selectedMonth.toLowerCase()!==monthName(period?.month).toLowerCase()||selectedYear!==period?.year)return null;
 const subjectIndex=selected.findIndex(v=>keyOf(v)==="totalsubjectcount"),subjects=number(selected[subjectIndex+1]);
 let headerIndex=-1,headers=[];
 for(let i=0;i<data.length;i++){const h=data[i].map(keyOf);if(h.includes("studentsbilled")){headerIndex=i;headers=h;break}}
 if(headerIndex<0)return null;
 const values=data[headerIndex+1]||[],studentsIndex=headers.indexOf("studentsbilled");
 const moneyTotals=feeTrackerMoneyTotals(rows);
 return {studentsBilled:number(values[studentsIndex]),subjects,monthlyFee:moneyTotals.monthlyWithVat,enrollmentFee:moneyTotals.enrollmentWithVat,totalWithVat:moneyTotals.totalWithVat,monthlyExcl:moneyTotals.monthlyWithoutVat,enrollmentExcl:moneyTotals.enrollmentWithoutVat,vat:moneyTotals.totalVat,incomeWithoutVat:moneyTotals.totalWithoutVat,year:selectedYear};
}
function feeTrackerFormulaSummary(studentRows,paymentRows,noIdRows,subjectRows,rateRows,period){
 if(!period)return null;
 const students=tableRecords(studentRows,["Student ID","Student Name","Subject (at enrolment)","Class Start Date","Status","Stop Billing From","No Fee? (Yes = exempt)"]);
 const payments=tableRecords(paymentRows,["Payment Date","Student ID","Student Name","Fee Type","Fee For Month","Fee For Year","Amount (BDT) incl. VAT"]);
 const noIds=tableRecords(noIdRows,["Student Name","Payment Date","Fee Month (auto)","Amount excl. VAT (auto)","VAT (auto)"]);
 const changes=tableRecords(subjectRows,["Change Date","Student ID","New Subject","Charged From (month)"]);
 const rates=tableRecords(rateRows,["Item","Amount excl. VAT (BDT)","VAT (BDT)","Amount incl. VAT (BDT) (parent pays)"]);
 if(!students.records.length||!rates.records.length)return null;
 const col=(headers,patterns)=>findColumn(headers,patterns);
 const sc={id:col(students.headers,["studentid"]),name:col(students.headers,["studentname"]),subject:col(students.headers,["subject"]),start:col(students.headers,["classstartdate"]),status:col(students.headers,["status"]),stop:col(students.headers,["stopbillingfrom"]),noFee:col(students.headers,["nofee"])};
 const pc={date:col(payments.headers,["paymentdate"]),type:col(payments.headers,["feetype"]),month:col(payments.headers,["feefor"]),year:col(payments.headers,["feeforyear"]),amount:col(payments.headers,["amountbdtinclvat"]),excl:col(payments.headers,["amountexclvatauto"]),vat:payments.headers.find(h=>keyOf(h)==="vatauto")};
 const nc={month:col(noIds.headers,["feemonthauto"]),excl:col(noIds.headers,["amountexclvatauto"]),vat:noIds.headers.find(h=>keyOf(h)==="vatauto")};
 const cc={id:col(changes.headers,["studentid"]),subject:col(changes.headers,["newsubject"]),previous:col(changes.headers,["previoussubject"]),charged:col(changes.headers,["chargedfrom"])};
 const rc={item:col(rates.headers,["item"]),excl:col(rates.headers,["amountexclvatbdt"]),vat:rates.headers.find(h=>keyOf(h)==="vatbdt"),incl:col(rates.headers,["amountinclvatbdt"])};
 if(Object.values(sc).some(v=>!v)||Object.values(pc).some(v=>!v)||Object.values(nc).some(v=>!v)||Object.values(rc).some(v=>!v))return null;
 const rateMap=new Map(rates.records.map(r=>[keyOf(r[rc.item]),{excl:number(r[rc.excl])||0,vat:number(r[rc.vat])||0,incl:number(r[rc.incl])||0}]));
 const ratesFor={
  "1-full":rateMap.get(keyOf("1 Subject – Full month")),
  "1-half":rateMap.get(keyOf("1 Subject – Half month")),
  "2-full":rateMap.get(keyOf("2 Subjects (Both) – Full month")),
  "2-half":rateMap.get(keyOf("2 Subjects (Both) – Half month"))
 };
 if(Object.values(ratesFor).some(v=>!v))return null;
 const rateRowsData=cleanRows(rateRows),cutoffRow=rateRowsData.find(r=>keyOf(r[0]).startsWith("halfmonthrule"));
 const cutoff=number(cutoffRow?.[1])||15;
 const monthStart=String(period.year)+"-"+String(period.month).padStart(2,"0")+"-01";
 const nextDate=new Date(Date.UTC(period.year,period.month,1));
 const nextMonth=nextDate.getUTCFullYear()+"-"+String(nextDate.getUTCMonth()+1).padStart(2,"0")+"-01";
 const month=monthName(period.month).toLowerCase(),periodKey=monthStart.slice(0,7);
 const monthKey=value=>{
  const iso=dateIso(value);if(iso)return iso.slice(0,7);
  const m=String(value||"").trim().match(/^([A-Za-z]+)\s+(\d{4})$/);
  if(!m)return "";
  const index=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(m[1].slice(0,3).toLowerCase())+1;
  return index?m[2]+"-"+String(index).padStart(2,"0"):"";
 };
 const validChanges=changes.records.map((r,i)=>({id:String(r[cc.id]||"").trim(),subject:String(r[cc.subject]||"").trim(),previous:String(r[cc.previous]||"").trim(),charged:monthKey(r[cc.charged]),order:i})).filter(r=>r.id&&r.subject&&r.charged);
 let monthlyExcl=0,monthlyVat=0,monthlyIncl=0,subjects=0,studentsBilled=0,totalStudents=0,newStudents=0,newSubjects=0,halfMonthStudents=0,feeFreeStudents=0,oneSubjectStudents=0,twoSubjectStudents=0;const studentDetailsBase=[],newStudentIds=new Set();
 for(const student of students.records){
  const id=String(student[sc.id]||"").trim();
  if(!id)continue;
  const classStart=dateIso(student[sc.start]),stop=dateIso(student[sc.stop]);
  const status=String(student[sc.status]||"").trim().toLowerCase();
  const exempt=String(student[sc.noFee]||"").trim().toLowerCase()==="yes";
  const stopMonth=stop?stop.slice(0,7)+"-01":"";
  const statusEligible=stop?monthStart<stopMonth:(!status||status==="active");
  const active=(!classStart||classStart<nextMonth)&&statusEligible;
  if(!active)continue;
  totalStudents++;
  const isNew=!!classStart&&classStart.slice(0,7)===periodKey;
  if(isNew){newStudents++;newStudentIds.add(id);}
  if(exempt){feeFreeStudents++;continue;}
  let subject=String(student[sc.subject]||"").trim();
  const latest=validChanges.filter(c=>c.id===id&&c.charged<=periodKey).sort((a,b)=>a.charged.localeCompare(b.charged)||a.order-b.order).at(-1);
  if(latest)subject=latest.subject;
  const both=subject.toLowerCase()==="both",subjectCount=both?2:1;
  const half=!!classStart&&classStart.slice(0,7)===monthStart.slice(0,7)&&Number(classStart.slice(8,10))>=cutoff;
  const rate=ratesFor[subjectCount+"-"+(half?"half":"full")];
  monthlyExcl+=rate.excl;monthlyVat+=rate.vat;monthlyIncl+=rate.incl;
  subjects+=subjectCount;studentsBilled++;if(isNew)newSubjects+=subjectCount;if(half)halfMonthStudents++;if(subjectCount===1)oneSubjectStudents++;else twoSubjectStudents++;studentDetailsBase.push({id,name:String(student[sc.name]||""),subject,fee:rate.incl});
 }
 for(const change of validChanges.filter(c=>c.charged===periodKey&&!newStudentIds.has(c.id))){
  const oldCount=change.previous.toLowerCase()==="both"?2:change.previous?1:0;
  const newCount=change.subject.toLowerCase()==="both"?2:1;
  newSubjects+=newCount-oldCount;
 }
 let enrollmentExcl=0,enrollmentVat=0;
 for(const payment of payments.records){
  if(String(payment[pc.type]||"").trim().toLowerCase()!=="enrollment fee")continue;
  if(String(payment[pc.month]||"").trim().toLowerCase()!==month||Number(payment[pc.year])!==period.year)continue;
  enrollmentExcl+=number(payment[pc.excl])||0;
  enrollmentVat+=number(payment[pc.vat])||0;
 }
 for(const noId of noIds.records){
  if(monthKey(noId[nc.month])!==periodKey)continue;
  enrollmentExcl+=number(noId[nc.excl])||0;
  enrollmentVat+=number(noId[nc.vat])||0;
 }
 const subjectCountFor=value=>String(value||"").trim().toLowerCase()==="both"?2:1;
 for(const change of changes.records){if(monthKey(change[cc.charged])!==periodKey)continue;newSubjects+=Math.max(0,subjectCountFor(change[cc.subject])-subjectCountFor(change[cc.previous]));}
 const paidById=new Map(),enrollmentPaidById=new Map();
 for(const payment of payments.records){const paidDate=dateIso(payment[pc.date]);if(!paidDate||paidDate>currentBangladeshDate()||String(payment[pc.month]||"").trim().toLowerCase()!==month||Number(payment[pc.year])!==period.year)continue;const id=String(payment[findColumn(payments.headers,["studentid"])]||"").trim();if(!id)continue;const amount=number(payment[pc.amount])||0,type=String(payment[pc.type]||"").trim().toLowerCase();if(type==="monthly fee")paidById.set(id,(paidById.get(id)||0)+amount);else if(type==="enrollment fee")enrollmentPaidById.set(id,(enrollmentPaidById.get(id)||0)+amount);}
 const studentDetails=studentDetailsBase.map(s=>{const paid=paidById.get(s.id)||0;const due=Math.max(0,s.fee-paid);return {...s,paid,due,enrollmentPaid:enrollmentPaidById.get(s.id)||0,status:paid>=s.fee?"Paid":paid>0?"Partial":"Unpaid"};});
 return {studentsBilled,totalStudents,newStudents,newSubjects,halfMonthStudents,feeFreeStudents,oneSubjectStudents,twoSubjectStudents,studentDetails,subjects,monthlyFee:monthlyIncl,enrollmentExcl,enrollmentVat,enrollmentFee:enrollmentExcl+enrollmentVat,totalWithVat:monthlyIncl+enrollmentExcl+enrollmentVat,monthlyExcl,monthlyVat,vat:monthlyVat+enrollmentVat,incomeWithoutVat:monthlyExcl+enrollmentExcl,year:period.year};
}

function yearlySummaryTotals(rows,period){
 const data=cleanRows(rows);
 const at=data.findIndex(r=>{const h=r.map(keyOf);return h.includes("month")&&h.some(x=>x.startsWith("studentsbilled"))&&h.some(x=>x.startsWith("totalsubjects"))&&h.some(x=>x.includes("totalincome"))&&h.includes("vat")&&h.some(x=>x.includes("incomeexclvat"))});
 if(at<0)return null;
 const h=data[at].map(keyOf);
 const col={month:h.findIndex(x=>x==="month"),students:h.findIndex(x=>x.startsWith("studentsbilled")),subjects:h.findIndex(x=>x.startsWith("totalsubjects")),monthly:h.findIndex(x=>x.startsWith("monthlyfee")),enrollment:h.findIndex(x=>x.startsWith("enrollmentfee")),total:h.findIndex(x=>x.includes("totalincome")),vat:h.findIndex(x=>x==="vat"),excl:h.findIndex(x=>x.includes("incomeexclvat"))};
 if(Object.values(col).some(v=>v<0))return null;
 const selectedYearRow=data.find(r=>keyOf(r[0])==="selectyear");
 const sourceYear=Number(selectedYearRow?.[1])||null;
 if(sourceYear&&period?.year!==sourceYear)return null;
 const monthRows=data.slice(at+1).filter(r=>/^(January|February|March|April|May|June|July|August|September|October|November|December)$/i.test(String(r[col.month]||"").trim()));
 const read=(r,k)=>number(r[col[k]]);
 const row=monthRows.find(r=>String(r[col.month]||"").trim().toLowerCase()===monthName(period?.month).toLowerCase());
 if(!row)return null;
 return {studentsBilled:read(row,"students"),subjects:read(row,"subjects"),monthlyFee:read(row,"monthly"),enrollmentFee:read(row,"enrollment"),totalWithVat:read(row,"total"),vat:read(row,"vat"),incomeWithoutVat:read(row,"excl"),year:period.year};
}
function feeStudentRecords(rows){
 const data=cleanRows(rows);let at=-1,headers=[];
 for(let i=0;i<Math.min(data.length,30);i++){
  const h=data[i].map(keyOf);
  if(h.some(x=>x==="studentid")&&h.some(x=>x==="studentname")&&h.some(x=>x.startsWith("subject"))&&h.some(x=>x.includes("classstartdate"))){at=i;headers=data[i].map(x=>String(x||"").trim());break}
 }
 if(at<0)return {headers:[],records:[]};
 const idCol=findColumn(headers,["studentid"]),nameCol=findColumn(headers,["studentname"]),subjectCol=findColumn(headers,["subject"]),dateCol=findColumn(headers,["classstartdate"]),statusCol=findColumn(headers,["status"]),stopCol=findColumn(headers,["stopbillingfrom"]);
 const records=data.slice(at+1).map(row=>({id:String(row[headers.indexOf(idCol)]||"").trim(),name:String(row[headers.indexOf(nameCol)]||"").trim(),subject:String(row[headers.indexOf(subjectCol)]||"").trim(),date:dateIso(row[headers.indexOf(dateCol)]),status:String(row[headers.indexOf(statusCol)]||"").trim(),stopBilling:dateIso(row[headers.indexOf(stopCol)])})).filter(r=>/^\d{8,}$/.test(r.id)&&r.name);
 return {headers,records};
}
function feePaymentPeriodTotals(paymentRows,noIdRows,period){
 const table=tableRecords(paymentRows,["Payment Date","Student ID","Student Name","Fee Type","Fee For Month","Fee For Year","Amount (BDT)\nincl. VAT"]);
 const h=table.headers,records=table.records;
 const c={date:findColumn(h,["paymentdate"]),id:findColumn(h,["studentid"]),type:findColumn(h,["feetype"]),month:findColumn(h,["feefor"]),year:findColumn(h,["feeforyear"]),amount:findColumn(h,["amountbdtinclvat"]),excl:findColumn(h,["amountexclvat"]),vat:h.find(x=>keyOf(x)==="vatauto"),method:findColumn(h,["method"])};
 const matchDate=v=>{const d=dateIso(v);return d&&d<=currentBangladeshDate()&&period&&Number(d.slice(0,4))===period.year&&Number(d.slice(5,7))===period.month};
 const matchFee=(m,y)=>period&&String(m||"").trim().toLowerCase()===monthName(period.month).toLowerCase()&&Number(y)===period.year;
 const totals={collected:0,paidForPeriod:0,monthlyFeePaid:0,paidWithoutVat:0,vatPaid:0,cash:0,bank:0,online:0,other:0,receipts:0,paidStudents:0};
 const paidIds=new Set();
 for(const r of records){
  const amount=number(r[c.amount])||0,excl=number(r[c.excl])||0,vat=number(r[c.vat])||0;
  if(matchDate(r[c.date])){totals.collected+=amount;totals.receipts++;const m=String(r[c.method]||"");if(/cash/i.test(m))totals.cash+=amount;else if(/bank|transfer/i.test(m))totals.bank+=amount;else if(/bkash|nagad|rocket|online|card|mobile/i.test(m))totals.online+=amount;else totals.other+=amount;}
  if(matchFee(r[c.month],r[c.year])){totals.paidForPeriod+=amount;if(/monthly fee/i.test(String(r[c.type]||"")))totals.monthlyFeePaid+=amount;totals.paidWithoutVat+=excl;totals.vatPaid+=vat;if(r[c.id])paidIds.add(r[c.id]);}
 }
 const noId=noIdPaymentRecords(noIdRows);
 for(const r of noId){
  if(matchDate(r.date)){totals.collected+=r.amount;totals.receipts++;totals.other+=r.amount;}
  const fm=String(r.feeMonth||"").match(/^([A-Za-z]+)\s+(\d{4})$/);
  if(fm&&period&&fm[1].toLowerCase()===monthName(period.month).slice(0,3).toLowerCase()&&Number(fm[2])===period.year){totals.paidForPeriod+=r.amount;if(/monthly fee/i.test(String(r.type||"")))totals.monthlyFeePaid+=r.amount;totals.paidWithoutVat+=r.withoutVat||0;totals.vatPaid+=r.vat||0;if(r.id)paidIds.add(r.id);}
 }
 totals.paidStudents=paidIds.size;
 return totals;
}
function advanceForSelectedMonth(rows,period){
 const data=cleanRows(rows);
 const at=data.findIndex(r=>{const h=r.map(keyOf);return h.includes("feemonth")&&h.some(x=>x.includes("totaladvance"))});
 if(at<0)return null;
 const headers=data[at].map(keyOf);
 const monthCol=headers.indexOf("feemonth");
 const adjustedCol=headers.findIndex(x=>x==="adjusted");
 if(monthCol<0||adjustedCol<0)return null;
 const monthKey=value=>{
  const iso=dateIso(value);
  if(iso)return iso.slice(0,7);
  const m=String(value||"").trim().match(/^([A-Za-z]+)\s+(\d{4})$/);
  if(!m)return "";
  const month=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(m[1].slice(0,3).toLowerCase())+1;
  return month?m[2]+"-"+String(month).padStart(2,"0"):"";
 };
 const target=String(period.year)+"-"+String(period.month).padStart(2,"0");
 const row=data.slice(at+1).find(r=>monthKey(r[monthCol])===target);
 return row?number(row[adjustedCol]):null;
}
function selectedMonthCollections(paymentRows,noIdRows,period){
 const table=tableRecords(paymentRows,["Payment Date","Student ID","Student Name","Fee Type","Fee For Month","Fee For Year","Amount (BDT) incl. VAT"]);
 const h=table.headers,records=table.records;
 const c={date:findColumn(h,["paymentdate"]),type:findColumn(h,["feetype"]),month:findColumn(h,["feefor"]),year:findColumn(h,["feeforyear"]),amount:findColumn(h,["amountbdtinclvat"]),excl:findColumn(h,["amountexclvat"])};
 if(!period||!c.date||!c.type||!c.month||!c.year||!c.amount)return null;
 const today=currentBangladeshDate(),month=monthName(period.month).toLowerCase();
 const totals={monthly:0,enrollment:0,monthlyExcl:0,enrollmentExcl:0};
 for(const r of records){
  const paidDate=dateIso(r[c.date]);
  if(!paidDate||paidDate>today)continue;
  if(String(r[c.month]||"").trim().toLowerCase()!==month||Number(r[c.year])!==period.year)continue;
  const amount=number(r[c.amount])||0,excl=c.excl?(number(r[c.excl])||0):0,type=String(r[c.type]||"").trim().toLowerCase();
  if(type==="monthly fee"){totals.monthly+=amount;totals.monthlyExcl+=excl;}
  else if(type==="enrollment fee"){totals.enrollment+=amount;totals.enrollmentExcl+=excl;}
 }
 for(const r of noIdPaymentRecords(noIdRows)){
  if(!r.date||r.date>today||!/^enrollment fee$/i.test(String(r.type||"Enrollment Fee").trim()))continue;
  const fm=String(r.feeMonth||"").trim().match(/^([A-Za-z]+)\s+(\d{4})$/);
  if(fm&&fm[1].slice(0,3).toLowerCase()===month.slice(0,3)&&Number(fm[2])===period.year){totals.enrollment+=r.amount||0;totals.enrollmentExcl+=r.withoutVat||0;}
 }
 return totals;
}
function transferEventSummary(rows,period,type){
 const data=cleanRows(rows);let headerAt=-1,headers=[];
 for(let i=0;i<Math.min(data.length,40);i++){
  const h=data[i].map(keyOf);
  if(h.includes("studentid")&&h.includes("eventtype")&&h.some(x=>x.includes("eventdate"))){headerAt=i;headers=data[i].map(x=>String(x||"").trim());break}
 }
 if(headerAt<0)return {selected:0,allTime:0,previous:0};
 const dateCol=findColumn(headers,["eventdate"]),idCol=findColumn(headers,["studentid"]),eventCol=findColumn(headers,["eventtype"]);
 const target=String(period.year)+"-"+String(period.month).padStart(2,"0");
 const previousDate=new Date(Date.UTC(period.year,period.month-2,1));
 const previous=String(previousDate.getUTCFullYear())+"-"+String(previousDate.getUTCMonth()+1).padStart(2,"0");
 let selected=0,allTime=0,previousCount=0;
 for(const row of data.slice(headerAt+1)){
  const id=String(row[headers.indexOf(idCol)]||"").trim(),event=keyOf(row[headers.indexOf(eventCol)]),date=dateIso(row[headers.indexOf(dateCol)]);
  if(!id||!date||event!==type)continue;
  allTime++;
  const month=date.slice(0,7);
  if(month===target)selected++;
  if(month===previous)previousCount++;
 }
 return {selected,allTime,previous:previousCount};
}
function advanceAdjustedForPeriod(paymentRows,noIdRows,period){
 if(!period)return null;
 const payments=tableRecords(paymentRows,["Payment Date","Student ID","Student Name","Fee Type","Fee For Month","Fee For Year","Amount (BDT) incl. VAT"]);
 const monthCol=findColumn(payments.headers,["feefor"]),yearCol=findColumn(payments.headers,["feeforyear"]),typeCol=findColumn(payments.headers,["feetype"]),amountCol=findColumn(payments.headers,["amountbdtinclvat"]),timingCol=findColumn(payments.headers,["paymenttimingauto"]);
 if(!monthCol||!yearCol||!typeCol||!amountCol||!timingCol)return null;
 const month=monthName(period.month).toLowerCase();let total=0;
 for(const p of payments.records)if(String(p[monthCol]||"").trim().toLowerCase()===month&&Number(p[yearCol])===period.year&&String(p[timingCol]||"").trim().toLowerCase()==="advance")total+=number(p[amountCol])||0;
 for(const p of noIdPaymentRecords(noIdRows)){const m=String(p.feeMonth||"").trim().match(/^([A-Za-z]+)\s+(\d{4})$/);if(m&&m[1].slice(0,3).toLowerCase()===month.slice(0,3)&&Number(m[2])===period.year&&String(p.timing||"").trim().toLowerCase()==="advance")total+=p.amount||0;}
 return total;
}
function advanceReceivedThisMonth(paymentRows,noIdRows,period){
 if(!period)return {total:0,enrollment:0};
 const payments=tableRecords(paymentRows,["Payment Date","Student ID","Student Name","Fee Type","Fee For Month","Fee For Year","Amount (BDT) incl. VAT"]);
 const dateCol=findColumn(payments.headers,["paymentdate"]),typeCol=findColumn(payments.headers,["feetype"]),amountCol=findColumn(payments.headers,["amountbdtinclvat"]),timingCol=findColumn(payments.headers,["paymenttimingauto"]);
 let total=0,enrollment=0;const start=String(period.year)+"-"+String(period.month).padStart(2,"0")+"-01",next=new Date(Date.UTC(period.year,period.month,1)).toISOString().slice(0,10),today=currentBangladeshDate();
 for(const p of payments.records){const d=dateIso(p[dateCol]);if(!d||d<start||d>=next||d>today||String(p[timingCol]||"").trim().toLowerCase()!=="advance")continue;const amount=number(p[amountCol])||0;total+=amount;if(String(p[typeCol]||"").trim().toLowerCase()==="enrollment fee")enrollment+=amount;}
 for(const p of noIdPaymentRecords(noIdRows)){if(!p.date||p.date<start||p.date>=next||p.date>today||String(p.timing||"").trim().toLowerCase()!=="advance")continue;total+=p.amount||0;enrollment+=p.amount||0;}
 return {total,enrollment};
}
function metricsFromCache(){
 const period=state.period;
 const calculated=feeTrackerFormulaSummary(rowsOf("fees|Students"),rowsOf("fees|Fee Payments"),rowsOf("fees|No ID Students"),rowsOf("fees|Subject Changes"),rowsOf("fees|Fee Rates"),period);
 const summary=yearlySummaryTotals(rowsOf("fees|Yearly Summary"),period)||feeTrackerPeriodSummary(rowsOf("fees|Fee Tracker"),period)||calculated;
 const collections=selectedMonthCollections(rowsOf("fees|Fee Payments"),rowsOf("fees|No ID Students"),period);
 const students=feeStudentRecords(rowsOf("fees|Students"));
 const nextMonthStart=new Date(Date.UTC(period.year,period.month,1)).toISOString().slice(0,10);
 const monthEnd=new Date(Date.UTC(period.year,period.month,0)).toISOString().slice(0,10);
 const activeStudents=students.records.filter(r=>{
  if(!r.date||r.date>monthEnd)return false;
  if(r.stopBilling&&r.stopBilling<nextMonthStart)return false;
  if(r.status&&!/^active$/i.test(r.status)&&!r.stopBilling)return false;
  return true;
 }).length;
 const transferIn=transferEventSummary(rowsOf("students|Student History"),period,"transferin");
 const transferOut=transferEventSummary(rowsOf("students|Student History"),period,"transferout");
 const newSubjects=reportNewSubjectCount(rowsOf("fees|Report"),period)??calculated?.newSubjects;
 const monthlyDue=reportPeriodValue(rowsOf("fees|Report"),period,"Balance Due (monthly fee)")??(calculated&&collections?Math.max(0,calculated.monthlyFee-collections.monthly):null);
 const dueDisplay=monthlyDue!==null?money(monthlyDue):"—";
 const advanceAdjusted=advanceAdjustedForPeriod(rowsOf("fees|Fee Payments"),rowsOf("fees|No ID Students"),period);
 return [
  metric("Active Students",(calculated?.totalStudents??activeStudents).toLocaleString("en-US"),"Monthly Fee Tracking · Students sheet","◉","blue"),
  metric("Total Subject Count",summary?.subjects===null||summary?.subjects===undefined?"—":summary.subjects.toLocaleString("en-US"),"Monthly Fee Tracking · Yearly Summary","▦","purple"),
  metric("New Subjects",newSubjects===null?"—":newSubjects.toLocaleString("en-US"),"Excel Report · New subjects this month","＋","purple"),
  metric("Total Collection",collections===null?"—":money(collections.monthly+collections.enrollment),"Monthly Fee + Enrollment Fee · incl. VAT · received by today","৳","green"),
  metric("Monthly Fee Due",dueDisplay,"Excel Report · Balance Due (monthly fee)","◷","orange"),
  metric("Advance for Selected Month",advanceAdjusted===null?"—":money(advanceAdjusted),"Fee Payments · Advance adjusted · incl. VAT","↗","rose"),
  metric("Transfer In",transferIn.allTime.toLocaleString("en-US"),"Student History · All-Time","⇥","blue"),
  metric("Transfer Out",transferOut.allTime.toLocaleString("en-US"),"Student History · All-Time","⇤","rose")
 ];
}
function dailyIncomeTotalsForDate(date){
 const table=tableRecords(rowsOf("fees|Fee Payments"),["Payment Date","Student ID","Student Name","Fee Type","Amount (BDT)\nincl. VAT"]);
 const h=table.headers,records=table.records;
 const dateCol=findColumn(h,["paymentdate"]),amountCol=findColumn(h,["amountbdtinclvat"]),methodCol=findColumn(h,["method"]);
 const totals={total:0,bank:0,bkash:0,card:0,cash:0,noId:0,unrecorded:0,receipts:0};
 if(dateCol&&amountCol)for(const r of records){
  if(dateIso(r[dateCol])!==date)continue;
  const amount=number(r[amountCol])||0,method=String(r[methodCol]||"").trim().toLowerCase();
  totals.total+=amount;totals.receipts++;
  if(/cash/.test(method))totals.cash+=amount;
  else if(/bank|transfer/.test(method))totals.bank+=amount;
  else if(/bkash/.test(method))totals.bkash+=amount;
  else if(/card/.test(method))totals.card+=amount;
  else totals.unrecorded+=amount;
 }
 for(const r of noIdPaymentRecords(rowsOf("fees|No ID Students"))){
  if(r.date===date){totals.total+=r.amount;totals.receipts++;totals.noId+=r.amount}
 }
 return totals;
}
function renderDailyIncome(){
 const host=$("#daily-income-content");if(!host)return;
 const date=state.dailyIncomeDate||currentBangladeshDate(),t=dailyIncomeTotalsForDate(date);
 const items=[["Bank",t.bank,"▣"],["bKash",t.bkash,"◈"],["Card / Other",t.card,"▤"],["Cash",t.cash,"৳"],["No-ID",t.noId,"◌"]];
 host.innerHTML='<div class="daily-income-total"><span>Total Income</span><strong>'+money(t.total)+'</strong><small>'+t.receipts.toLocaleString("en-US")+' payments · '+escapeHtml(date)+'</small></div><div class="daily-income-methods">'+items.map(([name,value,icon])=>'<article class="daily-income-method"><span><i>'+icon+'</i>'+name+'</span><strong>'+money(value)+'</strong></article>').join("")+'</div>'+(t.unrecorded?'<p class="daily-income-note">Payment method not recorded: '+money(t.unrecorded)+'</p>':'');
}
function availableDashboardYears(){
 const years=new Set(),payments=tableRecords(rowsOf("fees|Fee Payments"),["Payment Date","Student ID","Student Name","Fee Type","Fee For Month","Fee For Year","Amount (BDT) incl. VAT"]);
 const yearCol=findColumn(payments.headers,["feeforyear"]);
 for(const r of payments.records){const y=Number(r[yearCol]);if(Number.isInteger(y)&&y>=2000&&y<=2100)years.add(y)}
 for(const r of feeStudentRecords(rowsOf("fees|Students")).records){if(r.date){const y=Number(r.date.slice(0,4));if(y>=2000&&y<=2100)years.add(y)}}
 const summary=cleanRows(rowsOf("fees|Yearly Summary")),selected=summary.find(r=>keyOf(r[0])==="selectyear"),sourceYear=Number(selected?.[1]);if(sourceYear>=2000&&sourceYear<=2100)years.add(sourceYear);
 years.add(currentBangladeshPeriod().year);
 return [...years].sort((a,b)=>b-a);
}
function updatePeriodSelectors(){
 const month=$("#period-month"),year=$("#period-year");if(month)month.value=String(state.period.month);
 if(year){const years=availableDashboardYears();if(!years.includes(state.period.year))state.period.year=years[0];year.innerHTML=years.map(y=>'<option value="'+y+'">'+y+'</option>').join("");year.value=String(state.period.year)}
}
async function loadOverview(){const jobs=[["students","Student History"],["fees","Students"],["fees","Yearly Summary"],["fees","Fee Tracker"],["fees","Report"],["fees","Daily Collection"],["fees","Fee Payments"],["fees","No ID Students"],["fees","Advance Summary"],["fees","Subject Changes"],["fees","Fee Rates"]];await Promise.all(jobs.map(async([b,s])=>{try{const d=await api("/api/sheet?book="+b+"&sheet="+encodeURIComponent(s)+(b==="fees"&&s==="Fee Tracker"?"&refresh=1":""));state.cache[b+"|"+s]=d;renderKpis();renderCollectionInsight()}catch{}}));updatePeriodSelectors();renderKpis();renderCollectionInsight();if(state.activeBook==="fees"&&(state.activeSheet==="Fee Tracker"||state.activeSheet==="Report")){const active=state.cache["fees|"+state.activeSheet];if(active)renderSheet(active)}const u=$("#overview-updated");if(u)u.textContent="Updated "+new Date().toLocaleTimeString("en-BD",{hour:"numeric",minute:"2-digit"})}
function renderKpis(){const grid=$("#kpi-grid");if(!grid)return;grid.innerHTML=metricsFromCache().map(m=>'<article class="kpi-card '+m.accent+'"><div class="kpi-top"><span>'+escapeHtml(m.label)+'</span><i>'+m.icon+'</i></div><strong>'+m.value+'</strong><small>'+escapeHtml(m.sub)+'</small></article>').join("");renderDailyIncome()}
function renderCollectionInsight(){}
function cardRecords(n,book,sheet){const headers=n.headers,records=n.records;const nameCol=findColumn(headers,["studentname","name","employee","instructor","particular","description","item"]);const statusCol=findColumn(headers,["status","attendance"]);const dateCol=findColumn(headers,["date"]);const phoneCol=findColumn(headers,["phone","mobile","contact"]);const amountCols=headers.filter(h=>["amount","fee","paid","due","balance","salary","collection","total"].some(p=>keyOf(h).includes(p)));const useful=headers.filter(h=>h&&records.some(r=>r[h]));if(!records.length)return '<div class="empty-state compact"><div class="empty-symbol">∅</div><h3>No records found</h3><p>This section does not contain any displayable entries.</p></div>';const shown=records.slice(0,250);return '<div class="data-toolbar"><div><b>'+records.length.toLocaleString("en-US")+' records</b><small>Organized view · '+escapeHtml(sheet)+'</small></div><input class="record-search" id="record-search" placeholder="Search records…" type="search"></div><div class="record-grid" id="record-grid">'+shown.map((r,i)=>{const title=(nameCol&&r[nameCol])||((dateCol&&r[dateCol])||("Record "+(i+1)));const status=statusCol?r[statusCol]:"";return '<article class="record-card"><div class="record-title"><div><span class="record-index">'+String(i+1).padStart(2,"0")+'</span><h4>'+escapeHtml(title)+'</h4></div>'+(status?'<span class="status-pill '+(/active|present|paid|complete/i.test(status)?"positive":/absent|due|inactive|hold/i.test(status)?"warning":"")+'">'+escapeHtml(status)+'</span>':'')+'</div><div class="record-fields">'+useful.filter(h=>h!==nameCol&&h!==statusCol&&r[h]).slice(0,8).map(h=>'<div class="record-field"><span>'+escapeHtml(h)+'</span><b>'+escapeHtml(r[h])+'</b></div>').join("")+'</div>'+(phoneCol&&r[phoneCol]?'<div class="record-foot">Contact · '+escapeHtml(r[phoneCol])+'</div>':'')+'</article>'}).join("")+'</div>'+(records.length>250?'<p class="muted">Showing first 250 records. Search is available within the loaded list.</p>':'')}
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
return '<div class="student-directory-head"><div><b>Student Directory</b><small>'+records.length.toLocaleString("en-US")+' students</small></div><label class="student-search-wrap"><span>⌕</span><input id="student-search" type="search" placeholder="Search student name…" autocomplete="off"></label></div><div class="student-list" id="student-list">'+records.map((r,i)=>{const status=statusCol?r[statusCol]:"";return '<button type="button" class="student-row" data-student-index="'+i+'"><span class="student-serial">'+(i+1).toLocaleString("en-US")+'.</span><span class="student-avatar">'+escapeHtml(String(r[nameCol]).trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase())+'</span><span class="student-row-main"><b>'+escapeHtml(r[nameCol])+'</b><small>'+(idCol&&r[idCol]?'ID · '+escapeHtml(r[idCol]):'Student record')+'</small></span>'+(status?'<span class="student-status '+(/^active$/i.test(status)?"is-active":"")+'">'+escapeHtml(status)+'</span>':'')+'<span class="student-chevron">›</span></button><section class="student-detail" data-student-detail="'+i+'" hidden><div class="student-detail-grid">'+headers.filter(h=>r[h]).map(h=>'<div class="student-detail-field"><span>'+escapeHtml(h)+'</span><b>'+escapeHtml(r[h])+'</b></div>').join("")+'</div></section>'}).join("")+'</div><p class="student-no-results" id="student-no-results" hidden>No matching student found.</p>';
}
function achievementsTestView(rows){
const data=cleanRows(rows);let at=-1,headers=[];
for(let i=0;i<Math.min(data.length,40);i++){const h=data[i].map(keyOf);if(h.some(x=>["studentname","name"].includes(x))&&h.some(x=>["studentid","id"].includes(x))){at=i;headers=data[i].map(x=>String(x||"").trim());break}}
const empty='<div class="achievement-empty"><div class="achievement-empty-icon">★</div><h3>No achievement test records yet</h3><p>When Admin adds a student’s Achievement Test details in the Excel history sheet, the student will appear here with their Student ID.</p></div>';
if(at<0)return empty;
const col=(...names)=>headers.find(h=>names.includes(keyOf(h)));
const dateCol=col("date","testdate","achievementtestdate"),nameCol=col("studentname","name"),idCol=col("studentid","id"),subjectCol=col("subject","subjects","testsubject"),testLevelCol=col("testlevel","leveltested","leveloftest","givenlevel"),achieveCol=col("achievelevel","targetlevel","leveltoachieve","nextlevel");
if([dateCol,nameCol,idCol,subjectCol,testLevelCol,achieveCol].some(x=>!x))return empty;
const records=data.slice(at+1).map(row=>Object.fromEntries(headers.map((h,i)=>[h,String(row[i]||"").trim()]))).filter(r=>r[nameCol]&&r[idCol]).map(r=>({date:r[dateCol],name:r[nameCol],id:r[idCol],subject:r[subjectCol],testLevel:r[testLevelCol],achieve:r[achieveCol]}));
if(!records.length)return empty;
const students=new Map();
records.forEach(r=>{const key=r.id; if(!students.has(key))students.set(key,{name:r.name,id:r.id,tests:[]});students.get(key).tests.push(r)});
const list=[...students.values()].sort((a,b)=>a.name.localeCompare(b.name));
return '<div class="achievement-wrap"><div class="achievement-head"><div><b>Students with Achievements Tests</b><small>'+list.length.toLocaleString("en-US")+' students · '+records.length.toLocaleString("en-US")+' test records · View only</small></div><label class="achievement-search"><span>⌕</span><input id="achievement-search" type="search" placeholder="Search student name or ID…" autocomplete="off"></label></div><div class="achievement-student-list" id="achievement-student-list">'+list.map((s,i)=>'<section class="achievement-student" data-search="'+escapeHtml((s.name+" "+s.id).toLowerCase())+'"><button type="button" class="achievement-student-trigger" aria-expanded="false" data-achievement-index="'+i+'"><span class="achievement-student-main"><b>'+escapeHtml(s.name)+'</b><small>Student ID · '+escapeHtml(s.id)+'</small></span><span class="achievement-student-count">'+s.tests.length+' test'+(s.tests.length===1?"":"s")+'</span><span class="achievement-student-chevron">⌄</span></button><div class="achievement-student-history" data-achievement-detail="'+i+'" hidden><div class="achievement-history-title"><b>'+escapeHtml(s.name)+'</b><span>Student ID · '+escapeHtml(s.id)+'</span></div><div class="achievement-table-scroll"><table class="achievement-table"><thead><tr><th>Date</th><th>Subject</th><th>Test Level</th><th>Achieve Level</th></tr></thead><tbody>'+s.tests.map(r=>'<tr><td>'+escapeHtml(r.date||"—")+'</td><td>'+escapeHtml(r.subject||"—")+'</td><td>'+escapeHtml(r.testLevel||"—")+'</td><td>'+escapeHtml(r.achieve||"—")+'</td></tr>').join("")+'</tbody></table></div></div></section>').join("")+'</div><p class="achievement-empty-result" id="achievement-empty-result" hidden>No matching student found.</p></div>';
}
function bindAchievementSearch(){
const input=$("#achievement-search"),list=$("#achievement-student-list"),empty=$("#achievement-empty-result");if(!list)return;
if(input)input.addEventListener("input",()=>{const q=input.value.trim().toLowerCase();let count=0;list.querySelectorAll(".achievement-student").forEach(card=>{const show=card.dataset.search.includes(q);card.hidden=!show;if(show)count++;const detail=card.querySelector(".achievement-student-history");const trigger=card.querySelector(".achievement-student-trigger");if(detail)detail.hidden=true;if(trigger)trigger.setAttribute("aria-expanded","false")});if(empty)empty.hidden=count>0});
list.addEventListener("click",e=>{const trigger=e.target.closest(".achievement-student-trigger");if(!trigger)return;const card=trigger.closest(".achievement-student"),detail=card?.querySelector(".achievement-student-history");if(!detail)return;const opening=detail.hidden;list.querySelectorAll(".achievement-student-history").forEach(x=>x.hidden=true);list.querySelectorAll(".achievement-student-trigger").forEach(x=>x.setAttribute("aria-expanded","false"));detail.hidden=!opening;trigger.setAttribute("aria-expanded",String(opening))});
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
const nameCol=col("studentname"),dayCol=col("classdays","startday"),timeCol=col("classtime"),dateCol=col("classstartdate"),subjectCol=findColumn(headers,["subject"]);
const today=currentBangladeshDate(),parts=today.split("-").map(Number);
const cycleDate=new Date(Date.UTC(parts[0],parts[1]-1+(parts[2]>20?1:0),1));
const targetMonth=cycleDate.getUTCMonth()+1,targetYear=cycleDate.getUTCFullYear();
const records=data.slice(at+1).map(row=>({name:String(row[headers.indexOf(nameCol)]||"").trim(),subject:String(row[headers.indexOf(subjectCol)]||"").trim(),day:String(row[headers.indexOf(dayCol)]||"").trim(),time:String(row[headers.indexOf(timeCol)]||"").trim(),date:String(row[headers.indexOf(dateCol)]||"").trim()})).filter(r=>{
if(!r.name||/^(total|grand total|student name)$/i.test(r.name))return false;
if(sheet!=="New Students"||!dateCol)return true;
const iso=dateIso(r.date);return !!iso&&Number(iso.slice(0,4))===targetYear&&Number(iso.slice(5,7))===targetMonth;
});
const days=[...new Set(records.map(r=>r.day).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
const times=[...new Set(records.map(r=>r.time).filter(Boolean))].sort((a,b)=>{const toMin=v=>{const m=v.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);if(!m)return 0;let h=Number(m[1])%12;if(m[3].toUpperCase()==="PM")h+=12;return h*60+Number(m[2])};return toMin(a)-toMin(b)});
const options=(values,label)=>'<option value="">All '+label+'</option>'+values.map(v=>'<option value="'+escapeHtml(v)+'">'+escapeHtml(v)+'</option>').join("");
const title=sheet==="New Students"?"New Students · "+monthName(targetMonth)+" "+targetYear:"Class Schedule";
return '<div class="schedule-list-wrap"><div class="schedule-heading"><div class="schedule-heading-copy"><h2>'+escapeHtml(title)+'</h2><small>'+(sheet==="New Students"?"Class Start Date · Fee cycle":"Student class schedule")+' · '+records.length.toLocaleString("en-US")+' students</small></div><label class="schedule-search"><span>⌕</span><input id="schedule-search" type="search" placeholder="Search student name…" autocomplete="off"></label></div><div class="schedule-filters"><label class="schedule-filter"><span>Day</span><select id="schedule-day-filter">'+options(days,"days")+'</select></label><label class="schedule-filter"><span>Time</span><select id="schedule-time-filter">'+options(times,"times")+'</select></label></div><div class="schedule-list" id="schedule-list">'+records.map((r,i)=>'<article class="schedule-item" data-name="'+escapeHtml(r.name.toLowerCase())+'" data-day="'+escapeHtml(r.day)+'" data-time="'+escapeHtml(r.time)+'"><span class="schedule-number">'+String(i+1).padStart(2,"0")+'</span><div class="schedule-person"><b>'+escapeHtml(r.name)+'</b><div class="schedule-meta">'+(r.date?'<span>'+escapeHtml(r.date)+'</span>':'')+''+(sheet==="New Students"&&r.subject?'<span class="schedule-subject">Subject · '+escapeHtml(r.subject)+'</span>':'')+'<span class="schedule-day">◷ '+escapeHtml(r.day||"Day not set")+'</span>'+'<span class="schedule-time">'+escapeHtml(r.time||"Time not set")+'</span></div></div></article>').join("")+'</div><p class="schedule-empty" id="schedule-empty" hidden>No matching student found.</p></div>';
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
 const match=String(period||"").match(/([A-Za-z]+)\s+(\d{4})/),wantedMonth=match?keyOf(match[1]):"",wantedYear=match?match[2]:"";
 let paid=0,due=0,has=false;
 for(const row of data.slice(at+1)){const year=String(row[yearCol]||"").replace(/\.0$/,"").trim(),month=keyOf(row[monthCol]);if(!year||!month||year!==wantedYear||month!==wantedMonth)continue;const amount=number(row[amountCol]);if(amount===null)continue;has=true;if(String(row[paidCol]||"").trim())paid+=amount;else due+=amount}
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
 return '<section class="fee-payment-ledger"><div class="fee-section-title"><div><b>All Payment Records</b><small>Every payment entry from the Excel Fee Payments sheet</small></div><strong>'+payments.length.toLocaleString("en-US")+' payments · '+money(total)+'</strong></div><div class="fee-ledger-toolbar"><input id="fee-payment-search" type="search" placeholder="Search student, ID, date or receipt…"><span>Read only · Excel source</span></div><div class="fee-ledger-scroll"><table class="fee-ledger-table"><thead><tr><th>#</th><th>Payment Date</th><th>Student Name</th><th>Student ID</th><th>Fee Type</th><th>Fee For</th><th>Amount (incl. VAT)</th><th>Method</th><th>Receipt No.</th><th>Timing</th></tr></thead><tbody id="fee-payment-rows">'+payments.map((p,i)=>'<tr data-search="'+escapeHtml([p.date,p.id,p.name,p.type,p.period,p.method,p.receipt,p.timing].join(" ").toLowerCase())+'"><td>'+String(i+1)+'</td><td>'+escapeHtml(p.date)+'</td><td><b>'+escapeHtml(p.name)+'</b></td><td>'+escapeHtml(p.id||"—")+'</td><td>'+escapeHtml(p.type||"—")+'</td><td>'+escapeHtml(p.period||"—")+'</td><td class="fee-ledger-amount">'+money(p.amount)+'</td><td>'+escapeHtml(p.method||"—")+'</td><td>'+escapeHtml(p.receipt||"—")+'</td><td>'+escapeHtml(p.timing||"—")+'</td></tr>').join("")+'</tbody></table></div><p class="fee-ledger-empty" id="fee-payment-empty" hidden>No matching payment found.</p></section>';
}
function feeTrackerView(rows){
 const data=cleanRows(rows), norm=v=>keyOf(v);
 const findRow=(test,limit=data.length)=>{for(let i=0;i<Math.min(limit,data.length);i++)if(test(data[i].map(norm),data[i]))return i;return -1};
 const numCells=row=>(row||[]).map(number).filter(v=>v!==null);
 const moneyText=v=>v===null||v===undefined?"—":money(v);
 const headerAt=findRow(h=>h.includes("studentid")&&h.includes("studentname")&&h.includes("subjectthismonth")&&h.includes("feedueinclvat")&&h.includes("paid")&&h.includes("status"));
 if(headerAt<0)return cardRecords(normalize(data),"fees","Fee Tracker");
 const headers=data[headerAt].map(x=>String(x||"").trim());
 const col=(...names)=>{const wanted=names.map(norm);return headers.findIndex(h=>wanted.includes(norm(h)))};
 const c={id:col("Student ID"),name:col("Student Name"),subject:col("Subject (this month)"),fee:col("Fee Due (incl. VAT)"),paid:col("Paid"),due:col("Balance"),status:col("Status"),advance:col("Advance Paid (this month, for later months)"),enrollment:col("Enrollment Fee Paid (this month / Paid)")};
 const calculated=feeTrackerFormulaSummary(rowsOf("fees|Students"),rowsOf("fees|Fee Payments"),rowsOf("fees|No ID Students"),rowsOf("fees|Subject Changes"),rowsOf("fees|Fee Rates"),state.period);
 const excelSummary=feeTrackerPeriodSummary(data,state.period);
 const records=(calculated?.studentDetails?.length?calculated.studentDetails.map(r=>({id:String(r.id||"").trim(),name:String(r.name||"").trim(),subject:String(r.subject||"").trim(),fee:number(r.fee),paid:number(r.paid),due:number(r.due),status:String(r.status||"").trim(),advance:0,enrollment:number(r.enrollmentPaid)})):data.slice(headerAt+1).map(row=>({id:String(row[c.id]||"").trim(),name:String(row[c.name]||"").trim(),subject:String(row[c.subject]||"").trim(),fee:number(row[c.fee]),paid:number(row[c.paid]),due:number(row[c.due]),status:String(row[c.status]||"").trim(),advance:number(row[c.advance]),enrollment:number(row[c.enrollment])}))).filter(r=>r.name&&/^\\d{8,}$/.test(r.id.replace(/\\.0$/,""))&&!/^(total|grand total|subtotal)$/i.test(r.name));
 const paymentStatus=r=>{const st=r.status.toLowerCase();if(/^paid$/.test(st))return "Paid";if(/partial/.test(st))return "Partial";if(/unpaid|due/.test(st))return "Unpaid";if(r.paid!==null&&r.fee!==null&&r.paid>=r.fee)return "Paid";if(r.paid!==null&&r.paid>0&&r.due!==null&&r.due>0)return "Partial";if(r.fee!==null&&r.paid!==null&&r.paid<=0&&r.fee>0)return "Unpaid";return "Other"};
 const status=state.feeStudentTab||"";
 const sourceMonth=(()=>{for(let i=0;i<Math.min(12,data.length);i++){const j=data[i].findIndex(v=>norm(v)==="selectmonth");if(j>=0)return {month:String(data[i][j+1]||""),year:Number(data[i][j+3])}}return {month:"",year:0}})();
 const selectedMonth={month:monthName(state.period.month),year:String(state.period.year)};
 const sourcePeriodMatches=!!(calculated||excelSummary);
 const collected=selectedMonthCollections(rowsOf("fees|Fee Payments"),rowsOf("fees|No ID Students"),state.period);
 const monthlyIncl=collected?collected.monthly:null;
 const enrollIncl=collected?collected.enrollment:null;
 const monthlyExcl=collected?collected.monthlyExcl:null;
 const enrollExcl=collected?collected.enrollmentExcl:null;
 const totalIncomeIncl=collected?collected.monthly+collected.enrollment:null;
 const totalIncomeExVat=collected?collected.monthlyExcl+collected.enrollmentExcl:null;
 const totalVat=collected?(collected.monthly-collected.monthlyExcl)+(collected.enrollment-collected.enrollmentExcl):null;
 const advAll=advanceAdjustedForPeriod(rowsOf("fees|Fee Payments"),rowsOf("fees|No ID Students"),state.period);
 const counts={Paid:0,Partial:0,Unpaid:0};records.forEach(r=>{const st=paymentStatus(r);if(counts[st]!==undefined)counts[st]++});
 if(status){
  const shown=records.filter(r=>status==="All"?true:paymentStatus(r)===status);
  const title=status==="All"?"All Students":status+" Students";
  return '<div class="fee-detail-page"><button class="fee-back" id="fee-detail-back">← Back to Fee Tracker</button><div class="fee-detail-heading"><div><p class="eyebrow">FEE & COLLECTION</p><h2>'+escapeHtml(title)+'</h2><small>'+shown.length+' students · '+escapeHtml(selectedMonth.month)+' '+escapeHtml(selectedMonth.year)+'</small></div></div><div class="fee-simple-students"><div class="fee-simple-table-wrap"><table class="fee-simple-table"><thead><tr><th>Student Name</th><th>Subjects</th><th>Amount</th></tr></thead><tbody>'+shown.map((r,i)=>{const subject=String(r.subject||"").trim().toLowerCase();const subjectCount=subject==="both"||subject.includes("math")&&subject.includes("english")?2:subject?1:0;const amount=status==="Paid"?r.paid:r.due;return '<tr><td><span class="fee-simple-index">'+(i+1)+'</span><b>'+escapeHtml(r.name)+'</b></td><td>'+(subjectCount?subjectCount+' Subject'+(subjectCount>1?"s":""):"—")+'</td><td>'+moneyText(amount)+'</td></tr>'}).join("")+'</tbody></table></div></div></div>';
 }
 const months=["January","February","March","April","May","June","July","August","September","October","November","December"];
 const monthOptions=months.map((m,i)=>'<option value="'+(i+1)+'" '+(i+1===state.period.month?"selected":"")+'>'+m+'</option>').join("");
 const years=availableDashboardYears();
 const yearOptions=years.map(y=>'<option value="'+y+'" '+(y===state.period.year?"selected":"")+'>'+y+'</option>').join("");
 const selectedPeriodLabel=selectedMonth.month+" "+selectedMonth.year;
 return '<section class="fee-simple-page fee-redesign"><header class="fee-simple-header"><div><p class="eyebrow">MONTHLY COLLECTION</p><h2>Fee Tracker</h2><small>Selected period: '+escapeHtml(selectedPeriodLabel)+'</small></div><div class="fee-period-pickers"><label>Month<select id="fee-period-month">'+monthOptions+'</select></label><label>Year<select id="fee-period-year">'+yearOptions+'</select></label></div></header><p class="fee-kpi-group-title">VAT Included</p><section class="fee-redesign-kpis"><article class="fee-redesign-kpi fee-kpi-month"><span>Total Monthly Fee</span><strong>'+moneyText(calculated?.monthlyFee??excelSummary?.monthlyFee??null)+'</strong><small>Full monthly fee · VAT included</small></article><article class="fee-redesign-kpi fee-kpi-enroll"><span>Total Enrollment Fee</span><strong>'+moneyText(calculated?.enrollmentFee??excelSummary?.enrollmentFee??null)+'</strong><small>Total enrollment fee · VAT included</small></article><article class="fee-redesign-kpi fee-kpi-income"><span>Monthly Fee Collected</span><strong>'+moneyText(monthlyIncl)+'</strong><small>Actually received through today · VAT included</small></article><article class="fee-redesign-kpi fee-kpi-billed"><span>Total Income</span><strong>'+moneyText(totalIncomeIncl)+'</strong><small>Monthly + Enrollment collected · VAT included</small></article></section><p class="fee-kpi-group-title">VAT Excluded</p><section class="fee-redesign-kpis"><article class="fee-redesign-kpi fee-kpi-month"><span>Total Monthly Fee</span><strong>'+moneyText(calculated?.monthlyExcl??excelSummary?.monthlyExcl??null)+'</strong><small>Full monthly fee · VAT excluded</small></article><article class="fee-redesign-kpi fee-kpi-enroll"><span>Total Enrollment Fee</span><strong>'+moneyText(calculated?.enrollmentExcl??excelSummary?.enrollmentExcl??null)+'</strong><small>Total enrollment fee · VAT excluded</small></article><article class="fee-redesign-kpi fee-kpi-income"><span>Monthly Fee Collected</span><strong>'+moneyText(monthlyExcl)+'</strong><small>Actually received through today · VAT excluded</small></article><article class="fee-redesign-kpi fee-kpi-billed"><span>Total Income</span><strong>'+moneyText(totalIncomeExVat)+'</strong><small>Monthly + Enrollment collected · VAT excluded</small></article></section><p class="fee-kpi-group-title">VAT & Advance</p><section class="fee-redesign-secondary"><article class="fee-redesign-info"><span>Total VAT · billed fees</span><strong>'+moneyText(calculated?.vat??excelSummary?.vat??null)+'</strong></article><article class="fee-redesign-info advance"><span>Advance Adjusted · incl. VAT</span><strong>'+moneyText(advAll)+'</strong></article></section>'+(sourcePeriodMatches?'<section class="fee-redesign-status"><button type="button" data-fee-status="Paid" class="fee-status-card paid"><span>Paid</span><strong>'+counts.Paid+'</strong><small>View students →</small></button><button type="button" data-fee-status="Unpaid" class="fee-status-card unpaid"><span>Unpaid</span><strong>'+counts.Unpaid+'</strong><small>View students →</small></button></section>':'<p class="fee-simple-footnote">Student-level Paid/Unpaid details are not available for this selected month in the cached Fee Tracker sheet.</p>')+'<p class="fee-simple-footnote">Income shows actual monthly and enrollment payments received up to today for the selected month and year. Amounts are shown VAT-inclusive and VAT-exclusive as labelled. Paid/Unpaid student details are calculated from the source student and payment records for the selected month and year.</p></section>';
}
function bindFeeTracker(){
const paymentSearch=$("#fee-payment-search"),paymentRows=$("#fee-payment-rows"),paymentEmpty=$("#fee-payment-empty");if(paymentSearch&&paymentRows)paymentSearch.addEventListener("input",()=>{const q=paymentSearch.value.trim().toLowerCase();let count=0;paymentRows.querySelectorAll("tr").forEach(row=>{const show=row.dataset.search.includes(q);row.hidden=!show;if(show)count++});if(paymentEmpty)paymentEmpty.hidden=count!==0});
const monthPicker=$("#fee-period-month"),yearPicker=$("#fee-period-year");
const changePeriod=()=>{state.period.month=Number(monthPicker?.value)||state.period.month;state.period.year=Number(yearPicker?.value)||state.period.year;state.feeStudentTab="";updatePeriodSelectors();renderKpis();const d=state.cache["fees|Fee Tracker"];if(d)renderSheet(d)};
if(monthPicker)monthPicker.addEventListener("change",changePeriod);
if(yearPicker)yearPicker.addEventListener("change",changePeriod);
const search=$("#fee-search"),list=$("#fee-student-list"),empty=$("#fee-no-results");if(list&&search)search.addEventListener("input",()=>{const q=search.value.trim().toLowerCase();let count=0;list.querySelectorAll(".fee-student-card").forEach(card=>{const show=card.dataset.search.includes(q);card.hidden=!show;if(show)count++});if(empty)empty.hidden=count!==0});
document.querySelectorAll("[data-fee-status]").forEach(btn=>btn.addEventListener("click",()=>{state.feeStudentTab=btn.dataset.feeStatus;saveView();const d=state.cache["fees|Fee Tracker"];if(d)renderSheet(d)}));
const back=$("#fee-detail-back");if(back)back.addEventListener("click",()=>{state.feeStudentTab="";saveView();const d=state.cache["fees|Fee Tracker"];if(d)renderSheet(d)});
const ds=$("#fee-detail-search"),dl=$("#fee-detail-list"),de=$("#fee-detail-empty");if(ds&&dl)ds.addEventListener("input",()=>{const q=ds.value.trim().toLowerCase();let count=0;dl.querySelectorAll(".fee-student-card").forEach(card=>{const show=card.dataset.search.includes(q);card.hidden=!show;if(show)count++});if(de)de.hidden=count!==0});
}
function dateIso(value){
 const s=String(value??"").trim();if(!s)return "";
 let m=s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);if(m)return m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0");
 m=s.match(/^(\d{1,2})[-/ ]([A-Za-z]{3,})[-/ ](\d{4})$/);if(m){const mo=new Date(m[2]+" 1, 2000").getMonth()+1;return mo?m[3]+"-"+String(mo).padStart(2,"0")+"-"+m[1].padStart(2,"0"):""}
 m=s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);if(m)return m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");
 const d=new Date(s);return Number.isNaN(d.getTime())?"":d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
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
 const totals={total:0,cash:0,bank:0,bkash:0,cardOther:0,noId:0};
 for(const r of list){
  totals.total+=r.amount;
  if(!r.id)totals.noId+=r.amount;
  else if(/cash/i.test(r.method))totals.cash+=r.amount;
  else if(/bank|transfer/i.test(r.method))totals.bank+=r.amount;
  else if(/bkash|bikash/i.test(r.method))totals.bkash+=r.amount;
  else totals.cardOther+=r.amount;
 }
 return '<div class="daily-collection-head"><div><p class="eyebrow">PAYMENT DATE · FEE PAYMENTS + NO ID STUDENTS</p><h2>Daily Collection</h2><small>All actual receipts · part-payments included · No-ID provisional receipts included</small></div><label class="daily-date-filter"><span>Select Date</span><input type="date" id="daily-collection-date" value="'+escapeHtml(selected)+'"></label></div><section class="daily-collection-kpis"><article class="student-kpi active"><span>Total Collection</span><strong>'+money(totals.total)+'</strong><small>All payments received on selected date</small></article><article class="student-kpi"><span>Students Paid</span><strong>'+unique.size.toLocaleString("en-US")+'</strong><small>Unique Student IDs / names</small></article><article class="student-kpi"><span>Cash</span><strong>'+money(totals.cash)+'</strong><small>Cash method</small></article><article class="student-kpi"><span>Bank</span><strong>'+money(totals.bank)+'</strong><small>Bank / transfer</small></article><article class="student-kpi"><span>bKash</span><strong>'+money(totals.bkash)+'</strong><small>bKash receipts</small></article><article class="student-kpi"><span>Card / Other</span><strong>'+money(totals.cardOther)+'</strong><small>Card and other recorded methods</small></article><article class="student-kpi"><span>No-ID Students</span><strong>'+money(totals.noId)+'</strong><small>No-ID provisional receipts</small></article></section><div class="data-toolbar"><div><b>'+list.length.toLocaleString("en-US")+' payment entries</b><small>Unpaid students are intentionally not shown here.</small></div></div><div class="daily-payment-list">'+list.map((r,i)=>'<article class="daily-payment-row"><span class="schedule-number">'+String(i+1).padStart(2,"0")+'</span><div><b>'+escapeHtml(r.name)+'</b><small>'+escapeHtml(r.id||"No Student ID")+' · '+escapeHtml(r.type||"Payment")+' · '+escapeHtml(r.method||"Method not recorded")+'</small></div><strong>'+money(r.amount)+'</strong></article>').join("")+'</div>'+(list.length?"":'<p class="muted">No payments recorded for this date.</p>');
}
function bindDailyCollection(){
 const input=$("#daily-collection-date");if(input)input.addEventListener("change",()=>{state.dailyCollectionDate=input.value;const d=state.cache["fees|Fee Payments"];if(d)$("#sheet-content").innerHTML=dailyCollectionView(d.rows,state.cache["fees|No ID Students"]?.rows||[]),bindDailyCollection()});
}
function feeManagementReportView(rows){
 const data=cleanRows(rows);
 if(!data.length)return '<div class="empty-state compact"><h3>Report data not available</h3><p>The Excel Report sheet returned no rows.</p></div>';
 const title=data.find(r=>r.length===1)?.[0]||"Fee Management Report";
 const body=data.map((r,i)=>'<tr>'+r.map((cell,j)=>'<td class="'+(j===0?"report-label":"")+'">'+escapeHtml(cell)+'</td>').join("")+'</tr>').join("");
 return '<section class="fee-excel-report" id="fee-excel-report"><div class="fee-report-toolbar"><div><p class="eyebrow">FEE MANAGEMENT</p><h2>'+escapeHtml(title)+'</h2><small>Excel Report · VAT included as shown in source workbook</small></div><button type="button" class="primary-button" id="fee-report-pdf">Download PDF</button></div><div class="fee-report-sheet-wrap"><table class="fee-report-sheet"><tbody>'+body+'</tbody></table></div><p class="fee-report-note">To save as PDF, choose “Save as PDF” in the print dialog.</p></section>';
}
function bindFeeManagementReport(){
 const b=$("#fee-report-pdf");if(b)b.addEventListener("click",()=>window.print());
 const month=$("#fee-report-month"),year=$("#fee-report-year");
 const change=()=>{if(month)state.period.month=Number(month.value)||state.period.month;if(year)state.period.year=Number(year.value)||state.period.year;state.feeStudentTab="";updatePeriodSelectors();renderKpis();renderCollectionInsight();const d=state.cache["fees|Report"];if(d)renderSheet(d)};
 if(month)month.addEventListener("change",change);if(year)year.addEventListener("change",change);
}
function feeReportExcelView(rows){
 const data=(rows||[]).map(r=>(r||[]).map(v=>String(v??"").trim()));
 const rowFor=label=>data.find(r=>keyOf(r[0])===keyOf(label)||keyOf(r[0]).startsWith(keyOf(label)))||[];
 const cell=(row,index)=>row[index]??"";
 const fmt=value=>{if(value===null||value===undefined||value==="")return "—";if(typeof value==="number"&&Number.isFinite(value))return value.toLocaleString("en-US",{maximumFractionDigits:0});const s=String(value??"").trim();if(/^[+-]?\d[\d,]*(\.\d+)?$/.test(s)){const n=Number(s.replace(/,/g,""));if(Number.isFinite(n))return n.toLocaleString("en-US",{maximumFractionDigits:0})}return escapeHtml(s)};
 const period=state.period;
 const calculated=feeTrackerFormulaSummary(rowsOf("fees|Students"),rowsOf("fees|Fee Payments"),rowsOf("fees|No ID Students"),rowsOf("fees|Subject Changes"),rowsOf("fees|Fee Rates"),period);
 const collections=selectedMonthCollections(rowsOf("fees|Fee Payments"),rowsOf("fees|No ID Students"),period);
 const advanceReceived=advanceReceivedThisMonth(rowsOf("fees|Fee Payments"),rowsOf("fees|No ID Students"),period);
 const advanceAdjusted=advanceAdjustedForPeriod(rowsOf("fees|Fee Payments"),rowsOf("fees|No ID Students"),period);
 const cashReceived=feePaymentPeriodTotals(rowsOf("fees|Fee Payments"),rowsOf("fees|No ID Students"),period);
 const dynamic=!!(calculated&&collections);
 const title=dynamic?"Monthly Fee Report – "+monthName(period.month)+" "+period.year:(cell(rowFor("Monthly Fee Report"),0)||"Monthly Fee Report");
 const printDate=dynamic?"Printed on: "+new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Dhaka",day:"2-digit",month:"short",year:"numeric"}).format(new Date()).replace(/ /g,"-"):(cell(rowFor("Printed on:"),0)||"");
 const month=dynamic?monthName(period.month):cell(rowFor("Select Month"),1),year=dynamic?String(period.year):cell(rowFor("Select Month"),4);
 const dynamicValues={
  "Total students":[undefined,undefined,undefined,undefined,calculated?.totalStudents],
  "New students this month":[undefined,undefined,undefined,undefined,calculated?.newStudents],
  "New subjects this month":[undefined,undefined,undefined,undefined,calculated?.newSubjects],
  "Total subjects (Math + English)":[undefined,undefined,undefined,undefined,calculated?.subjects],
  "Students with 1 subject / 2 subjects":[undefined,undefined,undefined,undefined,calculated?calculated.oneSubjectStudents+" / "+calculated.twoSubjectStudents:undefined],
  "Half-month students":[undefined,undefined,undefined,undefined,calculated?.halfMonthStudents],
  "Fee-free students":[undefined,undefined,undefined,undefined,calculated?.feeFreeStudents],
  "Monthly Fee (due this month)":[calculated?.monthlyExcl,calculated?.monthlyVat,calculated?.monthlyFee],
  "Enrollment Fee (received this month)":[calculated?.enrollmentExcl,calculated?.enrollmentVat,calculated?.enrollmentFee],
  "TOTAL":[calculated?.incomeWithoutVat,calculated?.vat,calculated?.totalWithVat],
  "Monthly Fee collected (incl. VAT)":[undefined,undefined,undefined,undefined,collections?.monthly],
  "Balance Due (monthly fee)":[undefined,undefined,undefined,undefined,calculated&&collections?Math.max(0,calculated.monthlyFee-collections.monthly):undefined],
  "Total Cash Received in the month (by payment date)":[undefined,undefined,undefined,undefined,cashReceived?.collected],
  "Received this month – Monthly + Enrollment Fee":[undefined,undefined,undefined,undefined,advanceReceived?.total],
  "Received this month – Only Enrollment Fee":[undefined,undefined,undefined,undefined,advanceReceived?.enrollment],
  "Total advance received this month":[undefined,undefined,undefined,undefined,advanceReceived?.total],
  "Advance adjusted against this month's fee (for information – already inside this month's fee)":[undefined,undefined,undefined,undefined,advanceAdjusted],
  "This month's TOTAL (monthly fee + enrollment, incl. VAT)":[undefined,undefined,undefined,undefined,calculated?.totalWithVat],
  "+ Advance received this month":[undefined,undefined,undefined,undefined,advanceReceived?.total],
  "GRAND TOTAL incl. advance received (incl. VAT)":[undefined,undefined,undefined,undefined,(calculated?calculated.totalWithVat+(advanceReceived?.total||0):undefined)]
 };
 const val=(label,index)=>{const values=dynamicValues[label];if(dynamic&&values)return fmt(values[index]);return fmt(cell(rowFor(label),index))};
 const labelCell=(label,cls="")=>'<td colspan="4" class="fr-label '+cls+'">'+escapeHtml(label)+'</td>';
 const valueCell=(value,cls="")=>'<td colspan="2" class="fr-value '+cls+'">'+value+'</td>';
 const line=(label,value,cls="")=>'<tr class="fr-line '+cls+'">'+labelCell(label)+valueCell(value)+'</tr>';
 const moneyLine=(label,d,e,f,cls="")=>'<tr class="fr-line '+cls+'"><td colspan="3" class="fr-label">'+escapeHtml(label)+'</td><td class="fr-number">'+d+'</td><td class="fr-number">'+e+'</td><td class="fr-number">'+f+'</td></tr>';
 const months=["January","February","March","April","May","June","July","August","September","October","November","December"];
 const monthOptions=months.map((m,i)=>'<option value="'+(i+1)+'" '+(i+1===period.month?"selected":"")+'>'+m+'</option>').join("");
 const years=availableDashboardYears(),yearOptions=years.map(y=>'<option value="'+y+'" '+(y===period.year?"selected":"")+'>'+y+'</option>').join("");
 const html=[];
 html.push('<tr class="fr-title"><td colspan="6">BRAC Kumon Kallyanpur Center</td></tr>');
 html.push('<tr class="fr-subtitle"><td colspan="6">'+escapeHtml(title)+'</td></tr>');
 html.push('<tr class="fr-printed"><td colspan="6">'+escapeHtml(printDate)+'</td></tr>');
 html.push('<tr class="fr-period"><td class="fr-period-label">Select Month</td><td colspan="2" class="fr-period-value">'+escapeHtml(month)+'</td><td class="fr-period-label">Year</td><td colspan="2" class="fr-period-value">'+escapeHtml(year)+'</td></tr>');
 html.push('<tr class="fr-section"><td colspan="6">STUDENTS</td></tr>');
 for(const label of ["Total students","New students this month","New subjects this month","Total subjects (Math + English)","Students with 1 subject / 2 subjects","Half-month students","Fee-free students"]) html.push(line(label,val(label,4)));
 html.push('<tr class="fr-section"><td colspan="6">MONEY (BDT)</td></tr>');
 html.push('<tr class="fr-column-head"><td colspan="3">What</td><td>Excl. VAT</td><td>VAT</td><td>Total (incl. VAT)</td></tr>');
 html.push(moneyLine("Monthly Fee (due this month)",val("Monthly Fee (due this month)",3),val("Monthly Fee (due this month)",4),val("Monthly Fee (due this month)",5)));
 html.push(moneyLine("Enrollment Fee (received this month)",val("Enrollment Fee (received this month)",3),val("Enrollment Fee (received this month)",4),val("Enrollment Fee (received this month)",5)));
 html.push(moneyLine("TOTAL",val("TOTAL",3),val("TOTAL",4),val("TOTAL",5),"fr-total"));
 for(const label of ["Monthly Fee collected (incl. VAT)","Balance Due (monthly fee)","Total Cash Received in the month (by payment date)"]) html.push(line(label,val(label,4)));
 html.push('<tr class="fr-section"><td colspan="6">ADVANCE (BDT, incl. VAT)</td></tr>');
 html.push('<tr class="fr-column-head"><td colspan="4">Item</td><td colspan="2">Amount</td></tr>');
 for(const label of ["Received this month – Monthly + Enrollment Fee","Received this month – Only Enrollment Fee"]) html.push(line(label,val(label,4)));
 html.push(line("Total advance received this month",val("Total advance received this month",4),"fr-total"));
 html.push(line("Advance adjusted against this month's fee (for information – already inside this month's fee)",val("Advance adjusted against this month's fee (for information – already inside this month's fee)",4),"fr-advance-note"));
 html.push(line("This month's TOTAL (monthly fee + enrollment, incl. VAT)",val("This month's TOTAL (monthly fee + enrollment, incl. VAT)",4)));
 html.push(line("+ Advance received this month",val("+ Advance received this month",4)));
 html.push(line("GRAND TOTAL incl. advance received (incl. VAT)",val("GRAND TOTAL incl. advance received (incl. VAT)",4),"fr-total"));
 html.push('<tr class="fr-signature-lines"><td colspan="2">_________________________</td><td colspan="2">_________________________</td><td colspan="2">_________________________</td></tr>');
 html.push('<tr class="fr-signature-labels"><td colspan="2">Checked by</td><td colspan="2">Prepared by</td><td colspan="2">Approved by</td></tr>');
 return '<section class="fee-report-excel" id="fee-excel-report"><div class="fee-report-toolbar"><div><p class="eyebrow">FEE MANAGEMENT</p><h2>Monthly Fee Report</h2><small>Source: Excel Report layout · calculated from original fee records</small></div><div class="fee-period-pickers"><label>Month<select id="fee-report-month">'+monthOptions+'</select></label><label>Year<select id="fee-report-year">'+yearOptions+'</select></label><button type="button" class="primary-button" id="fee-report-pdf">Download PDF</button></div></div><div class="fee-report-page"><table class="fee-report-sheet"><colgroup><col><col><col><col><col><col></colgroup><tbody>'+html.join("")+'</tbody></table></div><p class="fee-report-note">Choose “Save as PDF” in the print dialog.</p></section>';
}

function bindFeeManagementReport(){const b=$("#fee-report-pdf");if(b)b.addEventListener("click",()=>window.print())}

function financePeriodFromLabel(value){
 const s=String(value||"").trim(),m=s.match(/^([A-Za-z]+)\s+(20\d{2})$/);if(!m)return null;
 const month=["january","february","march","april","may","june","july","august","september","october","november","december"].findIndex(name=>name.startsWith(m[1].toLowerCase()));
 return month<0?null:{month:month+1,year:Number(m[2])};
}
function financePeriodLabel(month,year){return monthName(month)+" "+year}
function financialRoyaltyView(royaltyRows){
 const months=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
 const findHeader=(rows,required)=>{const data=cleanRows(rows);for(let i=0;i<Math.min(data.length,40);i++){const normalized=data[i].map(keyOf);if(required.every(k=>normalized.some(h=>h.includes(keyOf(k)))))return {head:data[i],body:data.slice(i+1)};}return {head:[],body:[]};};
 const royalty=findHeader(royaltyRows,["Royalty For Year","Royalty For Month","Kumon's Amount (BDT)","Our Calculation","Difference"]);
 const income=findHeader(rowsOf("finance|Income"),["Date","Income Type","Amount (BDT)","Kumon Royalty","Revenue"]);
 if(!royalty.head.length)return '<div class="empty-state compact"><h3>Royalty columns not found</h3><p>Could not locate the required columns in the Royalty Excel sheet.</p></div>';
 const ri={year:royalty.head.findIndex(v=>keyOf(v).includes("royaltyforyear")),month:royalty.head.findIndex(v=>keyOf(v).includes("royaltyformonth")),kumon:royalty.head.findIndex(v=>keyOf(v).includes("kumonsamountbdt")),difference:royalty.head.findIndex(v=>keyOf(v)==="difference")};
 const ii={date:income.head.findIndex(v=>keyOf(v)==="date"),royalty:income.head.findIndex(v=>keyOf(v)==="kumonroyalty")};
 const royaltyRecords=royalty.body.map(r=>({year:Number(r[ri.year]),month:months.indexOf(String(r[ri.month]||"").trim().slice(0,3).toLowerCase())+1})).filter(x=>Number.isInteger(x.year)&&x.year>2000&&x.month>0);
 const incomeRecords=income.body.map(r=>{const iso=dateIso(r[ii.date]);return iso?{year:Number(iso.slice(0,4)),month:Number(iso.slice(5,7))}:null;}).filter(x=>x&&Number.isInteger(x.year)&&x.month>=1&&x.month<=12);
 const available=[...royaltyRecords,...incomeRecords];
 if(!state.financeRoyaltyPeriod){const latest=available.slice().sort((a,b)=>a.year-b.year||a.month-b.month).at(-1);state.financeRoyaltyPeriod=latest?{...latest}:currentBangladeshPeriod();}
 const period=state.financeRoyaltyPeriod;
 const years=[...new Set([...available.map(x=>x.year),period.year])].sort((a,b)=>a-b);
 const yearOptions=years.map(y=>'<option value="'+y+'" '+(y===period.year?"selected":"")+'>'+y+'</option>').join("");
 const monthOptions=Array.from({length:12},(_,i)=>'<option value="'+(i+1)+'" '+(i+1===period.month?"selected":"")+'>'+monthName(i+1)+'</option>').join("");
 const sourceRow=royalty.body.find(r=>Number(r[ri.year])===period.year&&months.indexOf(String(r[ri.month]||"").trim().slice(0,3).toLowerCase())===period.month-1);
 const periodIncome=income.body.filter(r=>{const iso=dateIso(r[ii.date]);return !!iso&&Number(iso.slice(0,4))===period.year&&Number(iso.slice(5,7))===period.month;});
 const royaltyValues=periodIncome.map(r=>number(r[ii.royalty])).filter(v=>v!==null);
 const ourCalculation=periodIncome.length?(royaltyValues.length?royaltyValues.reduce((a,b)=>a+b,0):null):0;
 const kumonAmount=sourceRow?number(sourceRow[ri.kumon]):null;
 const excelDifference=sourceRow?number(sourceRow[ri.difference]):null;
 const difference=excelDifference!==null?excelDifference:(kumonAmount!==null&&ourCalculation!==null?kumonAmount-ourCalculation:null);
 const cards=[["Kumon's Amount",kumonAmount,"kumon-amount"],["Our Calculation",ourCalculation,"our-calculation"],["Difference",difference,"royalty-difference"]].map(([label,value,cls])=>'<article class="finance-kpi royalty-recon-kpi '+cls+'"><span>'+escapeHtml(label)+'</span><strong>'+(value===null||value===undefined?"—":escapeHtml(money(value)))+'</strong></article>').join("");
 return '<section class="financial-view royalty-page"><header class="financial-heading"><div><p class="eyebrow">FINANCIAL MANAGEMENT</p><h2>Royalty</h2><small>Our Calculation from Income sheet · '+escapeHtml(financePeriodLabel(period.month,period.year))+'</small></div><div class="finance-period-pickers"><label>Month<select id="royalty-period-month">'+monthOptions+'</select></label><label>Year<select id="royalty-period-year">'+yearOptions+'</select></label></div></header><section class="finance-royalty-panel"><div class="finance-kpis finance-royalty-kpis">'+cards+'</div></section></section>';
}
function bindFinancialRoyalty(){
 const month=$("#royalty-period-month"),year=$("#royalty-period-year");
 const change=()=>{if(!state.financeRoyaltyPeriod)state.financeRoyaltyPeriod=currentBangladeshPeriod();if(month)state.financeRoyaltyPeriod.month=Number(month.value)||state.financeRoyaltyPeriod.month;if(year)state.financeRoyaltyPeriod.year=Number(year.value)||state.financeRoyaltyPeriod.year;const d=state.cache["finance|Royalty"];if(d)renderSheet(d)};
 if(month)month.addEventListener("change",change);if(year)year.addEventListener("change",change);
}
function financialLedgerSummary(expenseRows,period,incomeRows,salaryRows){
 const findHeader=(rows,required,limit=40)=>{const data=cleanRows(rows);for(let i=0;i<Math.min(data.length,limit);i++){const normalized=data[i].map(keyOf);if(required.every(k=>normalized.includes(keyOf(k))))return {headers:data[i].map(x=>String(x||"").trim()),body:data.slice(i+1)};}return {headers:[],body:[]};};
 const incomeData=findHeader(incomeRows,["Date","Income Type","Amount (BDT)","Kumon Royalty","Revenue"]);
 const expenseData=findHeader(expenseRows,["Date","Category","Amount (BDT)"]);
 if(!incomeData.headers.length||!expenseData.headers.length||!period)return null;
 const col=(headers,patterns)=>findColumn(headers,patterns);
 const ih=incomeData.headers,ib=incomeData.body;
 const ic={date:col(ih,["date"]),amount:col(ih,["amountbdt"]),royalty:col(ih,["kumonroyalty"]),revenue:col(ih,["revenue"])};
 if(!ic.date||!ic.amount||!ic.royalty||!ic.revenue)return null;
 const inPeriod=ib.filter(r=>{const iso=dateIso(r[ih.indexOf(ic.date)]);return !!iso&&Number(iso.slice(0,4))===period.year&&Number(iso.slice(5,7))===period.month;});
 const sumSource=(records,index)=>{const values=records.map(r=>number(r[index])).filter(v=>v!==null);return records.length?(values.length?values.reduce((a,b)=>a+b,0):null):0;};
 const incomeTotal=sumSource(inPeriod,ih.indexOf(ic.amount));
 const royalty=sumSource(inPeriod,ih.indexOf(ic.royalty));
 const revenue=sumSource(inPeriod,ih.indexOf(ic.revenue));
 const eh=expenseData.headers,eb=expenseData.body;
 const ec={date:col(eh,["date"]),category:col(eh,["category"]),amount:col(eh,["amountbdt"]),forMonth:col(eh,["expenseformonth"])};
 const samePeriod=value=>{const iso=dateIso(value);return !!iso&&Number(iso.slice(0,4))===period.year&&Number(iso.slice(5,7))===period.month};
 const periodMatches=value=>{const parsed=financePeriodFromLabel(value);return !!parsed&&parsed.year===period.year&&parsed.month===period.month};
 const normalExpenses=eb.filter(r=>r[eh.indexOf(ec.category)]&&keyOf(r[eh.indexOf(ec.category)])!=="salary"&&number(r[eh.indexOf(ec.amount)])!==null&&(String(ec.forMonth? r[eh.indexOf(ec.forMonth)]||"": "").trim()?periodMatches(r[eh.indexOf(ec.forMonth)]):samePeriod(r[eh.indexOf(ec.date)])));
 const otherExpenses=normalExpenses.reduce((sum,r)=>sum+(number(r[eh.indexOf(ec.amount)])||0),0);
 const salaryData=cleanRows(salaryRows||[]);
 const salaryPeriodCell=salaryData.flat().map(v=>String(v||"")).find(v=>/salary\s+period\s*:/i.test(v));
 const salaryPeriodMatch=salaryPeriodCell?.match(/salary\s+period\s*:\s*([A-Za-z]+\s+\d{4})/i);
 const salaryPeriod=salaryPeriodMatch?financePeriodFromLabel(salaryPeriodMatch[1]):null;
 let salaryTotal=null;
 if(salaryPeriod&&salaryPeriod.month===period.month&&salaryPeriod.year===period.year){
  for(let r=0;r<salaryData.length;r++){
   const c=salaryData[r].findIndex(v=>keyOf(v)==="totalpayablesalary");
   if(c>=0){salaryTotal=number(salaryData[r+1]?.[c]);break;}
  }
 }
 const categories=new Map();
 for(const r of normalExpenses){const category=String(r[eh.indexOf(ec.category)]||"").trim();categories.set(category,(categories.get(category)||0)+(number(r[eh.indexOf(ec.amount)])||0));}
 if(salaryTotal!==null)categories.set("Salary",salaryTotal);
 const totalExpenses=salaryTotal===null?null:otherExpenses+salaryTotal;
 const years=new Set();
 for(const r of eb){const iso=dateIso(r[eh.indexOf(ec.date)]);if(iso)years.add(Number(iso.slice(0,4)));const p=financePeriodFromLabel(ec.forMonth?r[eh.indexOf(ec.forMonth)]:"");if(p)years.add(p.year);}
 for(const r of ib){const iso=dateIso(r[ih.indexOf(ic.date)]);if(iso)years.add(Number(iso.slice(0,4)));}
 years.add(currentBangladeshPeriod().year);
 if(salaryPeriod)years.add(salaryPeriod.year);
 return {income:incomeTotal,royalty,revenue,salary:salaryTotal,otherExpenses,expenses:totalExpenses,net:revenue===null||totalExpenses===null?null:revenue-totalExpenses,categories:[...categories.entries()].sort((a,b)=>b[1]-a[1]),years:[...years].filter(y=>y>=2000&&y<=2100).sort((a,b)=>b-a),salaryPeriod};
}
function financialDashboardView(rows){
 const data=cleanRows(rows),expenseRows=rowsOf("finance|Expenses");
 const periodRow=data.find(r=>r.some(v=>keyOf(v)==="selectmonth")&&r.some(v=>keyOf(v)==="selectyear"));
 if(!state.financePeriod){
  const p=financePeriodFromLabel(String(periodRow?.[1]||"")+" "+String(periodRow?.[3]||""));
  state.financePeriod=p||currentBangladeshPeriod();
 }
 const incomeRows=rowsOf("finance|Income");
 const summary=financialLedgerSummary(expenseRows,state.financePeriod,incomeRows,rowsOf("employees|Monthly Report"));
 const period=state.financePeriod,years=summary?.years?.length?summary.years:[period.year];
 const monthOptions=Array.from({length:12},(_,i)=>'<option value="'+(i+1)+'" '+(i+1===period.month?"selected":"")+'>'+monthName(i+1)+'</option>').join("");
 const yearOptions=years.map(y=>'<option value="'+y+'" '+(y===period.year?"selected":"")+'>'+y+'</option>').join("");
 const items=[["Total Income (received)","income",summary?.income],["Kumon Royalty","royalty",summary?.royalty],["Revenue (Income − Royalty)","revenue",summary?.revenue],["Total Expenses","expense",summary?.expenses],["NET PROFIT / (LOSS)","net",summary?.net]];
 const cards=items.map(([label,cls,value])=>'<article class="finance-kpi '+cls+'"><span>'+escapeHtml(label)+'</span><strong>'+ (value===undefined?"—":escapeHtml(money(value)))+'</strong></article>').join("");
 const categoryRows=(summary?.categories||[]).map(([name,amount])=>[name,money(amount),summary.expenses?((amount/summary.expenses)*100).toFixed(1)+"%":"0.0%"]);
 const table=(heads,records)=>'<div class="finance-table-wrap"><table class="finance-table"><thead><tr>'+heads.map(x=>'<th>'+escapeHtml(x)+'</th>').join("")+'</tr></thead><tbody>'+records.map(r=>'<tr>'+r.map(x=>'<td>'+escapeHtml(x||"—")+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
 const categoryPanel='<section class="finance-panel finance-category-panel"><h3>Expenses by Category · '+escapeHtml(financePeriodLabel(period.month,period.year))+'</h3>'+(categoryRows.length?table(["Category","Amount","% of Expenses"],categoryRows):'<p class="finance-empty-note">'+(summary?'No expense entries for this month.':'Expense data is still unavailable.')+'</p>')+'</section>';
 const empty=!summary?'<p class="finance-empty-note finance-load-warning">Income / Expenses sheet data could not be read. Reopen this section to retry.</p>':"";
 return '<section class="financial-view"><header class="financial-heading"><div><p class="eyebrow">FINANCIAL MANAGEMENT</p><h2>Financial Dashboard</h2><small>Selected period: '+escapeHtml(financePeriodLabel(period.month,period.year))+'</small></div><div class="finance-period-pickers"><label>Month<select id="finance-period-month">'+monthOptions+'</select></label><label>Year<select id="finance-period-year">'+yearOptions+'</select></label></div></header>'+empty+'<div class="finance-dashboard-grid"><section class="finance-kpis">'+cards+'</section>'+categoryPanel+'</div></section>';
}
function bindFinancialDashboard(){
 const month=$("#finance-period-month"),year=$("#finance-period-year");
 const change=()=>{if(month)state.financePeriod.month=Number(month.value)||state.financePeriod.month;if(year)state.financePeriod.year=Number(year.value)||state.financePeriod.year;const d=state.cache["finance|Dashboard"];if(d)renderSheet(d)};
 if(month)month.addEventListener("change",change);if(year)year.addEventListener("change",change);
 if(state.financeRefreshTimer)clearInterval(state.financeRefreshTimer);
 state.financeRefreshTimer=setInterval(async()=>{
  if(state.activeBook!=="finance"||state.activeSheet!=="Dashboard")return;
  try{
   state.cache["finance|Expenses"]=await api("/api/sheet?book=finance&sheet=Expenses&refresh=1");
   state.cache["employees|Monthly Report"]=await api("/api/sheet?book=employees&sheet=Monthly%20Report&refresh=1");
   state.cache["finance|Income"]=await api("/api/sheet?book=finance&sheet=Income&refresh=1");
   const d=state.cache["finance|Dashboard"];if(d)renderSheet(d);
  }catch{}
 },60000);
}
function financialLedgerView(rows,kind){
 const data=cleanRows(rows);
 const required=kind==="Income"?["Date","Income Type","Amount (BDT)","Kumon Royalty","Revenue"]:["Date","Category","Salary Year","Salary For Month"];
 const hi=data.findIndex(r=>required.every(h=>r.some(v=>keyOf(v)===keyOf(h))));
 if(hi<0)return '<div class="empty-state compact"><h3>Source columns not found</h3><p>Could not locate the expected Excel headings.</p></div>';
 const head=data[hi],body=data.slice(hi+1);
 const table=(heads,records)=>'<div class="finance-table-wrap"><table class="finance-table"><thead><tr>'+heads.map(x=>'<th>'+escapeHtml(x||"")+'</th>').join("")+'</tr></thead><tbody>'+records.map(r=>'<tr>'+heads.map((_,i)=>'<td>'+escapeHtml(r[i]||"—")+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
 if(kind==="Income"){
  const records=body.filter(r=>r[0]&&r[1]&&r[2]);
  return '<section class="financial-view"><h2>Income Ledger</h2><p>'+records.length+' receipts · original Excel rows</p>'+table(head.slice(0,7),records)+'</section>';
 }
 const expenses=body.filter(r=>r[0]&&r[1]&&r[3]);
 const salaries=body.filter(r=>r[10]&&r[11]&&r[12]);
 return '<section class="financial-view"><h2>Expenses & Salary</h2><section class="finance-panel"><h3>Expense Payments</h3>'+table(head.slice(0,8),expenses)+'</section><section class="finance-panel"><h3>Salary Payments</h3>'+table(head.slice(10,17),salaries.map(r=>r.slice(10,17)))+'</section></section>';
}
function monthlyExpensesView(rows,salaryRows=[]){
 const data=cleanRows(rows);
 const selectorRow=data.find(r=>r.some(v=>keyOf(v)==="selectmonth")&&r.some(v=>keyOf(v)==="selectyear"));
 const monthCol=selectorRow?selectorRow.findIndex(v=>keyOf(v)==="selectmonth"):-1;
 const yearCol=selectorRow?selectorRow.findIndex(v=>keyOf(v)==="selectyear"):-1;
 const sourceMonth=monthCol>=0?String(selectorRow[monthCol+1]||"").trim():"";
 const sourceYear=yearCol>=0?Number(selectorRow[yearCol+1]):NaN;
 const sourcePeriod=financePeriodFromLabel(sourceMonth+" "+sourceYear);
 if(!state.monthlyExpensePeriod)state.monthlyExpensePeriod=sourcePeriod||currentBangladeshPeriod();
 const period=state.monthlyExpensePeriod;
 const hi=data.findIndex(r=>r.some(v=>keyOf(v)==="date")&&r.some(v=>keyOf(v)==="category")&&r.some(v=>keyOf(v)==="paidtodetails")&&r.some(v=>keyOf(v)==="amountbdt")&&r.some(v=>keyOf(v)==="method"));
 if(hi<0)return '<div class="empty-state compact"><h3>Month Expenses columns not found</h3><p>Could not locate the original Excel Month Expenses table.</p></div>';
 const head=data[hi],body=data.slice(hi+1);
 const idx={date:head.findIndex(v=>keyOf(v)==="date"),category:head.findIndex(v=>keyOf(v)==="category"),details:head.findIndex(v=>keyOf(v)==="paidtodetails"),amount:head.findIndex(v=>keyOf(v)==="amountbdt"),method:head.findIndex(v=>keyOf(v)==="method")};
 const rowsForPeriod=body.filter(r=>{
  const category=String(r[idx.category]||"").trim(),amount=number(r[idx.amount]),iso=dateIso(r[idx.date]);
  return !!category&&keyOf(category)!=="salary"&&amount!==null&&!!iso;
 });
 const otherExpenses=rowsForPeriod.reduce((sum,r)=>sum+(number(r[idx.amount])||0),0);
 const salaryData=cleanRows(salaryRows);
 const salaryPeriodCell=salaryData.flat().map(v=>String(v||"")).find(v=>/salary\s+period\s*:/i.test(v));
 const salaryPeriodMatch=salaryPeriodCell?.match(/salary\s+period\s*:\s*([A-Za-z]+\s+\d{4})/i);
 const salaryMatch=salaryPeriodMatch?.[1]?.match(/^([A-Za-z]+)\s+(\d{4})$/);
 const salaryMonth=salaryMatch?["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(salaryMatch[1].slice(0,3).toLowerCase())+1:0;
 let salary=null;
 if(salaryMatch&&salaryMonth===period.month&&Number(salaryMatch[2])===period.year){
  for(let r=0;r<salaryData.length;r++){
   const c=salaryData[r].findIndex(v=>keyOf(v)==="totalpayablesalary");
   if(c>=0){salary=number(salaryData[r+1]?.[c]);break;}
  }
 }
 const periodMatches=!!sourcePeriod&&sourcePeriod.month===period.month&&sourcePeriod.year===period.year;
 const totalExpenses=salary===null?null:otherExpenses+salary;
 const years=new Set([currentBangladeshPeriod().year]);
 if(sourcePeriod)years.add(sourcePeriod.year);
 for(const r of rowsForPeriod){const iso=dateIso(r[idx.date]);if(iso)years.add(Number(iso.slice(0,4)));}
 const monthOptions=Array.from({length:12},(_,i)=>'<option value="'+(i+1)+'" '+(i+1===period.month?"selected":"")+'>'+monthName(i+1)+'</option>').join("");
 const yearOptions=[...years].filter(y=>y>=2000&&y<=2100).sort((a,b)=>b-a).map(y=>'<option value="'+y+'" '+(y===period.year?"selected":"")+'>'+y+'</option>').join("");
 const kpis=[["Salary (for this month)",salary===null?"—":money(salary),"salary"],["Other Expenses",periodMatches?money(otherExpenses):"—","expense"],["TOTAL EXPENSES",periodMatches&&totalExpenses!==null?money(totalExpenses):"—","net"],["Entries shown",periodMatches?String(rowsForPeriod.length):"—","income"]];
 const cards=kpis.map(([label,value,cls])=>'<article class="finance-kpi '+cls+'"><span>'+escapeHtml(label)+'</span><strong>'+escapeHtml(value)+'</strong></article>').join("");
 const tableRows=rowsForPeriod.map(r=>'<tr>'+[idx.date,idx.category,idx.details,idx.amount,idx.method].map(i=>'<td>'+escapeHtml(r[i]||"—")+'</td>').join("")+'</tr>').join("");
 const columns=["Date","Category","Paid To / Details","Amount (BDT)","Method"];
 const table='<div class="finance-table-wrap"><table class="finance-table"><thead><tr>'+columns.map(v=>'<th>'+escapeHtml(v)+'</th>').join("")+'</tr></thead><tbody>'+tableRows+'</tbody></table></div>';
 const sourceMismatch=!periodMatches?'<p class="finance-empty-note">The Excel Month Expenses sheet is currently set to '+escapeHtml(sourceMonth+" "+sourceYear)+'. Change the month/year in the source workbook to view '+escapeHtml(financePeriodLabel(period.month,period.year))+'. No expenses have been reclassified in the app.</p>':"";
 const salaryNote=salary===null?'<p class="finance-empty-note">Salary for '+escapeHtml(financePeriodLabel(period.month,period.year))+' is not available in the app Salary Summary. The Salary Period in that summary must match the selected month.</p>':"";
 return '<section class="financial-view"><header class="financial-heading"><div><p class="eyebrow">FINANCIAL MANAGEMENT</p><h2>Monthly Expenses</h2><small>'+escapeHtml(financePeriodLabel(period.month,period.year))+' · Excel Month Expenses sheet + app Salary Summary</small></div><div class="finance-period-pickers"><label>Month<select id="monthly-expense-month">'+monthOptions+'</select></label><label>Year<select id="monthly-expense-year">'+yearOptions+'</select></label></div></header><section class="finance-kpis">'+cards+'</section><section class="finance-panel"><h3>Other Expense Entries · '+escapeHtml(financePeriodLabel(period.month,period.year))+'</h3>'+(periodMatches?(rowsForPeriod.length?table:'<p class="finance-empty-note">No other expense entries are listed in the Excel Month Expenses sheet for this month.</p>'):sourceMismatch)+salaryNote+'</section></section>';
}
function bindMonthlyExpenses(){
 const month=$("#monthly-expense-month"),year=$("#monthly-expense-year");
 const change=()=>{if(month)state.monthlyExpensePeriod.month=Number(month.value)||state.monthlyExpensePeriod.month;if(year)state.monthlyExpensePeriod.year=Number(year.value)||state.monthlyExpensePeriod.year;const d=state.cache["finance|Month Expenses"];if(d)renderSheet({...d,sheet:"Monthly Expenses"})};
 if(month)month.addEventListener("change",change);if(year)year.addEventListener("change",change);
}

function financialReportView(rows){
 const data=cleanRows(rows);
 const body=data.map(r=>'<tr class="'+(r.filter(Boolean).length<=1?"finance-report-section":"")+'">'+r.map(v=>'<td>'+escapeHtml(v||"")+'</td>').join("")+'</tr>').join("");
 return '<section class="financial-view"><header class="financial-heading"><div><p class="eyebrow">FINANCIAL MANAGEMENT</p><h2>Monthly Financial Report</h2><small>Original Excel Report sheet</small></div><button type="button" class="primary-button" id="finance-report-pdf">Download PDF</button></header><div class="finance-report-wrap"><table class="finance-report-table"><tbody>'+body+'</tbody></table></div></section>';
}

function renderSheet(d){const target=$("#sheet-content");if(!target)return;const rows=cleanRows(d.rows);const n=normalize(rows);const kv=keyValueView(rows);let html="";if(d.book==="finance"&&d.sheet==="Dashboard"){html=financialDashboardView(rows)}else if(d.book==="finance"&&d.sheet==="Royalty"){html=financialRoyaltyView(rows)}else if(d.book==="finance"&&d.sheet==="Income"){html=financialLedgerView(rows,"Income")}else if(d.book==="finance"&&(d.sheet==="Expenses"||d.sheet==="Monthly Expenses")){html=monthlyExpensesView(rows,state.cache["employees|Monthly Report"]?.rows||[])}else if(d.book==="fees"&&d.sheet==="Daily Collection"){html=dailyCollectionView(state.cache["fees|Fee Payments"]?.rows||rows,state.cache["fees|No ID Students"]?.rows||[])}else if(d.book==="fees"&&d.sheet==="Report"){html=feeReportExcelView(d.rows)}else if(d.book==="fees"&&d.sheet==="Fee Tracker"){html=feeTrackerView(rows)}else if(d.book==="employees"&&d.sheet==="Daily Attendance"){html=dailyAttendanceView(rows)}else if(d.book==="employees"&&d.sheet==="Monthly Report"){html=monthlySalaryReportView(rows,d.attendanceSummary||[],state.cache["finance|Expenses"]?.rows||[])}else if(d.book==="students"&&(d.sheet==="Class Schedule"||d.sheet==="New Students")){const sourceRows=d.sheet==="New Students"?(state.cache["students|Student Profile"]?.rows||rows):rows;html=scheduleListView(sourceRows,d.sheet)}else if(d.book==="students"&&d.sheet==="Student Profile"){html=studentProfileView(rows,state.cache["students|Student History"]?.rows||[],state.cache["fees|Fee Tracker"]?.rows||[])||cardRecords(n,d.book,d.sheet)}else if(d.sheet==="Dashboard"||d.sheet==="Report"||n.records.length===0){html=kv||cardRecords(n,d.book,d.sheet)}else{html=cardRecords(n,d.book,d.sheet)}target.innerHTML=html;if(d.book==="finance"&&d.sheet==="Dashboard"){bindFinancialDashboard();return}if(d.book==="finance"&&d.sheet==="Royalty"){bindFinancialRoyalty();return}if(d.book==="finance"&&d.sheet==="Monthly Expenses"){bindMonthlyExpenses();return}if(d.book==="finance")return;if(d.book==="fees"&&d.sheet==="Daily Collection"){bindDailyCollection();return}if(d.book==="fees"&&d.sheet==="Report"){bindFeeManagementReport();return}if(d.book==="fees"&&d.sheet==="Fee Tracker"){bindFeeTracker();return}if(d.book==="students"&&(d.sheet==="Class Schedule"||d.sheet==="New Students")){bindScheduleSearch();return}if(d.book==="students"&&d.sheet==="Student Profile"){bindStudentDirectory();return}const search=$("#record-search");if(search)search.addEventListener("input",()=>{const q=search.value.toLowerCase();document.querySelectorAll(".record-card").forEach(card=>card.hidden=!card.textContent.toLowerCase().includes(q))})}
async function loadSheet(book,sheet){state.activeSheet=sheet;const pageTitle=$("#section-page-name");if(pageTitle)pageTitle.textContent=sheet==="Dashboard"&&book==="finance"?"Financial Dashboard":sheet;const sectionTitle=$("#section-page-title");if(sectionTitle)sectionTitle.hidden=book==="finance"&&sheet==="Dashboard";saveView();const target=$("#sheet-content");if(!target)return;target.innerHTML='<div class="loading-state"><div class="spinner"></div><p>Loading '+escapeHtml(sheet)+'…</p></div>';try{const sourceSheet=book==="finance"&&sheet==="Monthly Expenses"?"Month Expenses":sheet;const refreshFeeTracker=book==="fees"&&sheet==="Fee Tracker";const fetchSheet=async(b,s,refresh=false)=>api("/api/sheet?book="+encodeURIComponent(b)+"&sheet="+encodeURIComponent(s)+(refresh?"&refresh=1":""));let d=refreshFeeTracker?await fetchSheet(book,sourceSheet,true):state.cache[book+"|"+sourceSheet];if(!d){d=await fetchSheet(book,sourceSheet);state.cache[book+"|"+sourceSheet]=d}if(book==="students"&&sheet==="New Students"&&!state.cache["students|Student Profile"]){state.cache["students|Student Profile"]=await api("/api/sheet?book=students&sheet="+encodeURIComponent("Student Profile"))}if(book==="students"&&sheet==="Student Profile"){for(const extra of [["students","Student History"],["fees","Fee Tracker"]]){const key=extra[0]+"|"+extra[1];if(!state.cache[key])try{state.cache[key]=await api("/api/sheet?book="+extra[0]+"&sheet="+encodeURIComponent(extra[1]))}catch{}}}if(book==="employees"&&sheet==="Monthly Report"&&!state.cache["finance|Expenses"])state.cache["finance|Expenses"]=await api("/api/sheet?book=finance&sheet=Expenses");if(book==="finance"&&sheet==="Monthly Expenses"&&!state.cache["employees|Monthly Report"]){state.cache["employees|Monthly Report"]=await fetchSheet("employees","Monthly Report",true)}if(book==="finance"&&sheet==="Royalty"){state.cache["finance|Income"]=await fetchSheet("finance","Income",true);}if(book==="finance"&&sheet==="Dashboard"){state.cache["finance|Expenses"]=await fetchSheet("finance","Expenses",true);state.cache["employees|Monthly Report"]=await fetchSheet("employees","Monthly Report",true);state.cache["finance|Income"]=await fetchSheet("finance","Income",true);}if(book==="fees"&&sheet==="Daily Collection"){if(!state.cache["fees|Fee Payments"])state.cache["fees|Fee Payments"]=await api("/api/sheet?book=fees&sheet=Fee%20Payments");if(!state.cache["fees|No ID Students"])state.cache["fees|No ID Students"]=await api("/api/sheet?book=fees&sheet=No%20ID%20Students");}if(book==="fees"&&(sheet==="Fee Tracker"||sheet==="Report")){for(const extra of [["fees","Students"],["fees","Fee Payments"],["fees","No ID Students"],["fees","Subject Changes"],["fees","Fee Rates"]]){const key=extra[0]+"|"+extra[1];if(refreshFeeTracker||!state.cache[key])try{state.cache[key]=await fetchSheet(extra[0],extra[1],refreshFeeTracker)}catch{}}}d={...d,book,sheet};renderSheet(d)}catch(e){target.innerHTML='<div class="empty-state compact"><h3>Could not load this section</h3><p>'+escapeHtml(e.message)+'</p></div>'}}
async function startDashboard(){
 try{const r=await fetch("/api/session",{credentials:"same-origin"}),d=await r.json();if(!r.ok||!d.role){renderLogin();return}state.role=d.role;restoreView();renderHome();loadOverview();if(state.activeBook&&state.activeSheet)selectBook(state.activeBook,state.activeSheet)}
 catch{renderLogin()}
}
startDashboard();
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
