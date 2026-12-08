import { createClient } from "https://esm.sh/@supabase/supabase-js@2.95.0";
import { supabaseConfig } from "./supabase-config.js";

const $ = (id) => document.getElementById(id);
const loginView = $("login-view");
const appView = $("app-view");
const loginForm = $("login-form");
const loginButton = $("login-button");
const configured = supabaseConfig?.url && supabaseConfig?.publishableKey &&
  !String(supabaseConfig.url).startsWith("REPLACE_") &&
  !String(supabaseConfig.publishableKey).startsWith("REPLACE_");

const modules = {
  admin: [
    ["overview","⌂","Overview"],["students","♙","Students"],["student-history","▤","Student History"],["admissions","＋","Admission Register"],
    ["student-attendance","◷","Student Attendance"],["progress","▤","Class & Progress"],["assignments","⇄","Instructor Assignments"],
    ["employees","♧","Employees"],["employee-attendance","◷","Employee Attendance"],
    ["leave","◇","Leave Management"],["fees","৳","Fee Tracker"],["finance","▥","Financial Management"],
    ["reports","▤","Reports"],["notices","✉","Center Notices"],["settings","⚙","Settings"]
  ],
  instructor: [
    ["overview","⌂","Overview"],["my-students","♙","My Students"],["student-attendance","◷","Student Attendance"],
    ["progress","▤","Class & Progress"],["schedule","▦","Class Schedule"],["notices","✉","Center Notices"]
  ]
};

const configs = {
  students: {
    table:"students", pk:"student_id", title:"Student Directory",
    description:"Manage student profiles, subjects, current levels, class schedules and status.",
    columns:["student_id","student_name","subject","student_status","math_current_level","english_current_level","current_class_days","current_class_time"],
    fields:[
      ["student_id","Student ID","text",true],["student_name","Student Name","text",true],
      ["subject","Subject","select",true,["Math","English","Both"]],
      ["admission_date","Admission Date","date"],["class_start_date","Class Start Date","date"],
      ["school_class","School Class","text"],["medium","Medium","text"],["class_days","Original Class Days","text"],
      ["class_time","Original Class Time","text"],["current_class_days","Current Class Days","text"],
      ["current_class_time","Current Class Time","text"],["consent_from","Consent Received","checkbox"],
      ["zunzun","ZnZn","checkbox"],["student_status","Student Status","select",true,["Active","On Hold","Disconnected"]],
      ["math_starting_level","Math Starting Level","text"],["math_current_level","Math Current Level","text"],
      ["english_starting_level","English Starting Level","text"],["english_current_level","English Current Level","text"],
      ["status_effective_date","Status Effective Date","date"],["remarks","Remarks","textarea"]
    ]
  },
  "student-history": {
    table:"student_history", pk:"id", title:"Student History",
    description:"Record level changes, achievement tests, schedule changes, time changes, status changes and transfers.",
    columns:["event_date","student_id","event_type","subject","previous_level","new_level","test_level","test_result","previous_class_days","new_class_days","previous_class_time","new_class_time","previous_status","new_status","previous_subject","new_subject"],
    fields:[
      ["event_date","Event Date","date",true],["student_id","Student","student",true],
      ["event_type","Event Type","select",true,["Level Change","Achievement Test","Schedule Change","Time Change","Status Change","Subject Change","Transfer In","Transfer Out"]],
      ["subject","Subject","select",false,["Math","English","Both"]],
      ["previous_level","Previous Level","text"],["new_level","New Level","text"],
      ["test_level","Achievement Test Level","text"],["test_result","Test Result","text"],
      ["previous_class_days","Previous Class Days","text"],["new_class_days","New Class Days","text"],
      ["previous_class_time","Previous Class Time","text"],["new_class_time","New Class Time","text"],
      ["previous_status","Previous Status","select",false,["Active","On Hold","Disconnected"]],
      ["new_status","New Status","select",false,["Active","On Hold","Disconnected"]],
      ["previous_subject","Previous Subject","select",false,["Math","English","Both"]],
      ["new_subject","New Subject","select",false,["Math","English","Both"]],
      ["reason_or_transfer_centre","Reason / Transfer Centre","text"],["remarks","Remarks","textarea"]
    ]
  },
  admissions: {
    table:"no_id_students", pk:"id", title:"Admission Register",
    description:"Track admission-fee-paid learners who do not yet have a Student ID or monthly fee record.",
    columns:["id","student_name","subject","class_start_date","amount_paid","payment_date","fee_month","converted_student_id"],
    fields:[
      ["student_name","Student Name","text",true],["subject","Subject","select",false,["Math","English","Both"]],
      ["class_start_date","Class Start Date","date"],["amount_paid","Admission Amount Paid","number"],
      ["payment_date","Payment Date","date"],["fee_month","Fee Month","text"],
      ["remarks","Remarks","textarea"],["converted_student_id","Assigned Student ID (after admission)","text"]
    ]
  },
  "student-attendance": {
    table:"student_attendance", pk:"id", title:"Student Attendance",
    description:"Record attendance by class date. Instructor access is limited to assigned students.",
    columns:["class_date","student_id","attendance","remarks"],
    fields:[
      ["class_date","Class Date","date",true],["student_id","Student","student",true],
      ["attendance","Attendance","select",true,["Present","Absent","Leave"]],["remarks","Remarks","textarea"]
    ],
    orderBy:"class_date"
  },
  progress: {
    table:"learning_progress", pk:"id", title:"Class & Progress",
    description:"Record student learning progress, current level and instructor notes.",
    columns:["progress_date","student_id","subject","level","progress_note"],
    fields:[
      ["student_id","Student","student",true],["progress_date","Progress Date","date",true],
      ["subject","Subject","select",true,["Math","English"]],["level","Current Level","text"],
      ["progress_note","Progress Note","textarea"]
    ],
    orderBy:"progress_date"
  },
  assignments: {
    table:"student_assignments", pk:"id", title:"Instructor Assignments",
    description:"Assign students to instructors. Instructors can access only the students assigned here.",
    columns:["student_id","instructor_uid","assigned_at"],
    fields:[["student_id","Student","student",true],["instructor_uid","Instructor","instructor",true]]
  },
  employees: {
    table:"employees", pk:"employee_id", title:"Employee Directory",
    description:"Manage employee details, salary and Inactive Date. Historical records remain preserved.",
    columns:["employee_id","employee_name","designation","joining_date","monthly_salary","employee_status","inactive_date"],
    fields:[
      ["employee_id","Employee ID","text",true],["employee_name","Employee Name","text",true],
      ["designation","Designation","text"],["joining_date","Joining Date","date"],
      ["monthly_salary","Monthly Salary (BDT)","number"],["office_in_time","Office In Time","time"],
      ["office_out_time","Office Out Time","time"],["employee_status","Status","select",true,["Active","Inactive"]],
      ["inactive_date","Inactive Date","date"],["remarks","Remarks","textarea"]
    ]
  },
  "employee-attendance": {
    table:"employee_attendance", pk:"id", title:"Employee Attendance",
    description:"Attendance status is Present or Absent. Late Status is a separate field; an in-time records Present.",
    columns:["attendance_date","employee_id","in_time","out_time","attendance_status","late_status","early_departure","incomplete_entry"],
    fields:[
      ["attendance_date","Attendance Date","date",true],["employee_id","Employee","employee",true],
      ["in_time","In Time","time"],["out_time","Out Time","time"],
      ["attendance_status","Attendance Status","select",true,["Present","Absent"]],
      ["late_status","Late Status","checkbox"],["early_departure","Early Departure","checkbox"],
      ["incomplete_entry","Incomplete Entry","checkbox"],["remarks","Remarks","textarea"]
    ],
    orderBy:"attendance_date"
  },
  leave: {
    table:"employee_leave", pk:"id", title:"Leave Management",
    description:"Record leave type, full/half day, approval status and leave history.",
    columns:["leave_date","employee_id","leave_type","day_fraction","approval_status","remarks"],
    fields:[
      ["employee_id","Employee","employee",true],["leave_date","Leave Date","date",true],
      ["leave_type","Leave Type","text",true],["day_fraction","Leave Days","select",true,["0","0.5","1"]],
      ["approval_status","Approval Status","select",true,["Pending","Approved","Rejected"]],
      ["remarks","Remarks","textarea"]
    ],
    orderBy:"leave_date"
  },
  schedule: {
    table:"class_schedule", pk:"id", title:"Class Schedule",
    description:"View assigned teaching schedules. Only the administrator can change class assignments.",
    columns:["student_id","subject","class_days","class_time","active"],
    fields:[
      ["student_id","Student","student",true],["instructor_uid","Instructor","instructor"],
      ["subject","Subject","select",true,["Math","English","Both"]],
      ["class_days","Class Days","text",true],["class_time","Class Time","text",true],["active","Active","checkbox"]
    ],
    readOnlyForInstructor:true
  },
  notices: {
    table:"center_notices", pk:"id", title:"Center Notices",
    description:"Read center announcements. Administrators can publish and manage notices.", readOnlyForInstructor:true,
    columns:["title","published","created_at"],
    fields:[["title","Title","text",true],["body","Notice","textarea",true],["published","Published","checkbox"]]
  }
};

const feeTabs = [
  {
    key:"payments",label:"Fee Payments",table:"fee_payments",pk:"id",
    columns:["payment_date","student_id","no_id_student_id","payment_type","fee_month","fee_year","amount_incl_vat","payment_method"],
    fields:[
      ["payment_date","Payment Date","date",true],["student_id","Student ID (regular student)","text"],
      ["no_id_student_id","No-ID Admission Record ID","number"],["payment_type","Payment Type","text",true],
      ["fee_month","Fee Month","text"],["fee_year","Fee Year","number"],
      ["amount_incl_vat","Amount Received incl. VAT","number",true],["payment_method","Payment Method","text"],
      ["reference","Reference","text"],["remarks","Remarks","textarea"]
    ]
  },
  {
    key:"fee-students",label:"Fee Students",table:"fee_students",pk:"student_id",
    columns:["student_id","student_name","subject","student_status","stop_billing_from","no_fee"],
    fields:[
      ["student_id","Student ID","text",true],["student_name","Student Name","text",true],
      ["subject","Subject","select",true,["Math","English","Both"]],["class_start_date","Class Start Date","date"],
      ["student_status","Status","select",true,["Active","On Hold","Disconnected"]],
      ["stop_billing_from","Stop Billing From","date"],["no_fee","No Fee","checkbox"],["remarks","Remarks","textarea"]
    ]
  },
  {
    key:"subject-changes",label:"Subject Changes",table:"student_subject_changes",pk:"id",
    columns:["change_date","student_id","previous_subject","new_subject","charged_from_month","remarks"],
    fields:[
      ["change_date","Change Date","date",true],["student_id","Student","student",true],
      ["previous_subject","Previous Subject","select",false,["Math","English","Both"]],
      ["new_subject","New Subject","select",true,["Math","English","Both"]],
      ["charged_from_month","Charged From Month","text"],["remarks","Remarks","textarea"]
    ]
  },
  {
    key:"fee-rates",label:"Fee Rates",table:"fee_rates",pk:"id",
    columns:["subject","fee_type","amount_excl_vat","vat_amount","amount_incl_vat","active"],
    fields:[
      ["subject","Subject","select",false,["Math","English","Both"]],["fee_type","Fee Type","text",true],
      ["amount_excl_vat","Amount excl. VAT","number",true],["vat_amount","VAT Amount","number"],
      ["amount_incl_vat","Amount incl. VAT","number",true],["active","Active","checkbox"]
    ]
  }
];
const financeTabs = [
  {
    key:"income",label:"Income",table:"financial_income",pk:"id",
    columns:["income_date","income_type","amount","payment_method","reference"],
    fields:[
      ["income_date","Income Date","date",true],["income_type","Income Type","text",true],
      ["amount","Amount (BDT)","number",true],["payment_method","Payment Method","text"],
      ["reference","Reference","text"],["remarks","Remarks","textarea"]
    ]
  },
  {
    key:"expenses",label:"Expenses",table:"financial_expenses",pk:"id",
    columns:["expense_date","category","paid_to_details","amount","payment_method","voucher_no"],
    fields:[
      ["expense_date","Expense Date","date",true],["category","Expense Category","text",true],
      ["paid_to_details","Paid To / Details","text"],["amount","Amount (BDT)","number",true],
      ["payment_method","Payment Method","text"],["voucher_no","Voucher No","text"],
      ["salary_for_month","Salary For Month","text"],["salary_for_year","Salary For Year","number"],
      ["remarks","Remarks","textarea"]
    ]
  },
  {
    key:"office-cash",label:"Office Cash",table:"office_cash_transactions",pk:"id",
    columns:["cash_date","direction","details","voucher_no","amount"],
    fields:[
      ["cash_date","Date","date"],["direction","Cash Direction","select",true,["In","Out"]],
      ["details","Details","text",true],["voucher_no","Voucher No","text"],["amount","Amount (BDT)","number",true]
    ]
  }
];

const leaveTabs = [
  {
    key:"leave-records",label:"Leave Records",table:"employee_leave",pk:"id",
    columns:["leave_date","employee_id","leave_type","day_fraction","approval_status","remarks"],
    fields:[
      ["employee_id","Employee","employee",true],["leave_date","Leave Date","date",true],
      ["leave_type","Leave Type","text",true],["day_fraction","Leave Days","select",true,["0","0.5","1"]],
      ["approval_status","Approval Status","select",true,["Pending","Approved","Rejected"]],["remarks","Remarks","textarea"]
    ]
  },
  {
    key:"holidays",label:"Holiday List",table:"employee_holidays",pk:"holiday_date",
    columns:["holiday_date","holiday_name","holiday_type","remarks"],
    fields:[
      ["holiday_date","Holiday Date","date",true],["holiday_name","Holiday Name","text",true],
      ["holiday_type","Holiday Type","text"],["remarks","Remarks","textarea"]
    ]
  }
];

let supabase = null;
let currentProfile = null;
let activeModule = "overview";
let activeSubtab = null;

function setNotice(message,type=""){const n=$("notice");n.textContent=message;n.className="notice "+type}
function todayDhaka(){return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Dhaka",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())}
function monthParts(){const parts=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Dhaka",month:"long",year:"numeric"}).formatToParts(new Date());return {month:parts.find(p=>p.type==="month").value,year:Number(parts.find(p=>p.type==="year").value)}}
function money(value){return "৳ "+new Intl.NumberFormat("en-BD",{maximumFractionDigits:0}).format(Number(value||0))}
function showLogin(){loginView.hidden=false;appView.hidden=true;$("role-chip").hidden=true;$("signout").hidden=true}
function escapeText(value){return String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]))}
function cellText(value){if(value===null||value===undefined||value==="")return "—";if(typeof value==="boolean")return value?"Yes":"No";return String(value)}
function createNav(){const nav=$("navigation");nav.replaceChildren();for(const item of modules[currentProfile.role]||[]){const b=document.createElement("button");b.className="nav-item"+(item[0]===activeModule?" active":"");const icon=document.createElement("span"),label=document.createElement("span");icon.className="nav-icon";icon.textContent=item[1];label.textContent=item[2];b.append(icon,label);b.addEventListener("click",()=>openModule(item[0]));nav.append(b)}}
function setHeading(title){$("page-title").textContent=title}
function metricCard(name,value,foot){const el=document.createElement("article");el.className="metric";const n=document.createElement("span"),v=document.createElement("strong"),f=document.createElement("small");n.className="metric-name";n.textContent=name;v.textContent=value;f.textContent=foot;el.append(n,v,f);return el}
async function countRows(table,query){let q=supabase.from(table).select("*",{count:"exact",head:true});if(query)q=query(q);const {count,error}=await q;if(error)throw error;return count||0}
async function sumRows(table,column,dateColumn,startDate,endDate){let q=supabase.from(table).select(column).gte(dateColumn,startDate).lte(dateColumn,endDate);const {data,error}=await q;if(error)throw error;return (data||[]).reduce((sum,row)=>sum+Number(row[column]||0),0)}
async function renderInstructorOverview(root,grid,panels){
  const today=todayDhaka(),month=monthParts();
  const monthIndex=["January","February","March","April","May","June","July","August","September","October","November","December"].indexOf(month.month)+1;
  const first=month.year+"-"+String(monthIndex).padStart(2,"0")+"-01";
  const weekday=new Intl.DateTimeFormat("en-US",{weekday:"long",timeZone:"Asia/Dhaka"}).format(new Date());
  const dayIndex=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"].indexOf(weekday);
  const [assignmentResult,scheduleResult,attendanceResult,progressResult,noticeResult]=await Promise.all([
    supabase.from("student_assignments").select("student_id,students(student_name,subject,student_status,current_class_days,class_days,current_class_time,class_time)").eq("instructor_uid",currentProfile.uid).order("student_id").limit(1000),
    supabase.from("class_schedule").select("id,student_id,subject,class_days,class_time,active,students(student_name,student_status)").eq("instructor_uid",currentProfile.uid).eq("active",true).order("class_time").limit(1000),
    supabase.from("student_attendance").select("student_id,attendance").eq("class_date",today).limit(1000),
    countRows("learning_progress",q=>q.eq("instructor_uid",currentProfile.uid).gte("progress_date",first).lte("progress_date",today)),
    supabase.from("center_notices").select("id,title,body,created_at").eq("published",true).order("created_at",{ascending:false}).limit(3)
  ]);
  for(const result of [assignmentResult,scheduleResult,attendanceResult,noticeResult]) if(result.error) throw result.error;
  const assignments=assignmentResult.data||[],attendance=attendanceResult.data||[];
  const attendanceByStudent=new Map(attendance.map(row=>[row.student_id,row.attendance]));
  let scheduleRows=scheduleResult.data||[];
  if(!scheduleRows.length) scheduleRows=assignments.map(row=>({
    student_id:row.student_id,subject:row.students?.subject||"",
    class_days:row.students?.current_class_days||row.students?.class_days||"",
    class_time:row.students?.current_class_time||row.students?.class_time||"",
    active:row.students?.student_status==="Active",students:row.students
  })).filter(row=>row.active);
  const todayClasses=scheduleRows.filter(row=>(row.students?.student_status==null||row.students.student_status==="Active")&&parseClassDays(row.class_days).has(dayIndex));
  const uniqueToday=[...new Map(todayClasses.map(row=>[row.student_id,row])).values()];
  const marked=uniqueToday.filter(row=>attendanceByStudent.has(row.student_id));
  const present=marked.filter(row=>attendanceByStudent.get(row.student_id)==="Present").length;
  const absent=marked.filter(row=>attendanceByStudent.get(row.student_id)==="Absent").length;
  const leave=marked.filter(row=>attendanceByStudent.get(row.student_id)==="Leave").length;
  const pending=Math.max(0,uniqueToday.length-marked.length);

  const head=document.createElement("div");head.className="section-head";
  const headText=document.createElement("div"),h=document.createElement("h2"),p=document.createElement("p");
  h.textContent="Your teaching day";p.textContent=weekday+" · "+new Intl.DateTimeFormat("en-GB",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Dhaka"}).format(new Date());
  headText.append(h,p);head.append(headText);root.append(head);

  const hero=document.createElement("section");hero.className="instructor-hero";
  const copy=document.createElement("div");copy.className="instructor-hero-copy";
  const label=document.createElement("span");label.className="instructor-hero-label";label.textContent="INSTRUCTOR WORKSPACE";
  const greeting=document.createElement("h2");greeting.textContent="Hello, "+(currentProfile.display_name||"Instructor");
  const message=document.createElement("p");message.textContent="Your assigned learners, today's classes and learning updates — all in one place.";
  copy.append(label,greeting,message);
  const actions=document.createElement("div");actions.className="instructor-quick-actions";
  actions.append(button("Mark attendance","primary",()=>openModule("student-attendance")),button("My students","quiet",()=>openModule("my-students")));
  hero.append(copy,actions);root.append(hero);

  grid.classList.add("instructor-metric-grid");
  grid.append(
    metricCard("My Students",String(assignments.length),"Learners assigned to you"),
    metricCard("Classes Today",String(uniqueToday.length),"Scheduled for "+weekday),
    metricCard("Attendance Marked",String(marked.length),pending+" still to mark"),
    metricCard("Progress Updates",String(progressResult),"Added this month")
  );

  panels.classList.add("instructor-panel-grid");
  const schedulePanel=document.createElement("article");schedulePanel.className="info-panel instructor-schedule-panel";
  const scheduleTitle=document.createElement("h3");scheduleTitle.textContent="Today's class schedule";
  const scheduleIntro=document.createElement("p");scheduleIntro.className="instructor-panel-intro";
  scheduleIntro.textContent=uniqueToday.length?uniqueToday.length+" scheduled learner"+(uniqueToday.length===1?"":"s"):"No assigned classes scheduled today";
  schedulePanel.append(scheduleTitle,scheduleIntro);
  if(uniqueToday.length){
    for(const row of uniqueToday){
      const item=document.createElement("div");item.className="instructor-schedule-row";
      const time=document.createElement("strong");time.className="instructor-schedule-time";time.textContent=row.class_time||"Time not set";
      const details=document.createElement("div");details.className="instructor-schedule-details";
      const name=document.createElement("strong");name.textContent=row.students?.student_name||row.student_id;
      const meta=document.createElement("span");meta.textContent=(row.subject||"Class")+" · "+row.student_id;
      details.append(name,meta);
      const status=document.createElement("span"),attendanceStatus=attendanceByStudent.get(row.student_id);
      status.className="instructor-attendance-pill "+(attendanceStatus?attendanceStatus.toLowerCase():"pending");status.textContent=attendanceStatus||"Pending";
      item.append(time,details,status);schedulePanel.append(item);
    }
  }else{const empty=document.createElement("p");empty.className="instructor-empty";empty.textContent="Your next class will appear here when a schedule is assigned.";schedulePanel.append(empty)}

  const attendancePanel=document.createElement("article");attendancePanel.className="info-panel instructor-attendance-panel";
  const attendanceTitle=document.createElement("h3");attendanceTitle.textContent="Attendance snapshot";
  const attendanceIntro=document.createElement("p");attendanceIntro.className="instructor-panel-intro";attendanceIntro.textContent="Today's scheduled learners";
  attendancePanel.append(attendanceTitle,attendanceIntro);
  const stats=document.createElement("div");stats.className="instructor-attendance-stats";
  for(const [label,value,kind] of [["Present",present,"present"],["Absent",absent,"absent"],["Leave",leave,"leave"],["Pending",pending,"pending"]]){
    const stat=document.createElement("div");stat.className="instructor-attendance-stat "+kind;
    const n=document.createElement("strong"),l=document.createElement("span");n.textContent=String(value);l.textContent=label;stat.append(n,l);stats.append(stat);
  }
  attendancePanel.append(stats);
  const noticePanel=document.createElement("article");noticePanel.className="info-panel instructor-notices-panel";
  const noticeTitle=document.createElement("h3");noticeTitle.textContent="Center notices";noticePanel.append(noticeTitle);
  const notices=noticeResult.data||[];
  if(notices.length){for(const notice of notices){const item=document.createElement("div");item.className="instructor-notice-item";const title=document.createElement("strong"),body=document.createElement("p");title.textContent=notice.title;body.textContent=notice.body;item.append(title,body);noticePanel.append(item)}}
  else{const empty=document.createElement("p");empty.className="instructor-empty";empty.textContent="There are no new notices.";noticePanel.append(empty)}
  panels.append(schedulePanel,attendancePanel,noticePanel);
  setNotice("Instructor access verified · Only your assigned student information is available.","good");
}
async function renderOverview(){
  const root=$("overview-content");root.replaceChildren();root.hidden=false;$("module-content").hidden=true;setHeading("Overview");
  const head=document.createElement("div");head.className="section-head";head.innerHTML="<div><h2>Center snapshot</h2><p>Live totals from the secured center database.</p></div>";root.append(head);
  const grid=document.createElement("div");grid.className="metric-grid";root.append(grid);
  const panels=document.createElement("div");panels.className="panel-grid";root.append(panels);
  try{
    if(currentProfile.role==="admin"){
      const [students,feeResult,financeResult,syncResult]=await Promise.all([
        countRows("students",q=>q.eq("student_status","Active")),
        supabase.from("fee_monthly").select("*").order("year",{ascending:false}).order("id",{ascending:false}).limit(1).maybeSingle(),
        supabase.from("financial_monthly").select("*").order("year",{ascending:false}).order("id",{ascending:false}).limit(1).maybeSingle(),
        supabase.from("sync_runs").select("status,finished_at,message").order("finished_at",{ascending:false}).limit(1).maybeSingle()
      ]);
      if(feeResult.error)throw feeResult.error;if(financeResult.error)throw financeResult.error;if(syncResult.error)throw syncResult.error;
      const fee=feeResult.data||{},fm=financeResult.data||{},sync=syncResult.data||null;
      let salaryAmount=null;
      if(fm.month_name&&fm.year){const {data:salaryRows,error:salaryError}=await supabase.from("financial_expenses").select("amount").ilike("category","salary").eq("salary_for_month",fm.month_name).eq("salary_for_year",fm.year);if(salaryError)throw salaryError;salaryAmount=(salaryRows||[]).reduce((sum,row)=>sum+Number(row.amount||0),0)}
      const imported=Boolean(sync&&sync.status==="success");
      const feePeriod=fee.month_name?fee.month_name+" "+fee.year:"No fee import";
      const financialPeriod=fm.month_name?fm.month_name+" "+fm.year:"No financial import";
      grid.append(
        metricCard("Total Students",imported?String(students):"—","Active student records"),
        metricCard("Monthly Collection",fee.month_name?money(fee.total_collection):"—",feePeriod),
        metricCard("Due Amount",fee.month_name?money(fee.due_amount):"—",feePeriod),
        metricCard("Total Income",fm.month_name?money(fm.total_income):"—",financialPeriod),
        metricCard("Kumon Royalty · 42%",fm.month_name?money(fm.royalty_amount):"—",financialPeriod),
        metricCard("Center Revenue · 58%",fm.month_name?money(fm.center_revenue):"—",financialPeriod),
        metricCard("Monthly Expenses",fm.month_name?money(fm.total_expenses):"—",financialPeriod),
        metricCard("Salary",salaryAmount===null?"—":money(salaryAmount),"Included in expense records"),
        metricCard("Net Balance",fm.month_name?money(fm.net_balance):"—",financialPeriod)
      );
      const syncText=sync?("Last sync: "+new Date(sync.finished_at||"").toLocaleString("en-GB")+" · "+sync.status):"No successful workbook sync has been recorded yet.";
      panels.innerHTML="<article class='info-panel'><h3>Excel connection</h3><p>"+escapeText(syncText)+"</p></article><article class='info-panel'><h3>Administrative workspace</h3><p>Manage students, admissions, attendance, employees, fees, finance, leave and team accounts from the workspace menu.</p></article>";
      setNotice(imported?"Workbook import is active. App edits still save to cloud only; Excel writeback is not enabled.":"Google Drive import is not connected yet. App edits currently save to cloud only, not to Excel.","");
    }else{
      await renderInstructorOverview(root,grid,panels);
    }
  }catch(error){setNotice("Could not load the dashboard: "+(error.message||"database error"),"bad");grid.append(metricCard("Data status","Unavailable","Please retry after connection is restored"))}
}
function sectionHeader(title,description,actions=[]){const head=document.createElement("div");head.className="section-head";const left=document.createElement("div"),h=document.createElement("h2"),p=document.createElement("p");h.textContent=title;p.textContent=description;left.append(h,p);head.append(left);if(actions.length){const right=document.createElement("div");right.className="module-actions";for(const a of actions)right.append(a);head.append(right)}return head}
function button(label,variant="primary",handler){const b=document.createElement("button");b.className=variant==="primary"?"primary-button compact-button":"quiet-button";b.type="button";b.textContent=label;b.addEventListener("click",handler);return b}
function createToolbar(searchPlaceholder,onSearch,addHandler){const bar=document.createElement("div");bar.className="module-toolbar";const search=document.createElement("input");search.type="search";search.placeholder=searchPlaceholder||"Search records";search.setAttribute("aria-label","Search records");search.addEventListener("input",()=>onSearch(search.value));bar.append(search);if(addHandler)bar.append(button("+ Add New","primary",addHandler));return bar}
function renderDataTable(rows,columns,config,readOnly,refresh){
  const wrap=document.createElement("div");wrap.className="table-wrap";const table=document.createElement("table"),thead=document.createElement("thead"),tr=document.createElement("tr");
  for(const col of columns){const th=document.createElement("th");th.textContent=col.replaceAll("_"," ");tr.append(th)}
  if(!readOnly){const th=document.createElement("th");th.textContent="Actions";tr.append(th)}thead.append(tr);table.append(thead);
  const tbody=document.createElement("tbody");
  for(const row of rows){const line=document.createElement("tr");for(const col of columns){const td=document.createElement("td");td.textContent=cellText(row[col]);line.append(td)}
    if(!readOnly){const td=document.createElement("td");td.className="row-actions";if(config.table==="students")td.append(button("View","quiet",()=>openStudentProfile(row)));td.append(button("Edit","quiet",()=>openRecordDialog(config,row,refresh)));if(currentProfile.role==="admin")td.append(button("Delete","quiet",async()=>{if(!confirm("Delete this record? This cannot be undone."))return;const {error}=await supabase.from(config.table).delete().eq(config.pk,row[config.pk]);if(error){setNotice(error.message,"bad");return}setNotice("Record deleted.","good");refresh()}));line.append(td)}
    tbody.append(line)
  }
  if(!rows.length){const empty=document.createElement("tr"),td=document.createElement("td");td.colSpan=columns.length+(readOnly?0:1);td.className="empty-cell";td.textContent="No records found.";empty.append(td);tbody.append(empty)}
  table.append(tbody);wrap.append(table);return wrap
}
async function openStudentProfile(student){
  const dialog=document.createElement("dialog");dialog.className="record-dialog student-profile-dialog";
  const shell=document.createElement("div");shell.className="record-form";
  const top=document.createElement("div");top.className="dialog-heading";const title=document.createElement("h2");title.textContent=student.student_name;const close=button("×","quiet",()=>{dialog.close();dialog.remove()});top.append(title,close);shell.append(top);
  const actions=document.createElement("div");actions.className="profile-top-actions";actions.append(button("Edit Profile","primary",()=>{dialog.close();dialog.remove();openRecordDialog(configs.students,student,()=>openModule("students"))}));shell.append(actions);
  const grid=document.createElement("div");grid.className="profile-grid";
  const left=document.createElement("article");left.className="profile-card";const right=document.createElement("article");right.className="profile-card";
  const infoTitle=document.createElement("h3");infoTitle.textContent="Student Profile";left.append(infoTitle);
  const fields=[["Student ID",student.student_id],["Subject",student.subject],["Status",student.student_status],["Admission Date",student.admission_date],["Class Start Date",student.class_start_date],["School Class",student.school_class],["Medium",student.medium],["Class Days",student.current_class_days||student.class_days],["Class Time",student.current_class_time||student.class_time],["Math Level",student.math_current_level],["English Level",student.english_current_level],["Consent",student.consent_from?"Yes":"No"],["ZnZn",student.zunzun?"Yes":"No"]];
  for(const pair of fields){const line=document.createElement("div");line.className="profile-line";const label=document.createElement("span"),value=document.createElement("strong");label.textContent=pair[0];value.textContent=cellText(pair[1]);line.append(label,value);left.append(line)}
  const historyTitle=document.createElement("h3");historyTitle.textContent="Recent Student History";right.append(historyTitle);
  const {data:history,error}=await supabase.from("student_history").select("*").eq("student_id",student.student_id).order("event_date",{ascending:false}).limit(15);
  if(error){const p=document.createElement("p");p.textContent=error.message;right.append(p)}else if(!history?.length){const p=document.createElement("p");p.className="empty-cell";p.textContent="No history records found.";right.append(p)}else{
    for(const item of history){const entry=document.createElement("div");entry.className="history-entry";const meta=document.createElement("small"),event=document.createElement("strong"),detail=document.createElement("p");meta.textContent=item.event_date||"—";event.textContent=item.event_type||"Update";detail.textContent=[item.subject,item.previous_level&&("From "+item.previous_level),item.new_level&&("To "+item.new_level),item.new_class_days,item.new_class_time,item.new_status,item.remarks].filter(Boolean).join(" · ");entry.append(meta,event,detail);right.append(entry)}
  }
  grid.append(left,right);shell.append(grid);dialog.append(shell);document.body.append(dialog);dialog.showModal()
}
async function getFieldOptions(field){
  if(field[2]==="student"){const {data,error}=await supabase.from("students").select("student_id,student_name").order("student_name").limit(500);if(error)throw error;return (data||[]).map(x=>[x.student_id,x.student_id+" — "+x.student_name])}
  if(field[2]==="employee"){const {data,error}=await supabase.from("employees").select("employee_id,employee_name,employee_status").order("employee_name").limit(300);if(error)throw error;return (data||[]).filter(x=>x.employee_status==="Active").map(x=>[x.employee_id,x.employee_id+" — "+x.employee_name])}
  if(field[2]==="instructor"){const {data,error}=await supabase.from("profiles").select("id,display_name").eq("role","instructor").eq("active",true).order("display_name").limit(200);if(error)throw error;return (data||[]).map(x=>[x.id,x.display_name||x.id])}
  return (field[4]||[]).map(x=>[x,x])
}
async function openRecordDialog(config,row,refresh){
  const dialog=document.createElement("dialog");dialog.className="record-dialog";const form=document.createElement("form");form.className="record-form";form.addEventListener("submit",async e=>{
    e.preventDefault();const payload={};
    for(const field of config.fields){const key=field[0],type=field[2],input=form.elements.namedItem(key);if(!input)continue;let value=type==="checkbox"?input.checked:input.value;if(type==="number")value=value===""?null:Number(value);else if(type==="select"&&key==="day_fraction")value=Number(value);else if(value==="")value=null;payload[key]=value}
    if(config.table==="learning_progress")payload.instructor_uid=currentProfile.uid;
    if(config.table==="student_attendance")payload.updated_by=currentProfile.uid;
    if(config.table==="employee_attendance"&&payload.in_time)payload.attendance_status="Present";
    if(config.table==="employee_attendance"&&!payload.in_time&&payload.attendance_status!=="Present")payload.attendance_status="Absent";
    let result;
    if(row){delete payload[config.pk];result=await supabase.from(config.table).update(payload).eq(config.pk,row[config.pk])}
    else result=await supabase.from(config.table).insert(payload);
    if(result.error){setNotice(result.error.message,"bad");return}
    dialog.close();dialog.remove();setNotice("Record saved.","good");refresh();
  });
  const top=document.createElement("div");top.className="dialog-heading";const title=document.createElement("h2");title.textContent=(row?"Edit ":"Add ")+config.title;const close=button("×","quiet",()=>{dialog.close();dialog.remove()});top.append(title,close);form.append(top);
  const fields=document.createElement("div");fields.className="form-grid";
  for(const field of config.fields){
    const key=field[0],label=field[1],type=field[2],required=field[3]===true;const group=document.createElement("label");group.className=type==="textarea"?"form-field full":"form-field";const caption=document.createElement("span");caption.textContent=label;group.append(caption);
    let input;
    if(type==="select"||type==="student"||type==="employee"){input=document.createElement("select");const blank=document.createElement("option");blank.value="";blank.textContent="Select…";input.append(blank);for(const [v,t] of await getFieldOptions(field)){const opt=document.createElement("option");opt.value=v;opt.textContent=t;input.append(opt)}}
    else if(type==="textarea"){input=document.createElement("textarea");input.rows=3}
    else if(type==="checkbox"){input=document.createElement("input");input.type="checkbox"}
    else{input=document.createElement("input");input.type=type==="number"?"number":type==="date"?"date":type==="time"?"time":"text";if(type==="number")input.step="0.01"}
    input.name=key;input.required=required;if(row&&row[key]!==null&&row[key]!==undefined){if(type==="checkbox")input.checked=Boolean(row[key]);else input.value=String(row[key])}
    group.append(input);fields.append(group)
  }
  form.append(fields);const actions=document.createElement("div");actions.className="dialog-actions";const cancel=button("Cancel","quiet",()=>{dialog.close();dialog.remove()}),save=document.createElement("button");save.className="primary-button compact-button";save.type="submit";save.textContent="Save Record";actions.append(cancel,save);form.append(actions);dialog.append(form);document.body.append(dialog);dialog.showModal()
}
async function renderCrud(config){
  setHeading(config.title);const root=$("module-content");root.replaceChildren();root.hidden=false;$("overview-content").hidden=true;
  root.append(sectionHeader(config.title,config.description));
  let currentRows=[];
  const readOnly=(currentProfile.role==="instructor"&&config.readOnlyForInstructor)||!config.fields;
  const refresh=async()=>{
    const {data,error}=await supabase.from(config.table).select("*").order(config.orderBy||config.pk,{ascending:config.orderBy?false:true}).limit(250);
    if(error){setNotice(error.message,"bad");return}
    currentRows=data||[];drawTable("");
  };
  const tableHolder=document.createElement("div");
  const toolbar=createToolbar("Search "+config.title.toLowerCase(),value=>drawTable(value),readOnly?null:()=>openRecordDialog(config,null,refresh));
  function drawTable(search){const q=String(search||"").toLowerCase();const filtered=currentRows.filter(row=>config.columns.some(c=>String(row[c]??"").toLowerCase().includes(q)));tableHolder.replaceChildren(renderDataTable(filtered,config.columns,config,readOnly,refresh))}
  root.append(toolbar,tableHolder);await refresh()
}
async function renderTabbedCrud(title,description,tabs){
  const root=$("module-content");root.replaceChildren();root.hidden=false;$("overview-content").hidden=true;setHeading(title);
  root.append(sectionHeader(title,description));const tabbar=document.createElement("div");tabbar.className="tabbar";const holder=document.createElement("div");let selected=activeSubtab||tabs[0].key;
  async function draw(){const tab=tabs.find(x=>x.key===selected)||tabs[0];activeSubtab=tab.key;for(const b of tabbar.children)b.classList.toggle("active",b.dataset.key===selected);const config={...tab,title:tab.label,description:description,orderBy:tab.columns[0]};await renderCrudInHolder(holder,config)}
  for(const tab of tabs){const b=document.createElement("button");b.type="button";b.dataset.key=tab.key;b.textContent=tab.label;b.className="tab-button";b.addEventListener("click",()=>{selected=tab.key;draw()});tabbar.append(b)}
  root.append(tabbar,holder);await draw()
}
async function renderCrudInHolder(holder,config){
  holder.replaceChildren();let currentRows=[];const readOnly=currentProfile.role==="instructor"&&config.readOnlyForInstructor;
  const tableHolder=document.createElement("div");const refresh=async()=>{const {data,error}=await supabase.from(config.table).select("*").order(config.orderBy||config.pk,{ascending:false}).limit(250);if(error){setNotice(error.message,"bad");return}currentRows=data||[];draw("")};
  const toolbar=createToolbar("Search "+config.title.toLowerCase(),draw,readOnly?null:()=>openRecordDialog(config,null,refresh));
  function draw(search){const q=String(search||"").toLowerCase();const filtered=currentRows.filter(row=>config.columns.some(c=>String(row[c]??"").toLowerCase().includes(q)));tableHolder.replaceChildren(renderDataTable(filtered,config.columns,config,readOnly,refresh))}
  holder.append(toolbar,tableHolder);await refresh()
}
function parseClassDays(raw){
  const names=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
  const value=String(raw||"").toLowerCase().replace(/[.]/g,"").trim();
  if(!value)return new Set();
  const indexOfDay=token=>names.findIndex(name=>name.startsWith(String(token||"").slice(0,3)));
  const range=value.match(/([a-z]{3,9})\\s*-\\s*([a-z]{3,9})/);
  if(range){
    const start=indexOfDay(range[1]),end=indexOfDay(range[2]);
    if(start>=0&&end>=0){const days=new Set();let d=start;for(let i=0;i<7;i++){days.add(d);if(d===end)break;d=(d+1)%7}return days}
  }
  const days=new Set(),tokens=value.match(/sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?/g)||[];
  for(const token of tokens){const index=indexOfDay(token);if(index>=0)days.add(index)}
  return days
}
async function renderStudentAttendance(){
  const root=$("module-content");root.replaceChildren();root.hidden=false;$("overview-content").hidden=true;setHeading("Student Attendance");
  root.append(sectionHeader("Student Attendance","Monthly calendar shows only scheduled class dates."));
  const controls=document.createElement("div");controls.className="attendance-controls";
  const studentSelect=document.createElement("select");studentSelect.setAttribute("aria-label","Select student");
  const monthInput=document.createElement("input");monthInput.type="month";monthInput.value=todayDhaka().slice(0,7);monthInput.setAttribute("aria-label","Select month");
  controls.append(studentSelect,monthInput);root.append(controls);
  const calendarHolder=document.createElement("div");root.append(calendarHolder);
  const {data:students,error}=await supabase.from("students").select("student_id,student_name,subject,student_status,current_class_days,class_days,current_class_time").order("student_name").limit(500);
  if(error){setNotice(error.message,"bad");return}
  for(const student of students||[]){const option=document.createElement("option");option.value=student.student_id;option.textContent=student.student_id+" — "+student.student_name;studentSelect.append(option)}
  if(!students?.length){calendarHolder.textContent="No students are assigned or available for this account.";return}
  async function draw(){
    const student=students.find(x=>x.student_id===studentSelect.value);if(!student)return;
    const [year,month]=monthInput.value.split("-").map(Number);if(!year||!month)return;
    const start=year+"-"+String(month).padStart(2,"0")+"-01",endDate=new Date(year,month,0),end=year+"-"+String(month).padStart(2,"0")+"-"+String(endDate.getDate()).padStart(2,"0");
    const [attendanceResult,holidayResult]=await Promise.all([
      supabase.from("student_attendance").select("class_date,attendance,remarks").eq("student_id",student.student_id).gte("class_date",start).lte("class_date",end),
      supabase.from("class_holidays").select("holiday_date,holiday_name").gte("holiday_date",start).lte("holiday_date",end)
    ]);
    if(attendanceResult.error||holidayResult.error){setNotice(attendanceResult.error?.message||holidayResult.error?.message||"Calendar could not load.","bad");return}
    const attendance=new Map((attendanceResult.data||[]).map(x=>[x.class_date,x]));
    const holidays=new Map((holidayResult.data||[]).map(x=>[x.holiday_date,x.holiday_name]));
    const classDays=parseClassDays(student.current_class_days||student.class_days);
    calendarHolder.replaceChildren();
    const title=document.createElement("div");title.className="section-head";const left=document.createElement("div"),h=document.createElement("h2"),p=document.createElement("p");h.textContent=student.student_name;p.textContent=(student.subject||"")+" · "+(student.current_class_days||student.class_days||"Class days not set")+" · "+(student.current_class_time||student.class_time||"Time not set");left.append(h,p);title.append(left);calendarHolder.append(title);
    const grid=document.createElement("div");grid.className="attendance-calendar";
    for(const day of ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]){const head=document.createElement("div");head.className="calendar-day-head";head.textContent=day;grid.append(head)}
    const firstDay=new Date(year,month-1,1).getDay();for(let i=0;i<firstDay;i++){const blank=document.createElement("div");blank.className="calendar-blank";grid.append(blank)}
    const totalDays=endDate.getDate();
    for(let day=1;day<=totalDays;day++){
      const dateObj=new Date(year,month-1,day),iso=year+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0"),isClass=classDays.has(dateObj.getDay()),holiday=holidays.has(iso);
      const cell=document.createElement("div");cell.className="calendar-cell"+(isClass&&!holiday?" class-day":"")+(holiday?" holiday-day":"");
      const dayNumber=document.createElement("strong");dayNumber.textContent=String(day);cell.append(dayNumber);
      if(holiday){const tag=document.createElement("small");tag.textContent=holidays.get(iso);cell.append(tag)}
      else if(isClass){
        const record=attendance.get(iso),status=document.createElement("small");status.className="attendance-status "+(record?record.attendance.toLowerCase():"unmarked");status.textContent=record?record.attendance:"Not marked";cell.append(status);
        const select=document.createElement("select");select.setAttribute("aria-label","Attendance for "+iso);for(const val of ["","Present","Absent","Leave"]){const op=document.createElement("option");op.value=val;op.textContent=val||"Mark status";select.append(op)}select.value=record?.attendance||"";
        const save=button("Save","quiet",async()=>{if(!select.value){setNotice("Select an attendance status first.","bad");return}const {error}=await supabase.from("student_attendance").upsert({class_date:iso,student_id:student.student_id,attendance:select.value,updated_by:currentProfile.uid},{onConflict:"class_date,student_id"});if(error){setNotice(error.message,"bad");return}setNotice("Attendance saved for "+iso+".","good");draw()});cell.append(select,save)
      }else{const empty=document.createElement("small");empty.textContent="—";cell.append(empty)}
      grid.append(cell)
    }
    calendarHolder.append(grid)
  }
  studentSelect.addEventListener("change",draw);monthInput.addEventListener("change",draw);await draw()
}
async function renderMyStudents(){
  const root=$("module-content");root.replaceChildren();root.hidden=false;$("overview-content").hidden=true;setHeading("My Students");root.append(sectionHeader("My Students","Only students assigned to your instructor account are listed."));
  const holder=document.createElement("div");holder.className="table-wrap";root.append(holder);
  const {data,error}=await supabase.from("student_assignments").select("student_id,students(student_name,subject,student_status,math_current_level,english_current_level)").order("student_id").limit(500);
  if(error){setNotice(error.message,"bad");return}
  const rows=(data||[]).map(x=>({student_id:x.student_id,...(x.students||{})}));
  const columns=["student_id","student_name","subject","student_status","math_current_level","english_current_level"];
  holder.append(renderDataTable(rows,columns,{table:"student_assignments",pk:"student_id"},true,()=>{}))
}
function downloadCsv(filename,rows){
  if(!rows?.length){setNotice("No records available to export.","bad");return}
  const columns=Object.keys(rows[0]);const quote=value=>'"'+String(value??"").replace(/"/g,'""')+'"';
  const csv=[columns.map(quote).join(","),...rows.map(row=>columns.map(col=>quote(row[col])).join(","))].join("\r\n");
  const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url)
}
async function renderReports(){
  const root=$("module-content");root.replaceChildren();root.hidden=false;$("overview-content").hidden=true;setHeading("Reports");
  root.append(sectionHeader("Reports","Export verified records as CSV. Row-level permissions remain active for every report."));
  const reports=currentProfile.role==="admin"?[
    ["Student Register","students","student-register.csv"],
    ["Student History","student_history","student-history.csv"],
    ["Student Attendance","student_attendance","student-attendance.csv"],
    ["Employee Attendance","employee_attendance","employee-attendance.csv"],
    ["Employee Leave","employee_leave","employee-leave.csv"],
    ["Fee Payments","fee_payments","fee-payments.csv"],
    ["Monthly Fee Summary","fee_monthly","monthly-fee-summary.csv"],
    ["Financial Income","financial_income","financial-income.csv"],
    ["Financial Expenses & Salary","financial_expenses","financial-expenses.csv"],
    ["Monthly Financial Summary","financial_monthly","monthly-financial-summary.csv"],
    ["Office Cash","office_cash_transactions","office-cash.csv"]
  ]:[
    ["My Assigned Students","students","my-assigned-students.csv"],
    ["My Student Attendance","student_attendance","my-student-attendance.csv"],
    ["My Learning Progress","learning_progress","my-learning-progress.csv"]
  ];
  const grid=document.createElement("div");grid.className="report-grid";root.append(grid);
  for(const report of reports){
    const card=document.createElement("article");card.className="report-card";const h=document.createElement("h3"),p=document.createElement("p"),actions=document.createElement("div");h.textContent=report[0];p.textContent="Loading record count…";actions.className="report-actions";const b=button("Download CSV","primary",async()=>{b.disabled=true;b.textContent="Preparing…";const {data,error}=await supabase.from(report[1]).select("*").limit(5000);b.disabled=false;b.textContent="Download CSV";if(error){setNotice(error.message,"bad");return}downloadCsv(report[2],data||[])});actions.append(b);card.append(h,p,actions);grid.append(card);
    countRows(report[1]).then(count=>{p.textContent=count+" records available"}).catch(()=>{p.textContent="Record count unavailable"})
  }
}

async function openUserDialog(user,refresh){
  const isEdit=Boolean(user),dialog=document.createElement("dialog");dialog.className="record-dialog";
  const form=document.createElement("form");form.className="record-form";
  const top=document.createElement("div");top.className="dialog-heading";const title=document.createElement("h2");title.textContent=isEdit?"Edit Team Account":"Add Team Account";const close=button("×","quiet",()=>{dialog.close();dialog.remove()});top.append(title,close);form.append(top);
  const grid=document.createElement("div");grid.className="form-grid";
  function addField(label,name,type,value,required=false){const wrap=document.createElement("label");wrap.className="form-field";const cap=document.createElement("span");cap.textContent=label;const input=document.createElement("input");input.name=name;input.type=type;input.value=value||"";input.required=required;wrap.append(cap,input);grid.append(wrap)}
  addField("Display Name","display_name","text",user?.display_name||"",true);
  if(!isEdit){addField("Email Address","email","email","",true);addField("Initial Password (12+ characters)","password","password","",true)}
  const roleWrap=document.createElement("label");roleWrap.className="form-field";const roleCap=document.createElement("span");roleCap.textContent="Account Role";const role=document.createElement("select");role.name="role";for(const value of ["admin","instructor"]){const option=document.createElement("option");option.value=value;option.textContent=value==="admin"?"Admin":"Instructor";role.append(option)}role.value=user?.role==="admin"?"admin":"instructor";roleWrap.append(roleCap,role);grid.append(roleWrap);
  if(isEdit){const activeWrap=document.createElement("label");activeWrap.className="form-field";const activeCap=document.createElement("span");activeCap.textContent="Account Active";const active=document.createElement("input");active.type="checkbox";active.name="active";active.checked=user.active===true;activeWrap.append(activeCap,active);grid.append(activeWrap)}
  form.append(grid);const actions=document.createElement("div");actions.className="dialog-actions";const cancel=button("Cancel","quiet",()=>{dialog.close();dialog.remove()});const save=document.createElement("button");save.type="submit";save.className="primary-button compact-button";save.textContent=isEdit?"Save Changes":"Create Account";actions.append(cancel,save);form.append(actions);
  form.addEventListener("submit",async e=>{e.preventDefault();save.disabled=true;save.textContent="Saving…";const body={action:isEdit?"update":"create",display_name:form.elements.display_name.value.trim(),role:role.value};if(isEdit){body.id=user.id;body.active=form.elements.active.checked}else{body.email=form.elements.email.value.trim();body.password=form.elements.password.value}
    const {data,error}=await supabase.functions.invoke("center-admin-users",{body});save.disabled=false;save.textContent=isEdit?"Save Changes":"Create Account";
    if(error||data?.ok===false){setNotice(data?.error||error?.message||"Account could not be saved.","bad");return}
    dialog.close();dialog.remove();setNotice(isEdit?"Account updated.":"Account created.","good");await refresh()
  });
  dialog.append(form);document.body.append(dialog);dialog.showModal()
}
async function renderSettings(){
  const root=$("module-content");root.replaceChildren();root.hidden=false;$("overview-content").hidden=true;setHeading("Settings");
  const refresh=async()=>{
    root.replaceChildren();
    const add=button("+ Add Account","primary",()=>openUserDialog(null,refresh));
    root.append(sectionHeader("Team Accounts","Create Admin and Instructor logins. Instructor accounts receive only assigned student and class access.",[add]));
    const {data,error}=await supabase.functions.invoke("center-admin-users",{body:{action:"list"}});
    if(error||data?.ok===false){const note=document.createElement("p");note.className="error";note.textContent=data?.error||error?.message||"Could not load team accounts.";root.append(note);return}
    const rows=data.users||[],wrap=document.createElement("div");wrap.className="table-wrap";const table=document.createElement("table"),head=document.createElement("thead"),hr=document.createElement("tr");
    for(const label of ["Display Name","Email","Role","Status","Created","Actions"]){const th=document.createElement("th");th.textContent=label;hr.append(th)}head.append(hr);table.append(head);const body=document.createElement("tbody");
    for(const user of rows){const tr=document.createElement("tr");for(const value of [user.display_name,user.email,user.role,user.active?"Active":"Inactive",user.created_at?new Date(user.created_at).toLocaleDateString("en-GB"):"—"]){const td=document.createElement("td");td.textContent=value||"—";tr.append(td)}const actions=document.createElement("td");actions.className="row-actions";actions.append(button("Edit","quiet",()=>openUserDialog(user,refresh)));if(user.id!==currentProfile.uid)actions.append(button("Delete","quiet",async()=>{if(!confirm("Permanently delete this account?"))return;const {data:result,error:deleteError}=await supabase.functions.invoke("center-admin-users",{body:{action:"delete",id:user.id}});if(deleteError||result?.ok===false){setNotice(result?.error||deleteError?.message||"Could not delete account.","bad");return}setNotice("Account deleted.","good");await refresh()}));tr.append(actions);body.append(tr)}
    if(!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=6;td.className="empty-cell";td.textContent="No team accounts found.";tr.append(td);body.append(tr)}
    table.append(body);wrap.append(table);root.append(wrap);
    const note=document.createElement("p");note.className="fine-print";note.textContent="Share initial passwords privately. Never use an Instructor account for administrative work.";root.append(note)
  };
  await refresh()
}
async function openModule(id){
  activeModule=id;createNav();if(id==="overview"){await renderOverview();return}
  if(id==="my-students"){await renderMyStudents();return}
  if(id==="student-attendance"){await renderStudentAttendance();return}
  if(id==="reports"){await renderReports();return}
  if(id==="settings"){await renderSettings();return}
  if(id==="fees"){await renderTabbedCrud("Fee Tracker","Manage fee students, fee payments, fee rates and subject changes.",feeTabs);return}
  if(id==="leave"){await renderTabbedCrud("Leave Management","Manage employee leave records and center holidays.",leaveTabs);return}
  if(id==="finance"){await renderTabbedCrud("Financial Management","Manage center income and expenses. Salary expenses are not re-imported from employee attendance.",financeTabs);return}
  const config=configs[id];if(!config){setHeading("Workspace");$("overview-content").hidden=true;$("module-content").hidden=false;$("module-content").textContent="This section is not available for this account.";return}
  await renderCrud(config)
}
async function enterApp(user){
  try{
    const role=user.app_metadata?.role,active=user.app_metadata?.active===true||user.app_metadata?.active==="true";
    if(!active||!["admin","instructor"].includes(role))throw new Error("This account has no active center role. Contact the center administrator.");
    const {data:profile,error}=await supabase.from("profiles").select("display_name,active").eq("id",user.id).single();
    if(error)throw error;if(profile.active!==true)throw new Error("This center account is inactive. Contact the administrator.");
    currentProfile={...profile,uid:user.id,role};loginView.hidden=true;appView.hidden=false;$("role-chip").textContent=role==="admin"?"ADMIN":"INSTRUCTOR";$("role-chip").hidden=false;$("signout").hidden=false;
    $("welcome-line").textContent=profile.display_name?"Welcome, "+profile.display_name:"Welcome to your center workspace";$("today-label").textContent=role==="admin"?"ADMIN WORKSPACE":"INSTRUCTOR WORKSPACE";
    $("today-date").textContent=new Intl.DateTimeFormat("en-GB",{dateStyle:"full",timeZone:"Asia/Dhaka"}).format(new Date());activeModule="overview";createNav();await renderOverview()
  }catch(error){await supabase.auth.signOut();showLogin();$("login-error").textContent=error.message||"Could not verify account permissions."}
}

if(configured){
  supabase=createClient(supabaseConfig.url,supabaseConfig.publishableKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  supabase.auth.onAuthStateChange((_event,session)=>{Promise.resolve().then(()=>session?enterApp(session.user):showLogin())});
}else{$("login-button").disabled=true;$("login-error").textContent="Secure database connection is not configured yet."}

loginForm.addEventListener("submit",async event=>{
  event.preventDefault();if(!supabase)return;$("login-error").textContent="";loginButton.disabled=true;loginButton.textContent="Signing in…";
  try{const {error}=await supabase.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});if(error)throw error}
  catch(error){$("login-error").textContent=error.message||"Sign-in failed. Check your approved account and password."}
  finally{loginButton.disabled=false;loginButton.textContent="Continue →"}
});
$("signout").addEventListener("click",async()=>{if(supabase)await supabase.auth.signOut()});
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
