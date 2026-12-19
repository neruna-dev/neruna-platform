# NERUNA — Fondasi Autentikasi & Database (v1)

Paket ini merapikan fondasi dari file NERUNA yang dikirim: autentikasi pemilik UMKM, pemulihan/sinkronisasi workspace, pemisahan data privat dan data toko publik, serta API autentikasi pelanggan.

## Struktur folder

```text
neruna-foundation/
├── index.html
├── katalog.html
├── order.html
├── firestore.rules
├── storage.rules
└── js/
    ├── firebase-config.js
    ├── store.js
    ├── bom.js
    └── laporan.js
```

Semua halaman memakai satu modul Firebase di `js/firebase-config.js`. Jangan membuat salinan Firebase config lain di folder root.

## Perbaikan utama

1. Menghapus potongan `<script>` bersarang/duplikat pada `index.html` yang membuat modul JavaScript tidak bisa diparse.
2. Menyatukan referensi Firebase ke `./js/firebase-config.js`.
3. Menghapus `Promise.race` timeout 8 detik pada registrasi. Timeout sebelumnya dapat menampilkan status verifikasi padahal proses Firebase masih berjalan.
4. Menggunakan Firebase Auth modular untuk daftar, login, verifikasi email, dan logout pemilik UMKM.
5. Setelah login, workspace dipulihkan dari Firestore terlebih dahulu. Data lokal hanya dipakai sebagai sumber migrasi awal bila data cloud belum ada.
6. Perubahan workspace disimpan ke `localStorage` sebagai cache dan dikirim ke Firestore dengan debounce.
7. Data privat akuntansi disimpan di `workspaces/{uid}/appData/utama`; katalog publik dipisahkan ke `publicStores/{slug}`.
8. Foto produk dan QRIS berupa data URL dipindahkan ke Firebase Storage sebelum disimpan ke Firestore.
9. Menambahkan fungsi Auth pelanggan dan penyimpanan riwayat pesanan per akun pelanggan.
10. Mengubah sumber produk katalog agar membaca `data.produk` terlebih dahulu, sesuai struktur data pada `bom.js`.

## Struktur database

```text
workspaces/{ownerUid}
  - profil pemilik dan identitas usaha
  appData/utama
    - payload: data akuntansi, bahan, produk, aset, transaksi, jurnal, dan pengaturan
  pesanan/{orderId}
    - detail pesanan yang dapat dibaca pemilik toko dan pelanggan terkait

publicStores/{slug}
  - ownerUid, namaUsaha, slug, infoPembayaran, produkKatalog

customers/{customerUid}
  - profil pelanggan
  pesanan/{orderId}
    - salinan ringkas riwayat pesanan milik pelanggan

Firebase Storage
  workspaces/{ownerUid}/assets/{fileName}
    - foto produk dan gambar QRIS
```

## Langkah pemasangan Firebase

1. Pastikan Email/Password aktif di **Firebase Console → Authentication → Sign-in method**.
2. Tambahkan domain produksi ke **Authentication → Settings → Authorized domains**. Tambahkan domain custom NERUNA dan domain preview yang dipakai saat pengujian.
3. Salin isi `firestore.rules` ke **Firestore Database → Rules**, lalu Publish.
4. Salin isi `storage.rules` ke **Storage → Rules**, lalu Publish.
5. Pastikan Firebase Storage sudah diaktifkan pada project `neruna-b6b94`.
6. Deploy folder dan file dengan struktur yang sama. Jika memakai domain sendiri di atas hosting statis, arahkan DNS/domain ke hosting yang dipilih.

## Catatan penting sebelum produksi

- `apiKey` pada Firebase Web Config adalah konfigurasi publik, bukan pengganti Security Rules. Keamanan data harus ditegakkan oleh Firestore Rules dan Storage Rules.
- Fungsi pesanan sekarang mensyaratkan `auth.currentUser`; pelanggan anonim tidak dapat membuat pesanan. Namun UI login/daftar pelanggan dan listener riwayat pelanggan pada `order.html` masih perlu disambungkan ke fungsi `daftarPelangganFirebase`, `loginPelangganFirebase`, dan `pantauPesananPelanggan` sebelum halaman order dipakai pelanggan.
- `order.html` versi awal masih memiliki alur riwayat pesanan yang mengambil daftar pesanan toko lalu memfilter di browser. Jangan gunakan alur itu untuk pelanggan; ganti dengan query `customers/{uid}/pesanan` melalui `pantauPesananPelanggan` agar data pelanggan lain tidak dikirim ke browser.
- Pembayaran tetap manual: pelanggan mengunggah bukti, penjual memverifikasi. Hanya pemilik toko yang dapat mengubah status pesanan menjadi `Lunas` menurut rules.
- Ongkir `ceil` belum diimplementasikan dalam paket fondasi ini; itu bagian tahap integrasi checkout setelah autentikasi pelanggan selesai.
- Uji di Firebase project milikmu sebelum deploy publik. File ini belum melakukan deployment dan belum dapat menguji kredensial/Rules live dari percakapan.


## Catatan perbaikan v1.1
- File JavaScript halaman katalog dimuat dari `./js/` sesuai struktur folder repository.
- Registrasi mengirim email verifikasi sebelum mencoba menyimpan profil Firestore. Jika penyimpanan profil gagal karena Rules, login setelah verifikasi akan mencoba memulihkan profil.
- Upload gambar ke Firebase Storage dinonaktifkan sementara karena proyek masih menggunakan Spark dan bucket belum diaktifkan. Gambar data URL tetap disimpan sementara; kompres gambar agar dokumen Firestore tidak melebihi batas 1 MiB.
