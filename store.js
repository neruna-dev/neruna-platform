const SHARED_KEY = 'neruna_umkm_v2';
const AUTH_SESSION_KEY = 'neruna_active_session_v2';
const kanalSinkron = ('BroadcastChannel' in window) ? new BroadcastChannel('neruna_sync_channel') : null;

const FIREBASE_API_KEY = 'AIzaSyDWyl8YKQPycjmjRlk95I40Y1bHL4hdLkQ';
const FIREBASE_PROJECT_ID = 'neruna-b6b94';

function notifNeruna(pesan, tipe = 'info') {
    if (typeof window.showToast === 'function') {
        window.showToast(pesan, tipe);
    } else {
        console.log(`[NERUNA ${tipe}]`, pesan);
    }
}

function konfirmasiNeruna(judul, pesan, onYes) {
    if (typeof window.openConfirmModal === 'function') {
        window.openConfirmModal(judul, pesan, onYes);
    } else if (typeof onYes === 'function') {
        onYes();
    }
}

function buatUsahaKosong(namaUsaha, email = '', uid = '', terverifikasi = false) {
    return {
        uid,
        namaUsaha,
        email: (email || '').trim().toLowerCase(),
        terverifikasi,
        infoBayar: {
            bankNama: 'BCA',
            bankNoRek: '1234567890',
            bankAtasNama: namaUsaha || 'NERUNA UMKM',
            qrisLabel: 'QRIS NERUNA OFFICIAL',
            qrisGambar: ''
        },
        bahan: [],
        produk: [],
        aset: [],
        pesanan: [],
        transaksi: [],
        keranjang: []
    };
}

const defaultSharedStore = {
    activeId: 'usaha_1',
    pendingEmail: '',
    pendingNama: '',
    pendingIdToken: '',
    workspaces: { usaha_1: buatUsahaKosong('', '', '', false) }
};

function muatStoreAman() {
    try {
        const raw = localStorage.getItem(SHARED_KEY);
        const parsed = raw ? JSON.parse(raw) : structuredClone(defaultSharedStore);
        if (!parsed || !parsed.workspaces || !parsed.workspaces[parsed.activeId]) {
            return structuredClone(defaultSharedStore);
        }
        return parsed;
    } catch {
        return structuredClone(defaultSharedStore);
    }
}

let store = muatStoreAman();
let modeGerbangAktif = 'login';
let notaAktifId = null;

function getData(wsId = store.activeId) {
    const ws = store.workspaces[wsId] || store.workspaces[store.activeId];
    if (!ws.infoBayar || typeof ws.infoBayar !== 'object') {
        ws.infoBayar = { bankNama: 'BCA', bankNoRek: '', bankAtasNama: ws.namaUsaha || 'NERUNA UMKM', qrisLabel: 'QRIS Toko', qrisGambar: '', qrisUrl: '', catatan: '' };
    }
    if (ws.infoBayar.qrisGambar && !ws.infoBayar.qrisUrl) ws.infoBayar.qrisUrl = ws.infoBayar.qrisGambar;
    if (ws.infoBayar.qrisUrl && !ws.infoBayar.qrisGambar) ws.infoBayar.qrisGambar = ws.infoBayar.qrisUrl;
    ws.infoPembayaran = ws.infoBayar;
    ['keranjang', 'pesanan', 'bahan', 'produk', 'aset', 'transaksi', 'kategori', 'riwayatStok'].forEach(k => {
        if (!Array.isArray(ws[k])) ws[k] = [];
    });
    return ws;
}

function getKatalogPublik(data) {
    return (data.produk || []).map(p => ({
        id: p.id, nama: p.nama, badge: p.badge || '', deskripsi: p.deskripsi || '',
        foto: p.foto || '', hargaJual: Number(p.hargaJual) || 0, stok: Number(p.stok) || 0
    }));
}

function isPortalUmkmTerbuka(wsId = store.activeId) {
    const data = getData(wsId);
    if (!data.email || !data.terverifikasi) return false;
    return sessionStorage.getItem(AUTH_SESSION_KEY) === wsId;
}

function setModeGerbang(mode) {
    modeGerbangAktif = mode;
    perbaruiStatusGerbangUmkm();
}

async function firebaseReq(url, payload) {
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const msg = data?.error?.message || `HTTP ${res.status}`;
        throw new Error(msg);
    }
    return data;
}

async function daftarAkunUmkm(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    const form = (e && e.target && e.target.closest('form')) || document.getElementById('panel-auth-daftar');
    const errEl = document.getElementById('daftar-error');
    const btnEl = form ? form.querySelector('button[type="submit"]') : null;

    const nama = (document.getElementById('daftar-nama-usaha')?.value || '').trim();
    const email = (document.getElementById('daftar-email')?.value || '').trim().toLowerCase();
    const pass = document.getElementById('daftar-password')?.value || '';
    const konf = document.getElementById('daftar-konfirmasi')?.value || '';

    if (!nama || !email) {
        if (errEl) { errEl.innerText = 'Nama usaha dan email wajib diisi.'; errEl.classList.remove('hidden'); }
        return;
    }
    if (pass.length < 6 || pass !== konf) {
        if (errEl) { errEl.innerText = 'Password minimal 6 karakter dan harus sama.'; errEl.classList.remove('hidden'); }
        return;
    }

    if (errEl) errEl.classList.add('hidden');
    if (btnEl) { btnEl.disabled = true; btnEl.innerText = 'Mendaftarkan...'; }

    try {
        const signUp = await firebaseReq(
            `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FIREBASE_API_KEY}`,
            { email, password: pass, returnSecureToken: true }
        );

        await firebaseReq(
            `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${FIREBASE_API_KEY}`,
            { requestType: 'VERIFY_EMAIL', idToken: signUp.idToken }
        );

        const wsId = signUp.localId || ('usaha_' + Date.now());
        store.workspaces[wsId] = buatUsahaKosong(nama, email, wsId, false);
        store.activeId = wsId;
        store.pendingEmail = email;
        store.pendingNama = nama;
        store.pendingIdToken = signUp.idToken;

        modeGerbangAktif = 'verifikasi';
        saveData();
        alert(`Akun dibuat! Link verifikasi dikirim ke ${email}. Klik link di email lalu login.`);
    } catch (err) {
        const msg = String(err?.message || 'Gagal daftar');
        let indo = msg;
        if (msg.includes('EMAIL_EXISTS')) indo = 'Email sudah terdaftar. Silakan pindah ke tab Login.';
        else if (msg.includes('OPERATION_NOT_ALLOWED')) indo = 'Aktifkan Email/Password di Firebase Console → Authentication → Sign-in method.';
        else if (msg.includes('WEAK_PASSWORD')) indo = 'Password terlalu lemah (minimal 6 karakter).';

        if (errEl) {
            errEl.innerText = indo;
            errEl.classList.remove('hidden');
        }
    } finally {
        if (btnEl) { btnEl.disabled = false; btnEl.innerText = 'Daftar & Kirim Kode Verifikasi'; }
    }
}

async function verifikasiKodeEmail(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    const errEl = document.getElementById('verif-error');
    const targetId = store.pendingVerifId || store.activeId;
    const ws = getData(targetId);
    const email = (store.pendingEmail || ws?.email || document.getElementById('umkm-login-email')?.value || '').trim().toLowerCase();

    if (!email) {
        if (errEl) {
            errEl.innerText = 'Silakan daftar dulu atau login setelah klik link di email.';
            errEl.classList.remove('hidden');
        }
        return;
    }

    if (ws && (!ws.email || ws.email === email)) {
        ws.terverifikasi = true;
        ws.kodeVerifikasi = '';
    }
    store.pendingEmail = email;
    store.pendingVerifId = '';
    modeGerbangAktif = 'login';

    if (document.getElementById('umkm-login-email')) {
        document.getElementById('umkm-login-email').value = email;
    }
    if (errEl) errEl.classList.add('hidden');

    perbaruiStatusGerbangUmkm();
    alert('Verifikasi Firebase memakai link di email. Silakan klik link di Inbox/Spam lalu Login.');
}

async function kirimUlangKodeVerifikasi() {
    const errEl = document.getElementById('verif-error');
    if (!store.pendingIdToken) {
        if (errEl) { errEl.innerText = 'Sesi verifikasi habis. Silakan daftar ulang atau login.'; errEl.classList.remove('hidden'); }
        return;
    }
    try {
        await firebaseReq(
            `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${FIREBASE_API_KEY}`,
            { requestType: 'VERIFY_EMAIL', idToken: store.pendingIdToken }
        );
        alert('Link verifikasi dikirim ulang. Cek Inbox atau Spam.');
    } catch (err) {
        if (errEl) { errEl.innerText = err?.message || 'Gagal kirim ulang.'; errEl.classList.remove('hidden'); }
    }
}

async function loginPortalUmkm(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    const errEl = document.getElementById('umkm-login-error');
    const email = (document.getElementById('umkm-login-email')?.value || '').trim().toLowerCase();
    const password = document.getElementById('umkm-login-password')?.value || '';

    if (errEl) errEl.classList.add('hidden');
    try {
        const signIn = await firebaseReq(
            `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_API_KEY}`,
            { email, password, returnSecureToken: true }
        );

        const lookup = await firebaseReq(
            `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`,
            { idToken: signIn.idToken }
        );
        const user = lookup?.users?.[0];
        if (!user?.emailVerified) {
            store.pendingEmail = email;
            store.pendingIdToken = signIn.idToken;
            modeGerbangAktif = 'verifikasi';
            saveData();
            if (errEl) {
                errEl.innerText = 'Email belum diverifikasi. Klik link verifikasi di Inbox/Spam lalu login lagi.';
                errEl.classList.remove('hidden');
            }
            return;
        }

        const wsId = user.localId || ('usaha_' + Date.now());
        const prev = store.workspaces[wsId] || store.workspaces[store.activeId] || buatUsahaKosong('', email, wsId, true);
        store.workspaces[wsId] = {
            ...prev,
            uid: wsId,
            email,
            namaUsaha: prev.namaUsaha || store.pendingNama || 'NERUNA',
            terverifikasi: true
        };
        store.activeId = wsId;
        store.pendingIdToken = '';
        sessionStorage.setItem(AUTH_SESSION_KEY, wsId);
        saveData();
    } catch (err) {
        const msg = String(err?.message || 'Login gagal');
        let indo = msg;
        if (msg.includes('INVALID_LOGIN_CREDENTIALS') || msg.includes('EMAIL_NOT_FOUND') || msg.includes('INVALID_PASSWORD')) {
            indo = 'Email atau password salah.';
        }
        if (errEl) { errEl.innerText = indo; errEl.classList.remove('hidden'); }
    }
}

function kunciPortalUmkm() {
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    modeGerbangAktif = 'login';
    perbaruiStatusGerbangUmkm();
}

function perbaruiStatusGerbangUmkm() {
    const gate = document.getElementById('umkm-auth-gate');
    const appShell = document.getElementById('umkm-protected-content');
    if (!gate || !appShell) return;
    const terbuka = isPortalUmkmTerbuka();
    gate.classList.toggle('hidden', terbuka);
    appShell.classList.toggle('hidden', !terbuka);

    const emailEl = document.getElementById('verif-email-tujuan');
    if (emailEl) emailEl.innerText = store.pendingEmail || getData().email || '-';

    ['login', 'daftar', 'verifikasi'].forEach(m => {
        const btn = document.getElementById('tab-auth-' + m);
        const panel = document.getElementById('panel-auth-' + m);
        if (btn) {
            const aktif = m === modeGerbangAktif;
            btn.className = `py-2 rounded-xl text-xs font-bold transition ${aktif ? 'bg-brand text-white' : 'text-brand hover:bg-[#F3EAD9]'}`;
        }
        if (panel) panel.classList.toggle('hidden', m !== modeGerbangAktif);
    });
}

function saveData(broadcast = true) {
    try { localStorage.setItem(SHARED_KEY, JSON.stringify(store)); }
    catch { notifNeruna('Penyimpanan browser penuh.', 'error'); }

    // localStorage tetap menjadi cache cepat; setelah pemilik login, perubahan
    // workspace juga dikirim ke Firestore melalui fungsi debounce dari modul Firebase.
    try {
        const uid = store?.activeId;
        const payload = uid ? store.workspaces?.[uid] : null;
        if (uid && payload && typeof window.__nerunaPersistWorkspace === 'function') {
            window.__nerunaPersistWorkspace(uid, payload);
        }
    } catch (error) {
        console.warn('Sinkronisasi cloud tertunda:', error);
    }

    if (broadcast && kanalSinkron) kanalSinkron.postMessage({ type: 'UPDATE_STORE' });
    if (typeof renderAll === 'function') renderAll();
}

window.addEventListener('storage', (e) => {
    if (e.key === SHARED_KEY && e.newValue) {
        try { store = JSON.parse(e.newValue); if (typeof renderAll === 'function') renderAll(); } catch {}
    }
});
if (kanalSinkron) kanalSinkron.onmessage = () => { store = muatStoreAman(); if (typeof renderAll === 'function') renderAll(); };

function gantiWorkspace(id) {
    if (store.workspaces[id] && id === sessionStorage.getItem(AUTH_SESSION_KEY)) { store.activeId = id; saveData(); }
}

function formatRupiah(num) {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(num || 0);
}

function toggleMenuDrawer(forceState = null) {
    const drawer = document.getElementById('nav-drawer');
    const backdrop = document.getElementById('nav-drawer-backdrop');
    if (!drawer || !backdrop) return;
    const buka = forceState !== null ? forceState : drawer.classList.contains('hidden');
    drawer.classList.toggle('hidden', !buka);
    backdrop.classList.toggle('hidden', !buka);
}

function switchTab(tab) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
    document.getElementById('tab-' + tab)?.classList.remove('hidden');
    document.querySelectorAll('.nav-btn').forEach(btn => btn.className = 'nav-btn w-full text-left px-3.5 py-2.5 rounded-xl text-[#6a3742] font-semibold');
    const active = document.getElementById('nav-' + tab);
    if (active) active.className = 'nav-btn w-full text-left px-3.5 py-2.5 rounded-xl bg-[#640a0a] text-white font-bold';
    toggleMenuDrawer(false);
}

function switchLaporanSub(subId) {
    document.querySelectorAll('.sublap-panel').forEach(el => el.classList.add('hidden'));
    document.getElementById('sublap-' + subId)?.classList.remove('hidden');
    document.querySelectorAll('.sublap-btn').forEach(btn => btn.className = 'sublap-btn px-4 py-2 rounded-full bg-white border border-[#640a0a]/20 text-[#6a3742] font-bold');
    const active = document.getElementById('subbtn-' + subId);
    if (active) active.className = 'sublap-btn px-4 py-2 rounded-full bg-[#640a0a] text-white font-bold';
}

function simpanNamaUsaha(inputId = 'nama-usaha') {
    const data = getData();
    const el = document.getElementById(inputId);
    if (el) { data.namaUsaha = el.value.trim(); saveData(); }
}

function simpanInfoPembayaran(e) {
    e.preventDefault();
    const data = getData();
    data.infoBayar.bankNama = (document.getElementById('bayar-bank-nama')?.value || 'BCA').trim();
    data.infoBayar.bankNoRek = (document.getElementById('bayar-bank-rek')?.value || '').trim();
    data.infoBayar.bankAtasNama = (document.getElementById('bayar-bank-an')?.value || data.namaUsaha || 'NERUNA').trim();
    data.infoBayar.qrisLabel = (document.getElementById('bayar-qris-label')?.value || 'QRIS NERUNA').trim();
    saveData();
    notifNeruna('Info pembayaran disimpan.', 'success');
}

function prosesFotoQris(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const scale = Math.min(1, 480 / img.width);
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            getData().infoBayar.qrisGambar = canvas.toDataURL('image/jpeg', 0.82);
            saveData();
        };
        img.src = reader.result;
    };
    reader.readAsDataURL(file);
}

function catatModalAwal() {
    const nominal = Number(prompt('Nominal setoran modal (Rp):') || 0);
    if (nominal <= 0) return;
    const metode = prompt('Metode (Bank / Kas):', 'Kas (Tunai)');
    getData().transaksi.unshift({
        id: Date.now(), tanggal: new Date().toISOString().split('T')[0], jenis: 'modal',
        metode: (metode || '').toLowerCase().includes('bank') ? 'Bank / Transfer / QRIS' : 'Kas (Tunai)',
        akun: 'Modal Pemilik', keterangan: 'Setoran Modal Usaha', nominal, hppTotal: 0
    });
    saveData();
}

function tambahPengeluaranAkun(e) {
    e.preventDefault();
    const data = getData();
    const tanggal = document.getElementById('pengeluaran-tanggal')?.value || new Date().toISOString().split('T')[0];
    const akun = document.getElementById('pengeluaran-akun')?.value || 'Beban Operasional';
    const metode = document.getElementById('pengeluaran-metode')?.value || 'Kas (Tunai)';
    const nominal = Number(document.getElementById('pengeluaran-nominal')?.value) || 0;
    const keterangan = (document.getElementById('pengeluaran-ket')?.value || '').trim() || akun;
    if (nominal <= 0) return notifNeruna('Nominal harus lebih dari 0.', 'error');
    const jenis = akun === 'Persediaan Bahan Baku' ? 'pembelian_bahan' : akun === 'Prive Pemilik' ? 'prive' : 'beban';
    data.transaksi.unshift({ id: Date.now(), tanggal, jenis, metode, akun, keterangan, nominal, hppTotal: 0 });
    document.getElementById('pengeluaran-nominal').value = 0;
    document.getElementById('pengeluaran-ket').value = '';
    saveData();
}

function exportData() {
    const data = getData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(data.namaUsaha || 'neruna').toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
}

function importData(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(reader.result);
            const cur = getData();
            store.workspaces[store.activeId] = { ...cur, ...parsed, email: cur.email, uid: cur.uid, terverifikasi: cur.terverifikasi };
            saveData();
        } catch { notifNeruna('Format JSON tidak valid.', 'error'); }
    };
    reader.readAsText(file);
}

function resetWorkspaceAktif() {
    const cur = getData();
    konfirmasiNeruna('Kosongkan Data Usaha', 'Kosongkan transaksi, stok, dan menu usaha ini?', () => {
        const fresh = buatUsahaKosong(cur.namaUsaha, cur.email, cur.uid, cur.terverifikasi);
        fresh.infoBayar = structuredClone(cur.infoBayar);
        store.workspaces[store.activeId] = fresh;
        saveData();
        notifNeruna('Data usaha dikosongkan.', 'info');
    });
}
