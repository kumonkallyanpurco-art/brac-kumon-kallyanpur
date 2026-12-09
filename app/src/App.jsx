import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase, configReady } from "./lib/supabase";

const NAV = [
  ["overview","Overview","⌂"],
  ["students","Students","▣"],
  ["attendance","Student Attendance","✓"],
  ["admissions","Admission Register","＋"],
  ["payments","Payments","৳"],
  ["finance","Financial Management","↗"],
  ["employees","Employees","♙"],
  ["employee-attendance","Employee Attendance","◷"],
  ["leave","Leave Management","▤"],
];
const today = () => new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Dhaka"}).format(new Date());
const monthName = d => new Date(d+"T12:00:00").toLocaleString("en",{month:"long",timeZone:"Asia/Dhaka"});
const money = v => "৳"+Number(v||0).toLocaleString("en-BD",{maximumFractionDigits:0});
const dateInMonth = (d, ref) => String(d||"").slice(0,7) === String(ref||"").slice(0,7);
const emptyData = {students:[],attendance:[],history:[],noId:[],payments:[],feeRates:[],income:[],expenses:[],cash:[],employees:[],employeeAttendance:[],leave:[],monthly:[]};

function Icon({children}) { return <span className="nav-icon" aria-hidden="true">{children}</span>; }
function Metric({label,value,note}) { return <div className="metric"><div className="metric-label">{label}</div><div className="metric-value">{value}</div>{note&&<div className="metric-note">{note}</div>}</div>; }
function Modal({title,onClose,children}) { return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><section className="modal"><header className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close">×</button></header>{children}</section></div>; }
function Field({label,children}) { return <label className="field"><span>{label}</span>{children}</label>; }

export default function App(){
  const [session,setSession]=useState(null);
  const [profile,setProfile]=useState(null);
  const [authReady,setAuthReady]=useState(false);
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [authError,setAuthError]=useState("");
  const [page,setPage]=useState("overview");
  const [data,setData]=useState(emptyData);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [modal,setModal]=useState(null);
  const [search,setSearch]=useState("");
  const [selectedDate,setSelectedDate]=useState(today());
  const [busy,setBusy]=useState(false);
  const [moreOpen,setMoreOpen]=useState(false);

  const loadData=useCallback(async()=>{
    if(!supabase||!session?.user)return;
    setLoading(true);setError("");
    const specs=[
      ["students","students","*","student_name"],
      ["attendance","student_attendance","*","class_date"],
      ["history","student_history","*","event_date"],
      ["noId","no_id_students","*","created_at"],
      ["payments","fee_payments","*","payment_date"],
      ["feeRates","fee_rates","*","fee_type"],
      ["income","financial_income","*","income_date"],
      ["expenses","financial_expenses","*","expense_date"],
      ["cash","office_cash_transactions","*","cash_date"],
      ["employees","employees","*","employee_name"],
      ["employeeAttendance","employee_attendance","*","attendance_date"],
      ["leave","employee_leave","*","leave_date"],
      ["monthly","fee_monthly","*","year"]
    ];
    try{
      const results=await Promise.all(specs.map(([,table,cols,order])=>supabase.from(table).select(cols).order(order,{ascending:false}).limit(1500)));
      const next={...emptyData};
      results.forEach((r,i)=>{if(r.error)throw new Error(r.error.message);next[specs[i][0]]=r.data||[];});
      setData(next);
    }catch(e){setError("Data could not be loaded: "+e.message);}
    finally{setLoading(false);}
  },[session]);

  const checkProfile=useCallback(async(currentSession)=>{
    if(!currentSession?.user||!supabase){setProfile(null);setSession(null);setAuthReady(true);return;}
    setSession(currentSession);
    const {data:p,error:e}=await supabase.from("profiles").select("id,display_name,role,active").eq("id",currentSession.user.id).maybeSingle();
    if(e||!p||p.role!=="admin"||p.active!==true){
      await supabase.auth.signOut();
      setProfile(null);setSession(null);
      setAuthError("This account is not an active center administrator.");
    }else{setProfile(p);setAuthError("");}
    setAuthReady(true);
  },[]);

  useEffect(()=>{
    if(!supabase){setAuthReady(true);return;}
    supabase.auth.getSession().then(({data})=>checkProfile(data.session));
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,s)=>{checkProfile(s);});
    return ()=>subscription.unsubscribe();
  },[checkProfile]);

  useEffect(()=>{if(session&&profile)loadData();},[session,profile,loadData]);

  const refresh=async()=>{await loadData();setNotice("Data refreshed.");};
  const signIn=async e=>{
    e.preventDefault();setAuthError("");
    if(!supabase){setAuthError("App setup is incomplete. Contact the administrator.");return;}
    const {data:result,error:e2}=await supabase.auth.signInWithPassword({email:email.trim(),password});
    if(e2){setAuthError(e2.message);return;}
    await checkProfile(result.session);
  };
  const signOut=async()=>{await supabase.auth.signOut();setSession(null);setProfile(null);setData(emptyData);};

  const monthTotals=useMemo(()=>{
    const month=selectedDate.slice(0,7);
    const payments=data.payments.filter(x=>dateInMonth(x.payment_date,month));
    const otherIncome=data.income.filter(x=>dateInMonth(x.income_date,month));
    const expenses=data.expenses.filter(x=>dateInMonth(x.expense_date,month));
    const collection=payments.reduce((s,x)=>s+Number(x.amount_incl_vat||0),0);
    const income=collection+otherIncome.reduce((s,x)=>s+Number(x.amount||0),0);
    const expense=expenses.reduce((s,x)=>s+Number(x.amount||0),0);
    const due=data.monthly.filter(x=>Number(x.year)===Number(month.slice(0,4))&&String(x.month_name).toLowerCase()===monthName(selectedDate).toLowerCase()).reduce((s,x)=>s+Number(x.due_amount||0),0);
    return {collection,income,expense,net:income-expense,due};
  },[data,selectedDate]);

  const save=async(table,values,conflict)=>{
    setBusy(true);setError("");setNotice("");
    try{
      const operations=Array.isArray(table)?table:[{table,values,conflict}];
      for(const op of operations){
        const {error:e}=await supabase.from(op.table).upsert(op.values,op.conflict?{onConflict:op.conflict}:undefined);
        if(e)throw e;
      }
      setModal(null);setNotice("Saved successfully.");await loadData();
    }catch(e){setError("Save failed: "+e.message);}
    finally{setBusy(false);}
  };
  const remove=async(table,idField,id)=>{
    if(!window.confirm("Delete this record? This cannot be undone."))return;
    setBusy(true);
    const {error:e}=await supabase.from(table).delete().eq(idField,id);
    if(e)setError(e.message);else{setNotice("Record deleted.");await loadData();}
    setBusy(false);
  };

  const filteredStudents=data.students.filter(s=>(s.student_name+" "+s.student_id).toLowerCase().includes(search.toLowerCase()));
  const filteredEmployees=data.employees.filter(s=>(s.employee_name+" "+s.employee_id).toLowerCase().includes(search.toLowerCase()));
  const title=NAV.find(x=>x[0]===page)?.[1]||"Overview";

  if(!configReady())return <main className="setup-screen"><div className="login-card"><div className="brand-mark">KC</div><h1>Kallyanpur Center</h1><p>App configuration is not complete yet.</p><p className="muted">Supabase connection details must be added to the hosting environment before login can work.</p></div></main>;
  if(!authReady)return <main className="setup-screen"><div className="loader"></div><p>Connecting securely…</p></main>;
  if(!session||!profile)return <main className="login-screen"><div className="login-card"><div className="brand-mark">KC</div><div className="eyebrow">BRAC Kumon · Kallyanpur</div><h1>Center Management</h1><p className="muted">Sign in with your administrator account.</p><form onSubmit={signIn}><Field label="Email"><input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required /></Field><Field label="Password"><input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required /></Field><button className="primary-btn full" disabled={busy}>Sign in</button></form>{authError&&<p className="error-text">{authError}</p>}<p className="tiny muted">Secure administrator access · Data stored in Supabase</p></div></main>;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark small">KC</div><div><strong>Kallyanpur</strong><span>Center Management</span></div></div>
      <nav>{NAV.map(([key,label,icon])=><button key={key} className={page===key?"nav-item active":"nav-item"} onClick={()=>{setPage(key);setSearch("");setError("");}}><Icon>{icon}</Icon><span>{label}</span></button>)}</nav>
      <div className="sidebar-bottom"><div className="user-chip"><div className="avatar">{(profile.display_name||"A").slice(0,1).toUpperCase()}</div><div><b>{profile.display_name||"Administrator"}</b><span>Admin</span></div></div><button className="signout" onClick={signOut}>Sign out</button></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div><div className="eyebrow">BRAC KUMON KALLYANPUR</div><h1>{title}</h1></div><div className="top-actions"><span className="today-label">{new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Dhaka",dateStyle:"medium"}).format(new Date())}</span><button className="secondary-btn" onClick={refresh}>↻ <span>Refresh</span></button></div></header>
      {(error||notice)&&<div className={error?"alert error-alert":"alert success-alert"}>{error||notice}<button onClick={()=>{setError("");setNotice("");}}>×</button></div>}
      {loading&&<div className="loading-line">Updating records…</div>}
      {page==="overview"&&<section className="content">
        <div className="welcome-row"><div><h2>Good day, {profile.display_name||"Administrator"}</h2><p>Here is your center's latest operational summary.</p></div><Field label="Report month"><input type="month" value={selectedDate.slice(0,7)} onChange={e=>setSelectedDate(e.target.value+"-01")} /></Field></div>
        <div className="metrics-grid">
          <Metric label="Total Students" value={data.students.length} note="All registered students"/>
          <Metric label="Active Students" value={data.students.filter(s=>s.student_status==="Active").length} note="Currently active"/>
          <Metric label="Monthly Collection" value={money(monthTotals.collection)} note="Monthly + enrollment fees"/>
          <Metric label="Due Amount" value={money(monthTotals.due)} note="From monthly fee summary"/>
          <Metric label="Monthly Expenses" value={money(monthTotals.expense)} note="Recorded expenses"/>
          <Metric label="Net Balance" value={money(monthTotals.net)} note="Income less expenses"/>
          <Metric label="Math Students" value={data.students.filter(s=>["Math","Both"].includes(s.subject)).length}/>
          <Metric label="English Students" value={data.students.filter(s=>["English","Both"].includes(s.subject)).length}/>
        </div>
        <div className="two-col"><section className="panel"><div className="panel-head"><h3>Recent Fee Payments</h3><button className="text-btn" onClick={()=>setPage("payments")}>View all</button></div><DataTable headers={["Date","Student ID","Type","Amount"]} rows={data.payments.slice(0,6).map(p=>[p.payment_date,p.student_id||"Admission",p.payment_type,money(p.amount_incl_vat)])}/></section><section className="panel"><div className="panel-head"><h3>Employee Snapshot</h3><button className="text-btn" onClick={()=>setPage("employees")}>View all</button></div><div className="summary-list"><div><span>Employees</span><b>{data.employees.length}</b></div><div><span>Active</span><b>{data.employees.filter(e=>e.employee_status==="Active").length}</b></div><div><span>Present today</span><b>{data.employeeAttendance.filter(a=>a.attendance_date===today()&&a.attendance_status==="Present").length}</b></div><div><span>Pending leave</span><b>{data.leave.filter(l=>l.approval_status==="Pending").length}</b></div></div></section></div>
      </section>}
      {page==="students"&&<section className="content"><ModuleHeader title="Student Register" description="Manage student profiles, subjects, levels and status." onAdd={()=>setModal({type:"student"})} addLabel="Add Student" search={search} setSearch={setSearch}/><div className="panel"><DataTable headers={["Student ID","Student Name","Subject","Current Level","Status",""]} rows={filteredStudents.map(s=>[s.student_id,s.student_name,s.subject,[s.math_current_level,s.english_current_level].filter(Boolean).join(" / ")||"—",<Status value={s.student_status}/>,<button className="small-btn" onClick={()=>setModal({type:"student",record:s})}>Edit</button>])}/></div></section>}
      {page==="attendance"&&<section className="content"><ModuleHeader title="Student Attendance" description="Mark attendance only for the selected class date." search={search} setSearch={setSearch}/><div className="toolbar"><Field label="Class date"><input type="date" value={selectedDate} onChange={e=>setSelectedDate(e.target.value)}/></Field><span className="muted">{data.students.filter(s=>s.student_status==="Active").length} active students</span></div><div className="panel"><DataTable headers={["Student","Subject","Class time","Attendance"]} rows={filteredStudents.filter(s=>s.student_status==="Active").map(s=>{const a=data.attendance.find(x=>x.student_id===s.student_id&&x.class_date===selectedDate);return [<><b>{s.student_name}</b><small>{s.student_id}</small></>,s.subject,s.current_class_time||s.class_time||"—",<div className="choice-row">{["Present","Absent","Leave"].map(v=><button key={v} className={a?.attendance===v?"choice selected":"choice"} onClick={()=>markStudent(s.student_id,v)}>{v}</button>)}</div>]})}/></div></section>}
      {page==="admissions"&&<section className="content"><ModuleHeader title="Admission Register" description="Track enrollment-fee records for students who do not yet have a Student ID." onAdd={()=>setModal({type:"admission"})} addLabel="Add Admission"/><div className="panel"><DataTable headers={["Name","Subject","Paid","Payment date","Converted Student ID"]} rows={data.noId.map(x=>[x.student_name,x.subject||"—",money(x.amount_paid),x.payment_date||"—",x.converted_student_id||"Pending"])}/></div></section>}
      {page==="payments"&&<section className="content"><ModuleHeader title="Fee Payments" description="Record monthly and enrollment payments for registered students." onAdd={()=>setModal({type:"payment"})} addLabel="Add Payment"/><div className="metrics-grid compact"><Metric label="This Month" value={money(monthTotals.collection)}/><Metric label="Payment Records" value={data.payments.length}/></div><div className="panel"><DataTable headers={["Date","Student ID","Payment Type","Fee Month","Amount","Method"]} rows={data.payments.map(p=>[p.payment_date,p.student_id||"—",p.payment_type,p.fee_month||"—",money(p.amount_incl_vat),p.payment_method||"—"])}/></div></section>}
      {page==="finance"&&<section className="content"><ModuleHeader title="Financial Management" description="Track center income, expenses and office cash transfers." onAdd={()=>setModal({type:"expense"})} addLabel="Add Expense"/><div className="metrics-grid compact"><Metric label="Monthly Income" value={money(monthTotals.income)}/><Metric label="Monthly Expenses" value={money(monthTotals.expense)}/><Metric label="Net Balance" value={money(monthTotals.net)}/></div><div className="toolbar"><button className="primary-btn" onClick={()=>setModal({type:"income"})}>＋ Other Income</button><button className="secondary-btn" onClick={()=>setModal({type:"cash"})}>Transfer In / Out</button></div><div className="two-col"><div className="panel"><h3>Expenses</h3><DataTable headers={["Date","Category","Paid to","Amount"]} rows={data.expenses.map(x=>[x.expense_date,x.category,x.paid_to_details||"—",money(x.amount)])}/></div><div className="panel"><h3>Cash Transfers</h3><DataTable headers={["Date","Direction","Details","Amount"]} rows={data.cash.map(x=>[x.cash_date||"—",x.direction,x.details||"—",money(x.amount)])}/></div></div></section>}
      {page==="employees"&&<section className="content"><ModuleHeader title="Employee Register" description="Manage salary, work schedule and active/inactive dates." onAdd={()=>setModal({type:"employee"})} addLabel="Add Employee" search={search} setSearch={setSearch}/><div className="panel"><DataTable headers={["Employee ID","Name","Designation","Salary","Status","Inactive Date",""]} rows={filteredEmployees.map(e=>[e.employee_id,e.employee_name,e.designation||"—",money(e.monthly_salary),<Status value={e.employee_status}/>,e.inactive_date||"—",<button className="small-btn" onClick={()=>setModal({type:"employee",record:e})}>Edit</button>])}/></div></section>}
      {page==="employee-attendance"&&<section className="content"><ModuleHeader title="Employee Attendance" description="Inactive employees appear only on or before their last working date."/><div className="toolbar"><Field label="Attendance date"><input type="date" value={selectedDate} onChange={e=>setSelectedDate(e.target.value)}/></Field></div><div className="panel"><DataTable headers={["Employee","In Time","Out Time","Status","Late"]} rows={data.employees.filter(e=>e.employee_status==="Active"||(e.inactive_date&&selectedDate<=e.inactive_date)).map(e=>{const a=data.employeeAttendance.find(x=>x.employee_id===e.employee_id&&x.attendance_date===selectedDate);return [<><b>{e.employee_name}</b><small>{e.employee_id}</small></>,<input className="table-input" type="time" defaultValue={a?.in_time||""} onBlur={ev=>saveEmployeeAttendance(e.employee_id,{in_time:ev.target.value||null})}/>,<input className="table-input" type="time" defaultValue={a?.out_time||""} onBlur={ev=>saveEmployeeAttendance(e.employee_id,{out_time:ev.target.value||null})}/>,<select className="table-select" value={a?.attendance_status||"Absent"} onChange={ev=>saveEmployeeAttendance(e.employee_id,{attendance_status:ev.target.value})}><option>Present</option><option>Absent</option></select>,<input type="checkbox" checked={!!a?.late_status} onChange={ev=>saveEmployeeAttendance(e.employee_id,{late_status:ev.target.checked})}/>]})}/></div></section>}
      {page==="leave"&&<section className="content"><ModuleHeader title="Leave Management" description="Add leave, review requests and track approval status." onAdd={()=>setModal({type:"leave"})} addLabel="Add Leave"/><div className="panel"><DataTable headers={["Employee","Date","Type","Days","Status",""]} rows={data.leave.map(l=>[data.employees.find(e=>e.employee_id===l.employee_id)?.employee_name||l.employee_id,l.leave_date,l.leave_type,l.day_fraction,<Status value={l.approval_status}/>,<div className="choice-row"><button className="small-btn" onClick={()=>updateLeave(l.id,"Approved")}>Approve</button><button className="small-btn danger" onClick={()=>updateLeave(l.id,"Rejected")}>Reject</button></div>])}/></div></section>}
      <footer className="mobile-footer">Kallyanpur Center · Admin workspace</footer>
    </main>
    <>{moreOpen&&<div className="more-menu">{NAV.slice(5).map(([key,label,icon])=><button key={key} onClick={()=>{setPage(key);setMoreOpen(false);}}><Icon>{icon}</Icon>{label}</button>)}</div>}<nav className="mobile-nav">{NAV.slice(0,5).map(([key,label,icon])=><button key={key} className={page===key?"mobile-active":""} onClick={()=>{setPage(key);setMoreOpen(false);}}><Icon>{icon}</Icon><span>{label.split(" ")[0]}</span></button>)}<button className={moreOpen?"mobile-active":""} onClick={()=>setMoreOpen(v=>!v)}><Icon>•••</Icon><span>More</span></button></nav></>
    {modal&&<Modal title={modalTitle(modal)} onClose={()=>setModal(null)}><ModalForm modal={modal} data={data} busy={busy} onSave={save} onClose={()=>setModal(null)}/></Modal>}
  </div>;

  async function markStudent(studentId,status){
    const existing=data.attendance.find(a=>a.student_id===studentId&&a.class_date===selectedDate);
    const values={class_date:selectedDate,student_id:studentId,attendance:status,updated_by:session.user.id};
    if(existing){const {error:e}=await supabase.from("student_attendance").update({attendance:status,updated_by:session.user.id,updated_at:new Date().toISOString()}).eq("id",existing.id);if(e)setError(e.message);else await loadData();}
    else await save("student_attendance",values);
  }
  async function saveEmployeeAttendance(employeeId,patch){
    const existing=data.employeeAttendance.find(a=>a.employee_id===employeeId&&a.attendance_date===selectedDate);
    const values={...patch,employee_id:employeeId,attendance_date:selectedDate};
    if(values.in_time)values.attendance_status="Present";
    if(existing){const {error:e}=await supabase.from("employee_attendance").update(values).eq("id",existing.id);if(e)setError(e.message);else await loadData();}
    else await save("employee_attendance",values);
  }
  async function updateLeave(id,status){
    const {error:e}=await supabase.from("employee_leave").update({approval_status:status}).eq("id",id);
    if(e)setError(e.message);else{setNotice("Leave status updated.");await loadData();}
  }
}

function modalTitle(m){return ({student:m.record?"Edit Student":"Add Student",admission:"Add Admission Record",payment:"Record Fee Payment",expense:"Add Expense",income:"Add Other Income",cash:"Office Cash Transfer",employee:m.record?"Edit Employee":"Add Employee",leave:"Add Employee Leave"})[m.type];}
function ModuleHeader({title,description,onAdd,addLabel="Add New",search,setSearch}){return <div className="module-head"><div><h2>{title}</h2><p>{description}</p></div><div className="module-actions">{setSearch&&<input className="search" placeholder="Search name or ID…" value={search} onChange={e=>setSearch(e.target.value)}/ >}{onAdd&&<button className="primary-btn" onClick={onAdd}>＋ {addLabel}</button>}</div></div>;}
function DataTable({headers,rows}){return <div className="table-wrap">{rows.length===0?<div className="empty">No records found.</div>:<table><thead><tr>{headers.map((h,i)=><th key={i}>{h}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table>}</div>;}
function Status({value}){return <span className={"status-pill "+String(value||"").toLowerCase().replace(/\s+/g,"-")}>{value||"—"}</span>;}

function ModalForm({modal,data,busy,onSave,onClose}){
  const r=modal.record||{};
  const [form,setForm]=useState({
    student_id:r.student_id||"",student_name:r.student_name||"",subject:r.subject||"Math",admission_date:r.admission_date||"",class_start_date:r.class_start_date||"",school_class:r.school_class||"",medium:r.medium||"",class_days:r.current_class_days||r.class_days||"",class_time:r.current_class_time||r.class_time||"",student_status:r.student_status||"Active",math_starting_level:r.math_starting_level||"",math_current_level:r.math_current_level||"",english_starting_level:r.english_starting_level||"",english_current_level:r.english_current_level||"",consent_from:r.consent_from??false,zunzun:r.zunzun??false,remarks:r.remarks||"",
    employee_id:r.employee_id||"",employee_name:r.employee_name||"",designation:r.designation||"",joining_date:r.joining_date||"",monthly_salary:r.monthly_salary??"",office_in_time:r.office_in_time||"",office_out_time:r.office_out_time||"",employee_status:r.employee_status||"Active",inactive_date:r.inactive_date||"",
    payment_date:today(),payment_type:"Monthly",fee_month:monthName(today()),fee_year:Number(today().slice(0,4)),amount_incl_vat:"",payment_method:"Cash",reference:"",student_id_payment:"",
    expense_date:today(),category:"Office",paid_to_details:"",amount:"",voucher_no:"",payment_method_expense:"Cash",
    income_date:today(),income_type:"Other",income_amount:"",income_method:"Cash",
    cash_date:today(),direction:"In",details:"",cash_amount:"",leave_date:today(),leave_type:"Casual",day_fraction:"1",approval_status:"Pending",leave_employee_id:"",
    noid_name:"",noid_subject:"Math",amount_paid:"",payment_date_admission:today(),noid_remarks:""
  });
  const set=(k,v)=>setForm(f=>({...f,[k]:v}));
  const input=(label,key,type="text",required=false,extra={})=><Field label={label}><input type={type} value={form[key]??""} onChange={e=>set(key,e.target.value)} required={required} {...extra}/></Field>;
  const select=(label,key,options)=><Field label={label}><select value={form[key]} onChange={e=>set(key,e.target.value)}>{options.map(v=><option key={v}>{v}</option>)}</select></Field>;
  const check=(label,key)=><label className="check-field"><input type="checkbox" checked={!!form[key]} onChange={e=>set(key,e.target.checked)}/>{label}</label>;
  const submit=e=>{
    e.preventDefault();
    if(modal.type==="student"){
      const v={student_id:form.student_id.trim(),student_name:form.student_name.trim(),subject:form.subject,admission_date:form.admission_date||null,class_start_date:form.class_start_date||null,school_class:form.school_class||null,medium:form.medium||null,class_days:form.class_days||null,class_time:form.class_time||null,current_class_days:form.class_days||null,current_class_time:form.class_time||null,student_status:form.student_status,math_starting_level:form.math_starting_level||null,math_current_level:form.math_current_level||null,english_starting_level:form.english_starting_level||null,english_current_level:form.english_current_level||null,consent_from:form.consent_from,zunzun:form.zunzun,remarks:form.remarks||null};
      onSave([{table:"students",values:v,conflict:"student_id"},{table:"fee_students",values:{student_id:v.student_id,student_name:v.student_name,subject:v.subject,class_start_date:v.class_start_date,student_status:v.student_status,no_fee:false,remarks:v.remarks},conflict:"student_id"}]);
    }else if(modal.type==="admission")onSave("no_id_students",{student_name:form.noid_name.trim(),subject:form.noid_subject,amount_paid:Number(form.amount_paid||0),payment_date:form.payment_date_admission||null,remarks:form.noid_remarks||null,source_key:"admission-"+Date.now()});
    else if(modal.type==="payment")onSave("fee_payments",{payment_date:form.payment_date,student_id:form.student_id_payment||null,payment_type:form.payment_type,fee_month:form.fee_month||null,fee_year:Number(form.fee_year),amount_incl_vat:Number(form.amount_incl_vat),payment_method:form.payment_method,reference:form.reference||null});
    else if(modal.type==="expense")onSave("financial_expenses",{expense_date:form.expense_date,category:form.category,paid_to_details:form.paid_to_details||null,amount:Number(form.amount),payment_method:form.payment_method_expense,voucher_no:form.voucher_no||null});
    else if(modal.type==="income")onSave("financial_income",{income_date:form.income_date,income_type:form.income_type,amount:Number(form.income_amount),payment_method:form.income_method});
    else if(modal.type==="cash")onSave("office_cash_transactions",{cash_date:form.cash_date,direction:form.direction,details:form.details||null,amount:Number(form.cash_amount)});
    else if(modal.type==="employee")onSave("employees",{employee_id:form.employee_id.trim(),employee_name:form.employee_name.trim(),designation:form.designation||null,joining_date:form.joining_date||null,monthly_salary:Number(form.monthly_salary||0),office_in_time:form.office_in_time||null,office_out_time:form.office_out_time||null,employee_status:form.employee_status,inactive_date:form.inactive_date||null},"employee_id");
    else if(modal.type==="leave")onSave("employee_leave",{employee_id:form.leave_employee_id,leave_date:form.leave_date,leave_type:form.leave_type,day_fraction:Number(form.day_fraction),approval_status:form.approval_status});
  };
  return <form className="modal-form" onSubmit={submit}>
    {modal.type==="student"&&<><div className="form-grid">{input("Student ID","student_id","text",true,{readOnly:!!r.student_id})}{input("Student Name","student_name","text",true)}{select("Subject","subject",["Math","English","Both"])}{select("Status","student_status",["Active","On Hold","Disconnected"])}{input("Admission Date","admission_date","date")}{input("Class Start Date","class_start_date","date")}{input("School Class","school_class")}{input("Medium","medium")}{input("Class Days","class_days")}{input("Class Time","class_time")}{input("Math Starting Level","math_starting_level")}{input("Math Current Level","math_current_level")}{input("English Starting Level","english_starting_level")}{input("English Current Level","english_current_level")}</div><div className="check-row">{check("Consent received","consent_from")}{check("ZunZun","zunzun")}</div>{input("Remarks","remarks")}</>}
    {modal.type==="admission"&&<div className="form-grid">{input("Student Name","noid_name","text",true)}{select("Subject","noid_subject",["Math","English","Both"])}{input("Enrollment Fee Paid","amount_paid","number",true)}{input("Payment Date","payment_date_admission","date")}{input("Remarks","noid_remarks")}</div>}
    {modal.type==="payment"&&<div className="form-grid">{input("Payment Date","payment_date","date",true)}<Field label="Student"><select value={form.student_id_payment} onChange={e=>set("student_id_payment",e.target.value)}><option value="">Select student</option>{data.students.map(s=><option value={s.student_id} key={s.student_id}>{s.student_name} ({s.student_id})</option>)}</select></Field>{select("Payment Type","payment_type",["Monthly","Enrollment","Other"])}{input("Fee Month","fee_month")}{input("Fee Year","fee_year","number",true)}{input("Amount (VAT included)","amount_incl_vat","number",true)}{select("Payment Method","payment_method",["Cash","Bank","bKash","Nagad","Other"])}{input("Reference","reference")}</div>}
    {modal.type==="expense"&&<div className="form-grid">{input("Expense Date","expense_date","date",true)}{select("Category","category",["Salary","Rent","Utilities","Materials","Marketing","Transport","Office","Other"])}{input("Paid To / Details","paid_to_details")}{input("Amount","amount","number",true)}{select("Payment Method","payment_method_expense",["Cash","Bank","bKash","Nagad","Other"])}{input("Voucher No","voucher_no")}</div>}
    {modal.type==="income"&&<div className="form-grid">{input("Income Date","income_date","date",true)}{select("Income Type","income_type",["Other","Admission","Materials","Other Service"])}{input("Amount","income_amount","number",true)}{select("Payment Method","income_method",["Cash","Bank","bKash","Nagad","Other"])}</div>}
    {modal.type==="cash"&&<div className="form-grid">{input("Date","cash_date","date",true)}{select("Direction","direction",["In","Out"])}{input("Details","details")}{input("Amount","cash_amount","number",true)}</div>}
    {modal.type==="employee"&&<div className="form-grid">{input("Employee ID","employee_id","text",true,{readOnly:!!r.employee_id})}{input("Employee Name","employee_name","text",true)}{input("Designation","designation")}{input("Joining Date","joining_date","date")}{input("Monthly Salary","monthly_salary","number",true)}{input("Office In Time","office_in_time","time")}{input("Office Out Time","office_out_time","time")}{select("Status","employee_status",["Active","Inactive"])}{input("Inactive Date (last working day)","inactive_date","date")}</div>}
    {modal.type==="leave"&&<div className="form-grid"><Field label="Employee"><select value={form.leave_employee_id} onChange={e=>set("leave_employee_id",e.target.value)} required><option value="">Select employee</option>{data.employees.map(x=><option key={x.employee_id} value={x.employee_id}>{x.employee_name}</option>)}</select></Field>{input("Leave Date","leave_date","date",true)}{select("Leave Type","leave_type",["Casual","Sick","Annual","Unpaid","Other"])}{select("Day Fraction","day_fraction",["1","0.5","0"])}{select("Approval Status","approval_status",["Pending","Approved","Rejected"])}</div>}
    <div className="modal-actions"><button type="button" className="secondary-btn" onClick={onClose}>Cancel</button><button className="primary-btn" disabled={busy}>{busy?"Saving…":"Save Record"}</button></div>
  </form>;
}