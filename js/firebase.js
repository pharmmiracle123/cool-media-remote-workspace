/**
 * Firebase initialization + shared helpers
 * Uses Firebase JS SDK v10 modular style via CDN imports.
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  getDocs,
  query,
  orderBy,
  serverTimestamp,
  onSnapshot,
  addDoc,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

import { firebaseConfig, ADMIN_EMAIL } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  getDocs,
  query,
  orderBy,
  serverTimestamp,
  onSnapshot,
  addDoc,
  deleteDoc
};

/** Check whether current user is admin (verified primary email or role field) */
export async function isAdmin(user) {
  if (!user) return false;
  if (user.emailVerified && user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) return true;
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists() && snap.data().role === "admin") return true;
  } catch (e) {
    console.warn("Admin check failed", e);
  }
  return false;
}

/** Ensure a user document exists in Firestore */
export async function ensureUserDoc(user, extra = {}) {
  if (!user) return;
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const primary = user.emailVerified && user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
    try {
    await setDoc(ref, {
      uid: user.uid,
      email: user.email || "",
      displayName: user.displayName || extra.displayName || "",
      photoURL: user.photoURL || "",
      role: primary ? "admin" : "user",
      metrics: { growthRate: 0, integrity: 0, discipline: 0, promotionPotential: 0 },
      prices: { completedPayments: 0, completedProjects: 0, enrollmentInvestment: 0, profileSetup: 0, projectPayCopywriting: 0, projectPayTranslation: 0, projectPayNext: 0, returnToDate: 0 },
      createdAt: serverTimestamp(),
      lastLogin: serverTimestamp()
    });
    } catch (e) {
      // A parallel sign-in may have created it first; only fail if it still does not exist
      if (!(await getDoc(ref)).exists()) throw e;
    }
  } else {
    await updateDoc(ref, { lastLogin: serverTimestamp() });
  }
}
