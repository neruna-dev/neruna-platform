const SHARED_KEY = 'neruna_umkm_v2';
const AUTH_SESSION_KEY = 'neruna_active_session_v2';
const kanalSinkron = ('BroadcastChannel' in window) ? new BroadcastChannel('neruna_sync_channel') : null;

const FIREBASE_API_KEY = 'AIzaSyDWyl8YKQPycjmjRlk95I40Y1bHL4hdLkQ';
const FIREBASE_PROJECT_ID = 'neruna-b6b94';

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
        keranjang: [],
        tema: 'sage',
        daftarAkun: [
            { id: 'akun_beban_umum', nama: 'Beban Operasional', jenis: 'beban', aktif: true },
            { id: 'akun_listrik', nama: 'Beban Listrik, Air & Internet', jenis: 'beban', aktif: true },
            { id: 'akun_promosi', nama: 'Beban Promosi & Pengiriman', jenis: 'beban', aktif: true },
            { id: 'akun_perlengkapan', nama: 'Beban Kemasan & Perlengkapan', jenis: 'beban', aktif: true },
            { id: 'akun_persediaan', nama: 'Persediaan Bahan Baku', jenis: 'pembelian_bahan', aktif: true },
            { id: 'akun_prive', nama: 'Prive Pemilik', jenis: 'prive', aktif: true }
        ]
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
        ws.infoBayar = { bankNama: 'BCA', bankNoRek: '1234567890', bankAtasNama: ws.namaUsaha || 'NERUNA UMKM', qrisLabel: 'QRIS NERUNA OFFICIAL', qrisGambar: '' };
    }
    if (!Array.isArray(ws.daftarAkun)) ws.daftarAkun = buatUsahaKosong('').daftarAkun;
    if (!ws.tema) ws.tema = 'sage';
    ['keranjang', 'pesanan', 'bahan', 'produk', 'aset', 'transaksi'].forEach(k => {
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
        else if (msg.includes('OPERATION_NOT_ALLOWED')) indo = 'Aktifkan Email/Password di Firebase Console 鈫� Authentication 鈫� Sign-in method.';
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
            btn.className = `py-2 rounded-full text-xs font-bold ${aktif ? 'bg-[#640a0a] text-white' : 'bg-[#F7E8EA] text-[#640a0a]'}`;
        }
        if (panel) panel.classList.toggle('hidden', m !== modeGerbangAktif);
    });
}

function saveData(broadcast = true) {
    try { localStorage.setItem(SHARED_KEY, JSON.stringify(store)); }
    catch { alert('Penyimpanan browser penuh.'); }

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
    alert('Info pembayaran disimpan.');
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
    if (nominal <= 0) return alert('Nominal harus > 0.');
    const konfigurasiAkun = getDaftarAkun().find(a => a.nama === akun && a.aktif !== false);
    const jenis = konfigurasiAkun?.jenis || 'beban';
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
        } catch { alert('Format JSON tidak valid.'); }
    };
    reader.readAsText(file);
}

function resetWorkspaceAktif() {
    const cur = getData();
    if (!confirm('Kosongkan transaksi, stok, dan menu usaha ini?')) return;
    const fresh = buatUsahaKosong(cur.namaUsaha, cur.email, cur.uid, cur.terverifikasi);
    fresh.infoBayar = structuredClone(cur.infoBayar);
    store.workspaces[store.activeId] = fresh;
    saveData();
}


// ======================================================
// PENGATURAN AKUN DAN TEMA PER WORKSPACE
// ======================================================
function getDaftarAkun() { return getData().daftarAkun || []; }

function renderPengaturanAkun() {
    const data = getData();
    const select = document.getElementById('pengeluaran-akun');
    if (select) {
        const current = select.value;
        select.innerHTML = '';
        data.daftarAkun.filter(a => a.aktif !== false).forEach(a => {
            const option = document.createElement('option');
            option.value = a.nama; option.textContent = a.nama; select.appendChild(option);
        });
        if ([...select.options].some(o => o.value === current)) select.value = current;
    }
    const list = document.getElementById('daftar-akun-kustom');
    if (list) {
        list.innerHTML = '';
        data.daftarAkun.forEach(a => {
            const row = document.createElement('div');
            row.className = 'flex items-center justify-between gap-2 rounded-xl border border-[#640a0a]/10 bg-white px-3 py-2';
            const info = document.createElement('div'); info.className = 'min-w-0';
            const name = document.createElement('p'); name.className = 'font-bold text-[#2A1619] text-[11px] break-words'; name.textContent = a.nama;
            const type = document.createElement('p'); type.className = 'text-[10px] text-[#6a3742]'; type.textContent = a.jenis === 'prive' ? 'Prive pemilik' : a.jenis === 'pembelian_bahan' ? 'Pembelian persediaan' : 'Beban';
            info.append(name, type);
            const actions = document.createElement('div'); actions.className = 'flex shrink-0 gap-1';
            const edit = document.createElement('button'); edit.type = 'button'; edit.className = 'px-2 py-1 rounded-lg bg-[#F7E8EA] text-[#640a0a] text-[10px] font-bold'; edit.textContent = 'Ubah'; edit.onclick = () => ubahAkunUsaha(a.id);
            const toggle = document.createElement('button'); toggle.type = 'button'; toggle.className = 'px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[10px] font-bold';
            const pernahDipakai = data.transaksi.some(t => t.akun === a.nama);
            toggle.textContent = a.aktif === false ? 'Aktifkan' : (pernahDipakai ? 'Arsipkan' : 'Hapus');
            toggle.onclick = () => nonaktifkanAkunUsaha(a.id);
            actions.append(edit, toggle); row.append(info, actions); list.appendChild(row);
        });
    }
    const theme = document.getElementById('tema-usaha'); if (theme) theme.value = data.tema || 'sage';
}

function tambahAkunUsaha(e) {
    e.preventDefault();
    const nama = (document.getElementById('akun-baru-nama')?.value || '').trim();
    const jenis = document.getElementById('akun-baru-jenis')?.value || 'beban';
    if (!nama) return;
    if (getDaftarAkun().some(a => a.nama.toLowerCase() === nama.toLowerCase())) return alert('Nama akun sudah digunakan.');
    getData().daftarAkun.push({ id: 'akun_' + Date.now(), nama, jenis, aktif: true });
    document.getElementById('akun-baru-nama').value = ''; saveData();
}

function ubahAkunUsaha(id) {
    const akun = getDaftarAkun().find(a => a.id === id); if (!akun) return;
    const nama = prompt('Nama akun:', akun.nama); if (nama === null) return;
    const clean = nama.trim(); if (!clean) return alert('Nama akun tidak boleh kosong.');
    if (getDaftarAkun().some(a => a.id !== id && a.nama.toLowerCase() === clean.toLowerCase())) return alert('Nama akun sudah digunakan.');
    const lama = akun.nama; akun.nama = clean;
    // Keep journal history readable when an account is renamed.
    getData().transaksi.forEach(t => { if (t.akun === lama) t.akun = clean; });
    saveData();
}

function nonaktifkanAkunUsaha(id) {
    const data = getData();
    const index = data.daftarAkun.findIndex(a => a.id === id);
    if (index < 0) return;
    const akun = data.daftarAkun[index];
    if (akun.aktif === false) { akun.aktif = true; saveData(); return; }
    const pernahDipakai = data.transaksi.some(t => t.akun === akun.nama);
    if (pernahDipakai) {
        if (!confirm(`Akun \"${akun.nama}\" sudah dipakai transaksi. Arsipkan agar tidak muncul untuk transaksi baru? Riwayat tetap disimpan.`)) return;
        akun.aktif = false;
    } else {
        if (!confirm(`Hapus akun \"${akun.nama}\"?`)) return;
        data.daftarAkun.splice(index, 1);
    }
    saveData();
}

function ubahTemaUsaha(tema) {
    const allowed = ['sage', 'lavender', 'peach', 'sky', 'rose'];
    getData().tema = allowed.includes(tema) ? tema : 'sage';
    saveData();
}

function terapkanTemaUsaha() {
    const themes = {
        sage: { brand:'#587A58', muted:'#63765F', soft:'#E8F0E3', bg:'#F7F8F1', card:'#FFFDF8', ink:'#27352A' },
        lavender: { brand:'#7866A8', muted:'#766D8D', soft:'#EEEAF8', bg:'#F8F6FC', card:'#FFFFFF', ink:'#302A3D' },
        peach: { brand:'#C46F59', muted:'#956B60', soft:'#F9E8E1', bg:'#FCF7F3', card:'#FFFEFC', ink:'#3A2B27' },
        sky: { brand:'#4D7E9D', muted:'#637D8C', soft:'#E5F0F6', bg:'#F5F9FB', card:'#FFFFFF', ink:'#263743' },
        rose: { brand:'#A65F78', muted:'#896A77', soft:'#F6E8EE', bg:'#FCF7F9', card:'#FFFEFE', ink:'#382932' }
    };
    const t = themes[getData().tema] || themes.sage;
    document.documentElement.style.setProperty('--brand', t.brand);
    document.documentElement.style.setProperty('--muted', t.muted);
    document.documentElement.style.setProperty('--soft', t.soft);
    document.documentElement.style.setProperty('--page', t.bg);
    document.documentElement.style.setProperty('--surface', t.card);
    document.documentElement.style.setProperty('--ink', t.ink);
    document.body.style.backgroundColor = t.bg; document.body.style.color = t.ink;
    let style = document.getElementById('neruna-theme-overrides');
    if (!style) { style = document.createElement('style'); style.id = 'neruna-theme-overrides'; document.head.appendChild(style); }
    const rules = {
      'bg-[#640a0a]': `background-color:${t.brand} !important`, 'text-[#640a0a]': `color:${t.brand} !important`,
      'border-[#640a0a]/20': `border-color:${t.brand}33 !important`, 'border-[#640a0a]/25': `border-color:${t.brand}40 !important`,
      'border-[#640a0a]/15': `border-color:${t.brand}26 !important`, 'border-[#640a0a]/10': `border-color:${t.brand}1a !important`,
      'bg-[#F7E8EA]': `background-color:${t.soft} !important`, 'bg-[#F7E8EA]/60': `background-color:${t.soft}99 !important`,
      'bg-[#F7E8EA]/50': `background-color:${t.soft}80 !important`, 'hover\:bg\-[#F7E8EA\]': `background-color:${t.soft} !important`,
      'bg-[#FDF8F5]': `background-color:${t.bg} !important`, 'bg-[#FFFDFB]': `background-color:${t.card} !important`,
      'text-[#6a3742]': `color:${t.muted} !important`, 'text-[#2A1619]': `color:${t.ink} !important`
    };
    style.textContent = Object.entries(rules).map(([c, rule]) => `[class~="${c.replaceAll('"','\\"')}"]{${rule}}`).join('\n') + ` body{background:${t.bg};color:${t.ink}} .soft-card{background:${t.card};border-color:${t.brand}24}`;
}
