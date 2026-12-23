const $=s=>document.querySelector(s);
const state={token:"",role:"viewer",cache:{},activeBook:"",activeSheet:"",feeStudentTab:"",period:currentBangladeshPeriod(),dailyIncomeDate:currentBangladeshDate()};
const VIEW_KEY="kallyanpur_dashboard_view";
function saveView(){try{localStorage.setItem(VIEW_KEY,JSON.stringify({book:state.activeBook,sheet:state.activeSheet,home:!state.activeBook,feeStudentTab:state.feeStudentTab||""}))}catch{}}
function restoreView(){try{const v=JSON.parse(localStorage.getItem(VIEW_KEY)||"null");if(v&&v.home){state.activeBook="";state.activeSheet="";state.feeStudentTab="";return}if(v&&bookMeta[v.book]&&bookMeta[v.book].sheets.includes(v.sheet)){state.activeBook=v.book;state.activeSheet=v.sheet;state.feeStudentTab=["All","Paid","Partial","Unpaid"].includes(v.feeStudentTab)?v.feeStudentTab:""}}catch{}}
const bookMeta={employees:{title:"People & Attendance",subtitle:"Team attendance and monthly overview",sheets:["Daily Attendance","Monthly Report"],icon:"◷"},students:{title:"Student Hub",subtitle:"Student records, schedules and admissions",sheets:["Student Profile","New Students"],icon:"◉"},fees:{title:"Fee Management",subtitle:"Monthly fee tracking and report",sheets:["Fee Tracker","Report"],icon:"৳"},finance:{title:"Financial Overview",subtitle:"Center income, expenses and balance",sheets:["Dashboard","Report"],icon:"▥"}};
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
function api(path){return fetch(path).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error||"Request failed");return d})}
async function dropboxStatus(){const el=$("#dropbox-state");if(!el)return;try{const d=await api("/api/dropbox/status");el.textContent=d.connected?"Dropbox connected":"Dropbox not connected";el.className="dropbox-state "+(d.connected?"connected":"disconnected");const b=$("#connect-dropbox");if(b)b.textContent=d.connected?"Reconnect":"Connect Dropbox"}catch{el.textContent="Dropbox status unavailable"}}
async function connectDropbox(){const w=window.open("about:blank","_blank");const b=$("#connect-dropbox");if(b){b.disabled=true;b.textContent="Starting…"}try{const d=await api("/api/dropbox/connect");if(w)w.location=d.authorizationUrl;else window.location=d.authorizationUrl;$("#dropbox-connect-panel").hidden=false;$("#dropbox-code").focus()}catch(e){if(w)w.close();alert(e.message)}finally{if(b){b.disabled=false;b.textContent="Connect Dropbox"}}}
async function exchangeDropboxCode(e){e.preventDefault();const b=$("#dropbox-exchange"),code=$("#dropbox-code").value.trim();if(!code)return;b.disabled=true;b.textContent="Connecting…";try{const r=await fetch("/api/dropbox/exchange",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({code})});const d=await r.json();if(!r.ok)throw Error(d.error||"Dropbox connection failed.");$("#dropbox-connect-panel").hidden=true;$("#dropbox-code").value="";await dropboxStatus();alert("Dropbox connected successfully.");loadOverview()}catch(e){alert(e.message)}finally{b.disabled=false;b.textContent="Verify code"}}
function renderHome(){
const skeleton=Array.from({length:9},() => '<article class="kpi-card skeleton"><span></span><b></b><small></small></article>').join("");
$("#app").innerHTML='<div class="app-shell"><aside class="side-menu" id="side-menu"><div class="side-brand"><div class="logo-mark">K</div><div><p class="eyebrow">KALLYANPUR CENTER</p><b>Center Workspace</b></div><button class="menu-close" id="menu-close" aria-label="Close menu">×</button></div><p class="menu-caption">MAIN MENU</p><button class="side-link active" data-view="home"><span>⌂</span><b>Home Dashboard</b></button><p class="menu-caption">EXCEL WORKBOOKS</p><div class="menu-group"><button class="side-link" data-book="students" aria-expanded="false"><span>◉</span><b>Student Records</b><i>⌄</i></button><div class="menu-submenu" data-submenu="students"><button class="submenu-link" data-book="students" data-sheet="Student Profile">Student Profile</button><button class="submenu-link" data-book="students" data-sheet="New Students">New Students</button></div></div><div class="menu-group"><button class="side-link" data-book="employees" aria-expanded="false"><span>◷</span><b>Employee Attendance & Leave</b><i>⌄</i></button><div class="menu-submenu" data-submenu="employees"><button class="submenu-link" data-book="employees" data-sheet="Daily Attendance">Daily Attendance</button><button class="submenu-link" data-book="employees" data-sheet="Monthly Report">Monthly Report</button></div></div><div class="menu-group"><button class="side-link" data-book="fees" aria-expanded="false"><span>৳</span><b>Fee Management</b><i>⌄</i></button><div class="menu-submenu" data-submenu="fees"><button class="submenu-link" data-book="fees" data-sheet="Fee Tracker">Fee Tracker</button><button class="submenu-link" data-book="fees" data-sheet="Report">Report</button></div></div><div class="menu-bottom"><span class="live-dot"></span> Dropbox Excel data <small>Read only</small></div></aside><div class="menu-scrim" id="menu-scrim"></div><div class="main-column"><header class="home-header"><div class="header-left"><button class="menu-toggle" id="menu-toggle" aria-label="Open menu">☰</button><div class="brand" id="home-brand"><div class="logo-mark">K</div><div><p class="eyebrow">CENTER DASHBOARD</p><h1>Kallyanpur Center</h1></div></div><div class="section-page-title" id="section-page-title" hidden><p class="eyebrow">KALLYANPUR CENTER</p><h1 id="section-page-name">Student Profile</h1></div></div><div class="period-filters" id="period-switch"><label><span>Month</span><select id="period-month">'+Array.from({length:12},(_,i)=>'<option value="'+(i+1)+'"'+(state.period.month===i+1?" selected":"")+' >'+monthName(i+1)+'</option>').join("")+'</select></label><label><span>Year</span><select id="period-year"><option value="'+state.period.year+'">'+state.period.year+'</option></select></label></div><span class="bangladesh-clock" id="bangladesh-clock" aria-live="off"></span><span class="quiet logout" aria-label="Read-only access">View only</span></header><main class="home-only" id="home-view"><section class="kpi-grid" id="kpi-grid">'+skeleton+'</section><section class="daily-income-panel" id="daily-income-panel"><div class="daily-income-heading"><div><p class="eyebrow">COLLECTION OVERVIEW</p><h2>Daily Income</h2><small>Payment Date · VAT included</small></div><label class="daily-income-date"><span>Select date</span><input type="date" id="daily-income-date" value="'+state.dailyIncomeDate+'"></label></div><div id="daily-income-content"><p class="updated">Loading daily income…</p></div></section><p class="updated" id="overview-updated">Loading latest data…</p></main><main class="section-view" id="section-view" hidden><div class="workspace-tabs" id="workspace-tabs"></div><section class="workspace panel" id="workspace"><div class="empty-state compact"><h3>Choose a section</h3><p>Excel information will appear here.</p></div></section></main></div></div>';
updateBangladeshDate();
const monthSelect=$("#period-month"),yearSelect=$("#period-year"),dailyDate=$("#daily-income-date");if(monthSelect)monthSelect.onchange=()=>{state.period.month=Number(monthSelect.value);renderKpis();renderCollectionInsight()};if(yearSelect)yearSelect.onchange=()=>{state.period.year=Number(yearSelect.value);renderKpis();renderCollectionInsight()};if(dailyDate)dailyDate.onchange=()=>{state.dailyIncomeDate=dailyDate.value||currentBangladeshDate();renderDailyIncome()};
const openMenu=()=>{$("#side-menu").classList.add("open");$("#menu-scrim").classList.add("show")};
const closeMenu=()=>{$("#side-menu").classList.remove("open");$("#menu-scrim").classList.remove("show")};
$("#menu-toggle").onclick=openMenu;$("#menu-close").onclick=closeMenu;$("#menu-scrim").onclick=closeMenu;
document.querySelectorAll(".side-link").forEach(b=>b.onclick=()=>{const book=b.dataset.book;if(!book){closeMenu();document.querySelectorAll(".side-link").forEach(x=>x.classList.toggle("active",x===b));$("#home-view").hidden=false;$("#section-view").hidden=true;$("#period-switch").hidden=false;$("#home-brand").hidden=false;$("#section-page-title").hidden=true;$("#bangladesh-clock").hidden=false;$(".logout").hidden=false;state.activeBook="";state.activeSheet="";saveView();return}const group=b.closest(".menu-group");const opening=!group.classList.contains("expanded");document.querySelectorAll(".menu-group").forEach(g=>{g.classList.remove("expanded");const trigger=g.querySelector(".side-link");if(trigger)trigger.setAttribute("aria-expanded","false")});if(opening){group.classList.add("expanded");b.setAttribute("aria-expanded","true")} });document.querySelectorAll(".submenu-link").forEach(b=>b.onclick=()=>{closeMenu();selectBook(b.dataset.book,b.dataset.sheet)});

}
function selectBook(book,initialSheet){
state.activeBook=book;const meta=bookMeta[book];if(!meta)return;
document.querySelectorAll(".side-link").forEach(b=>b.classList.toggle("active",b.dataset.book===book));
$("#home-view").hidden=true;$("#section-view").hidden=false;$("#period-switch").hidden=true;$("#home-brand").hidden=true;$("#section-page-title").hidden=false;$("#bangladesh-clock").hidden=true;$(".logout").hidden=true;$("#section-page-name").textContent=initialSheet||meta.title;
const tabs=$("#workspace-tabs");tabs.innerHTML="";tabs.hidden=true;
const w=$("#workspace");
w.innerHTML=(book==="students"||book==="employees"||book==="fees"?"":'<div class="section-cards">'+meta.sheets.map((s,i)=>'<button class="section-card '+(i===0?"selected":"")+'" data-sheet="'+escapeHtml(s)+'"><span class="section-card-icon">'+["◫","◷","◉"][i%3]+'</span><span><b>'+escapeHtml(s)+'</b><small>View organized summary</small></span><i>→</i></button>').join("")+'</div>')+'<div id="sheet-content" class="sheet-content"><div class="empty-state compact"><div class="empty-symbol">✦</div><h3>Choose a view</h3><p>Information will appear as easy-to-read cards.</p></div></div>';w.querySelectorAll(".section-card").forEach(b=>b.onclick=()=>{w.querySelectorAll(".section-card").forEach(x=>x.classList.remove("selected"));b.classList.add("selected");document.querySelectorAll(".submenu-link").forEach(x=>x.classList.toggle("active",x.dataset.book===book&&x.dataset.sheet===b.dataset.sheet));loadSheet(book,b.dataset.sheet)});const chosen=initialSheet&&meta.sheets.includes(initialSheet)?initialSheet:meta.sheets[0];state.activeSheet=chosen;saveView();const chosenCard=[...w.querySelectorAll(".section-card")].find(x=>x.dataset.sheet===chosen);if(chosenCard)chosenCard.classList.add("selected");document.querySelectorAll(".submenu-link").forEach(x=>x.classList.toggle("active",x.dataset.book===book&&x.dataset.sheet===chosen));loadSheet(book,chosen);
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
 const c={name:idx("studentname"),date:idx("paymentdate"),amount:idx("amountpaidbdt"),type:idx("paymenttypeauto"),excl:idx("amountexclvatauto"),vat:idx("vatauto"),feeMonth:idx("feemonthauto")};
 return data.slice(at+1).map(row=>({id:"",name:String(row[c.name]||"").trim(),date:dateIso(row[c.date]),amount:number(row[c.amount]),method:"Not recorded",type:String(row[c.type]||"Enrollment Fee").trim(),feeMonth:String(row[c.feeMonth]||"").trim(),withoutVat:number(row[c.excl]),vat:number(row[c.vat])})).filter(r=>r.name&&r.date&&r.amount!==null);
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
 return {studentsBilled:number(values[studentsIndex]),subjects,monthlyFee:moneyTotals.monthlyWithVat,enrollmentFee:moneyTotals.enrollmentWithVat,totalWithVat:moneyTotals.totalWithVat,vat:moneyTotals.totalVat,incomeWithoutVat:moneyTotals.totalWithoutVat,year:selectedYear};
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
 const sc={id:col(students.headers,["studentid"]),subject:col(students.headers,["subject"]),start:col(students.headers,["classstartdate"]),status:col(students.headers,["status"]),stop:col(students.headers,["stopbillingfrom"]),noFee:col(students.headers,["nofee"])};
 const pc={type:col(payments.headers,["feetype"]),month:col(payments.headers,["feefor"]),year:col(payments.headers,["feeforyear"]),excl:col(payments.headers,["amountexclvatauto"]),vat:payments.headers.find(h=>keyOf(h)==="vatauto")};
 const nc={month:col(noIds.headers,["feemonthauto"]),excl:col(noIds.headers,["amountexclvatauto"]),vat:noIds.headers.find(h=>keyOf(h)==="vatauto")};
 const cc={id:col(changes.headers,["studentid"]),subject:col(changes.headers,["newsubject"]),charged:col(changes.headers,["chargedfrom"])};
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
 const validChanges=changes.records.map((r,i)=>({id:String(r[cc.id]||"").trim(),subject:String(r[cc.subject]||"").trim(),charged:monthKey(r[cc.charged]),order:i})).filter(r=>r.id&&r.subject&&r.charged);
 let monthlyExcl=0,monthlyVat=0,monthlyIncl=0,subjects=0,studentsBilled=0;
 for(const student of students.records){
  const id=String(student[sc.id]||"").trim();
  if(!id)continue;
  const classStart=dateIso(student[sc.start]),stop=dateIso(student[sc.stop]);
  const status=String(student[sc.status]||"").trim().toLowerCase();
  const exempt=String(student[sc.noFee]||"").trim().toLowerCase()==="yes";
  const stopMonth=stop?stop.slice(0,7)+"-01":"";
  const statusEligible=stop?monthStart<stopMonth:(!status||status==="active");
  const billed=!exempt&&(!classStart||classStart<nextMonth)&&statusEligible;
  if(!billed)continue;
  let subject=String(student[sc.subject]||"").trim();
  const latest=validChanges.filter(c=>c.id===id&&c.charged<=periodKey).sort((a,b)=>a.charged.localeCompare(b.charged)||a.order-b.order).at(-1);
  if(latest)subject=latest.subject;
  const both=subject.toLowerCase()==="both",subjectCount=both?2:1;
  const half=!!classStart&&classStart.slice(0,7)===monthStart.slice(0,7)&&Number(classStart.slice(8,10))>=cutoff;
  const rate=ratesFor[subjectCount+"-"+(half?"half":"full")];
  monthlyExcl+=rate.excl;monthlyVat+=rate.vat;monthlyIncl+=rate.incl;
  subjects+=subjectCount;studentsBilled++;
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
 return {studentsBilled,subjects,monthlyFee:monthlyIncl,enrollmentFee:enrollmentExcl+enrollmentVat,totalWithVat:monthlyIncl+enrollmentExcl+enrollmentVat,vat:monthlyVat+enrollmentVat,incomeWithoutVat:monthlyExcl+enrollmentExcl,year:period.year};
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
 const matchDate=v=>{const d=dateIso(v);return d&&period&&Number(d.slice(0,4))===period.year&&Number(d.slice(5,7))===period.month};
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
 const totalCol=headers.findIndex(x=>x.includes("totaladvance"));
 if(monthCol<0||totalCol<0)return null;
 const monthKey=value=>{
  const iso=dateIso(value);
  if(iso)return iso.slice(0,7);
  const m=String(value||"").trim().match(/^([A-Za-z]+)\\s+(\\d{4})$/);
  if(!m)return "";
  const month=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(m[1].slice(0,3).toLowerCase())+1;
  return month?m[2]+"-"+String(month).padStart(2,"0"):"";
 };
 const target=String(period.year)+"-"+String(period.month).padStart(2,"0");
 const row=data.slice(at+1).find(r=>monthKey(r[monthCol])===target);
 return row?number(row[totalCol]):null;
}
function selectedMonthCollections(paymentRows,noIdRows,period){
 const table=tableRecords(paymentRows,["Payment Date","Student ID","Student Name","Fee Type","Fee For Month","Fee For Year","Amount (BDT)\nincl. VAT"]);
 const h=table.headers,records=table.records;
 const c={date:findColumn(h,["paymentdate"]),type:findColumn(h,["feetype"]),month:findColumn(h,["feefor"]),year:findColumn(h,["feeforyear"]),amount:findColumn(h,["amountbdtinclvat"])};
 if(!period||!c.date||!c.type||!c.month||!c.year||!c.amount)return null;
 const today=currentBangladeshDate(),month=monthName(period.month).toLowerCase();
 const totals={monthly:0,enrollment:0};
 for(const r of records){
  const paidDate=dateIso(r[c.date]);
  if(!paidDate||paidDate>today)continue;
  if(String(r[c.month]||"").trim().toLowerCase()!==month||Number(r[c.year])!==period.year)continue;
  const amount=number(r[c.amount])||0,type=String(r[c.type]||"").trim().toLowerCase();
  if(type==="monthly fee")totals.monthly+=amount;
  else if(type==="enrollment fee")totals.enrollment+=amount;
 }
 for(const r of noIdPaymentRecords(noIdRows)){
  if(!r.date||r.date>today||!/^enrollment fee$/i.test(String(r.type||"Enrollment Fee").trim()))continue;
  const fm=String(r.feeMonth||"").trim().match(/^([A-Za-z]+)\\s+(\\d{4})$/);
  if(fm&&fm[1].slice(0,3).toLowerCase()===month.slice(0,3)&&Number(fm[2])===period.year)totals.enrollment+=r.amount||0;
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
function metricsFromCache(){
 const period=state.period;
 const summary=yearlySummaryTotals(rowsOf("fees|Yearly Summary"),period)||feeTrackerPeriodSummary(rowsOf("fees|Fee Tracker"),period)||feeTrackerFormulaSummary(rowsOf("fees|Students"),rowsOf("fees|Fee Payments"),rowsOf("fees|No ID Students"),rowsOf("fees|Subject Changes"),rowsOf("fees|Fee Rates"),period);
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
 const newStudents=students.records.filter(r=>{
  if(!r.date)return false;
  return r.date.slice(0,7)===String(period.year)+"-"+String(period.month).padStart(2,"0");
 }).length;
 return [
  metric("Active Students",activeStudents.toLocaleString("en-BD"),"Monthly Fee Tracking · Students sheet","◉","blue"),
  metric("Total Subject Count",summary?.subjects===null||summary?.subjects===undefined?"—":summary.subjects.toLocaleString("en-BD"),"Monthly Fee Tracking · Yearly Summary","▦","purple"),
  metric("New Students",newStudents.toLocaleString("en-BD"),"Class Start Date · Selected month","＋","purple"),
  metric("Monthly Fee",collections===null?"—":money(collections.monthly),"Collected by today · Selected fee month","৳","green"),
  metric("Enrollment Fee",collections===null?"—":money(collections.enrollment),"Collected by today · Enrollment month","＋","orange"),
  metric("Advance for Selected Month",advanceForSelectedMonth(rowsOf("fees|Advance Summary"),period)===null?"—":money(advanceForSelectedMonth(rowsOf("fees|Advance Summary"),period)),"Advance Summary · Incl. VAT","↗","rose"),
  metric("Transfer In",transferIn.allTime.toLocaleString("en-BD"),"Student History · All-Time","⇥","blue"),
  metric("Transfer Out",transferOut.allTime.toLocaleString("en-BD"),"Student History · All-Time","⇤","rose")
 ];
}
function dailyIncomeTotalsForDate(date){
 const table=tableRecords(rowsOf("fees|Fee Payments"),["Payment Date","Student ID","Student Name","Fee Type","Amount (BDT)\nincl. VAT"]);
 const h=table.headers,records=table.records;
 const dateCol=findColumn(h,["paymentdate"]),amountCol=findColumn(h,["amountbdtinclvat"]),methodCol=findColumn(h,["method"]);
 const totals={total:0,bank:0,bkash:0,card:0,cash:0,unrecorded:0,receipts:0};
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
  if(r.date===date){totals.total+=r.amount;totals.receipts++;totals.unrecorded+=r.amount}
 }
 return totals;
}
function renderDailyIncome(){
 const host=$("#daily-income-content");if(!host)return;
 const date=state.dailyIncomeDate||currentBangladeshDate(),t=dailyIncomeTotalsForDate(date);
 const items=[["Bank",t.bank,"▣"],["bKash",t.bkash,"◈"],["Card",t.card,"▤"],["Cash",t.cash,"৳"]];
 host.innerHTML='<div class="daily-income-total"><span>Total Income</span><strong>'+money(t.total)+'</strong><small>'+t.receipts.toLocaleString("en-BD")+' payments · '+escapeHtml(date)+'</small></div><div class="daily-income-methods">'+items.map(([name,value,icon])=>'<article class="daily-income-method"><span><i>'+icon+'</i>'+name+'</span><strong>'+money(value)+'</strong></article>').join("")+'</div>'+(t.unrecorded?'<p class="daily-income-note">Payment method not recorded: '+money(t.unrecorded)+'</p>':'');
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
async function loadOverview(){const jobs=[["students","Student History"],["fees","Students"],["fees","Yearly Summary"],["fees","Fee Tracker"],["fees","Report"],["fees","Daily Collection"],["fees","Fee Payments"],["fees","No ID Students"],["fees","Advance Summary"],["fees","Subject Changes"],["fees","Fee Rates"]];await Promise.all(jobs.map(async([b,s])=>{try{const d=await api("/api/sheet?book="+b+"&sheet="+encodeURIComponent(s));state.cache[b+"|"+s]=d;renderKpis();renderCollectionInsight()}catch{}}));updatePeriodSelectors();renderKpis();renderCollectionInsight();const u=$("#overview-updated");if(u)u.textContent="Updated "+new Date().toLocaleTimeString("en-BD",{hour:"numeric",minute:"2-digit"})}
function renderKpis(){const grid=$("#kpi-grid");if(!grid)return;grid.innerHTML=metricsFromCache().map(m=>'<article class="kpi-card '+m.accent+'"><div class="kpi-top"><span>'+escapeHtml(m.label)+'</span><i>'+m.icon+'</i></div><strong>'+m.value+'</strong><small>'+escapeHtml(m.sub)+'</small></article>').join("");renderDailyIncome()}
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
return '<div class="student-directory-head"><div><b>Student Directory</b><small>'+records.length.toLocaleString("en-BD")+' students</small></div><label class="student-search-wrap"><span>⌕</span><input id="student-search" type="search" placeholder="Search student name…" autocomplete="off"></label></div><div class="student-list" id="student-list">'+records.map((r,i)=>{const status=statusCol?r[statusCol]:"";return '<button type="button" class="student-row" data-student-index="'+i+'"><span class="student-serial">'+(i+1).toLocaleString("en-BD")+'.</span><span class="student-avatar">'+escapeHtml(String(r[nameCol]).trim().split(/\\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase())+'</span><span class="student-row-main"><b>'+escapeHtml(r[nameCol])+'</b><small>'+(idCol&&r[idCol]?'ID · '+escapeHtml(r[idCol]):'Student record')+'</small></span>'+(status?'<span class="student-status '+(/^active$/i.test(status)?"is-active":"")+'">'+escapeHtml(status)+'</span>':'')+'<span class="student-chevron">›</span></button><section class="student-detail" data-student-detail="'+i+'" hidden><div class="student-detail-grid">'+headers.filter(h=>r[h]).map(h=>'<div class="student-detail-field"><span>'+escapeHtml(h)+'</span><b>'+escapeHtml(r[h])+'</b></div>').join("")+'</div></section>'}).join("")+'</div><p class="student-no-results" id="student-no-results" hidden>No matching student found.</p>';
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
const nameCol=col("studentname"),dayCol=col("classdays","startday"),timeCol=col("classtime"),dateCol=col("classstartdate");
const today=currentBangladeshDate(),parts=today.split("-").map(Number);
const cycleDate=new Date(Date.UTC(parts[0],parts[1]-1+(parts[2]>20?1:0),1));
const targetMonth=cycleDate.getUTCMonth()+1,targetYear=cycleDate.getUTCFullYear();
const records=data.slice(at+1).map(row=>({name:String(row[headers.indexOf(nameCol)]||"").trim(),day:String(row[headers.indexOf(dayCol)]||"").trim(),time:String(row[headers.indexOf(timeCol)]||"").trim(),date:String(row[headers.indexOf(dateCol)]||"").trim()})).filter(r=>{
if(!r.name||/^(total|grand total|student name)$/i.test(r.name))return false;
if(sheet!=="New Students"||!dateCol)return true;
const iso=dateIso(r.date);return !!iso&&Number(iso.slice(0,4))===targetYear&&Number(iso.slice(5,7))===targetMonth;
});
const days=[...new Set(records.map(r=>r.day).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
const times=[...new Set(records.map(r=>r.time).filter(Boolean))].sort((a,b)=>{const toMin=v=>{const m=v.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);if(!m)return 0;let h=Number(m[1])%12;if(m[3].toUpperCase()==="PM")h+=12;return h*60+Number(m[2])};return toMin(a)-toMin(b)});
const options=(values,label)=>'<option value="">All '+label+'</option>'+values.map(v=>'<option value="'+escapeHtml(v)+'">'+escapeHtml(v)+'</option>').join("");
const title=sheet==="New Students"?"New Students · "+monthName(targetMonth)+" "+targetYear:"Class Schedule";
return '<div class="schedule-list-wrap"><div class="schedule-heading"><div class="schedule-heading-copy"><h2>'+escapeHtml(title)+'</h2><small>'+(sheet==="New Students"?"Class Start Date · Fee cycle":"Student class schedule")+' · '+records.length.toLocaleString("en-BD")+' students</small></div><label class="schedule-search"><span>⌕</span><input id="schedule-search" type="search" placeholder="Search student name…" autocomplete="off"></label></div><div class="schedule-filters"><label class="schedule-filter"><span>Day</span><select id="schedule-day-filter">'+options(days,"days")+'</select></label><label class="schedule-filter"><span>Time</span><select id="schedule-time-filter">'+options(times,"times")+'</select></label></div><div class="schedule-list" id="schedule-list">'+records.map((r,i)=>'<article class="schedule-item" data-name="'+escapeHtml(r.name.toLowerCase())+'" data-day="'+escapeHtml(r.day)+'" data-time="'+escapeHtml(r.time)+'"><span class="schedule-number">'+String(i+1).padStart(2,"0")+'</span><div class="schedule-person"><b>'+escapeHtml(r.name)+'</b><div class="schedule-meta">'+(r.date?'<span>'+escapeHtml(r.date)+'</span>':'')+'<span class="schedule-day">◷ '+escapeHtml(r.day||"Day not set")+'</span><span class="schedule-time">'+escapeHtml(r.time||"Time not set")+'</span></div></div></article>').join("")+'</div><p class="schedule-empty" id="schedule-empty" hidden>No matching student found.</p></div>';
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
const present=records.filter(r=>Boolean(String(r[inCol]||"").trim())&&Boolean(String(r[outCol]||"").trim())&&!["absent","on leave","leave","holiday","incomplete"].includes(status(r))).length;
const absent=records.filter(r=>status(r)==="absent").length;
const incomplete=records.filter(r=>status(r).includes("incomplete")||(Boolean(String(r[inCol]||"").trim())!==Boolean(String(r[outCol]||"").trim()))).length;
const late=records.filter(isLate).length;
return '<section class="attendance-kpis"><article class="attendance-kpi present"><span>Present Today</span><strong>'+present+'</strong><small>Both In & Out recorded</small></article><article class="attendance-kpi absent"><span>Absent Today</span><strong>'+absent+'</strong><small>Employees absent</small></article><article class="attendance-kpi incomplete"><span>Incomplete</span><strong>'+incomplete+'</strong><small>Only one time recorded</small></article><article class="attendance-kpi late"><span>Late Today</span><strong>'+late+'</strong><small>Late arrivals</small></article></section><div class="attendance-table-head"><div><b>Today\'s Employee Attendance</b><small>'+records.length+' active employees</small></div><span class="attendance-date">'+escapeHtml(new Date().toLocaleDateString("en-GB",{day:"2-digit",month:"short",year:"numeric"}))+'</span></div><div class="attendance-table-wrap"><table class="attendance-table"><thead><tr><th>Employee Name</th><th>Designation</th><th>In Time</th><th>Out Time</th></tr></thead><tbody>'+records.map(r=>{const lateRow=isLate(r);return '<tr class="'+(lateRow?"is-late":"")+'"><td><div class="attendance-employee"><b>'+escapeHtml(r[nameCol])+'</b>'+(lateRow?'<span class="late-tag">LATE</span>':'')+'</div></td><td>'+escapeHtml(r[designationCol]||"—")+'</td><td>'+escapeHtml(r[inCol]||"—")+'</td><td>'+escapeHtml(r[outCol]||"—")+'</td></tr>'}).join("")+'</tbody></table></div>'+(records.length?'':'<p class="muted">No active employees are listed for this date.</p>');
}
function salaryPaymentTotals(rows,period){
 const data=cleanRows(rows);let at=-1,headers=[];
 for(let i=0;i<Math.min(data.length,35);i++){const h=data[i].map(keyOf);if(h.includes("salaryyear")&&h.includes("salaryformonth")&&h.includes("amountbdt")&&h.some(x=>x.includes("paidon"))){at=i;headers=data[i].map(x=>String(x||"").trim());break}}
 if(at<0)return {paid:null,due:null};
 const yearCol=headers.findIndex(h=>keyOf(h)==="salaryyear"),monthCol=headers.findIndex(h=>keyOf(h)==="salaryformonth"),amountCol=headers.findIndex((h,i)=>i>yearCol&&keyOf(h)==="amountbdt"),paidCol=headers.findIndex(h=>keyOf(h).includes("paidon"));
 const match=String(period||"").match(/([A-Za-z]+)\\s+(\\d{4})/),wantedMonth=match?keyOf(match[1]):"",wantedYear=match?match[2]:"";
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
const periodNote=periodMismatch?'<p class="period-warning">Employee registers are set to '+escapeHtml(registerPeriods||"another period")+', while this Summary is '+escapeHtml(period)+'. Late/Incomplete figures are not mixed across different months.</p>':"";
const employeeSummary='<section class="employee-summary"><div class="employee-summary-head"><div><h3>Employee-wise Summary</h3><small>'+source.length+' employees · '+escapeHtml(period)+'</small></div></div>'+periodNote+(source.length?'<div class="employee-summary-table-wrap"><table class="employee-summary-table"><thead><tr><th>Employee</th><th>Present</th><th>Absent</th><th>Late</th><th>Incomplete</th><th>Leave</th></tr></thead><tbody>'+source.map(e=>'<tr><td><b>'+escapeHtml(e.name)+'</b><small>'+escapeHtml(e.id)+'</small></td><td>'+escapeHtml(e.present||"0")+'</td><td>'+escapeHtml(e.absent||"0")+'</td><td>'+escapeHtml(e.late||"0")+'</td><td>'+escapeHtml(e.incomplete||"0")+'</td><td>'+escapeHtml(e.leave||"0")+'</td></tr>').join("")+'</tbody></table></div>':'<p class="muted">Employee-wise details are not available in the loaded Summary sheet.</p>')+'</section>';
return '<div class="salary-report-head"><div><span>EMPLOYEE ATTENDANCE & LEAVE</span><h2>Monthly Report</h2><small>'+escapeHtml(period)+'</small></div><span class="salary-period">'+escapeHtml(period)+'</span></div><section class="salary-kpis">'+cards.map(k=>'<article class="salary-kpi salary-kpi-'+k.kind+'"><span>'+k.label+'</span><strong>'+escapeHtml(String(k.value))+'</strong></article>').join("")+'</section>'+employeeSummary;
}
function feeTrackerPeriodRecords(period,studentRows,paymentRows,rateRows,subjectRows){
 if(!period)return null;
 const st=tableRecords(studentRows,["Student ID","Student Name","Subject (at enrolment)","Class Start Date","Status","Stop Billing From","No Fee? (Yes = exempt)"]),pt=tableRecords(paymentRows,["Payment Date","Student ID","Student Name","Fee Type","Fee For Month","Fee For Year","Amount (BDT) incl. VAT"]),rt=tableRecords(rateRows,["Item","Amount excl. VAT (BDT)","VAT (BDT)","Amount incl. VAT (BDT) (parent pays)"]),ct=tableRecords(subjectRows,["Change Date","Student ID","New Subject","Charged From (month)"]);
 if(!st.records.length||!pt.records.length||!rt.records.length)return null;
 const idx=(h,p)=>findColumn(h,p),sc={id:idx(st.headers,["studentid"]),name:idx(st.headers,["studentname"]),subject:idx(st.headers,["subject"]),start:idx(st.headers,["classstartdate"]),status:idx(st.headers,["status"]),stop:idx(st.headers,["stopbillingfrom"]),exempt:idx(st.headers,["nofee"])},pc={id:idx(pt.headers,["studentid"]),type:idx(pt.headers,["feetype"]),month:idx(pt.headers,["feefor"]),year:idx(pt.headers,["feeforyear"]),amount:idx(pt.headers,["amountbdtinclvat"]),date:idx(pt.headers,["paymentdate"]),excl:idx(pt.headers,["amountexclvat"]),vat:pt.headers.find(h=>keyOf(h)==="vatauto")},rc={item:idx(rt.headers,["item"]),excl:idx(rt.headers,["amountexclvatbdt"]),vat:rt.headers.find(h=>keyOf(h)==="vatbdt"),incl:idx(rt.headers,["amountinclvatbdt"])};
 if(Object.values(sc).some(x=>x<0)||Object.values(pc).some(x=>x<0)||Object.values(rc).some(x=>x<0))return null;
 const key=period.year+"-"+String(period.month).padStart(2,"0"),next=new Date(Date.UTC(period.year,period.month,1)).toISOString().slice(0,10);
 const mk=v=>{const d=dateIso(v);if(d)return d.slice(0,7);const m=String(v||"").trim().match(/^([A-Za-z]+)[\s-]+(\d{4})$/);if(!m)return "";const n=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"].indexOf(m[1].slice(0,3).toLowerCase())+1;return n?m[2]+"-"+String(n).padStart(2,"0"):""};
 const changes=ct.records.map((r,i)=>({id:String(r[ct.headers.indexOf(idx(ct.headers,["studentid"]))]||"").trim(),subject:String(r[ct.headers.indexOf(idx(ct.headers,["newsubject"]))]||"").trim(),month:mk(r[ct.headers.indexOf(idx(ct.headers,["chargedfrom"]))]),i})).filter(x=>x.id&&x.subject&&x.month);
 const rateMap=new Map(rt.records.map(r=>[keyOf(r[rc.item]),{excl:number(r[rc.excl])||0,vat:number(r[rc.vat])||0,incl:number(r[rc.incl])||0}]));
 const rateData=cleanRows(rateRows),cut=number(rateData.find(r=>keyOf(r[0]).startsWith("halfmonthrule"))?.[1])||15;
 const payments=pt.records.map(r=>({id:String(r[pc.id]||"").trim(),date:dateIso(r[pc.date]),type:String(r[pc.type]||"").trim().toLowerCase(),month:String(r[pc.month]||"").trim(),year:Number(r[pc.year]),amount:number(r[pc.amount])||0,excl:number(r[pc.excl])||0,vat:number(r[pc.vat])||0}));
 const records=[];let subjects=0,billed=0,paid=0,partial=0,unpaid=0,dueTotal=0,monthlyExcl=0,monthlyVat=0,monthlyIncl=0;
 for(const r of st.records){
  const id=String(r[sc.id]||"").trim(),name=String(r[sc.name]||"").trim();if(!id||!name)continue;
  const start=dateIso(r[sc.start]),stop=dateIso(r[sc.stop]),status=String(r[sc.status]||"").trim().toLowerCase(),exempt=String(r[sc.exempt]||"").trim().toLowerCase()==="yes";
  let subject=String(r[sc.subject]||"").trim();const ch=changes.filter(x=>x.id===id&&x.month<=key).sort((a,b)=>a.month.localeCompare(b.month)||a.i-b.i).at(-1);if(ch)subject=ch.subject;
  const eligible=!exempt&&(!start||start<next)&&(!stop?(!status||status==="active"):stop.slice(0,7)>key);
  const n=eligible?(subject.toLowerCase()==="both"?2:subject?1:0):0,half=!!start&&start.slice(0,7)===key&&Number(start.slice(8,10))>=cut;
  const rate=n?rateMap.get(keyOf((n===2?"2 Subjects (Both)":"1 Subject")+" – "+(half?"Half month":"Full month"))):null;if(n&&!rate)return null;
  const fee=rate?.incl||0;if(rate){monthlyExcl+=rate.excl;monthlyVat+=rate.vat;monthlyIncl+=rate.incl;}const own=payments.filter(p=>p.id===id),got=own.filter(p=>p.type==="monthly fee"&&mk(p.month+" "+p.year)===key).reduce((a,p)=>a+p.amount,0),enroll=own.filter(p=>p.type==="enrollment fee").reduce((a,p)=>a+p.amount,0),advance=own.filter(p=>(p.type==="monthly fee"||p.type==="enrollment fee")&&p.date&&p.date.slice(0,7)===key&&mk(p.month+" "+p.year)>key).reduce((a,p)=>a+p.amount,0);
  const balance=Math.max(0,fee-got),ps=!fee?(exempt?"Exempt":"No fee"):got>=fee?"Paid":got>0?"Partial":"Unpaid";
  if(fee){billed++;subjects+=n;dueTotal+=balance;if(ps==="Paid")paid++;else if(ps==="Partial")partial++;else unpaid++}
  records.push({id,name,subject:subject||"—",fee,paid:got,due:balance,status:ps,advance,enrollment:enroll});
 }
 const feePayments=payments.filter(p=>p.type==="monthly fee"&&mk(p.month+" "+p.year)===key),enrollPayments=payments.filter(p=>p.type==="enrollment fee"&&mk(p.month+" "+p.year)===key),noId=noIdPaymentRecords(rowsOf("fees|No ID Students"));
 const noIdForMonth=noId.filter(p=>mk(p.feeMonth)===key),enrollExcl=enrollPayments.reduce((a,p)=>a+p.excl,0)+noIdForMonth.reduce((a,p)=>a+(p.withoutVat||0),0),enrollVat=enrollPayments.reduce((a,p)=>a+p.vat,0)+noIdForMonth.reduce((a,p)=>a+(p.vat||0),0);
 const monthCollected=feePayments.reduce((a,p)=>a+p.amount,0),monthCollectedExcl=feePayments.reduce((a,p)=>a+p.excl,0);
 const cash=payments.filter(p=>p.date&&p.date.slice(0,7)===key).reduce((a,p)=>a+p.amount,0)+noId.filter(p=>p.date&&p.date.slice(0,7)===key).reduce((a,p)=>a+p.amount,0);
 const advanceId=payments.filter(p=>p.date&&p.date.slice(0,7)===key&&(p.type==="monthly fee"||p.type==="enrollment fee")&&mk(p.month+" "+p.year)>key).reduce((a,p)=>a+p.amount,0),advanceNoId=noId.filter(p=>p.date&&p.date.slice(0,7)===key&&mk(p.feeMonth)>key).reduce((a,p)=>a+p.amount,0);
 return {records,subjects,billed,paid,partial,unpaid,dueTotal,cash,advanceId,advanceNoId,advanceTotal:advanceId+advanceNoId,money:{monthlyWithoutVat:monthlyExcl,enrollmentWithoutVat:enrollExcl,totalWithoutVat:monthlyExcl+enrollExcl,monthlyVat,enrollmentVat:enrollVat,totalVat:monthlyVat+enrollVat,monthlyWithVat:monthlyIncl,enrollmentWithVat:enrollExcl+enrollVat,totalWithVat:monthlyIncl+enrollExcl+enrollVat},collectedWith:monthCollected,collectedWithout:monthCollectedExcl};
}
function feeTrackerView(rows){
const data=cleanRows(rows), norm=v=>keyOf(v); const sourcePeriod=selectedFeePeriod(rows), period=state.feePeriod||sourcePeriod||{month:12,year:2026}; const periodRecords=feeTrackerPeriodRecords(period,rowsOf("fees|Students"),rowsOf("fees|Fee Payments"),rowsOf("fees|Fee Rates"),rowsOf("fees|Subject Changes"));
const findRow=(test,limit=data.length)=>{for(let i=0;i<Math.min(limit,data.length);i++)if(test(data[i].map(norm),data[i]))return i;return -1};
const moneyText=v=>v===null||v===undefined?"—":money(v);
const summaryHeader=findRow(h=>h.includes("studentsbilled")&&h.includes("paidstudents"));
const summaryValues=summaryHeader>=0?data[summaryHeader+1]||[]:[];
const summary={};if(summaryHeader>=0)data[summaryHeader].forEach((h,i)=>summary[h]=number(summaryValues[i]));
const headerAt=findRow(h=>h.includes("studentid")&&h.includes("studentname")&&h.includes("subjectthismonth")&&h.includes("feedueinclvat")&&h.includes("paid")&&h.includes("status"));
if(headerAt<0)return cardRecords(normalize(data),"fees","Fee Tracker");
const headers=data[headerAt].map(x=>String(x||"").trim()), col=(...names)=>headers.findIndex(h=>names.map(norm).includes(norm(h)));
const c={id:col("Student ID"),name:col("Student Name"),subject:col("Subject (this month)"),fee:col("Fee Due (incl. VAT)"),paid:col("Paid"),due:col("Balance"),status:col("Status"),advance:col("Advance Paid (this month, for later months)"),enrollment:col("Enrollment Fee Paid (to date)")};
const records=periodRecords?.records||data.slice(headerAt+1).map(row=>({row,id:String(row[c.id]||"").trim(),name:String(row[c.name]||"").trim(),subject:String(row[c.subject]||"").trim(),fee:number(row[c.fee]),paid:number(row[c.paid]),due:number(row[c.due]),status:String(row[c.status]||"").trim(),advance:number(row[c.advance]),enrollment:number(row[c.enrollment])})).filter(r=>r.name&&/^\d{8,}$/.test(r.id.replace(/\.0$/,""))&&!/^(total|grand total|subtotal)$/i.test(r.name));
const paymentStatus=r=>{const s=r.status.toLowerCase();if(/^paid$/.test(s))return "Paid";if(/partial/.test(s))return "Partial";if(/unpaid|due/.test(s))return "Unpaid";if(r.paid!==null&&r.fee!==null&&r.paid>=r.fee)return "Paid";if(r.paid!==null&&r.paid>0&&r.due!==null&&r.due>0)return "Partial";if(r.fee!==null&&r.paid!==null&&r.paid<=0&&r.fee>0)return "Unpaid";return "Other"};
const counts={Paid:0,Partial:0,Unpaid:0};records.forEach(r=>{const s=paymentStatus(r);if(counts[s]!==undefined)counts[s]++});
const status=state.feeStudentTab||"";
if(status){const shown=records.filter(r=>status==="All"?true:paymentStatus(r)===status);const heading=status==="All"?"All Student Entries":status+" Students";
return '<div class="fee-detail-page"><button class="fee-back" id="fee-detail-back"><span>←</span> Back to Fee Tracker</button><div class="fee-detail-heading"><div><p class="eyebrow">FEE & COLLECTION</p><h2>'+escapeHtml(heading)+'</h2><small>'+shown.length.toLocaleString("en-BD")+' students · Read only</small></div><span class="fee-detail-pill '+status.toLowerCase()+'">'+escapeHtml(status)+'</span></div><div class="fee-directory-head"><div><b>Student List</b><small>Search by name or ID</small></div><input class="fee-search" id="fee-detail-search" type="search" placeholder="Search student name or ID…" autocomplete="off"></div><div class="fee-list-labels"><span>Name</span><span>ID</span><span>Subjects</span><span>Fee</span><span>Paid</span><span>Due</span><span>Advance</span></div><div class="fee-student-list fee-rows" id="fee-detail-list">'+shown.map((r,i)=>'<article class="fee-student-card fee-list-row" data-search="'+escapeHtml([r.name,r.id,r.subject].join(" ").toLowerCase())+'"><div class="fee-cell fee-name-cell"><span class="fee-row-number">'+String(i+1).padStart(2,"0")+'</span><b>'+escapeHtml(r.name)+'</b></div><span class="fee-cell fee-id-cell">'+escapeHtml(r.id)+'</span><span class="fee-cell fee-subject-cell">'+escapeHtml(r.subject||"—")+'</span><span class="fee-cell fee-money-cell">'+escapeHtml(moneyText(r.fee))+'</span><span class="fee-cell fee-done-cell">'+escapeHtml(moneyText(r.paid))+'</span><span class="fee-cell fee-due-cell">'+escapeHtml(moneyText(r.due))+'</span><span class="fee-cell fee-advance-cell">'+escapeHtml(moneyText(r.advance))+'</span></article>').join("")+'</div><p class="fee-no-results" id="fee-detail-empty" hidden>No matching student found.</p></div>'}
const moneyHeader=findRow(h=>h[0]==="item"&&h.includes("monthlyfee")&&h.includes("enrollmentfeenewstudents"));
const moneyRows={};if(moneyHeader>=0)for(let i=moneyHeader+1;i<data.length&&i<moneyHeader+8;i++){const label=String(data[i][0]||"").trim().toLowerCase();if(label)moneyRows[label]=data[i]}
const feeRow=moneyRows["fee (excl. vat)"]||[],vatRow=moneyRows["vat"]||[],parentRow=moneyRows["parents pay (fee + vat)"]||[];
const getMoney=(r,i)=>number(r[i]);
const rawMoney=periodRecords?.money||feeTrackerMoneyTotals(rows); const monthFee=rawMoney.monthlyWithoutVat,enrollFee=rawMoney.enrollmentWithoutVat,totalFee=rawMoney.totalWithoutVat,feeVat=rawMoney.monthlyVat,enrollVat=rawMoney.enrollmentVat,totalVat=rawMoney.totalVat,parentsMonthly=rawMoney.monthlyWithVat,parentsEnroll=rawMoney.enrollmentWithVat,parentsPay=rawMoney.totalWithVat,collectedWith=periodRecords?.collectedWith??getMoney(parentRow,4),collectedWithout=periodRecords?.collectedWithout??getMoney(feeRow,4);
const getSummary=(...parts)=>{const k=Object.keys(summary).find(x=>parts.every(p=>x.includes(p)));return k?summary[k]:null};
const billed=periodRecords?.billed??getSummary("studentsbilled")??records.filter(r=>r.fee!==null&&r.fee>0).length;
const paid=periodRecords?.paid??getSummary("paidstudents")??counts.Paid,partial=periodRecords?.partial??getSummary("partialstudents")??counts.Partial,unpaid=periodRecords?.unpaid??getSummary("unpaidstudents")??counts.Unpaid;
const cash=periodRecords?.cash??getSummary("totalcashreceived"),due=periodRecords?.dueTotal??getSummary("totalduemonthly"),advId=periodRecords?.advanceId??getSummary("advancereceivedid"),advNo=periodRecords?.advanceNoId??getSummary("advancereceivednoid"),advAll=periodRecords?.advanceTotal??getSummary("totaladvancereceived");
const top={month:"",year:"",subjects:""};for(let i=0;i<Math.min(15,data.length);i++)for(let j=0;j<data[i].length;j++){const k=norm(data[i][j]);if(k==="selectmonth")top.month=String(data[i][j+1]||"");if(k==="selectyear")top.year=String(data[i][j+1]||"");if(k==="totalsubjectcount")top.subjects=String(data[i][j+1]||"")}
const kpi=(label,value,sub,cls="")=>'<article class="fee-excel-kpi '+cls+'"><span>'+label+'</span><strong>'+escapeHtml(value===null||value===undefined?"—":typeof value==="number"?value.toLocaleString("en-BD"):value)+'</strong>'+(sub?'<small>'+sub+'</small>':'')+'</article>';
return '<section class="fee-excel-layout"><div class="fee-excel-topbar"><label class="fee-period-field"><span>Select Month</span><select id="fee-period-month">'+Array.from({length:12},(_,i)=>'<option value="'+(i+1)+'" '+(period.month===i+1?'selected':'')+'>'+monthName(i+1)+'</option>').join('')+'</select></label><label class="fee-period-field"><span>Select Year</span><select id="fee-period-year">'+[2026,2027,2028].map(y=>'<option value="'+y+'" '+(period.year===y?'selected':'')+'>'+y+'</option>').join('')+'</select></label><div class="fee-period-field subject-count"><span>Total Subject Count</span><strong>'+escapeHtml((periodRecords?.subjects??top.subjects)||"—")+'</strong></div><span class="fee-excel-title">BRAC Kumon Kallyanpur – Monthly Fee Tracker</span></div><p class="fee-period-source-note">Showing '+monthName(period.month)+' '+period.year+' · Figures follow the master workbook fee, student and payment records.</p><div class="fee-excel-kpis">'+kpi("Students Billed",billed,"") +kpi("Paid (students)",paid,"","paid")+kpi("Partial (students)",partial,"","partial")+kpi("Unpaid (students)",unpaid,"","unpaid")+kpi("Total Cash Received (by payment date)",cash,"")+kpi("Total Due (monthly fee, with VAT)",due,"","due")+kpi("Advance Received — ID students (this month)",advId,"")+kpi("Advance Received — No-ID students (this month)",advNo,"")+kpi("Total Advance Received (this month)",advAll,"","advance")+'</div><div class="fee-excel-body"><section class="fee-excel-money"><h3>Money Summary (BDT)</h3><div class="fee-excel-table-wrap"><table class="fee-excel-table"><thead><tr><th>Item</th><th>Monthly Fee</th><th>Enrollment Fee (new students)</th><th>Total</th></tr></thead><tbody><tr><th>Fee (excl. VAT)</th><td>'+moneyText(monthFee)+'</td><td>'+moneyText(enrollFee)+'</td><td>'+moneyText(totalFee)+'</td></tr><tr><th>VAT</th><td>'+moneyText(feeVat)+'</td><td>'+moneyText(enrollVat)+'</td><td>'+moneyText(totalVat)+'</td></tr><tr class="parents-pay"><th>Parents pay (Fee + VAT)</th><td>'+moneyText(parentsMonthly)+'</td><td>'+moneyText(parentsEnroll)+'</td><td>'+moneyText(parentsPay)+'</td></tr></tbody></table></div></section><section class="fee-excel-collection"><h3>Monthly Fee Collection</h3><div class="fee-collection-value"><span>Collected — with VAT</span><strong>'+moneyText(collectedWith)+'</strong></div><div class="fee-collection-value"><span>Collected — without VAT</span><strong>'+moneyText(collectedWithout)+'</strong></div></section></div></section>';

}
function bindFeeTracker(){
const monthSelect=$("#fee-period-month"),yearSelect=$("#fee-period-year");const changePeriod=()=>{state.feePeriod={month:Number(monthSelect?.value||12),year:Number(yearSelect?.value||2026)};state.feeStudentTab="";const d=state.cache["fees|Fee Tracker"];if(d)renderSheet(d)};if(monthSelect)monthSelect.addEventListener("change",changePeriod);if(yearSelect)yearSelect.addEventListener("change",changePeriod);

const search=$("#fee-search"),list=$("#fee-student-list"),empty=$("#fee-no-results");if(list&&search)search.addEventListener("input",()=>{const q=search.value.trim().toLowerCase();let count=0;list.querySelectorAll(".fee-student-card").forEach(card=>{const show=card.dataset.search.includes(q);card.hidden=!show;if(show)count++});if(empty)empty.hidden=count!==0});
document.querySelectorAll("[data-fee-status]").forEach(btn=>btn.addEventListener("click",()=>{state.feeStudentTab=btn.dataset.feeStatus;saveView();const rows=rowsOf("fees|Fee Tracker");const d=state.cache["fees|Fee Tracker"];if(d)renderSheet(d)}));
const back=$("#fee-detail-back");if(back)back.addEventListener("click",()=>{state.feeStudentTab="";saveView();const d=state.cache["fees|Fee Tracker"];if(d)renderSheet(d)});
const ds=$("#fee-detail-search"),dl=$("#fee-detail-list"),de=$("#fee-detail-empty");if(ds&&dl)ds.addEventListener("input",()=>{const q=ds.value.trim().toLowerCase();let count=0;dl.querySelectorAll(".fee-student-card").forEach(card=>{const show=card.dataset.search.includes(q);card.hidden=!show;if(show)count++});if(de)de.hidden=count!==0});
}
function dateIso(value){
 const s=String(value??"").trim();if(!s)return "";
 let m=s.match(/^(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})/);if(m)return m[1]+"-"+m[2].padStart(2,"0")+"-"+m[3].padStart(2,"0");
 m=s.match(/^(\\d{1,2})[-/ ]([A-Za-z]{3,})[-/ ](\\d{4})$/);if(m){const mo=new Date(m[2]+" 1, 2000").getMonth()+1;return mo?m[3]+"-"+String(mo).padStart(2,"0")+"-"+m[1].padStart(2,"0"):""}
 m=s.match(/^(\\d{1,2})[-/.](\\d{1,2})[-/.](\\d{4})$/);if(m)return m[3]+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0");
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
 const total=list.reduce((s,r)=>s+r.amount,0),cash=list.filter(r=>/cash/i.test(r.method)).reduce((s,r)=>s+r.amount,0),bank=list.filter(r=>/bank|transfer/i.test(r.method)).reduce((s,r)=>s+r.amount,0),online=list.filter(r=>/online|bkash|bikash|nagad|rocket|card|mobile/i.test(r.method)).reduce((s,r)=>s+r.amount,0),other=Math.max(0,total-cash-bank-online);
 return '<div class="daily-collection-head"><div><p class="eyebrow">PAYMENT DATE · FEE PAYMENTS + NO ID STUDENTS</p><h2>Daily Collection</h2><small>All actual receipts · part-payments included · No-ID provisional receipts included</small></div><label class="daily-date-filter"><span>Select Date</span><input type="date" id="daily-collection-date" value="'+escapeHtml(selected)+'"></label></div><section class="daily-collection-kpis"><article class="student-kpi active"><span>Total Collection</span><strong>'+money(total)+'</strong><small>All payments received on selected date</small></article><article class="student-kpi"><span>Students Paid</span><strong>'+unique.size.toLocaleString("en-BD")+'</strong><small>Unique Student IDs / names</small></article><article class="student-kpi"><span>Cash</span><strong>'+money(cash)+'</strong><small>Cash method</small></article><article class="student-kpi"><span>Bank</span><strong>'+money(bank)+'</strong><small>Bank / transfer</small></article><article class="student-kpi"><span>Online</span><strong>'+money(online)+'</strong><small>Mobile / online / card</small></article>'+(other>0?'<article class="student-kpi"><span>Other / Not Recorded</span><strong>'+money(other)+'</strong><small>Includes No-ID payments without a method</small></article>':'')+'</section><div class="data-toolbar"><div><b>'+list.length.toLocaleString("en-BD")+' payment entries</b><small>Unpaid students are intentionally not shown here.</small></div></div><div class="daily-payment-list">'+list.map((r,i)=>'<article class="daily-payment-row"><span class="schedule-number">'+String(i+1).padStart(2,"0")+'</span><div><b>'+escapeHtml(r.name)+'</b><small>'+escapeHtml(r.id||"No Student ID")+' · '+escapeHtml(r.type||"Payment")+' · '+escapeHtml(r.method||"Method not recorded")+'</small></div><strong>'+money(r.amount)+'</strong></article>').join("")+'</div>'+(list.length?"":'<p class="muted">No payments recorded for this date.</p>');
}
function bindDailyCollection(){
 const input=$("#daily-collection-date");if(input)input.addEventListener("change",()=>{state.dailyCollectionDate=input.value;const d=state.cache["fees|Fee Payments"];if(d)$("#sheet-content").innerHTML=dailyCollectionView(d.rows,state.cache["fees|No ID Students"]?.rows||[]),bindDailyCollection()});
}
function feeWorkbookReportView(rows){
 // Preserve the source Report sheet's original rows and columns, including blank cells.
 const data=(rows||[]).map(r=>(Array.isArray(r)?r:[]).map(v=>String(v??"")));
 const maxCols=Math.max(1,...data.map(r=>r.length));
 const rowsHtml=data.map(r=>{
  const vals=Array.from({length:maxCols},(_,j)=>r[j]??"");
  const joined=vals.join(" ").toLowerCase();
  const nonempty=vals.filter(v=>String(v).trim()!=="").length;
  const first=vals.find(v=>String(v).trim()!=="");
  const firstText=String(first||"").trim().toLowerCase();
  const cls=/brac kumon|monthly fee report/.test(joined)?"report-title":/^(students|money \(bdt\)|advance \(bdt, incl\. vat\))$/.test(firstText)?"report-section":/^(checked by|prepared by|approved by)/.test(joined)?"report-signoff":/^(what|item)$/.test(firstText)?"report-subheader":/^(grand total|total)$/.test(firstText)?"report-total":/select month/.test(joined)&&/year/.test(joined)?"report-selector":nonempty===0?"report-blank":"";
  return '<tr class="'+cls+'">'+vals.map(v=>'<td class="'+(String(v).trim()===""?'empty-cell':'')+'">'+escapeHtml(v)+'</td>').join("")+'</tr>';
 }).join("");
 return '<section class="workbook-report"><div class="workbook-report-toolbar"><span>Excel Report</span><button type="button" class="report-pdf-button" id="report-download-pdf">Download PDF</button></div><div class="workbook-report-scroll"><table class="workbook-report-table"><tbody>'+rowsHtml+'</tbody></table></div></section>';
}
function renderSheet(d){const target=$("#sheet-content");if(!target)return;const rows=cleanRows(d.rows);const n=normalize(rows);const kv=keyValueView(rows);let html="";if(d.book==="fees"&&d.sheet==="Daily Collection"){html=dailyCollectionView(state.cache["fees|Fee Payments"]?.rows||rows,state.cache["fees|No ID Students"]?.rows||[])}else if(d.book==="fees"&&d.sheet==="Fee Tracker"){html=feeTrackerView(rows)}else if(d.book==="employees"&&d.sheet==="Daily Attendance"){html=dailyAttendanceView(rows)}else if(d.book==="employees"&&d.sheet==="Monthly Report"){html=monthlySalaryReportView(rows,d.attendanceSummary||[],state.cache["finance|Expenses"]?.rows||[])}else if(d.book==="students"&&(d.sheet==="Class Schedule"||d.sheet==="New Students")){const sourceRows=d.sheet==="New Students"?(state.cache["students|Student Profile"]?.rows||rows):rows;html=scheduleListView(sourceRows,d.sheet)}else if(d.book==="students"&&d.sheet==="Student Profile"){html=studentProfileView(rows,state.cache["students|Student History"]?.rows||[],state.cache["fees|Fee Tracker"]?.rows||[])||cardRecords(n,d.book,d.sheet)}else if(d.book==="fees"&&d.sheet==="Report"){html=feeWorkbookReportView(d.rows||[])}else if(d.sheet==="Dashboard"||d.sheet==="Report"||n.records.length===0){html=kv||cardRecords(n,d.book,d.sheet)}else{html=cardRecords(n,d.book,d.sheet)}target.innerHTML=html;if(d.book==="fees"&&d.sheet==="Report"){const pdf=$("#report-download-pdf");if(pdf)pdf.onclick=()=>window.print();return}if(d.book==="fees"&&d.sheet==="Daily Collection"){bindDailyCollection();return}if(d.book==="fees"&&d.sheet==="Fee Tracker"){bindFeeTracker();return}if(d.book==="students"&&(d.sheet==="Class Schedule"||d.sheet==="New Students")){bindScheduleSearch();return}if(d.book==="students"&&d.sheet==="Student Profile"){bindStudentDirectory();return}const search=$("#record-search");if(search)search.addEventListener("input",()=>{const q=search.value.toLowerCase();document.querySelectorAll(".record-card").forEach(card=>card.hidden=!card.textContent.toLowerCase().includes(q))})}
async function loadSheet(book,sheet){state.activeSheet=sheet;const pageTitle=$("#section-page-name");if(pageTitle)pageTitle.textContent=sheet;saveView();const target=$("#sheet-content");if(!target)return;target.innerHTML='<div class="loading-state"><div class="spinner"></div><p>Loading '+escapeHtml(sheet)+'…</p></div>';try{let d=state.cache[book+"|"+sheet];if(!d){d=await api("/api/sheet?book="+encodeURIComponent(book)+"&sheet="+encodeURIComponent(sheet));state.cache[book+"|"+sheet]=d}if(book==="students"&&sheet==="New Students"&&!state.cache["students|Student Profile"]){state.cache["students|Student Profile"]=await api("/api/sheet?book=students&sheet="+encodeURIComponent("Student Profile"))}if(book==="students"&&sheet==="Student Profile"){for(const extra of [["students","Student History"],["fees","Fee Tracker"]]){const key=extra[0]+"|"+extra[1];if(!state.cache[key])try{state.cache[key]=await api("/api/sheet?book="+extra[0]+"&sheet="+encodeURIComponent(extra[1]))}catch{}}}if(book==="employees"&&sheet==="Monthly Report"&&!state.cache["finance|Expenses"])state.cache["finance|Expenses"]=await api("/api/sheet?book=finance&sheet=Expenses");if(book==="fees"&&sheet==="Fee Tracker"){for(const extra of ["Yearly Summary","Students","Fee Payments","No ID Students","Fee Rates","Subject Changes"]){const key="fees|"+extra;if(!state.cache[key])try{state.cache[key]=await api("/api/sheet?book=fees&sheet="+encodeURIComponent(extra))}catch{}}}if(book==="fees"&&sheet==="Daily Collection"){if(!state.cache["fees|Fee Payments"])state.cache["fees|Fee Payments"]=await api("/api/sheet?book=fees&sheet=Fee%20Payments");if(!state.cache["fees|No ID Students"])state.cache["fees|No ID Students"]=await api("/api/sheet?book=fees&sheet=No%20ID%20Students");}d.book=book;renderSheet(d)}catch(e){target.innerHTML='<div class="empty-state compact"><h3>Could not load this section</h3><p>'+escapeHtml(e.message)+'</p></div>'}}
restoreView();renderHome();loadOverview();if(state.activeBook&&state.activeSheet)selectBook(state.activeBook,state.activeSheet)
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
