/* ==========================================================================
   MedForest Chemist & Lifestyle - Firebase & Cloudinary Engine (js/firebase-core.js)
   Project: medforest-chemist | Cloudinary: jafhyzga / medforest_preset
   Owner: SAINATH GAIKWAD (medforestchemist@gmail.com | 7767043135)
   ========================================================================== */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// 1. Primary Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyA4gg1ImrtxqwnMp5oXYCig4yTDav_qMu8",
  authDomain: "medforest-chemist.firebaseapp.com",
  projectId: "medforest-chemist",
  storageBucket: "medforest-chemist.firebasestorage.app",
  messagingSenderId: "319044921892",
  appId: "1:319044921892:web:200bb55b2ce68a76aa46b1"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Force Google Account Picker every time so browser never auto-logs into a cached account
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

// Secondary App Instance so Owner Admin can create Staff Auth IDs without signing out
const secondaryStaffApp = initializeApp(firebaseConfig, "MedForestStaffProvisioner");
const secondaryStaffAuth = getAuth(secondaryStaffApp);

// 2. Store & Cloudinary Constants
export const STORE_META = {
  brandName: "MedForest Chemist & Lifestyle",
  ownerName: "SAINATH GAIKWAD",
  ownerEmail: "medforestchemist@gmail.com",
  whatsappNumber: "917767043135",
  displayPhone: "+91 77670 43135",
  city: "Nanded, Maharashtra",
  allowedPincodes: ["431601", "431602", "431603", "431604", "431605", "431606"],
  cloudinaryCloud: "jafhyzga",
  cloudinaryPreset: "medforest_preset"
};

// 3. Cloudinary Direct Unsigned Image Uploader
export async function uploadToCloudinary(file, subfolder = "general") {
  if (!file) throw new Error("No file selected for upload.");
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", STORE_META.cloudinaryPreset);
  formData.append("folder", `medforest_chemist/${subfolder}`);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${STORE_META.cloudinaryCloud}/image/upload`,
    { method: "POST", body: formData }
  );

  if (!response.ok) {
    throw new Error("Cloudinary image upload failed. Please try again.");
  }
  const data = await response.json();
  return data.secure_url;
}

// 4. Customer Google Sign-In (With Account Switcher)
export async function loginCustomerWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  const user = result.user;
  const userRef = doc(db, "customers", user.uid);
  const snap = await getDoc(userRef);

  if (!snap.exists()) {
    const refCode = "MF" + user.uid.slice(0, 6).toUpperCase();
    await setDoc(userRef, {
      uid: user.uid,
      name: user.displayName || "Nanded Customer",
      email: user.email,
      photoURL: user.photoURL || "",
      phone: "",
      city: "Nanded",
      pincode: "",
      address: "",
      referralCode: refCode,
      referredBy: localStorage.getItem("mf_ref_by") || "",
      rewardPoints: 50,
      createdAt: serverTimestamp()
    });
  }
  return user;
}

// 5. Direct Staff Account Creation by Owner Admin (Creates Auth Login + Active Staff Record)
export async function createStaffAccountFromAdmin(staffPayload, initialPassword) {
  const cleanEmail = staffPayload.email.trim().toLowerCase();
  let createdAuthUid = "";

  try {
    const cred = await createUserWithEmailAndPassword(secondaryStaffAuth, cleanEmail, initialPassword);
    createdAuthUid = cred.user.uid;
    await signOut(secondaryStaffAuth);
  } catch (err) {
    if (err.code !== "auth/email-already-in-use") {
      throw err;
    }
  }

  return await addDoc(collection(db, "staff"), {
    ...staffPayload,
    email: cleanEmail,
    authUid: createdAuthUid,
    tempPasswordHint: initialPassword,
    status: "active",
    createdAt: serverTimestamp()
  });
}

// 6. Staff & Owner Email/Password Login + Active Status Check
export async function loginStaffOrOwner(email, password) {
  const cleanEmail = email.trim().toLowerCase();
  const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
  const roleInfo = await resolvePortalRole(cred.user);
  if (!roleInfo) {
    await signOut(auth);
    throw new Error("Access Denied: Your Staff ID is inactive or not registered by Owner Admin.");
  }
  return roleInfo;
}

export async function resolvePortalRole(user) {
  if (!user || !user.email) return null;
  const emailLower = user.email.toLowerCase();

  if (emailLower === STORE_META.ownerEmail.toLowerCase()) {
    return {
      role: "admin",
      uid: user.uid,
      name: STORE_META.ownerName,
      email: user.email,
      designation: "Founder & Super Admin"
    };
  }

  const q = query(collection(db, "staff"), where("email", "==", emailLower));
  const snap = await getDocs(q);
  if (!snap.empty) {
    const staffDoc = snap.docs[0];
    const data = staffDoc.data();
    // Only Active IDs granted by Owner Admin can open Staff Portal
    if (data.status !== "active") return null;
    return {
      role: "staff",
      uid: user.uid,
      staffId: staffDoc.id,
      ...data
    };
  }
  return null;
}

// 7. Complete Session Sign-Out
export async function logoutUser(redirectUrl = "../index.html") {
  try {
    sessionStorage.clear();
    localStorage.removeItem("mf_pending_coupon");
    await signOut(auth);
  } finally {
    window.location.href = redirectUrl;
  }
}

export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

// 8. Generic Firestore CRUD & Real-Time Stream Helpers
export async function addRecord(colName, payload) {
  return await addDoc(collection(db, colName), {
    ...payload,
    createdAt: serverTimestamp()
  });
}

export async function setRecord(colName, docId, payload, merge = true) {
  return await setDoc(doc(db, colName, docId), payload, { merge });
}

export async function updateRecord(colName, docId, payload) {
  return await updateDoc(doc(db, colName, docId), {
    ...payload,
    updatedAt: serverTimestamp()
  });
}

export async function deleteRecord(colName, docId) {
  return await deleteDoc(doc(db, colName, docId));
}

export async function fetchRecord(colName, docId) {
  const snap = await getDoc(doc(db, colName, docId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function fetchAllRecords(colName, orderField = null, desc = true) {
  const colRef = collection(db, colName);
  const q = orderField ? query(colRef, orderBy(orderField, desc ? "desc" : "asc")) : colRef;
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function fetchWhere(colName, field, op, value) {
  const q = query(collection(db, colName), where(field, op, value));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export function listenCollection(colName, callback, filters = []) {
  let q = collection(db, colName);
  if (filters.length > 0) {
    const constraints = filters.map(f => where(f.field, f.op, f.value));
    q = query(q, ...constraints);
  }
  return onSnapshot(q, (snap) => {
    const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    callback(items);
  });
}
