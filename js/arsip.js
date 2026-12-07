/*
 * arsip.js — Arsip Debitur & Dokumen Scan.
 * Loan Admin menginput data debitur, jaminan, dan dokumen scan.
 * Bagian Legal dan Direksi melihat dokumen di kiri dan form di kanan (baca saja).
 * Dimuat setelah app.js. Memakai helper dari window.ELOAN.
 */
(function () {
  'use strict';

  const E = window.ELOAN;
  const $ = E.$, esc = E.esc, st = E.st;
  const enc = encodeURIComponent;
  const MAX = 10 * 1024 * 1024;
  const MIME_EXT = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png' };
  const MIME_OK = ['application/pdf', 'image/jpeg', 'image/png'];

  const S = {
    data: null, arsipId: '', q: '', halaman: 1,
    jEdit: null,
    jaminanAktif: '',
    pvUrl: '', pvMime: '', pvNama: ''
  };

  function opsi(obj, pilih, label) {
    return '<option value="">' + esc(label) + '</option>' + Object.keys(obj).map(function (k) {
      return '<option value="' + esc(k) + '"' + (pilih === k ? ' selected' : '') + '>' + esc(obj[k]) + '</option>';
    }).join('');
  }
  function fmtKb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function mimeDari(f) {
    if (f.type) return f.type;
    const ext = String(f.name.split('.').pop() || '').toLowerCase();
    return MIME_EXT[ext] || '';
  }
  function isAdmin() { return !!st.me && st.me.role === 'LOAN_ADMIN'; }
  function bolehLihat() { return !!st.me && ['LOAN_ADMIN', 'LEGAL', 'DIREKSI'].indexOf(st.me.role) >= 0; }
  function bisaUbah() { return !!(S.data && S.data.bisaUbah); }

  // ---------- Routing ----------
  function route(hash) {
    if (!bolehLihat()) {
      $('#view').innerHTML = E.kosong('Modul ini hanya untuk Loan Admin, Bagian Legal, dan Direksi.');
      return;
    }
    let bag = '';
    try { bag = decodeURIComponent(hash.replace(/^#\/arsip\/?/, '')); } catch (e) { bag = ''; }
    if (!bag) return viewList();
    if (bag === 'baru') return viewBaru();
    return viewDetail(bag);
  }

  // ---------- Daftar arsip ----------
  async function viewList() {
    $('#view').innerHTML =
      '<div class="page-head"><div><h1>Arsip Debitur &amp; Dokumen Scan</h1>' +
      '<p class="sub">' + (isAdmin()
        ? 'Input data debitur, data jaminan, dan dokumen scan.'
        : 'Mode pemeriksaan: lihat dan periksa dokumen (baca saja).') + '</p></div>' +
      '<div class="actions">' + (isAdmin() ? '<a class="btn primary" href="#/arsip/baru">+ Arsip Debitur Baru</a>' : '') + '</div></div>' +
      '<section class="card"><div class="filters">' +
      '<input id="aQ" placeholder="Cari nama debitur, rekening, PK, atau ID arsip…" value="' + esc(S.q) + '">' +
      '<button class="btn primary" id="aCari">Cari</button></div>' +
      '<div id="aTbl"><div class="skeleton" style="width:80%"></div></div></section>';

    const cari = function () { S.q = $('#aQ').value.trim(); S.halaman = 1; muatList(); };
    $('#aCari').onclick = cari;
    $('#aQ').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); cari(); } });
    muatList();
  }

  async function muatList() {
    const r = await API.panggil('arsipDaftar', { q: S.q, halaman: S.halaman });
    if (!r.success) return E.gagal(r);
    $('#aTbl').innerHTML = tabelList(r.items) +
      '<div class="pager"><span>' + r.total + ' arsip · halaman ' + r.halaman + ' dari ' + r.halamanTotal + '</span>' +
      '<span class="actions"><button class="btn sm" id="aPrev"' + (r.halaman <= 1 ? ' disabled' : '') + '>‹ Sebelumnya</button>' +
      '<button class="btn sm" id="aNext"' + (r.halaman >= r.halamanTotal ? ' disabled' : '') + '>Berikutnya ›</button></span></div>';
    const p = $('#aPrev'), n = $('#aNext');
    if (p) p.onclick = function () { S.halaman--; muatList(); };
    if (n) n.onclick = function () { S.halaman++; muatList(); };
  }

  function tabelList(items) {
    if (!items.length) {
      return E.kosong('Belum ada arsip debitur.' + (isAdmin() ? ' Klik "+ Arsip Debitur Baru" untuk memulai.' : ''));
    }
    return '<div class="table-wrap" style="margin-top:12px"><table><thead><tr>' +
      '<th>ID arsip</th><th>Debitur</th><th>Rekening</th><th>Pengajuan tertaut</th>' +
      '<th class="num">Dokumen</th><th>Kelengkapan wajib</th><th>Diperbarui</th><th></th></tr></thead><tbody>' +
      items.map(function (a) {
        const tautan = a.pengajuanId
          ? '<a href="#/pengajuan/' + enc(a.pengajuanId) + '">' + esc(a.pengajuanId) + '</a>'
          : '<span class="muted">Belum tertaut</span>';
        const pct = a.wajibTotal ? Math.round(a.wajibTerisi / a.wajibTotal * 100) : 0;
        return '<tr><td class="num">' + esc(a.id) + '</td>' +
          '<td class="item-cell">' + esc(a.nama) + '<small>' + (a.jenis === 'BADAN_USAHA' ? 'Badan Usaha' : 'Perorangan') + ' · ' + statusTeks(a.statusPersetujuan) + '</small></td>' +
          '<td class="num">' + esc(a.rekening || '-') + '</td><td>' + tautan + '</td>' +
          '<td class="num">' + a.jumlahDokumen + '</td>' +
          '<td><b class="num">' + a.wajibTerisi + ' / ' + a.wajibTotal + '</b>' +
          '<div class="progress" style="min-width:90px"><i style="width:' + pct + '%"></i></div></td>' +
          '<td class="num">' + esc(a.diperbaruiAt || a.dibuatAt) + '</td>' +
          '<td><a class="btn sm" href="#/arsip/' + enc(a.id) + '">Buka</a></td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  // ---------- Form data debitur ----------
  function formDebitur(a) {
    a = a || {};
    return '<div class="grid-form">' +
      '<label class="field full"><span>Nama debitur / entitas usaha *</span><input id="dNama" maxlength="120" value="' + esc(a.nama || '') + '"></label>' +
      '<label class="field"><span>Jenis debitur *</span><select id="dJenis">' +
      '<option value="PERORANGAN"' + ((a.jenis || 'PERORANGAN') === 'PERORANGAN' ? ' selected' : '') + '>Perorangan</option>' +
      '<option value="BADAN_USAHA"' + (a.jenis === 'BADAN_USAHA' ? ' selected' : '') + '>Badan Usaha</option></select></label>' +
      '<label class="field"><span>No. rekening</span><input id="dRek" maxlength="40" value="' + esc(a.rekening || '') + '"></label>' +
      '<label class="field"><span>No. perjanjian kredit (PK)</span><input id="dPk" maxlength="60" value="' + esc(a.pk || '') + '"></label>' +
      '<label class="field"><span>NIK / NPWP</span><input id="dIdent" maxlength="40" value="' + esc(a.identitas || '') + '"></label>' +
      '<input type="hidden" id="dPengajuan" value="' + esc(a.pengajuanId || '') + '">' +
      '<div class="field full"><span>Tautan pengajuan AO (opsional)</span>' +
      '<p id="dTaut" style="margin:4px 0">' + (a.pengajuanId ? esc(a.pengajuanId) : '<span class="muted">Belum tertaut</span>') + '</p>' +
      '<small>Otomatis tertaut bila nomor rekening sama dengan satu pengajuan. Anda juga dapat memilih dari daftar berikut.</small></div>' +
      '<div class="field full"><span>Pengajuan yang cocok (rekening atau nama sama)</span>' +
      '<div id="dCocok"><span class="muted">Isi nama atau rekening untuk mencari.</span></div></div>' +
      '</div>';
  }

  function bacaDebitur() {
    return {
      namaDebitur: $('#dNama').value.trim(),
      jenisDebitur: $('#dJenis').value,
      noRekening: $('#dRek').value.trim(),
      noPk: $('#dPk').value.trim(),
      noIdentitas: $('#dIdent').value.trim(),
      pengajuanId: $('#dPengajuan').value
    };
  }

  function pasangCocok() {
    const picu = async function () {
      const nama = $('#dNama').value.trim(), rek = $('#dRek').value.trim();
      const box = $('#dCocok');
      if (!box || (!nama && !rek)) return;
      const r = await API.panggil('arsipCocok', { nama: nama, rekening: rek });
      if (!$('#dCocok')) return;
      if (!r.success) return E.gagal(r);
      if (!r.items.length) {
        box.innerHTML = '<span class="muted">Tidak ada pengajuan dengan rekening atau nama yang sama. Arsip tetap dapat disimpan tanpa tautan.</span>';
        return;
      }
      box.innerHTML = r.items.map(function (p) {
        return '<div class="cocok-row"><span><b>' + esc(p.id) + '</b> · ' + esc(p.nama) + ' · rek ' + esc(p.rekening || '-') +
          ' <span class="muted">(' + esc(p.alasan) + ', tahap ' + esc(p.tahap) + ')</span></span>' +
          '<button type="button" class="btn sm" data-taut="' + esc(p.id) + '">Tautkan</button></div>';
      }).join('');
      box.querySelectorAll('[data-taut]').forEach(function (b) {
        b.onclick = function () {
          $('#dPengajuan').value = b.dataset.taut;
          $('#dTaut').textContent = b.dataset.taut;
        };
      });
    };
    $('#dNama').addEventListener('change', picu);
    $('#dRek').addEventListener('change', picu);
  }

  // ---------- Arsip baru ----------
  function viewBaru() {
    if (!isAdmin()) { $('#view').innerHTML = E.kosong('Hanya Loan Admin yang dapat membuat arsip baru.'); return; }
    $('#view').innerHTML =
      '<div class="page-head"><div><h1>Arsip Debitur Baru</h1>' +
      '<p class="sub">Data diinput oleh Loan Admin. Tautan ke pengajuan AO bersifat opsional.</p></div></div>' +
      '<section class="card" style="display:grid;gap:14px">' + formDebitur({}) +
      '<div class="actions" style="justify-content:flex-end"><a class="btn ghost" href="#/arsip">Batal</a>' +
      '<button class="btn primary" id="btnBuatArsip">Simpan dan buka arsip</button></div></section>';
    pasangCocok();
    $('#btnBuatArsip').onclick = async function () {
      const v = bacaDebitur();
      if (!v.namaDebitur) return E.toast('Nama debitur wajib diisi.', 'error');
      E.loading(true);
      const r = await API.panggil('arsipSimpan', v);
      E.loading(false);
      if (!r.success) return E.gagal(r);
      E.toast('Arsip ' + r.id + ' dibuat.' + (r.tertaut ? ' Tertaut ke ' + r.tertaut + '.' : ''));
      location.hash = '#/arsip/' + enc(r.id);
    };
  }

  // ---------- Detail arsip (split-screen) ----------
  async function viewDetail(id) {
    if (S.arsipId !== id) {
      if (S.pvUrl) URL.revokeObjectURL(S.pvUrl);
      S.pvUrl = ''; S.jEdit = null; S.jaminanAktif = '';
    }
    S.arsipId = id;
    $('#view').innerHTML = '<div class="page-head"><div><a href="#/arsip" class="muted">← Arsip debitur</a>' +
      '<h1 style="margin-top:6px">Memuat…</h1></div></div><div class="card"><div class="skeleton" style="width:70%"></div></div>';
    const r = await API.panggil('arsipDetail', { id: id });
    if (!r.success) { $('#view').innerHTML = E.kosong(r.message); return; }
    S.data = r;
    if (!r.jaminan.some(function (j) { return j.id === S.jaminanAktif; })) {
      S.jaminanAktif = r.jaminan[0] ? r.jaminan[0].id : '';
    }
    render();
  }

  function statusTeks(s) {
    return { MENUNGGU: 'Menunggu Direksi', DISETUJUI: 'Disetujui Direksi', DIKEMBALIKAN: 'Revisi dari Direksi' }[s || ''] || 'Belum diajukan';
  }

  function bannerStatus(a) {
    const s = a.statusPersetujuan;
    if (s === 'MENUNGGU') return '<div class="note warn">Menunggu persetujuan Direksi (diajukan oleh ' + esc(a.diajukanOleh) + ', ' + esc(a.diajukanAt) + '). Arsip dikunci sementara.</div>';
    if (s === 'DISETUJUI') return '<div class="note info">Disetujui Direksi oleh ' + esc(a.diputuskanOleh) + ' pada ' + esc(a.diputuskanAt) + '. Arsip terkunci.</div>';
    if (s === 'DIKEMBALIKAN') return '<div class="note warn"><b>Dikembalikan Direksi untuk revisi.</b> ' + esc(a.catatanPersetujuan) + '<br>Perbaiki dokumen atau data, lalu ajukan kembali.</div>';
    return isAdmin()
      ? '<div class="note info">Setelah dokumen selesai diinput, ajukan arsip ini ke Direksi.</div>'
      : '<div class="note info">Arsip belum diajukan ke Direksi.</div>';
  }

  function render() {
    const d = S.data, a = d.arsip, ubah = bisaUbah();
    const tautan = d.pengajuan
      ? '<a href="#/pengajuan/' + enc(d.pengajuan.id) + '">' + esc(d.pengajuan.id) + '</a> · ' + esc(d.pengajuan.nama) +
        ' <span class="tag">' + esc(d.pengajuan.tahap) + '</span>'
      : '<span class="muted">Belum tertaut ke pengajuan AO</span>';
    const aksi = (ubah ? '<button class="btn" id="btnUbahDebitur">Ubah data debitur</button>' : '') +
      (d.bisaAjukan ? '<button class="btn primary" id="btnAjukanDireksi">Ajukan ke Direksi</button>' : '') +
      (d.bisaPutuskan ? '<button class="btn danger" id="btnRevisiArsip">Kembalikan untuk revisi</button>' +
        '<button class="btn primary" id="btnSetujuiArsip">Setujui</button>' : '');
    $('#view').innerHTML =
      '<div class="page-head"><div><a href="#/arsip" class="muted">← Arsip debitur</a>' +
      '<h1 style="margin-top:6px">' + esc(a.nama) + '</h1>' +
      '<p class="sub">' + esc(a.id) + ' · ' + (a.jenis === 'BADAN_USAHA' ? 'Badan Usaha' : 'Perorangan') +
      ' · Rek. ' + esc(a.rekening || '-') + '</p></div>' +
      '<div class="actions">' + aksi + '</div></div>' +
      (!ubah && !isAdmin() ? '<div class="mode-baca">Mode pemeriksaan: dokumen dan data dapat dilihat, tidak dapat diubah.</div>' : '') +
      '<div class="note info" style="margin:12px 0">Pengajuan AO: ' + tautan + '</div>' +
      '<div style="margin-bottom:12px">' + bannerStatus(a) + '</div>' +
      '<div class="split arsip-split">' +
      '<section class="card viewer-col"><div class="card-h"><h2>Pratinjau dokumen</h2>' +
      '<span class="tag">' + d.dokumen.length + ' berkas</span></div><div class="preview" id="pvBox"></div></section>' +
      '<section class="card" id="kanan">' + bagianKanan() + '</section></div>';
    renderPratinjau();
  }

  function renderKanan() { $('#kanan').innerHTML = bagianKanan(); }

  function bagianKanan() {
    const a = S.data.arsip;
    const baris = [
      ['Nama', a.nama], ['Jenis', a.jenis === 'BADAN_USAHA' ? 'Badan Usaha' : 'Perorangan'],
      ['No. rekening', a.rekening || '-'], ['No. PK', a.pk || '-'], ['NIK / NPWP', a.identitas || '-'],
      ['Dibuat oleh', (a.dibuatOleh || '-') + ' · ' + (a.dibuatAt || '-')],
      ['Terakhir diubah', a.diperbaruiOleh ? a.diperbaruiOleh + ' · ' + a.diperbaruiAt : '-']
    ];
    return '<h2>Data debitur</h2><dl class="ringkas">' +
      baris.map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') +
      '</dl>' + bagianJaminan() + bagianDokumen();
  }

  function bagianJaminan() {
    const d = S.data, ubah = bisaUbah();
    const kartu = d.jaminan.length
      ? d.jaminan.map(function (j) {
        return '<div class="jaminan-card"><div class="card-h" style="margin-bottom:6px"><b>' + esc(j.jenisLabel) + '</b>' +
          (ubah ? '<button class="ghost sm" data-ubah-jaminan="' + esc(j.id) + '">Ubah</button>' : '') + '</div>' +
          '<dl class="ringkas">' + [
            ['No. sertipikat / BPKB / rangka', j.nomor || '-'], ['Pemilik', j.pemilik || '-'],
            ['Nilai taksasi', j.nilai ? E.rp(j.nilai) : '-'], ['Alamat / lokasi', j.alamat || '-'],
            ['Keterangan', j.keterangan || '-']
          ].map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') +
          '</dl></div>';
      }).join('')
      : E.kosong('Belum ada data jaminan.');
    let html = '<h2 class="mt">Data jaminan</h2>' + kartu;
    if (ubah && S.jEdit === null) html += '<div class="actions" style="margin-top:10px"><button class="btn" id="btnTambahJaminan">+ Tambah jaminan</button></div>';
    if (ubah && S.jEdit !== null) html += formJaminan();
    return html;
  }

  function formJaminan() {
    const baru = S.jEdit === 'BARU';
    const j = baru ? {} : (S.data.jaminan.find(function (x) { return x.id === S.jEdit; }) || {});
    return '<div class="card" style="margin-top:12px;background:#F8FAFF"><h3>' + (baru ? 'Tambah jaminan' : 'Ubah data jaminan') + '</h3>' +
      '<div class="grid-form">' +
      '<label class="field"><span>Jenis jaminan *</span><select id="jJenis">' + opsi(S.data.jenisJaminan, j.jenis, 'Pilih jenis jaminan') + '</select></label>' +
      '<label class="field"><span>No. sertipikat / BPKB / rangka</span><input id="jNomor" maxlength="60" value="' + esc(j.nomor || '') + '"></label>' +
      '<label class="field"><span>Nama pemilik jaminan</span><input id="jPemilik" maxlength="120" value="' + esc(j.pemilik || '') + '"></label>' +
      '<label class="field"><span>Nilai taksasi (Rp)</span><input id="jNilai" inputmode="numeric" autocomplete="off" value="' + esc(E.fmtRp(j.nilai || '')) + '"></label>' +
      '<label class="field full"><span>Alamat / lokasi jaminan</span><textarea id="jAlamat" maxlength="300">' + esc(j.alamat || '') + '</textarea></label>' +
      '<label class="field full"><span>Keterangan</span><input id="jKet" maxlength="200" value="' + esc(j.keterangan || '') + '"></label>' +
      '</div><div class="actions" style="justify-content:flex-end;margin-top:12px">' +
      '<button class="btn ghost" id="btnBatalJaminan">Batal</button>' +
      '<button class="btn primary" id="btnSimpanJaminan">Simpan jaminan</button></div></div>';
  }

  function bagianDokumen() {
    const d = S.data, ubah = bisaUbah();
    const dokSlot = function (kode) { return d.dokumen.filter(function (x) { return x.slot === kode; }); };
    const wajib = d.slot.filter(function (s) { return s.sifat === 'WAJIB'; });
    const terisi = wajib.filter(function (s) { return dokSlot(s.kode).length > 0; }).length;
    const pct = wajib.length ? Math.round(terisi / wajib.length * 100) : 0;

    let html = '<h2 class="mt">Dokumen scan</h2>' +
      '<div style="display:grid;gap:6px;margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:13px">' +
      '<span>Kelengkapan dokumen wajib</span><b class="num">' + terisi + ' / ' + wajib.length + ' (' + pct + '%)</b></div>' +
      '<div class="progress"><i style="width:' + pct + '%"></i></div></div>';

    if (ubah && d.jaminan.length > 1) {
      html += '<div class="field" style="margin-bottom:10px"><span>Upload untuk jaminan</span><select id="pilihJaminan">' +
        d.jaminan.map(function (j) {
          return '<option value="' + esc(j.id) + '"' + (j.id === S.jaminanAktif ? ' selected' : '') + '>' +
            esc(j.jenisLabel) + ' · ' + esc(j.nomor || j.id) + '</option>';
        }).join('') + '</select></div>';
    }

    ['K1', 'K2', 'K3'].forEach(function (kat) {
      const slots = d.slot.filter(function (s) { return s.kat === kat; });
      const wj = slots.filter(function (s) { return s.sifat === 'WAJIB'; });
      const tj = wj.filter(function (s) { return dokSlot(s.kode).length > 0; }).length;
      html += '<details class="kat" open><summary><b>' + esc(d.kategori[kat]) + '</b>' +
        '<span class="tag">' + tj + ' / ' + wj.length + ' wajib</span></summary><div class="kat-body">' +
        slots.map(function (s) { return slotHtml(s, dokSlot(s.kode), ubah); }).join('') + '</div></details>';
    });

    const custom = {};
    d.dokumen.filter(function (x) { return x.kategori === 'K4'; }).forEach(function (x) {
      (custom[x.namaItem] = custom[x.namaItem] || []).push(x);
    });
    const namaItems = Object.keys(custom);
    html += '<details class="kat" open><summary><b>' + esc(d.kategori.K4) + '</b>' +
      '<span class="tag">' + namaItems.length + ' item</span></summary><div class="kat-body">' +
      (ubah ? '<div class="actions" style="justify-content:space-between;align-items:center">' +
        '<span class="muted">Tambahkan dokumen di luar daftar standar.</span>' +
        '<button class="btn primary sm" id="btnTambahLain">+ Tambah Item Dokumen Lainnya</button></div>' : '') +
      (namaItems.length ? namaItems.map(function (n) { return itemLainHtml(n, custom[n], ubah); }).join('') : E.kosong('Belum ada dokumen tambahan.')) +
      '</div></details>';
    return html;
  }

  function slotHtml(s, files, ubah) {
    const ada = files.length > 0;
    const status = ada
      ? '<span class="pill pill-ok">Sudah Diupload (' + files.length + ' berkas)</span>'
      : '<span class="pill ' + (s.sifat === 'WAJIB' ? 'pill-bad' : 'pill-draft') + '">Belum Diupload</span>';
    return '<div class="slot-row"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-start">' +
      '<div class="slot-info"><b>' + esc(s.nama) + '</b><small>' + (s.sifat === 'WAJIB' ? 'Wajib' : 'Opsional') +
      (s.catatan ? ' · ' + esc(s.catatan) : '') + '</small></div>' + status + '</div>' +
      berkasHtml(files, ubah) +
      (ubah ? dropHtml(s.kode, '', 'Tarik & lepas atau pilih berkas (PDF, JPG, PNG)') : '') + '</div>';
  }

  function itemLainHtml(nama, files, ubah) {
    return '<div class="slot-row"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">' +
      '<div class="slot-info"><b>' + esc(nama) + '</b><small>Dokumen tambahan</small></div>' +
      '<span class="pill pill-ok">Sudah Diupload (' + files.length + ' berkas)</span></div>' +
      berkasHtml(files, ubah) +
      (ubah ? dropHtml('K4-LAIN', nama, 'Tambah berkas untuk item ini') : '') + '</div>';
  }

  function berkasHtml(files, ubah) {
    if (!files.length) return '';
    return '<ul class="berkas-list">' + files.map(function (f) {
      return '<li><span>' + esc(f.nama) + ' <small class="muted">' + fmtKb(f.ukuran) + ' · ' + esc(f.at) + '</small></span>' +
        '<span class="actions"><button class="btn sm" data-pv="' + esc(f.id) + '" data-nama="' + esc(f.nama) + '" data-mime="' + esc(f.mime) + '">Preview</button>' +
        (ubah ? '<button class="ghost sm danger-txt" data-hapus-dok="' + esc(f.id) + '" data-nama="' + esc(f.nama) + '">Hapus</button>' : '') +
        '</span></li>';
    }).join('') + '</ul>';
  }

  function dropHtml(slot, item, teks) {
    return '<label class="dropzone sm" data-drop data-slot="' + esc(slot) + '" data-item="' + esc(item) + '">' +
      esc(teks) + '<br><b>pilih berkas</b><input type="file" multiple accept=".pdf,.jpg,.jpeg,.png" hidden></label>';
  }

  // ---------- Pratinjau (panel kiri) ----------
  async function lihatBerkas(id, nama, mime) {
    E.loading(true);
    const r = await API.panggil('arsipFile', { dokumenId: id });
    E.loading(false);
    if (!r.success) return E.gagal(r);
    if (S.pvUrl) URL.revokeObjectURL(S.pvUrl);
    const bin = atob(r.base64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    S.pvMime = r.mime || mime;
    S.pvNama = r.nama || nama;
    S.pvUrl = URL.createObjectURL(new Blob([bytes], { type: S.pvMime }));
    renderPratinjau();
  }

  function tutupPratinjau() {
    if (S.pvUrl) URL.revokeObjectURL(S.pvUrl);
    S.pvUrl = '';
    renderPratinjau();
  }

  function renderPratinjau() {
    const box = $('#pvBox');
    if (!box) return;
    if (!S.pvUrl) {
      box.innerHTML = '<span class="muted" style="padding:24px;text-align:center">Pilih tombol <b>Preview</b> pada berkas di sebelah kanan untuk menampilkannya di sini.</span>';
      return;
    }
    const isi = S.pvMime.indexOf('image/') === 0
      ? '<img alt="' + esc(S.pvNama) + '" src="' + S.pvUrl + '">'
      : '<iframe title="' + esc(S.pvNama) + '" src="' + S.pvUrl + '"></iframe>';
    box.innerHTML = '<div class="pv-head"><b>' + esc(S.pvNama) + '</b><button class="ghost sm" data-pv-tutup>Tutup</button></div>' + isi;
  }

  // ---------- Unggah & hapus berkas ----------
  async function unggah(slot, namaItem, files) {
    if (!files.length) return;
    for (const f of files) {
      const mime = mimeDari(f);
      if (MIME_OK.indexOf(mime) < 0) return E.toast('"' + f.name + '" tidak didukung. Gunakan PDF, JPG, atau PNG.', 'error');
      if (f.size > MAX) return E.toast('"' + f.name + '" melebihi 10 MB.', 'error');
    }
    E.loading(true);
    try {
      for (const f of files) {
        const base64 = await E.bacaBerkas(f);
        const r = await API.panggil('arsipUnggah', {
          arsipId: S.arsipId, jaminanId: S.jaminanAktif || '', slot: slot, namaItem: namaItem || '',
          namaFile: f.name, mime: mimeDari(f), base64: base64
        });
        if (!r.success) { E.loading(false); return E.gagal(r); }
      }
    } catch (err) {
      E.loading(false);
      return E.toast(err.message, 'error');
    }
    E.loading(false);
    E.toast(files.length + ' berkas berhasil diunggah.');
    viewDetail(S.arsipId);
  }

  async function hapusBerkas(id, nama) {
    const ok = await E.tanyaYa('Hapus berkas', 'Berkas "' + nama + '" akan dihapus dari arsip beserta salinannya di Drive. Lanjutkan?');
    if (!ok) return;
    E.loading(true);
    const r = await API.panggil('arsipHapusDokumen', { dokumenId: id });
    E.loading(false);
    if (!r.success) return E.gagal(r);
    E.toast('Berkas dihapus.', 'warn');
    viewDetail(S.arsipId);
  }

  async function tambahItemLain() {
    const h = await E.modal('Tambah item dokumen lainnya',
      '<div class="grid-form" style="grid-template-columns:1fr">' +
      '<label class="field"><span>Nama dokumen *</span><input id="lNama" maxlength="120" placeholder="contoh: Surat Keterangan Usaha"></label>' +
      '<label class="field"><span>Berkas (PDF, JPG, PNG; boleh lebih dari satu)</span>' +
      '<input id="lFile" type="file" multiple accept=".pdf,.jpg,.jpeg,.png"></label></div>', [
        { label: 'Batal', cls: 'ghost', nilai: function () { return null; } },
        { label: 'Unggah', cls: 'primary', nilai: function () {
          const nama = $('#lNama').value.trim();
          const files = Array.from($('#lFile').files || []);
          if (!nama) { E.toast('Nama dokumen wajib diisi.', 'error'); return undefined; }
          if (!files.length) { E.toast('Pilih minimal satu berkas.', 'error'); return undefined; }
          return { nama: nama, files: files };
        } }
      ]);
    if (h) unggah('K4-LAIN', h.nama, h.files);
  }

  // ---------- Ubah debitur & jaminan ----------
  async function ubahDebitur() {
    const a = S.data.arsip;
    const modalPromise = E.modal('Ubah data debitur', formDebitur(a), [
      { label: 'Batal', cls: 'ghost', nilai: function () { return null; } },
      { label: 'Simpan', cls: 'primary', nilai: function () {
        const v = bacaDebitur();
        if (!v.namaDebitur) { E.toast('Nama debitur wajib diisi.', 'error'); return undefined; }
        return Object.assign({ id: a.id }, v);
      } }
    ]);
    pasangCocok();
    const v = await modalPromise;
    if (!v) return;
    E.loading(true);
    const r = await API.panggil('arsipSimpan', v);
    E.loading(false);
    if (!r.success) return E.gagal(r);
    E.toast('Data debitur tersimpan.' + (r.tertaut ? ' Tertaut ke ' + r.tertaut + '.' : ''));
    viewDetail(S.arsipId);
  }

  async function simpanJaminan() {
    const body = {
      arsipId: S.arsipId,
      jaminanId: S.jEdit === 'BARU' ? '' : S.jEdit,
      jenisJaminan: $('#jJenis').value,
      nomorJaminan: $('#jNomor').value,
      pemilikJaminan: $('#jPemilik').value,
      nilaiTaksasi: $('#jNilai').value,
      alamatJaminan: $('#jAlamat').value,
      keterangan: $('#jKet').value
    };
    if (!body.jenisJaminan) return E.toast('Pilih jenis jaminan.', 'error');
    E.loading(true);
    const r = await API.panggil('arsipSimpanJaminan', body);
    E.loading(false);
    if (!r.success) return E.gagal(r);
    E.toast('Data jaminan tersimpan.');
    S.jEdit = null;
    S.jaminanAktif = r.id;
    viewDetail(S.arsipId);
  }

  // ---------- Persetujuan Direksi ----------
  async function ajukanDireksi() {
    const kurang = S.data.slot.filter(function (s) {
      return s.sifat === 'WAJIB' && !S.data.dokumen.some(function (x) { return x.slot === s.kode; });
    }).length;
    const pesan = (kurang ? kurang + ' item dokumen wajib belum diunggah. ' : 'Seluruh dokumen wajib sudah diunggah. ') +
      'Setelah diajukan, arsip dikunci sampai Direksi menyetujui atau mengembalikannya.';
    const ok = await E.tanyaYa('Ajukan ke Direksi', pesan);
    if (!ok) return;
    E.loading(true);
    const r = await API.panggil('arsipAjukan', { id: S.arsipId });
    E.loading(false);
    if (!r.success) return E.gagal(r);
    E.toast('Arsip diajukan ke Direksi.');
    viewDetail(S.arsipId);
  }

  async function putuskanArsip(keputusan) {
    let catatan = '';
    if (keputusan === 'REVISI') {
      const h = await E.modal('Kembalikan untuk revisi',
        '<label class="field"><span>Catatan perbaikan untuk Loan Admin (wajib)</span>' +
        '<textarea id="pCatatan" maxlength="500" class="catatan-besar"></textarea></label>', [
          { label: 'Batal', cls: 'ghost', nilai: function () { return null; } },
          { label: 'Kembalikan', cls: 'danger', nilai: function () {
            const t = $('#pCatatan').value.trim();
            if (!t) { E.toast('Catatan wajib diisi.', 'error'); return undefined; }
            return t;
          } }
        ]);
      if (!h) return;
      catatan = h;
    } else {
      const ok = await E.tanyaYa('Setujui arsip', 'Setujui arsip debitur ini? Setelah disetujui, arsip terkunci dan tidak dapat diubah.');
      if (!ok) return;
    }
    E.loading(true);
    const r = await API.panggil('arsipPutuskan', { id: S.arsipId, keputusan: keputusan, catatan: catatan });
    E.loading(false);
    if (!r.success) return E.gagal(r);
    E.toast(keputusan === 'SETUJUI' ? 'Arsip disetujui.' : 'Arsip dikembalikan untuk revisi.', keputusan === 'SETUJUI' ? 'ok' : 'warn');
    viewDetail(S.arsipId);
  }

  document.addEventListener('click', function (e) {
    const t = e.target;
    if (!t.closest) return;
    const pv = t.closest('[data-pv]');
    if (pv) return lihatBerkas(pv.dataset.pv, pv.dataset.nama, pv.dataset.mime);
    if (t.closest('[data-pv-tutup]')) return tutupPratinjau();
    const hd = t.closest('[data-hapus-dok]');
    if (hd) return hapusBerkas(hd.dataset.hapusDok, hd.dataset.nama);
    if (t.closest('#btnUbahDebitur')) return ubahDebitur();
    if (t.closest('#btnTambahJaminan')) { S.jEdit = 'BARU'; return renderKanan(); }
    const uj = t.closest('[data-ubah-jaminan]');
    if (uj) { S.jEdit = uj.dataset.ubahJaminan; return renderKanan(); }
    if (t.closest('#btnBatalJaminan')) { S.jEdit = null; return renderKanan(); }
    if (t.closest('#btnSimpanJaminan')) return simpanJaminan();
    if (t.closest('#btnTambahLain')) return tambahItemLain();
    if (t.closest('#btnAjukanDireksi')) return ajukanDireksi();
    if (t.closest('#btnSetujuiArsip')) return putuskanArsip('SETUJUI');
    if (t.closest('#btnRevisiArsip')) return putuskanArsip('REVISI');
  });

  document.addEventListener('change', function (e) {
    const t = e.target;
    if (t.id === 'pilihJaminan') { S.jaminanAktif = t.value; return; }
    if (t.type === 'file' && t.closest && t.closest('[data-drop]')) {
      const lbl = t.closest('[data-drop]');
      const arr = Array.from(t.files || []);
      t.value = '';
      unggah(lbl.dataset.slot, lbl.dataset.item || '', arr);
    }
  });

  document.addEventListener('dragover', function (e) {
    if (e.target.closest && e.target.closest('[data-drop]')) e.preventDefault();
  });

  document.addEventListener('drop', function (e) {
    const lbl = e.target.closest && e.target.closest('[data-drop]');
    if (!lbl) return;
    e.preventDefault();
    unggah(lbl.dataset.slot, lbl.dataset.item || '', Array.from(e.dataTransfer.files || []));
  });

  window.ArsipUI = { route: route };
})();
