function hitungPenyusutan(a) {
    const perBulan = (a.nilai || 0) / Math.max(1, a.umurBulan || 12);
    const bln = Math.min(a.umurBulan || 12, a.bulanJalan || 1);
    return { perBulan: Math.round(perBulan), akumulasi: Math.round(perBulan * bln) };
}

function renderNotaHTML(data, ps) {
    const namaUsaha = data.namaUsaha || 'NERUNA';
    const itemsHtml = (ps.items || []).map(i => `
        <div class="flex justify-between gap-2 text-xs">
            <span>${i.nama} x${i.qty}${i.note ? ` <em class="text-[#6a3742]">(${i.note})</em>` : ''}</span>
            <span class="font-bold tabular-nums">${formatRupiah((i.hargaJual || 0) * (i.qty || 1))}</span>
        </div>
    `).join('');

    return `
        <div class="rounded-2xl border border-[#640a0a]/25 bg-[#FFFDFB] p-5 space-y-3 text-xs">
            <div class="flex justify-between items-start border-b border-dashed border-[#640a0a]/25 pb-3">
                <div>
                    <span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">LUNAS • NOTA DIGITAL</span>
                    <h3 class="font-editorial text-2xl font-bold text-[#640a0a] mt-1">${namaUsaha}</h3>
                    <p class="text-[11px] text-[#6a3742]">No. Nota: <strong>${ps.kodeOrder || ps.id}</strong> • ${ps.tanggal} ${ps.waktu || ''}</p>
                </div>
                <button type="button" onclick="tutupNotaPesanan()" class="px-2.5 py-1 rounded-full bg-[#F7E8EA] text-[#640a0a] font-bold">Tutup</button>
            </div>

            <div class="grid grid-cols-2 gap-2 text-[11px] bg-[#FDF8F5] p-3 rounded-xl border border-[#640a0a]/10">
                <div><span class="text-[#6a3742]">Pelanggan:</span> <strong class="block text-[#2A1619]">${ps.pelanggan}</strong></div>
                <div><span class="text-[#6a3742]">Layanan & Bayar:</span> <strong class="block text-[#2A1619]">${ps.layanan} • ${ps.metode}</strong></div>
                ${ps.refBayar ? `<div class="col-span-2"><span class="text-[#6a3742]">Catatan / Ref Bayar:</span> <strong class="text-[#640a0a]">${ps.refBayar}</strong></div>` : ''}
            </div>

            <div class="space-y-1.5 border-b border-[#640a0a]/15 pb-3">
                ${itemsHtml}
                ${ps.ongkir > 0 ? `<div class="flex justify-between text-[#6a3742]"><span>Ongkos Kirim</span><span class="font-bold tabular-nums">${formatRupiah(ps.ongkir)}</span></div>` : ''}
            </div>

            <div class="flex justify-between items-center text-sm font-extrabold text-[#640a0a]">
                <span>TOTAL DIBAYAR</span>
                <span class="tabular-nums">${formatRupiah(ps.total)}</span>
            </div>
            <p class="text-[10px] text-[#6a3742] text-center">Terima kasih telah berbelanja di ${namaUsaha}.</p>
        </div>
    `;
}

function renderAll() {
    const data = getData();
    if (typeof terapkanTemaUsaha === 'function') terapkanTemaUsaha();
    if (typeof renderPengaturanAkun === 'function') renderPengaturanAkun();
    const namaUsaha = data.namaUsaha || 'NERUNA';

    const orderKatalog = document.getElementById('order-katalog-list');
    if (orderKatalog) {
        const orderTitle = document.getElementById('order-nama-usaha');
        if (orderTitle) orderTitle.innerText = namaUsaha;

        const qrisLabelEl = document.getElementById('info-qris-label');
        const qrisImgWrap = document.getElementById('info-qris-img-wrap');
        if (qrisLabelEl) qrisLabelEl.innerText = data.infoBayar.qrisLabel || `QRIS ${namaUsaha}`;
        if (qrisImgWrap) {
            qrisImgWrap.innerHTML = data.infoBayar.qrisGambar
                ? `<img src="${data.infoBayar.qrisGambar}" alt="QRIS" class="w-36 h-36 object-contain mx-auto rounded-xl border border-[#640a0a]/15 bg-white p-1.5">`
                : `<div class="w-36 h-36 mx-auto rounded-xl border border-dashed border-[#640a0a]/30 bg-white flex flex-col items-center justify-center text-center p-2 text-[10px] text-[#6a3742]"><i data-lucide="qr-code" class="w-8 h-8 text-[#640a0a] mb-1"></i><span>QRIS ${namaUsaha}</span><span class="text-[9px] opacity-75">Bisa upload gambar QRIS di portal UMKM</span></div>`;
        }

        const tfInfoEl = document.getElementById('info-tf-detail');
        if (tfInfoEl) {
            tfInfoEl.innerHTML = `
                <div><strong>Bank:</strong> ${data.infoBayar.bankNama || 'BCA'}</div>
                <div><strong>No. Rekening:</strong> <span class="font-mono font-bold text-[#640a0a]">${data.infoBayar.bankNoRek || '1234567890'}</span></div>
                <div><strong>Atas Nama:</strong> ${data.infoBayar.bankAtasNama || namaUsaha}</div>
            `;
        }

        if (typeof toggleInfoBayarOrder === 'function') toggleInfoBayarOrder();

        const keyword = (document.getElementById('order-cari')?.value || '').toLowerCase();
        const katalogPublik = getKatalogPublik(data);
        orderKatalog.innerHTML = '';

        const filteredProduk = katalogPublik.filter(p => p.nama.toLowerCase().includes(keyword));
        if (filteredProduk.length === 0) {
            orderKatalog.innerHTML = `<div class="col-span-full p-8 text-center text-[#6a3742] border border-dashed border-[#640a0a]/25 rounded-2xl bg-[#FFFDFB]">Belum ada menu yang tersedia saat ini.</div>`;
        }

        filteredProduk.forEach((p, idx) => {
            const nomor = String(idx + 1).padStart(2, '0');
            const inCart = data.keranjang.find(k => k.prodId === p.id);
            const qtyCart = inCart ? inCart.qty : 0;

            const badgeHtml = p.badge
                ? `<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F7E8EA] text-[#640a0a]">${p.badge}</span>`
                : `<span></span>`;

            const imgHtml = p.foto
                ? `<img src="${p.foto}" alt="${p.nama}" class="w-full h-36 object-cover rounded-xl menu-img">`
                : `<div class="w-full h-36 rounded-xl bg-[#FDF8F5] border border-[#640a0a]/10 flex items-center justify-center text-[#6a3742]/60 menu-img"><i data-lucide="cookie" class="w-8 h-8"></i></div>`;

            const kontrolQty = qtyCart === 0
                ? `<button onclick="ubahQtyKeranjang(${p.id}, 1)" class="px-3.5 py-1.5 rounded-full bg-[#640a0a] text-white font-bold hover:bg-[#6a3742] btn-press">+ Tambah</button>`
                : `<div class="flex items-center gap-1.5">
                    <button onclick="ubahQtyKeranjang(${p.id}, -1)" class="w-7 h-7 rounded-full border border-[#640a0a]/30 font-extrabold text-[#640a0a] btn-press">-</button>
                    <span class="font-extrabold w-5 text-center text-[#640a0a] tabular-nums">${qtyCart}</span>
                    <button onclick="ubahQtyKeranjang(${p.id}, 1)" class="w-7 h-7 rounded-full bg-[#640a0a] text-white font-extrabold btn-press">+</button>
                   </div>`;

            orderKatalog.innerHTML += `
                <article class="menu-card rounded-2xl p-4 flex flex-col justify-between gap-3 anim-fade-up" style="animation-delay:${Math.min(idx * 60, 300)}ms">
                    <div>
                        <div class="flex justify-between items-center mb-2">
                            <span class="text-[11px] font-bold text-[#6a3742]">${nomor}</span>
                            ${badgeHtml}
                        </div>
                        <div class="overflow-hidden rounded-xl mb-3">
                            ${imgHtml}
                        </div>
                        <h3 class="font-bold text-sm text-[#2A1619]">${p.nama}</h3>
                        <p class="text-[11px] text-[#6a3742] mt-1 leading-relaxed line-clamp-2">${p.deskripsi || 'Disiapkan segar dengan racikan pilihan.'}</p>
                    </div>
                    <div class="flex justify-between items-center pt-2 border-t border-[#640a0a]/10">
                        <span class="font-extrabold text-sm text-[#640a0a] tabular-nums">${formatRupiah(p.hargaJual)}</span>
                        ${kontrolQty}
                    </div>
                </article>
            `;
        });

        const keranjangEl = document.getElementById('order-keranjang-items');
        keranjangEl.innerHTML = '';
        let subtotal = 0;
        let totalItemCount = 0;

        if (data.keranjang.length === 0) {
            keranjangEl.innerHTML = `<p class="text-[#6a3742]/70 text-center py-4">Keranjang masih kosong</p>`;
        } else {
            data.keranjang.forEach(k => {
                subtotal += k.hargaJual * k.qty;
                totalItemCount += k.qty;
                keranjangEl.innerHTML += `
                    <div class="py-2 space-y-1.5 anim-fade-up">
                        <div class="flex justify-between items-center">
                            <span class="font-bold text-[#640a0a]">${k.nama} <span class="text-[#6a3742]">x${k.qty}</span></span>
                            <span class="font-bold tabular-nums">${formatRupiah(k.hargaJual * k.qty)}</span>
                        </div>
                        <input type="text" value="${k.note || ''}" onchange="ubahCatatanItem(${k.prodId}, this.value)" placeholder="Catatan item (contoh: tidak terlalu manis)..." class="w-full px-2.5 py-1 text-[11px] bg-[#FDF8F5] border border-[#640a0a]/15 rounded-lg">
                    </div>
                `;
            });
        }

        const layanan = document.getElementById('order-layanan')?.value || 'Ambil Sendiri';
        const ongkir = layanan === 'Pesan Antar' ? (Number(document.getElementById('order-ongkir')?.value) || 0) : 0;
        document.getElementById('order-badge-qty').innerText = `${totalItemCount} item`;
        document.getElementById('order-subtotal').innerText = formatRupiah(subtotal);
        document.getElementById('order-ongkir-text').innerText = formatRupiah(ongkir);
        document.getElementById('order-total-bayar').innerText = formatRupiah(subtotal + ongkir);

        const statusWrap = document.getElementById('order-status-pesanan');
        if (statusWrap) {
            if (data.pesanan.length === 0) {
                statusWrap.innerHTML = `<p class="text-xs text-[#6a3742]">Belum ada pesanan aktif.</p>`;
            } else {
                statusWrap.innerHTML = data.pesanan.slice(0, 5).map(ps => {
                    const badge = ps.lunas
                        ? `<span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">Lunas</span>`
                        : `<span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">Menunggu Bayar</span>`;
                    const aksi = ps.lunas
                        ? `<button type="button" onclick="bukaNotaPesanan(${ps.id})" class="px-3 py-1 rounded-full bg-[#640a0a] text-white font-bold text-[11px]">Lihat Nota</button>`
                        : `<button type="button" onclick="konfirmasiPembayaranPembeli(${ps.id})" class="px-3 py-1 rounded-full bg-[#640a0a] text-white font-bold text-[11px]">Konfirmasi Bayar (${ps.metode})</button>`;

                    return `
                        <div class="p-3.5 rounded-2xl bg-[#FDF8F5] border border-[#640a0a]/15 flex flex-wrap justify-between items-center gap-3 text-xs">
                            <div class="space-y-0.5">
                                <div class="flex items-center gap-2">
                                    <strong class="text-[#640a0a]">${ps.kodeOrder || '#' + ps.id}</strong>
                                    ${badge}
                                    <span class="text-[11px] text-[#6a3742]">• ${ps.metode}</span>
                                </div>
                                <p class="text-[#2A1619] font-semibold">${ps.pelanggan} — <span class="tabular-nums font-extrabold text-[#640a0a]">${formatRupiah(ps.total)}</span></p>
                                <p class="text-[11px] text-[#6a3742]">Status: ${ps.status}</p>
                            </div>
                            <div>${aksi}</div>
                        </div>
                    `;
                }).join('');
            }
        }
const notaWrap = document.getElementById('order-nota-panel');
        if (notaWrap) {
            const psNota = data.pesanan.find(p => p.id === notaAktifId && p.lunas);
            notaWrap.innerHTML = psNota ? renderNotaHTML(data, psNota) : '';
            notaWrap.classList.toggle('hidden', !psNota);
        }

        if (window.lucide) lucide.createIcons();
        return;
    }

    perbaruiStatusGerbangUmkm();
    if (!isPortalUmkmTerbuka()) {
        if (window.lucide) lucide.createIcons();
        return;
    }

    const tbodyKatalog = document.getElementById('tabel-kelola-katalog');
    if (tbodyKatalog) {
        const katalogTitle = document.getElementById('katalog-nama-usaha');
        if (katalogTitle) katalogTitle.innerText = namaUsaha;

        const katalogNamaInput = document.getElementById('katalog-nama-input');
        if (katalogNamaInput) katalogNamaInput.value = data.namaUsaha || '';

        const totalPesanan = data.pesanan.length;
        const pesananLunas = data.pesanan.filter(p => p.lunas).length;
        const pesananMenunggu = totalPesanan - pesananLunas;
        const omzetPesanan = data.pesanan.filter(p => p.lunas).reduce((s, p) => s + (Number(p.total) || 0), 0);

        if (document.getElementById('katalog-stat-total')) document.getElementById('katalog-stat-total').innerText = totalPesanan;
        if (document.getElementById('katalog-stat-menunggu')) document.getElementById('katalog-stat-menunggu').innerText = pesananMenunggu;
        if (document.getElementById('katalog-stat-lunas')) document.getElementById('katalog-stat-lunas').innerText = pesananLunas;
        if (document.getElementById('katalog-stat-omzet')) document.getElementById('katalog-stat-omzet').innerText = formatRupiah(omzetPesanan);

        if (document.getElementById('bayar-bank-nama')) document.getElementById('bayar-bank-nama').value = data.infoBayar.bankNama || 'BCA';
        if (document.getElementById('bayar-bank-rek')) document.getElementById('bayar-bank-rek').value = data.infoBayar.bankNoRek || '';
        if (document.getElementById('bayar-bank-an')) document.getElementById('bayar-bank-an').value = data.infoBayar.bankAtasNama || namaUsaha;
        if (document.getElementById('bayar-qris-label')) document.getElementById('bayar-qris-label').value = data.infoBayar.qrisLabel || '';

        const tbodyOrderKatalog = document.getElementById('tabel-pesanan-katalog');
        if (tbodyOrderKatalog) {
            tbodyOrderKatalog.innerHTML = '';
            if (data.pesanan.length === 0) {
                tbodyOrderKatalog.innerHTML = `<tr><td colspan="5" class="px-4 py-5 text-center text-[#6a3742]">Belum ada pesanan masuk dari pembeli.</td></tr>`;
            }
            data.pesanan.slice(0, 8).forEach(ps => {
                const ringkas = (ps.items || []).map(i => `${i.nama} x${i.qty}`).join(', ');
                const statusBadge = ps.lunas
                    ? `<span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">Lunas</span>`
                    : `<span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">Menunggu</span>`;
                const aksi = ps.lunas
                    ? `<span class="text-[11px] text-emerald-800 font-bold">Nota Terbit</span>`
                    : `<button onclick="prosesPembayaranPesanan(${ps.id})" class="px-3 py-1 rounded-full bg-[#640a0a] text-white font-bold text-[11px]">Konfirmasi Lunas</button>`;

                tbodyOrderKatalog.innerHTML += `
                    <tr>
                        <td class="px-4 py-2.5 font-mono font-bold text-[#640a0a]">${ps.kodeOrder || '#' + ps.id}</td>
                        <td class="px-4 py-2.5"><div class="font-bold">${ps.pelanggan} <span class="text-[10px] text-[#6a3742]">(${ps.metode})</span></div><div class="text-[11px] text-[#6a3742]">${ringkas}</div></td>
                        <td class="px-4 py-2.5 text-right font-extrabold tabular-nums">${formatRupiah(ps.total)}</td>
                        <td class="px-4 py-2.5 text-center">${statusBadge}</td>
                        <td class="px-4 py-2.5 text-center">${aksi}</td>
                    </tr>
                `;
            });
        }

        tbodyKatalog.innerHTML = '';
        if (data.produk.length === 0) {
            tbodyKatalog.innerHTML = `<tr><td colspan="5" class="px-4 py-6 text-center text-[#6a3742]">Belum ada menu di katalog. Tambahkan menu baru di form kiri.</td></tr>`;
        }
        data.produk.forEach((p, idx) => {
            const nomor = String(idx + 1).padStart(2, '0');
            const thumb = p.foto
                ? `<img src="${p.foto}" alt="${p.nama}" class="w-11 h-11 rounded-lg object-cover border border-[#640a0a]/15 shrink-0">`
                : `<div class="w-11 h-11 rounded-lg bg-[#FDF8F5] border border-[#640a0a]/15 flex items-center justify-center text-[#6a3742]/60 shrink-0"><i data-lucide="cookie" class="w-4 h-4"></i></div>`;

            tbodyKatalog.innerHTML += `
                <tr>
                    <td class="px-4 py-3 font-bold text-[#6a3742]">${nomor}</td>
                    <td class="px-4 py-3">
                        <div class="flex items-center gap-3">
                            ${thumb}
                            <div>
                                <div class="font-bold text-[#2A1619]">${p.nama} ${p.badge ? `<span class="ml-1 px-2 py-0.5 rounded-full bg-[#F7E8EA] text-[#640a0a] text-[10px]">${p.badge}</span>` : ''}</div>
                                <div class="text-[11px] text-[#6a3742] line-clamp-1">${p.deskripsi || 'Tanpa deskripsi'}</div>
                            </div>
                        </div>
                    </td>
                    <td class="px-4 py-3 text-right font-extrabold text-[#640a0a] tabular-nums">${formatRupiah(p.hargaJual)}</td>
                    <td class="px-4 py-3 text-center font-bold tabular-nums">${p.stok} unit</td>
                    <td class="px-4 py-3 text-center whitespace-nowrap space-x-1">
                        <button onclick="editProdukKatalog(${p.id})" class="px-3 py-1 rounded-full border border-[#640a0a]/25 text-[#640a0a] font-bold hover:bg-[#F7E8EA] transition">Edit</button>
                        <button onclick="hapusProdukKatalog(${p.id})" class="px-3 py-1 rounded-full bg-rose-50 text-rose-700 font-bold hover:bg-rose-100 transition">Hapus</button>
                    </td>
                </tr>
            `;
        });

        if (window.lucide) lucide.createIcons();
        return;
    }

    const selectWs = document.getElementById('select-workspace');
    if (!selectWs) return;

    selectWs.innerHTML = '';
    Object.entries(store.workspaces).forEach(([id, ws], idx) => {
        if (!ws.terverifikasi || !ws.email) return;
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = ws.namaUsaha || `Ruang Usaha ${idx + 1}`;
        opt.selected = id === store.activeId;
        selectWs.appendChild(opt);
    });

    document.getElementById('workspace-info').innerText = `Usaha aktif: ${namaUsaha} • Email: ${data.email || '-'}`;
    document.getElementById('nama-usaha').value = data.namaUsaha || '';
    ['lap-nama-1', 'lap-nama-2', 'lap-nama-3', 'lap-nama-4'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerText = namaUsaha;
    });

    const selectBahan = document.getElementById('bom-pilih-bahan');
    const tbodyBahan = document.getElementById('tabel-bahan');
    selectBahan.innerHTML = '';
    tbodyBahan.innerHTML = '';

    let nilaiBahan = 0;
    data.bahan.forEach(b => {
        const nilaiItem = Math.round(b.stok * b.hargaSatuan);
        nilaiBahan += nilaiItem;
        selectBahan.innerHTML += `<option value="${b.id}">${b.nama} (${b.stok} ${b.satuan})</option>`;
        tbodyBahan.innerHTML += `
            <tr>
                <td class="px-4 py-2 font-semibold">${b.nama}</td>
                <td class="px-4 py-2 text-right tabular-nums">${b.stok} ${b.satuan}</td>
                <td class="px-4 py-2 text-right tabular-nums">${formatRupiah(b.hargaSatuan)}</td>
                <td class="px-4 py-2 text-right font-bold tabular-nums">${formatRupiah(nilaiItem)}</td>
                <td class="px-4 py-2 text-center whitespace-nowrap space-x-1">
                    <button onclick="editBahanBaku(${b.id})" class="px-2 py-0.5 rounded-full border border-[#640a0a]/25 text-[#640a0a] font-bold hover:bg-[#F7E8EA]">Edit</button>
                    <button onclick="hapusBahanBaku(${b.id})" class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold hover:bg-rose-100">Hapus</button>
                </td>
            </tr>
        `;
    });

    const tbodyProd = document.getElementById('tabel-produk-bom');
    tbodyProd.innerHTML = '';
    let nilaiProduk = 0;
    data.produk.forEach(p => {
        nilaiProduk += p.stok * p.hppUnit;
        tbodyProd.innerHTML += `
            <tr>
                <td class="px-4 py-2 font-semibold">${p.nama} ${p.badge ? `<span class="ml-1 px-2 py-0.5 rounded-full bg-[#F7E8EA] text-[#640a0a] text-[10px]">${p.badge}</span>` : ''}</td>
                <td class="px-4 py-2 text-right tabular-nums">${formatRupiah(p.hppUnit)}</td>
                <td class="px-4 py-2 text-right font-bold tabular-nums">${formatRupiah(p.hargaJual)}</td>
                <td class="px-4 py-2 text-center font-bold tabular-nums">${p.stok}</td>
                <td class="px-4 py-2 text-center whitespace-nowrap space-x-1">
                    <button onclick="produksiDariBahan(${p.id})" class="px-2.5 py-1 rounded-full bg-[#F7E8EA] text-[#640a0a] font-bold hover:bg-[#640a0a] hover:text-white transition">+ Stok</button>
                    <button onclick="editProdukKatalog(${p.id})" class="px-2 py-1 rounded-full border border-[#640a0a]/20 text-[#6a3742] font-bold hover:bg-[#FDF8F5]">Edit</button>
                    <button onclick="hapusProdukKatalog(${p.id})" class="px-2 py-1 rounded-full bg-rose-50 text-rose-700 font-bold hover:bg-rose-100">Hapus</button>
                </td>
            </tr>
        `;
    });

    const tbodyAset = document.getElementById('tabel-aset');
    tbodyAset.innerHTML = '';
    let totalHargaAset = 0;
    let totalPenyusutan = 0;
    let totalNilaiBukuAset = 0;
    data.aset.forEach(a => {
        const { akumulasi } = hitungPenyusutan(a);
        const buku = Math.max(0, (a.nilai || 0) - akumulasi);
        totalHargaAset += a.nilai || 0;
        totalPenyusutan += akumulasi;
        totalNilaiBukuAset += buku;
        tbodyAset.innerHTML += `
            <tr>
                <td class="px-4 py-2 font-semibold">${a.nama}</td>
                <td class="px-4 py-2 text-right tabular-nums">${formatRupiah(a.nilai)}</td>
                <td class="px-4 py-2 text-right text-rose-700 tabular-nums">(${formatRupiah(akumulasi)})</td>
                <td class="px-4 py-2 text-right font-bold tabular-nums">${formatRupiah(buku)}</td>
                <td class="px-4 py-2 text-center whitespace-nowrap space-x-1">
                    <button onclick="editAset(${a.id})" class="px-2 py-0.5 rounded-full border border-[#640a0a]/25 text-[#640a0a] font-bold hover:bg-[#F7E8EA]">Edit</button>
                    <button onclick="hapusAset(${a.id})" class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold hover:bg-rose-100">Hapus</button>
                </td>
            </tr>
        `;
    });

    let kasTunai = 0;
    let saldoBank = 0;
    let totalPendapatan = 0;
    let totalHpp = 0;
    let totalBeban = 0;
    let totalModal = 0;
    let totalPrive = 0;
    let totalKeluarStok = 0;
    const rincianBeban = {};

    const tbodyJurnal = document.getElementById('tabel-jurnal');
    tbodyJurnal.innerHTML = '';

    data.transaksi.forEach(t => {
        const isBank = (t.metode || '').toLowerCase().includes('bank');
        const masuk = t.jenis === 'penjualan' || t.jenis === 'modal';
        const keluar = t.jenis === 'beban' || t.jenis === 'pembelian_bahan' || t.jenis === 'prive';

        if (masuk) {
            if (isBank) saldoBank += t.nominal;
            else kasTunai += t.nominal;
        }
        if (keluar) {
            if (isBank) saldoBank -= t.nominal;
            else kasTunai -= t.nominal;
        }

        if (t.jenis === 'penjualan') {
            totalPendapatan += t.nominal;
            totalHpp += t.hppTotal || 0;
        } else if (t.jenis === 'beban') {
            totalBeban += t.nominal;
            rincianBeban[t.akun || 'Beban Operasional'] = (rincianBeban[t.akun || 'Beban Operasional'] || 0) + t.nominal;
        } else if (t.jenis === 'modal') {
            totalModal += t.nominal;
        } else if (t.jenis === 'prive') {
            totalPrive += t.nominal;
        } else if (t.jenis === 'pembelian_bahan') {
            totalKeluarStok += t.nominal;
        }

        let debit = isBank ? 'Bank / Transfer / QRIS' : 'Kas (Tunai)';
        let kredit = t.akun || 'Pendapatan Penjualan';
        if (keluar) {
            debit = t.akun || 'Beban Operasional';
            kredit = isBank ? 'Bank / Transfer / QRIS' : 'Kas (Tunai)';
        }

        tbodyJurnal.innerHTML += `
            <tr>
                <td class="px-4 py-2">${t.tanggal}</td>
                <td class="px-4 py-2"><div class="font-bold">${debit}</div><div class="text-[#6a3742] pl-3">${kredit} — ${t.keterangan}</div></td>
                <td class="px-4 py-2 text-right font-bold tabular-nums">${formatRupiah(t.nominal)}</td>
                <td class="px-4 py-2 text-right font-bold tabular-nums">${formatRupiah(t.nominal)}</td>
                <td class="px-4 py-2 text-center whitespace-nowrap space-x-1">
                    <button onclick="editTransaksiJurnal(${t.id})" class="px-2 py-0.5 rounded-full border border-[#640a0a]/25 text-[#640a0a] font-bold hover:bg-[#F7E8EA]">Edit</button>
                    <button onclick="hapusTransaksiJurnal(${t.id})" class="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold hover:bg-rose-100">Hapus</button>
                </td>
            </tr>
        `;
    });
const tbodyPesanan = document.getElementById('tabel-pesanan-masuk');
    tbodyPesanan.innerHTML = '';
    data.pesanan.forEach(ps => {
        const ringkas = ps.items.map(i => `${i.nama} x${i.qty}${i.note ? ` (${i.note})` : ''}`).join(', ');
        const aksi = ps.lunas
            ? `<span class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">Lunas</span> <button onclick="bukaNotaPesanan(${ps.id})" class="px-2 py-1 rounded-full bg-[#F7E8EA] text-[#640a0a] font-bold ml-1">Nota</button>`
            : `<button onclick="prosesPembayaranPesanan(${ps.id})" class="px-3 py-1 rounded-full bg-[#640a0a] text-white font-bold">Proses & Terbitkan Nota</button>`;
        tbodyPesanan.innerHTML += `
            <tr>
                <td class="px-4 py-2">${ps.tanggal}</td>
                <td class="px-4 py-2 font-bold">${ps.pelanggan} <span class="text-[10px] text-[#6a3742]">(${ps.layanan || 'Ambil Sendiri'})</span></td>
                <td class="px-4 py-2">${ringkas}${ps.catatanUmum ? `<div class="text-[10px] text-[#6a3742]">Catatan: ${ps.catatanUmum}</div>` : ''}</td>
                <td class="px-4 py-2">${ps.metode}${ps.refBayar ? `<div class="text-[10px] text-[#6a3742]">Ref: ${ps.refBayar}</div>` : ''}</td>
                <td class="px-4 py-2 text-right font-bold tabular-nums">${formatRupiah(ps.total)}</td>
                <td class="px-4 py-2 text-center whitespace-nowrap">${aksi}</td>
            </tr>
        `;
    });

    const notaIndexWrap = document.getElementById('index-nota-panel');
    if (notaIndexWrap) {
        const psNota = data.pesanan.find(p => p.id === notaAktifId && p.lunas);
        notaIndexWrap.innerHTML = psNota ? renderNotaHTML(data, psNota) : '';
        notaIndexWrap.classList.toggle('hidden', !psNota);
    }

    const totalKasBank = kasTunai + saldoBank;
    const totalPersediaan = nilaiBahan + nilaiProduk;
    const labaKotor = totalPendapatan - totalHpp;
    const labaBersih = labaKotor - totalBeban - totalPenyusutan;
    const totalAset = totalKasBank + totalPersediaan + totalNilaiBukuAset;
    const modalPersediaanAwal = totalPersediaan + totalHpp - totalKeluarStok;
    const modalAkhir = totalModal + modalPersediaanAwal + totalHargaAset + labaBersih - totalPrive;

    const akunUtama = [
        { kode: '1-100', nama: 'Kas (Tunai)', kelompok: 'Aset Lancar', saldo: kasTunai },
        { kode: '1-110', nama: 'Bank / Transfer / QRIS', kelompok: 'Aset Lancar', saldo: saldoBank },
        { kode: '1-120', nama: 'Persediaan Bahan & Menu', kelompok: 'Aset Lancar', saldo: totalPersediaan },
        { kode: '1-200', nama: 'Aset Tetap (Nilai Buku)', kelompok: 'Aset Tetap', saldo: totalNilaiBukuAset },
        { kode: '1-210', nama: 'Akumulasi Penyusutan Aset', kelompok: 'Kontra Aset', saldo: -totalPenyusutan },
        { kode: '3-100', nama: 'Modal Pemilik', kelompok: 'Ekuitas', saldo: modalAkhir },
        { kode: '4-100', nama: 'Pendapatan Penjualan', kelompok: 'Pendapatan', saldo: totalPendapatan },
        { kode: '5-100', nama: 'Beban Pokok Penjualan (HPP)', kelompok: 'Harga Pokok', saldo: totalHpp },
        { kode: '6-100', nama: 'Beban Operasional & Penyusutan', kelompok: 'Beban', saldo: totalBeban + totalPenyusutan }
    ];

    const tbodyAkun = document.getElementById('tabel-akun-utama');
    tbodyAkun.innerHTML = '';
    akunUtama.forEach(ak => {
        tbodyAkun.innerHTML += `
            <tr>
                <td class="px-5 py-2.5 font-mono font-bold text-[#6a3742]">${ak.kode}</td>
                <td class="px-5 py-2.5 font-bold text-[#640a0a]">${ak.nama}</td>
                <td class="px-5 py-2.5 text-[#6a3742]">${ak.kelompok}</td>
                <td class="px-5 py-2.5 text-right font-bold tabular-nums">${formatRupiah(ak.saldo)}</td>
            </tr>
        `;
    });

    document.getElementById('dash-kas-total').innerText = formatRupiah(totalKasBank);
    document.getElementById('dash-kas-rinci').innerText = `Kas: ${formatRupiah(kasTunai)} | Bank/QRIS: ${formatRupiah(saldoBank)}`;
    document.getElementById('dash-persediaan').innerText = formatRupiah(totalPersediaan);
    document.getElementById('dash-persediaan-rinci').innerText = `Bahan: ${formatRupiah(nilaiBahan)} | Menu: ${formatRupiah(nilaiProduk)}`;
    document.getElementById('dash-pendapatan').innerText = formatRupiah(totalPendapatan);
    document.getElementById('dash-hpp').innerText = `HPP Terjual: ${formatRupiah(totalHpp)}`;
    document.getElementById('dash-laba').innerText = formatRupiah(labaBersih);
    document.getElementById('dash-aset').innerText = `Total Aset: ${formatRupiah(totalAset)}`;

    document.getElementById('lap-penjualan').innerText = formatRupiah(totalPendapatan);
    document.getElementById('lap-hpp').innerText = `(${formatRupiah(totalHpp)})`;
    document.getElementById('lap-laba-kotor').innerText = formatRupiah(labaKotor);
    document.getElementById('lap-penyusutan').innerText = `(${formatRupiah(totalPenyusutan)})`;
    document.getElementById('lap-laba-bersih').innerText = formatRupiah(labaBersih);

    const divBeban = document.getElementById('lap-rincian-beban');
    divBeban.innerHTML = '';
    Object.entries(rincianBeban).forEach(([k, v]) => {
        divBeban.innerHTML += `<div class="flex justify-between"><span>${k}</span><span class="tabular-nums">(${formatRupiah(v)})</span></div>`;
    });

    document.getElementById('pm-modal-disetor').innerText = formatRupiah(totalModal);
    document.getElementById('pm-modal-stok').innerText = formatRupiah(modalPersediaanAwal);
    document.getElementById('pm-modal-aset').innerText = formatRupiah(totalHargaAset);
    document.getElementById('pm-laba').innerText = formatRupiah(labaBersih);
    document.getElementById('pm-prive').innerText = `(${formatRupiah(totalPrive)})`;
    document.getElementById('pm-modal-akhir').innerText = formatRupiah(modalAkhir);

    document.getElementById('neraca-kas').innerText = formatRupiah(totalKasBank);
    document.getElementById('neraca-persediaan').innerText = formatRupiah(totalPersediaan);
    document.getElementById('neraca-aset-buku').innerText = formatRupiah(totalNilaiBukuAset);
    document.getElementById('neraca-total-aset').innerText = formatRupiah(totalAset);
    document.getElementById('neraca-modal-akhir').innerText = formatRupiah(modalAkhir);
    document.getElementById('neraca-total-ekuitas').innerText = formatRupiah(modalAkhir);

    document.getElementById('ak-masuk-jual').innerText = formatRupiah(totalPendapatan);
    document.getElementById('ak-keluar-stok').innerText = `(${formatRupiah(totalKeluarStok)})`;
    document.getElementById('ak-keluar-beban').innerText = `(${formatRupiah(totalBeban)})`;
    document.getElementById('ak-masuk-modal').innerText = formatRupiah(totalModal);
    document.getElementById('ak-keluar-prive').innerText = `(${formatRupiah(totalPrive)})`;
    document.getElementById('ak-saldo-kas').innerText = formatRupiah(totalKasBank);

    document.getElementById('calk-konten').innerHTML = `
        <div class="p-4 rounded-2xl bg-[#FDF8F5] border border-[#640a0a]/15 leading-relaxed"><p class="font-bold text-[#640a0a] mb-1">1. Dasar & Akun Utama</p><p>Mencakup Kas, Bank/QRIS, Persediaan, Aset Tetap, Modal, Pendapatan, HPP, dan Beban.</p></div>
        <div class="p-4 rounded-2xl bg-[#FDF8F5] border border-[#640a0a]/15 leading-relaxed"><p class="font-bold text-[#640a0a] mb-1">2. Pembayaran & Nota</p><p>Nota pesanan terbit setelah pembayaran (QRIS, Transfer Bank, atau Cash) lunas dan tercatat.</p></div>
        <div class="p-4 rounded-2xl bg-[#FDF8F5] border border-[#640a0a]/15 leading-relaxed"><p class="font-bold text-[#640a0a] mb-1">3. Penyusutan Aset Tetap</p><p>Penyusutan garis lurus per bulan manfaat; akumulasi penyusutan saat ini ${formatRupiah(totalPenyusutan)}.</p></div>
    `;

    const lapPers = document.getElementById('lap-tabel-persediaan');
    lapPers.innerHTML = '';
    data.bahan.forEach(b => {
        lapPers.innerHTML += `<tr><td class="px-4 py-2.5 font-semibold">${b.nama}</td><td class="px-4 py-2.5">Bahan Baku</td><td class="px-4 py-2.5 text-right tabular-nums">${b.stok} ${b.satuan}</td><td class="px-4 py-2.5 text-right tabular-nums">${formatRupiah(b.hargaSatuan)}</td><td class="px-4 py-2.5 text-right font-bold tabular-nums">${formatRupiah(Math.round(b.stok * b.hargaSatuan))}</td></tr>`;
    });
    data.produk.forEach(p => {
        lapPers.innerHTML += `<tr><td class="px-4 py-2.5 font-semibold">${p.nama}</td><td class="px-4 py-2.5">Produk Jadi</td><td class="px-4 py-2.5 text-right tabular-nums">${p.stok} unit</td><td class="px-4 py-2.5 text-right tabular-nums">${formatRupiah(p.hppUnit)}</td><td class="px-4 py-2.5 text-right font-bold tabular-nums">${formatRupiah(p.stok * p.hppUnit)}</td></tr>`;
    });

    const lapSusut = document.getElementById('lap-tabel-penyusutan');
    lapSusut.innerHTML = '';
    data.aset.forEach(a => {
        const { perBulan, akumulasi } = hitungPenyusutan(a);
        const buku = Math.max(0, (a.nilai || 0) - akumulasi);
        lapSusut.innerHTML += `<tr><td class="px-4 py-2.5 font-semibold">${a.nama}</td><td class="px-4 py-2.5 text-right tabular-nums">${formatRupiah(a.nilai)}</td><td class="px-4 py-2.5 text-right tabular-nums">${formatRupiah(perBulan)}</td><td class="px-4 py-2.5 text-right text-rose-700 font-bold tabular-nums">(${formatRupiah(akumulasi)})</td><td class="px-4 py-2.5 text-right font-bold tabular-nums">${formatRupiah(buku)}</td></tr>`;
    });

    if (window.lucide) lucide.createIcons();
}

if (typeof renderDraftResep === 'function') renderDraftResep();
renderAll();
