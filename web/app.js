import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut,
  setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  getFirestore, doc, onSnapshot, getDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);
const loginPanel = $("login-panel");
const dashboardPanel = $("dashboard-panel");
const loginForm = $("login-form");
const loginButton = $("login-button");
const loginError = $("login-error");
const statusMessage = $("status-message");
let stopListening = null;
let activeUser = null;

const configReady = firebaseConfig
  && firebaseConfig.apiKey
  && firebaseConfig.projectId
  && firebaseConfig.appId
  && !String(firebaseConfig.apiKey).startsWith("REPLACE_");

function showMoney(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  return new Intl.NumberFormat("en-BD", {
    style: "currency", currency: "BDT", maximumFractionDigits: 0
  }).format(number);
}

function showPeriod(period) {
  if (!period || !period.month || !period.year) return "—";
  return `${period.month} ${period.year}`;
}

function showUpdatedAt(data) {
  const raw = data.updatedAt?.toDate ? data.updatedAt.toDate() : data.syncedAt ? new Date(data.syncedAt) : null;
  if (!raw || Number.isNaN(raw.getTime())) {
    $("updated-at").textContent = "Last update time unavailable";
    return;
  }
  $("updated-at").textContent = `Updated ${new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka"
  }).format(raw)} (Dhaka time)`;
}

function renderDashboard(data) {
  $("total-students").textContent = Number.isFinite(Number(data.totalStudents))
    ? new Intl.NumberFormat("en-BD").format(Number(data.totalStudents)) : "—";
  $("monthly-collection").textContent = showMoney(data.monthlyCollection);
  $("due-amount").textContent = showMoney(data.dueAmount);
  $("monthly-expenses").textContent = showMoney(data.monthlyExpenses);
  $("royalty").textContent = showMoney(data.royalty42);
  $("center-share").textContent = showMoney(data.centerShare58);
  $("net-balance").textContent = showMoney(data.netBalance);
  $("fee-period").textContent = showPeriod(data.feePeriod);
  $("financial-period").textContent = showPeriod(data.financialPeriod);
  $("net-balance").parentElement.classList.toggle("negative", Number(data.netBalance) < 0);
  showUpdatedAt(data);
  statusMessage.textContent = "Live connection active";
  statusMessage.classList.add("connected");
  statusMessage.classList.remove("error");
}

function stopDashboardListener() {
  if (stopListening) stopListening();
  stopListening = null;
}

async function startDashboard(user) {
  stopDashboardListener();
  activeUser = user;
  loginPanel.hidden = true;
  dashboardPanel.hidden = false;
  statusMessage.textContent = "Loading private dashboard…";
  statusMessage.classList.remove("connected", "error");
  const dashboardRef = doc(getFirestore(app), "dashboard", "current");
  stopListening = onSnapshot(dashboardRef, (snapshot) => {
    if (!snapshot.exists()) {
      statusMessage.textContent = "Dashboard data has not been synced yet.";
      statusMessage.classList.add("error");
      return;
    }
    renderDashboard(snapshot.data());
  }, () => {
    statusMessage.textContent = "Could not load dashboard data. Check account access or connection.";
    statusMessage.classList.add("error");
  });
}

let app;
let auth;
let db;

if (!configReady) {
  loginButton.disabled = true;
  loginError.textContent = "Firebase configuration is not set yet. Complete SETUP.md first.";
} else {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  await setPersistence(auth, browserLocalPersistence);

  onAuthStateChanged(auth, async (user) => {
    if (user) {
      await startDashboard(user);
    } else {
      stopDashboardListener();
      activeUser = null;
      dashboardPanel.hidden = true;
      loginPanel.hidden = false;
    }
  });
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!auth) return;
  loginError.textContent = "";
  loginButton.disabled = true;
  loginButton.textContent = "Signing in…";
  try {
    const email = $("email").value.trim();
    const password = $("password").value;
    await signInWithEmailAndPassword(auth, email, password);
  } catch {
    loginError.textContent = "Sign-in failed. Check your email, password, and approved account status.";
  } finally {
    loginButton.disabled = false;
    loginButton.textContent = "Sign in securely";
  }
});

$("signout-button").addEventListener("click", async () => {
  if (auth) await signOut(auth);
});

$("refresh-button").addEventListener("click", async () => {
  if (!activeUser || !db) return;
  statusMessage.textContent = "Refreshing…";
  try {
    const snapshot = await getDoc(doc(db, "dashboard", "current"));
    if (snapshot.exists()) renderDashboard(snapshot.data());
    else statusMessage.textContent = "Dashboard data has not been synced yet.";
  } catch {
    statusMessage.textContent = "Refresh failed. Check your connection.";
    statusMessage.classList.add("error");
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
