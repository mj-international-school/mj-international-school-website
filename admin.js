import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore, doc, getDoc, collection, query, orderBy, onSnapshot, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const loginPanel = document.getElementById("admin-login");
const dashboard = document.getElementById("admin-dashboard");
const loginForm = document.getElementById("admin-login-form");
const loginFeedback = document.getElementById("login-feedback");
const dashboardFeedback = document.getElementById("dashboard-feedback");
const list = document.getElementById("applications-list");
let applications = [];
let unsubscribe = null;
let activeUser = null;

const escapeText = (value) => String(value ?? "");
function showLogin(message = "") {
  loginPanel.hidden = false; dashboard.hidden = true;
  loginFeedback.textContent = message;
}
function showDashboard(user, role) {
  loginPanel.hidden = true; dashboard.hidden = false;
  document.getElementById("admin-welcome").textContent = "Signed in as " + (user.email || "School administrator") + " · " + role;
}
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = loginForm.querySelector("button");
  button.disabled = true; button.textContent = "Signing in…"; loginFeedback.textContent = "";
  try {
    const form = new FormData(loginForm);
    await signInWithEmailAndPassword(auth, String(form.get("email")).trim(), String(form.get("password")));
  } catch (error) {
    loginFeedback.textContent = error.code === "auth/invalid-credential" ? "Email or password is incorrect." : "Sign-in failed. Please check your details and try again.";
  } finally {
    button.disabled = false; button.textContent = "Sign in securely";
  }
});
document.getElementById("admin-signout").addEventListener("click", () => signOut(auth));
document.getElementById("application-search").addEventListener("input", renderApplications);
document.getElementById("status-filter").addEventListener("change", renderApplications);
document.getElementById("export-applications").addEventListener("click", exportCsv);

onAuthStateChanged(auth, async (user) => {
  if (unsubscribe) { unsubscribe(); unsubscribe = null; }
  activeUser = user;
  if (!user) { showLogin(); return; }
  try {
    const profileSnap = await getDoc(doc(db, "users", user.uid));
    const profile = profileSnap.exists() ? profileSnap.data() : null;
    if (!profile || profile.active !== true || !["director", "principal"].includes(profile.role)) {
      await signOut(auth);
      showLogin("Access is restricted to active Director and Principal accounts.");
      return;
    }
    showDashboard(user, profile.role);
    unsubscribe = onSnapshot(query(collection(db, "jobApplications"), orderBy("createdAt", "desc")), (snapshot) => {
      applications = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
      renderApplications();
    }, (error) => {
      console.error(error);
      dashboardFeedback.textContent = "Could not load applications. Confirm the recruitment Firestore rules have been published.";
    });
  } catch (error) {
    console.error(error);
    await signOut(auth);
    showLogin("Could not verify administrator access. Please contact the system administrator.");
  }
});

function renderApplications() {
  const search = document.getElementById("application-search").value.trim().toLowerCase();
  const status = document.getElementById("status-filter").value;
  const filtered = applications.filter((item) => {
    const haystack = [item.applicantName,item.applicantPhone,item.applicantEmail,item.position,item.qualification].map(escapeText).join(" ").toLowerCase();
    return (!search || haystack.includes(search)) && (!status || item.status === status);
  });
  document.getElementById("stat-total").textContent = applications.length;
  document.getElementById("stat-new").textContent = applications.filter(x => x.status === "New").length;
  document.getElementById("stat-shortlisted").textContent = applications.filter(x => x.status === "Shortlisted").length;
  document.getElementById("stat-selected").textContent = applications.filter(x => x.status === "Selected").length;
  list.replaceChildren();
  if (!filtered.length) {
    const empty = document.createElement("p"); empty.className = "admin-muted"; empty.textContent = applications.length ? "No applications match this filter." : "No applications received yet.";
    list.append(empty); return;
  }
  filtered.forEach((item) => {
    const card = document.createElement("article"); card.className = "application-card";
    const top = document.createElement("div"); top.className = "application-card-top";
    const identity = document.createElement("div");
    const name = document.createElement("h3"); name.textContent = escapeText(item.applicantName) || "Applicant";
    const position = document.createElement("p"); position.textContent = escapeText(item.position);
    identity.append(name,position);
    const badge = document.createElement("span"); badge.className = "application-status"; badge.textContent = escapeText(item.status || "New");
    top.append(identity,badge);
    const details = document.createElement("div"); details.className = "application-details";
    const fields = [["Mobile",item.applicantPhone],["Email",item.applicantEmail],["Qualification",item.qualification],["Experience",item.experience],["Expertise",item.expertise],["Gender",item.gender],["Expected salary",item.expectedSalary],["Applied",item.createdAt?.toDate ? item.createdAt.toDate().toLocaleString("en-IN") : "Just received"]];
    fields.forEach(([label,value]) => {
      const cell = document.createElement("div"); const strong = document.createElement("b"); strong.textContent = label;
      const span = document.createElement("span"); span.textContent = escapeText(value) || "—"; cell.append(strong,span); details.append(cell);
    });
    if(item.details){const note=document.createElement("p");note.className="application-note";note.textContent="Additional details: "+escapeText(item.details);details.append(note);}
    const actions = document.createElement("div"); actions.className = "application-actions";
    const select = document.createElement("select"); select.setAttribute("aria-label","Update application status");
    ["New","Shortlisted","Interview","Selected","Rejected"].forEach((value)=>{const option=document.createElement("option");option.value=value;option.textContent=value;option.selected=(item.status||"New")===value;select.append(option);});
    select.addEventListener("change", async () => {
      select.disabled = true;
      try { await updateDoc(doc(db,"jobApplications",item.id),{status:select.value,updatedAt:serverTimestamp()}); dashboardFeedback.textContent="Application status updated."; }
      catch(error){console.error(error);dashboardFeedback.textContent="Status update failed. Please try again.";select.value=item.status||"New";}
      finally{select.disabled=false;}
    });
    const call = document.createElement("a"); call.className="admin-outline"; call.href="tel:"+encodeURIComponent(escapeText(item.applicantPhone)); call.textContent="Call applicant";
    actions.append(select,call);
    card.append(top,details,actions); list.append(card);
  });
}
function exportCsv() {
  const columns=["applicantName","applicantPhone","applicantEmail","position","qualification","experience","expertise","gender","expectedSalary","details","status"];
  const quote=(value)=>'"'+String(value??"").replace(/"/g,'""')+'"';
  const csv=[columns.join(","),...applications.map(item=>columns.map(key=>quote(item[key])).join(","))].join("\r\n");
  const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a");link.href=url;link.download="mj-international-school-career-applications.csv";link.click();URL.revokeObjectURL(url);
}
