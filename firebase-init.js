import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Expose initialized services for the next portal integration step.
// No user data is read or written until Authentication and Rules are configured.
window.eParcelFirebase = { app, auth, db };
window.dispatchEvent(new CustomEvent("eparcel-firebase-ready"));
console.info("eParcel Firebase initialized.");
