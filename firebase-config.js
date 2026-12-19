// NERUNA — Firebase client foundation
// Simpan file ini di folder /js dan gunakan import: "./js/firebase-config.js"

import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";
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
  updateDoc,
  serverTimestamp,
  writeBatch
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDWyl8YKQPycjmjRlk95I40Y1bHL4hdLk",
  authDomain: "neruna-b6b94.firebaseapp.com",
  projectId: "neruna-b6b94",
  storageBucket: "neruna-b6b94.firebasestorage.app",
  messagingSenderId: "436121053691",
  appId: "1:436121053691:web:7de133ae552f775e6b835e",
  measurementId: "G-TFES7VQ9BK"
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

const workspaceRef = (uid) => doc(db, "workspaces", uid);
const workspaceDataRef = (uid) => doc(db, "workspaces", uid, "appData", "utama");
const customerRef = (uid) => doc(db, "customers", uid);

function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

// Foto QRIS/produk lama tersimpan sebagai data URL. Pindahkan ke Firebase Storage
// sebelum payload masuk Firestore agar tidak melampaui batas ukuran dokumen 1 MiB.
async function pindahkanGambarKeStorage(uid, value) {
  // Storage belum diaktifkan pada proyek Spark. Simpan data URL sementara.
  // Setelah bucket aktif, fungsi ini dapat diganti dengan uploadBytes/getDownloadURL.
  return value;
}

async function normalisasiAssets(uid, value) {
  if (typeof value === "string") return pindahkanGambarKeStorage(uid, value);
  if (Array.isArray(value)) return Promise.all(value.map((item) => normalisasiAssets(uid, item)));
  if (value && typeof value === "object") {
    const entries = await Promise.all(Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .map(async ([key, item]) => [key, await normalisasiAssets(uid, item)]));
    return Object.fromEntries(entries);
  }
  return value;
}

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

// Suffix UID mencegah dua UMKM dengan nama sama memakai URL toko yang sama.
export function buatSlugUnikUmkm(namaUsaha = "", uid = "") {
  const dasar = buatSlugUmkm(namaUsaha);
  const suffix = String(uid).replace(/[^a-zA-Z0-9]/g, "").slice(-5).toLowerCase();
  return suffix ? `${dasar}-${suffix}` : dasar;
}

function pesanErrorFirebase(error) {
  const code = error?.code || "";
  const map = {
    "auth/email-already-in-use": "Email sudah terdaftar. Silakan login.",
    "auth/invalid-email": "Format email tidak valid.",
    "auth/weak-password": "Password minimal 6 karakter.",
    "auth/invalid-credential": "Email atau password salah.",
    "auth/user-not-found": "Akun tidak ditemukan.",
    "auth/wrong-password": "Email atau password salah.",
    "auth/too-many-requests": "Terlalu banyak percobaan. Coba lagi beberapa saat.",
    "auth/network-request-failed": "Koneksi internet bermasalah. Periksa jaringan lalu coba lagi."
  };
  return map[code] || error?.message || "Terjadi kesalahan. Silakan coba lagi.";
}
export { pesanErrorFirebase };

// AUTENTIKASI PEMILIK UMKM
export async function daftarFirebase({ namaUsaha, email, password }) {
  const nama = String(namaUsaha || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!nama || !cleanEmail || !password) throw new Error("Nama usaha, email, dan password wajib diisi.");
  if (String(password).length < 6) throw new Error("Password minimal 6 karakter.");

  const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  const user = credential.user;
  const slug = buatSlugUnikUmkm(nama, user.uid);

  await updateProfile(user, { displayName: nama });
  // Kirim verifikasi lebih dahulu. Jika Firestore Rules belum dipublikasikan,
  // akun dan email verifikasi tetap berhasil dibuat; profil dipulihkan saat login.
  await sendEmailVerification(user);
  let profileSaved = false;
  let profileWarning = "";
  try {
    await setDoc(workspaceRef(user.uid), {
      ownerUid: user.uid,
      role: "owner",
      namaUsaha: nama,
      email: cleanEmail,
      slug,
      terverifikasi: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }, { merge: true });
    profileSaved = true;
  } catch (error) {
    console.warn("Email verifikasi terkirim, profil workspace akan dipulihkan saat login:", error);
    profileWarning = "Email verifikasi sudah dikirim. Profil cloud akan dibuat saat login setelah Rules diperbarui.";
  }
  return { user, profileSaved, profileWarning, slug };
}

export async function loginFirebase({ email, password }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanEmail || !password) throw new Error("Email dan password wajib diisi.");

  const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
  const user = credential.user;
  await user.reload();

  if (!user.emailVerified) {
    throw new Error("Email belum diverifikasi. Buka tautan verifikasi di Inbox atau folder Spam, lalu login kembali.");
  }

  const ref = workspaceRef(user.uid);
  const snap = await getDoc(ref);
  let profile = snap.exists() ? snap.data() : {};
  const namaUsaha = profile.namaUsaha || user.displayName || "UMKM NERUNA";
  const slug = profile.slug || buatSlugUnikUmkm(namaUsaha, user.uid);

  // Pemulihan profil jika akun Auth pernah terbentuk tetapi penulisan profil gagal.
  await setDoc(ref, {
    ownerUid: user.uid,
    role: "owner",
    namaUsaha,
    email: user.email || cleanEmail,
    slug,
    terverifikasi: true,
    lastLoginAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }, { merge: true });

  const fresh = await getDoc(ref);
  profile = fresh.exists() ? fresh.data() : { ownerUid: user.uid, namaUsaha, slug };
  return { user, profile };
}

export async function kirimUlangVerifikasiFirebase() {
  if (!auth.currentUser) throw new Error("Sesi belum aktif. Login atau daftar terlebih dahulu.");
  await sendEmailVerification(auth.currentUser);
}

export async function logoutFirebase() {
  await signOut(auth);
}

export function pantauAuthFirebase(callback) {
  return onAuthStateChanged(auth, callback);
}

// DATABASE PRIVATE WORKSPACE — hanya pemilik workspace yang boleh membaca/menulis.
export async function ambilWorkspaceData(uid) {
  if (!uid) throw new Error("UID workspace tidak ditemukan.");
  const snap = await getDoc(workspaceDataRef(uid));
  return snap.exists() ? snap.data().payload || null : null;
}

export async function simpanWorkspaceData(uid, payload = {}) {
  if (!uid) throw new Error("UID workspace tidak ditemukan.");
  if (!auth.currentUser || auth.currentUser.uid !== uid) throw new Error("Tidak berhak menyimpan workspace ini.");
  const cloudPayload = await normalisasiAssets(uid, payload);
  await setDoc(workspaceDataRef(uid), {
    payload: cloudPayload,
    schemaVersion: 1,
    updatedAt: serverTimestamp()
  }, { merge: true });
}

// PUBLIC STORE — data yang memang boleh dilihat pelanggan dipisahkan dari pembukuan privat.
export async function simpanDataTokoPublik(uid, payload = {}) {
  if (!uid) throw new Error("UID usaha tidak ditemukan.");
  if (!auth.currentUser || auth.currentUser.uid !== uid) throw new Error("Hanya pemilik toko yang dapat memperbarui katalog.");

  const privateSnap = await getDoc(workspaceRef(uid));
  const existing = privateSnap.exists() ? privateSnap.data() : {};
  const namaUsaha = String(payload.namaUsaha || existing.namaUsaha || "NERUNA").trim();
  const slug = payload.slug || existing.slug || buatSlugUnikUmkm(namaUsaha, uid);
  const produkMentah = Array.isArray(payload.produkKatalog) ? payload.produkKatalog : [];
  const infoMentah = payload.infoPembayaran || {};
  // Jangan publikasikan HPP, resep, atau rincian bahan baku ke katalog pelanggan.
  const produkAman = produkMentah.map((item) => ({
    id: item.id ?? null,
    nama: String(item.nama || ""),
    badge: String(item.badge || ""),
    deskripsi: String(item.deskripsi || ""),
    foto: item.foto || "",
    hargaJual: Number(item.hargaJual || 0),
    stok: Number(item.stok || 0)
  }));
  const produk = await normalisasiAssets(uid, produkAman);
  const infoPembayaran = await normalisasiAssets(uid, infoMentah);

  await setDoc(workspaceRef(uid), {
    ownerUid: uid,
    namaUsaha,
    slug,
    updatedAt: serverTimestamp()
  }, { merge: true });

  await setDoc(doc(db, "publicStores", slug), {
    ownerUid: uid,
    namaUsaha,
    slug,
    infoPembayaran,
    produkKatalog: produk,
    updatedAt: serverTimestamp()
  }, { merge: true });

  return { slug, namaUsaha };
}

export async function ambilDataTokoPublik(identifier = "") {
  const key = String(identifier || "").trim();
  if (!key) return null;

  const publicSnap = await getDoc(doc(db, "publicStores", key.toLowerCase()));
  if (publicSnap.exists()) return { id: publicSnap.id, ...publicSnap.data() };

  // Kompatibilitas sementara dengan dokumen workspace versi lama.
  const byUid = await getDoc(workspaceRef(key));
  if (byUid.exists()) return { id: byUid.id, ...byUid.data() };
  const q = query(collection(db, "publicStores"), where("slug", "==", key.toLowerCase()));
  const result = await getDocs(q);
  if (result.empty) return null;
  const found = result.docs[0];
  return { id: found.id, ...found.data() };
}

// AUTENTIKASI PELANGGAN — pelanggan wajib memiliki akun.
export async function daftarPelangganFirebase({ nama, email, password, telepon = "" }) {
  const cleanNama = String(nama || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!cleanNama || !cleanEmail || !password) throw new Error("Nama, email, dan password wajib diisi.");
  const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  await updateProfile(credential.user, { displayName: cleanNama });
  await setDoc(customerRef(credential.user.uid), {
    uid: credential.user.uid,
    role: "customer",
    nama: cleanNama,
    email: cleanEmail,
    telepon: String(telepon || "").trim(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  await sendEmailVerification(credential.user);
  return credential.user;
}

export async function loginPelangganFirebase({ email, password }) {
  const credential = await signInWithEmailAndPassword(auth, String(email || "").trim().toLowerCase(), password);
  await credential.user.reload();
  if (!credential.user.emailVerified) {
    throw new Error("Email pelanggan belum diverifikasi. Cek Inbox atau folder Spam.");
  }
  const snap = await getDoc(customerRef(credential.user.uid));
  if (!snap.exists()) throw new Error("Profil pelanggan belum tersedia. Hubungi bantuan NERUNA.");
  return { user: credential.user, profile: snap.data() };
}

export async function ambilProfilPelanggan(uid = auth.currentUser?.uid) {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) throw new Error("Sesi pelanggan tidak valid.");
  const snap = await getDoc(customerRef(uid));
  return snap.exists() ? snap.data() : null;
}

// PESANAN: disimpan pada workspace penjual dan salinan riwayat milik pelanggan.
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
  return onSnapshot(collection(db, "workspaces", umkmUid, "pesanan"), (snapshot) => {
    callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
  }, (error) => console.error("Listener pesanan UMKM:", error));
}

export function pantauPesananPelanggan(callback, uid = auth.currentUser?.uid) {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid) throw new Error("Login pelanggan diperlukan.");
  return onSnapshot(collection(db, "customers", uid, "pesanan"), (snapshot) => {
    callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
  }, (error) => console.error("Listener riwayat pelanggan:", error));
}

export async function konfirmasiLunasPesanan(umkmUid, orderId) {
  if (!auth.currentUser || auth.currentUser.uid !== umkmUid) throw new Error("Hanya pemilik toko yang dapat memverifikasi pembayaran.");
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
    batch.set(doc(db, "customers", order.customerUid, "pesanan", orderId), {
      status: "Lunas",
      lunas: true,
      confirmedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }, { merge: true });
  }
  await batch.commit();
}
