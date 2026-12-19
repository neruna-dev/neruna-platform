// ======================================================
// NERUNA — FIREBASE & CLOUDINARY CLIENT FOUNDATION
// File: firebase-config.js
// Firebase SDK: 10.14.1
// ======================================================

import {
  initializeApp,
  getApps
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  onSnapshot,
  serverTimestamp,
  writeBatch
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// ======================================================
// 1. FIREBASE & CLOUDINARY CONFIGURATION
// ======================================================

const firebaseConfig = {
  apiKey: "AIzaSyDWyl8YKQPycjmjRlk95I40Y1bHL4hdLkQ",
  authDomain: "neruna-b6b94.firebaseapp.com",
  projectId: "neruna-b6b94",
  storageBucket: "neruna-b6b94.firebasestorage.app",
  messagingSenderId: "436121053691",
  appId: "1:436121053691:web:7de133ae552f775e6b835e",
  measurementId: "G-TFES7VQ9BK"
};

export const CLOUDINARY_CONFIG = {
  cloudName: "bizgcfdy",
  uploadPreset: "neruna_upload",
  folder: "neruna"
};

// Validasi konfigurasi dasar
for (const key of ["apiKey", "authDomain", "projectId", "appId"]) {
  if (!firebaseConfig[key] || typeof firebaseConfig[key] !== "string") {
    throw new Error(`Konfigurasi Firebase NERUNA tidak lengkap: ${key}`);
  }
}

if (firebaseConfig.projectId !== "neruna-b6b94") {
  throw new Error("Project Firebase tidak sesuai dengan project NERUNA.");
}

// ======================================================
// 2. INITIALIZE FIREBASE (DEFAULT APP)
// ======================================================

const existingApp = getApps().find((item) => item.name === "[DEFAULT]");
export const app = existingApp || initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

const workspaceRef = (uid) => doc(db, "workspaces", uid);
const workspaceDataRef = (uid) => doc(db, "workspaces", uid, "appData", "utama");
const customerRef = (uid) => doc(db, "customers", uid);

// ======================================================
// 3. HELPER & ERROR MESSAGES
// ======================================================

export function pesanErrorFirebase(error) {
  const code = error?.code || "";
  const map = {
    "auth/api-key-not-valid": "API Key Firebase tidak valid. Periksa konfigurasi NERUNA.",
    "auth/invalid-api-key": "API Key Firebase salah atau tidak dikenali.",
    "auth/email-already-in-use": "Email sudah terdaftar. Silakan login.",
    "auth/invalid-email": "Format email tidak valid.",
    "auth/weak-password": "Password minimal 6 karakter.",
    "auth/invalid-credential": "Email atau password salah.",
    "auth/user-not-found": "Akun tidak ditemukan.",
    "auth/wrong-password": "Email atau password salah.",
    "auth/too-many-requests": "Terlalu banyak percobaan. Coba lagi beberapa saat.",
    "auth/network-request-failed": "Koneksi internet bermasalah. Periksa jaringan lalu coba lagi.",
    "auth/operation-not-allowed": "Metode Email/Password belum diaktifkan di Firebase Authentication.",
    "permission-denied": "Akses database ditolak. Periksa Firestore Security Rules."
  };
  return map[code] || error?.message || "Terjadi kesalahan. Silakan coba lagi.";
}

// Upload gambar unsigned ke Cloudinary (menghindari biaya Firebase Storage)
export async function uploadGambarCloudinary(file) {
  if (!file) throw new Error("Pilih file gambar terlebih dahulu.");
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", CLOUDINARY_CONFIG.uploadPreset);
  formData.append("folder", CLOUDINARY_CONFIG.folder);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CONFIG.cloudName}/image/upload`,
    { method: "POST", body: formData }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.secure_url) {
    throw new Error(data?.error?.message || "Gagal mengunggah gambar ke Cloudinary.");
  }
  return data.secure_url;
}

// Normalisasi info pembayaran agar field qrisGambar dan qrisUrl selalu selaras
export function normalisasiInfoPembayaran(raw = {}, fallbackNama = "NERUNA") {
  const qris = String(raw.qrisGambar || raw.qrisUrl || "").trim();
  return {
    bankNama: String(raw.bankNama || "BCA").trim(),
    bankNoRek: String(raw.bankNoRek || "").trim(),
    bankAtasNama: String(raw.bankAtasNama || fallbackNama || "NERUNA").trim(),
    qrisLabel: String(raw.qrisLabel || `QRIS ${fallbackNama || "Toko"}`).trim(),
    qrisGambar: qris,
    qrisUrl: qris,
    catatan: String(raw.catatan || "").trim()
  };
}

// ======================================================
// 4. SLUG UMKM
// ======================================================

export function buatSlugUmkm(namaUsaha = "") {
  const slug = String(namaUsaha)
    .normalize("NFKD")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "umkm";
}

export function buatSlugUnikUmkm(namaUsaha = "", uid = "") {
  const dasar = buatSlugUmkm(namaUsaha);
  const suffix = String(uid).replace(/[^a-zA-Z0-9]/g, "").slice(-5).toLowerCase();
  return suffix ? `${dasar}-${suffix}` : dasar;
}

// ======================================================
// 5. AUTENTIKASI PEMILIK UMKM
// ======================================================

export async function daftarFirebase({ namaUsaha, email, password }) {
  const nama = String(namaUsaha || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();

  if (!nama || !cleanEmail || !password) {
    throw new Error("Nama usaha, email, dan password wajib diisi.");
  }
  if (String(password).length < 6) {
    throw new Error("Password minimal 6 karakter.");
  }

  const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  const user = credential.user;
  const slug = buatSlugUnikUmkm(nama, user.uid);

  await updateProfile(user, { displayName: nama });
  await sendEmailVerification(user);

  let profileSaved = false;
  let profileWarning = "";
  try {
    await setDoc(
      workspaceRef(user.uid),
      {
        ownerUid: user.uid,
        role: "owner",
        namaUsaha: nama,
        email: cleanEmail,
        slug,
        terverifikasi: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    profileSaved = true;
  } catch (error) {
    console.warn("Profil workspace belum tersimpan:", error);
    profileWarning = "Email verifikasi sudah dikirim. Profil cloud akan dipulihkan setelah login.";
  }

  return { user, profileSaved, profileWarning, slug };
}

export async function loginFirebase({ email, password }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error("Email dan password wajib diisi.");
  }

  const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
  const user = credential.user;
  await user.reload();

  if (!user.emailVerified) {
    throw new Error(
      "Email belum diverifikasi. Buka tautan verifikasi di Inbox atau folder Spam, lalu login kembali."
    );
  }

  const ref = workspaceRef(user.uid);
  const snap = await getDoc(ref);
  let profile = snap.exists() ? snap.data() : {};

  const namaUsaha = profile.namaUsaha || user.displayName || "UMKM NERUNA";
  const slug = profile.slug || buatSlugUnikUmkm(namaUsaha, user.uid);

  await setDoc(
    ref,
    {
      ownerUid: user.uid,
      role: "owner",
      namaUsaha,
      email: user.email || cleanEmail,
      slug,
      terverifikasi: true,
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );

  const fresh = await getDoc(ref);
  profile = fresh.exists() ? fresh.data() : { ownerUid: user.uid, namaUsaha, slug };
  return { user, profile };
}

export async function kirimUlangVerifikasiFirebase() {
  if (!auth.currentUser) {
    throw new Error("Sesi belum aktif. Login atau daftar terlebih dahulu.");
  }
  await sendEmailVerification(auth.currentUser);
}

export async function logoutFirebase() {
  await signOut(auth);
}

export function pantauAuthFirebase(callback) {
  return onAuthStateChanged(auth, callback);
}

// ======================================================
// 6. PRIVATE WORKSPACE DATABASE
// ======================================================

export async function ambilWorkspaceData(uid) {
  if (!uid) throw new Error("UID workspace tidak ditemukan.");
  const snap = await getDoc(workspaceDataRef(uid));
  return snap.exists() ? snap.data().payload || null : null;
}

export async function simpanWorkspaceData(uid, payload = {}) {
  if (!uid) throw new Error("UID workspace tidak ditemukan.");
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error("Tidak berhak menyimpan workspace ini.");
  }

  await setDoc(
    workspaceDataRef(uid),
    {
      payload,
      schemaVersion: 2,
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
}

// ======================================================
// 7. PUBLIC STORE (TERISOLASI PER SLUG)
// ======================================================

export async function simpanDataTokoPublik(uid, payload = {}) {
  if (!uid) throw new Error("UID usaha tidak ditemukan.");
  if (!auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error("Hanya pemilik toko yang dapat memperbarui katalog.");
  }

  const privateSnap = await getDoc(workspaceRef(uid));
  const existing = privateSnap.exists() ? privateSnap.data() : {};

  const namaUsaha = String(payload.namaUsaha || existing.namaUsaha || "NERUNA").trim();
  const slug = String(payload.slug || existing.slug || buatSlugUnikUmkm(namaUsaha, uid)).toLowerCase();

  const produkMentah = Array.isArray(payload.produkKatalog) ? payload.produkKatalog : [];
  const produkAman = produkMentah.map((item) => ({
    id: item.id ?? null,
    nama: String(item.nama || ""),
    kategori: String(item.kategori || ""),
    badge: String(item.badge || ""),
    deskripsi: String(item.deskripsi || ""),
    foto: String(item.foto || ""),
    hargaJual: Number(item.hargaJual || 0),
    stok: Number(item.stok || 0)
  }));

  const infoPembayaran = normalisasiInfoPembayaran(
    payload.infoPembayaran || payload.infoBayar || {},
    namaUsaha
  );

  await setDoc(
    workspaceRef(uid),
    { ownerUid: uid, namaUsaha, slug, updatedAt: serverTimestamp() },
    { merge: true }
  );

  const publicDoc = {
    ownerUid: uid,
    namaUsaha,
    slug,
    infoPembayaran,
    produkKatalog: produkAman,
    updatedAt: serverTimestamp()
  };
  if (Array.isArray(payload.kategori)) publicDoc.kategori = payload.kategori;
  if (payload.tema && typeof payload.tema === "object") publicDoc.tema = payload.tema;
  if (payload.profil && typeof payload.profil === "object") publicDoc.profil = payload.profil;
  if (payload.ongkir && typeof payload.ongkir === "object") publicDoc.ongkir = payload.ongkir;

  await setDoc(doc(db, "publicStores", slug), publicDoc, { merge: true });
  return { slug, namaUsaha };
}

export async function ambilDataTokoPublik(identifier = "") {
  const key = String(identifier || "").trim();
  if (!key) return null;

  // 1. Cari langsung berdasarkan document ID (slug)
  const publicSnap = await getDoc(doc(db, "publicStores", key.toLowerCase()));
  if (publicSnap.exists()) {
    return { id: publicSnap.id, ...publicSnap.data() };
  }

  // 2. Cari lewat field slug
  const q = query(collection(db, "publicStores"), where("slug", "==", key.toLowerCase()));
  const result = await getDocs(q);
  if (!result.empty) {
    const found = result.docs[0];
    return { id: found.id, ...found.data() };
  }

  // 3. Fallback: cari berdasarkan ownerUid (bila memakai link lama ?umkm=<uid>)
  const qUid = query(collection(db, "publicStores"), where("ownerUid", "==", key));
  const resultUid = await getDocs(qUid);
  if (!resultUid.empty) {
    const found = resultUid.docs[0];
    return { id: found.id, ...found.data() };
  }

  return null;
}

// ======================================================
// 8. AUTENTIKASI PELANGGAN
// ======================================================

export async function daftarPelangganFirebase({ nama, email, password, telepon = "" }) {
  const cleanNama = String(nama || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();

  if (!cleanNama || !cleanEmail || !password) {
    throw new Error("Nama, email, dan password wajib diisi.");
  }
  if (String(password).length < 6) {
    throw new Error("Password minimal 6 karakter.");
  }

  const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  await updateProfile(credential.user, { displayName: cleanNama });
  await sendEmailVerification(credential.user);

  await setDoc(customerRef(credential.user.uid), {
    uid: credential.user.uid,
    role: "customer",
    nama: cleanNama,
    email: cleanEmail,
    telepon: String(telepon || "").trim(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  return credential.user;
}

export async function loginPelangganFirebase({ email, password }) {
  const credential = await signInWithEmailAndPassword(
    auth,
    String(email || "").trim().toLowerCase(),
    password
  );
  await credential.user.reload();

  if (!credential.user.emailVerified) {
    throw new Error("Email pelanggan belum diverifikasi. Cek Inbox atau folder Spam.");
  }

  const snap = await getDoc(customerRef(credential.user.uid));
  if (!snap.exists()) {
    throw new Error("Profil pelanggan belum tersedia. Hubungi bantuan NERUNA.");
  }

  return { user: credential.user, profile: snap.data() };
}

export async function ambilProfilPelanggan(uid = auth.currentUser?.uid) {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error("Sesi pelanggan tidak valid.");
  }
  const snap = await getDoc(customerRef(uid));
  return snap.exists() ? snap.data() : null;
}

// ======================================================
// 9. PESANAN PELANGGAN & VERIFIKASI PEMBAYARAN
// ======================================================

export async function kirimPesananPublik(umkmUid, pesanan = {}) {
  const customer = auth.currentUser;
  if (!customer) throw new Error("Login sebagai pelanggan sebelum membuat pesanan.");
  if (!umkmUid) throw new Error("Identitas UMKM tidak valid.");

  const orderId = pesanan.kode || `NRN-${Date.now().toString(36).toUpperCase()}`;
  const orderRef = doc(db, "workspaces", umkmUid, "pesanan", orderId);
  const customerOrderRef = doc(db, "customers", customer.uid, "pesanan", orderId);

  const payload = {
    ...pesanan,
    kode: orderId,
    umkmUid,
    customerUid: customer.uid,
    customerEmail: customer.email || "",
    status: "Menunggu Verifikasi Pembayaran",
    lunas: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  const batch = writeBatch(db);
  batch.set(orderRef, payload);
  batch.set(customerOrderRef, {
    kode: orderId,
    umkmUid,
    namaUsaha: pesanan.namaUsaha || "Toko NERUNA",
    slugToko: pesanan.slugToko || "",
    totalBayar: Number(pesanan.totalBayar || 0),
    status: payload.status,
    lunas: false,
    createdAt: serverTimestamp()
  });

  await batch.commit();
  return orderId;
}

export function pantauPesananUmkm(umkmUid, callback) {
  if (!umkmUid) return () => {};
  return onSnapshot(
    collection(db, "workspaces", umkmUid, "pesanan"),
    (snapshot) => {
      callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
    },
    (error) => console.error("Listener pesanan UMKM:", error)
  );
}

export function pantauPesananPelanggan(callback, uid = auth.currentUser?.uid) {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) {
    throw new Error("Login pelanggan diperlukan.");
  }
  return onSnapshot(
    collection(db, "customers", uid, "pesanan"),
    (snapshot) => {
      callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
    },
    (error) => console.error("Listener riwayat pelanggan:", error)
  );
}

export async function konfirmasiLunasPesanan(umkmUid, orderId) {
  if (!auth.currentUser || auth.currentUser.uid !== umkmUid) {
    throw new Error("Hanya pemilik toko yang dapat memverifikasi pembayaran.");
  }
  if (!orderId) throw new Error("Kode pesanan tidak ditemukan.");

  const orderRef = doc(db, "workspaces", umkmUid, "pesanan", orderId);
  const orderSnap = await getDoc(orderRef);
  if (!orderSnap.exists()) throw new Error("Pesanan tidak ditemukan.");

  const order = orderSnap.data();
  const batch = writeBatch(db);

  batch.update(orderRef, {
    status: "Lunas",
    lunas: true,
    confirmedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  if (order.customerUid) {
    batch.set(
      doc(db, "customers", order.customerUid, "pesanan", orderId),
      {
        status: "Lunas",
        lunas: true,
        confirmedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
  }

  await batch.commit();
}
