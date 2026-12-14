import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getFirestore, collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const db = getFirestore(app);
const form = document.getElementById("career-application");
if (form) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type="submit"]');
    const feedback = document.getElementById("career-feedback");
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const value = (key) => String(data.get(key) || "").trim();
    const phone = value("applicantPhone").replace(/[\s()-]/g, "");
    if (!/^\+?[0-9]{8,15}$/.test(phone)) {
      feedback.textContent = "Please enter a valid mobile number.";
      feedback.className = "career-feedback error";
      return;
    }
    const payload = {
      applicantName: value("applicantName").slice(0,100),
      applicantPhone: phone,
      applicantEmail: value("applicantEmail").slice(0,150),
      position: value("position").slice(0,80),
      qualification: value("qualification").slice(0,120),
      experience: value("experience").slice(0,120),
      expertise: value("expertise").slice(0,180),
      gender: value("gender"),
      expectedSalary: value("expectedSalary").slice(0,80),
      details: value("details").slice(0,1500),
      status: "New",
      adminNotes: "",
      createdAt: serverTimestamp()
    };
    button.disabled = true;
    button.textContent = "Submitting securely…";
    feedback.textContent = "";
    try {
      const result = await addDoc(collection(db, "jobApplications"), payload);
      form.reset();
      feedback.textContent = "Thank you! Your application has been received. Application reference: " + result.id;
      feedback.className = "career-feedback success";
      const resume = data.get("resume");
      if (resume && resume.name) {
        const msg = encodeURIComponent("Hello M.J. International School. I have submitted my career application. Reference: " + result.id + ". I am sending my CV as an attachment.");
        window.open("https://wa.me/917870510510?text=" + msg, "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      console.error("Career application submission failed:", error);
      feedback.textContent = "We could not submit your application right now. Please try again or contact the school at 7870510510.";
      feedback.className = "career-feedback error";
    } finally {
      button.disabled = false;
      button.textContent = "Submit application securely →";
    }
  });
}
