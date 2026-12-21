import { getRole, readSheet, send } from "../lib/server.js";

const norm = (v) => String(v ?? "").toLowerCase().normalize("NFKC").replace(/[^a-z0-9\u0980-\u09ff]/g, "");
const clean = (v) => String(v ?? "").trim();
const containsAny = (s, words) => words.some((w) => s.includes(w));
function table(rows, required) {
  const list = Array.isArray(rows) ? rows : [];
  const at = list.findIndex((row) => {
    const h = (row || []).map(norm);
    return required.every((k) => h.includes(k));
  });
  if (at < 0) return { headers: [], records: [] };
  const headers = (list[at] || []).map(norm);
  const records = list.slice(at + 1).filter((r) => (r || []).some((v) => clean(v))).map((r) => {
    const out = {};
    headers.forEach((h, i) => { if (h) out[h] = clean(r?.[i]); });
    return out;
  });
  return { headers, records };
}
function pick(record, ...keys) {
  for (const key of keys) if (record[key] !== undefined && record[key] !== "") return record[key];
  return "";
}
function dayInDhaka(offset = 0) {
  const now = new Date(Date.now() + offset * 86400000);
  return new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Dhaka", weekday: "long" }).format(now);
}
function requestedDay(message) {
  const m = norm(message);
  const days = {
    saturday: "Saturday", shonibar: "Saturday", শনিবার: "Saturday",
    sunday: "Sunday", robibar: "Sunday", রবিবার: "Sunday",
    monday: "Monday", shombar: "Monday", সোমবার: "Monday",
    tuesday: "Tuesday", mongolbar: "Tuesday", মঙ্গলবার: "Tuesday",
    wednesday: "Wednesday", budhbar: "Wednesday", বুধবার: "Wednesday",
    thursday: "Thursday", brihoshpotibar: "Thursday", বৃহস্পতিবার: "Thursday",
    friday: "Friday", shukrobar: "Friday", শুক্রবার: "Friday"
  };
  for (const [word, day] of Object.entries(days)) if (m.includes(norm(word))) return day;
  if (m.includes("আগামীকাল") || m.includes("kal")) return dayInDhaka(1);
  return dayInDhaka(0);
}
function formatStudent(r) {
  const name = pick(r, "studentname", "name", "নাম");
  const id = pick(r, "studentid", "id", "আইডি");
  const subject = pick(r, "subject");
  const math = pick(r, "mathcurrentlevel", "mathlevel");
  const english = pick(r, "englishcurrentlevel", "englishlevel");
  const days = pick(r, "classdays", "currentclassdays");
  const time = pick(r, "classtime", "currentclasstime");
  const status = pick(r, "status", "studentstatus");
  const lines = [name + (id ? " (" + id + ")" : "")];
  if (subject) lines.push("বিষয়: " + subject);
  if (math || english) lines.push("বর্তমান Level — Math: " + (math || "—") + " | English: " + (english || "—"));
  if (days || time) lines.push("ক্লাস: " + [days, time].filter(Boolean).join(" · "));
  if (status) lines.push("Status: " + status);
  return lines.join("\n");
}
async function readStudentProfile(req) {
  const data = await readSheet(req, "students", "Student Profile");
  return table(data.rows, ["studentid", "studentname"]);
}
async function answerSchedule(req, message) {
  const [scheduleData, profile] = await Promise.all([
    readSheet(req, "students", "Class Schedule"),
    readStudentProfile(req)
  ]);
  const schedule = table(scheduleData.rows, ["studentname", "studentid", "classdays", "classtime"]);
  if (!schedule.records.length) return "Class Schedule sheet থেকে তথ্য পড়া যায়নি।";
  const active = new Set(profile.records.filter((r) => !pick(r, "status", "studentstatus") || /active/i.test(pick(r, "status", "studentstatus"))).map((r) => pick(r, "studentid", "id")));
  const day = requestedDay(message);
  const rows = schedule.records.filter((r) => {
    const id = pick(r, "studentid", "id");
    const days = pick(r, "classdays").split(/[-,/&]/).map((x) => x.trim().toLowerCase());
    return days.includes(day.toLowerCase()) && (!active.size || active.has(id));
  }).sort((a, b) => pick(a, "classtime").localeCompare(pick(b, "classtime"), "en"));
  if (!rows.length) return day + " তারিখে Class Schedule-এ কোনো Active student পাওয়া যায়নি।";
  return day + " ক্লাসের তালিকা (" + rows.length + " জন)\n\n" + rows.map((r, i) =>
    (i + 1) + ". " + pick(r, "studentname") + " · " + pick(r, "studentid") + "\n   " +
    pick(r, "subject") + " · " + pick(r, "classtime")
  ).join("\n");
}
async function answerStudent(req, message) {
  const { records } = await readStudentProfile(req);
  const q = norm(message);
  const idMatch = message.match(/\b\d{10}\b/);
  const candidates = records.filter((r) => {
    const name = norm(pick(r, "studentname"));
    const id = pick(r, "studentid");
    return (idMatch && id === idMatch[0]) || (name && q.includes(name)) ||
      (name && name.split(/\s+/).filter((w) => w.length > 2).filter((w) => q.includes(norm(w))).length >= 2);
  });
  if (!candidates.length) return "এই নামে/Student ID-তে কোনো শিক্ষার্থী খুঁজে পাইনি। নামের পুরোটা বা Student ID দিয়ে আবার বলুন।";
  if (candidates.length > 1) return "একাধিক শিক্ষার্থী পাওয়া গেছে:\n" + candidates.slice(0, 8).map((r) => "• " + pick(r, "studentname") + " · " + pick(r, "studentid")).join("\n");
  return formatStudent(candidates[0]);
}
async function answerEmployees(req) {
  const data = await readSheet(req, "employees", "Employee Master");
  const { records } = table(data.rows, ["employeeid", "employeename"]);
  const active = records.filter((r) => /active/i.test(pick(r, "employeestatus", "status")) && pick(r, "employeename"));
  if (!active.length) return "Employee Master থেকে Active employee পাওয়া যায়নি।";
  return "Active Employee (" + active.length + " জন)\n\n" + active.map((r) =>
    "• " + pick(r, "employeename") + " · " + pick(r, "employeeid") + " · " +
    pick(r, "designation") + " · " + pick(r, "officeintime") + "–" + pick(r, "officeouttime")
  ).join("\n");
}
async function answerFinance(req, message) {
  const role = getRole(req);
  if (role !== "admin") return "আর্থিক তথ্য দেখতে Admin access প্রয়োজন।";
  const data = await readSheet(req, "finance", "Report");
  const rows = data.rows || [];
  const asksExpense = containsAny(norm(message), ["expense", "খরচ"]);
  const asksIncome = containsAny(norm(message), ["income", "আয়", "collection", "জমা"]);
  const wanted = asksExpense && asksIncome ? ["totalincome", "totalexpenses", "royalty", "netprofit"] :
    asksExpense ? ["expense", "totalexpenses"] :
    asksIncome ? ["income", "totalincome"] :
    ["totalincome", "royalty", "netprofit", "totalexpenses"];
  const found = [];
  for (const row of rows) {
    const cells = (row || []).map(clean);
    const label = cells.join(" ").toLowerCase();
    if (wanted.some((k) => norm(label).includes(norm(k)))) found.push(cells.filter(Boolean).join(" — "));
  }
  if (!found.length) return "Financial Report-এ চাওয়া তথ্য খুঁজে পাইনি।";
  return "Financial Report থেকে পাওয়া তথ্য:\n\n" + found.slice(0, 12).join("\n");
}
function isChangeRequest(m) {
  const s = norm(m);
  const hasStatus = containsAny(s, ["present", "absent", "leave", "উপস্থিত", "অনুপস্থিত", "ছুটি"]);
  const asksStatusList = containsAny(s, ["কারা", "কে কে", "কতজন", "দেখাও", "list", "show", "কাদের"]) || /[?？]/.test(m);
  const attendance = hasStatus && !asksStatusList && (containsAny(s, ["কর", "দাও", "mark", "set", "লিখে", "update", "চিহ্নিত"]) || containsAny(s, ["আজ", "today", "তারিখ"]));
  const level = containsAny(s, ["level", "লেভেল"]) && containsAny(s, ["কর", "দাও", "change", "set", "করে"]);
  const money = containsAny(s, ["income", "expense", "আয়", "খরচ"]) && containsAny(s, ["add", "যোগ", "দাও", "কর"]);
  return attendance || level || money;
}
export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed." });
  const role = getRole(req);
  if (!role) return send(res, 401, { error: "Session expired. আবার Sign in করুন।" });
  const message = String(req.body?.message ?? "").trim();
  if (!message || message.length > 1000) return send(res, 400, { error: "১–১০০০ অক্ষরের মধ্যে প্রশ্ন লিখুন।" });
  try {
    if (isChangeRequest(message)) return send(res, 200, {
      answer: "আপনার নির্দেশটি পরিবর্তনের অনুরোধ বলে বুঝেছি। এই Chat-এর নিরাপদ Preview/Approval queue এখনো সংযুক্ত করা হয়নি, তাই কোনো Excel পরিবর্তন করা হয়নি। আপাতত তথ্য জানতে প্রশ্ন করুন।",
      mode: "read_only"
    });
    const m = norm(message);
    const hasWeekday = ["saturday","sunday","monday","tuesday","wednesday","thursday","friday","শনিবার","রবিবার","সোমবার","মঙ্গলবার","বুধবার","বৃহস্পতিবার","শুক্রবার"].some((d) => m.includes(norm(d)));
    const asksSchedule = containsAny(m, ["schedule", "routine", "কারকার", "তালিকা"]) ||
      (containsAny(m, ["class", "ক্লাস"]) && (containsAny(m, ["আজ", "today", "tomorrow", "আগামীকাল"]) || hasWeekday));
    if (asksSchedule) {
      const answer = await answerSchedule(req, message);
      return send(res, 200, { answer, mode: "read_only", source: "Dropbox Excel · Class Schedule" });
    }
    if (containsAny(m, ["employee", "কর্মচারী", "কর্মী", "staff", "teacher"])) {
      const answer = await answerEmployees(req);
      return send(res, 200, { answer, mode: "read_only", source: "Dropbox Excel · Employee Master" });
    }
    if (containsAny(m, ["income", "expense", "finance", "financial", "আয়", "খরচ", "লাভ", "লোকসান", "royalty"])) {
      const answer = await answerFinance(req, message);
      return send(res, 200, { answer, mode: "read_only", source: "Dropbox Excel · Financial Report" });
    }
    const answer = await answerStudent(req, message);
    return send(res, 200, { answer, mode: "read_only", source: "Dropbox Excel · Student Profile" });
  } catch (error) {
    return send(res, 502, { error: error?.message || "Excel data could not be read from Dropbox." });
  }
}
