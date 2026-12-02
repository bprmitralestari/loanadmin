/*
 * app.js — eLoanAdmin: login Google (GIS), routing hash, dan semua tampilan.
 * Peran (RBAC) dari server menentukan menu & tombol. Server tetap menjadi penentu akhir hak akses.
 */
(function () {
  'use strict';

  const $ = function (s) { return document.querySelector(s); };
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  const rp = function (n) { return 'Rp ' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  const ROLE_LABEL = { AO: 'Account Officer', LOAN_ADMIN: 'Loan Admin', LEGAL: 'Bagian Legal', DIREKSI: 'Direksi / Direktur', ADMINISTRATOR: 'Administrator Sistem' };
  const TAHAP = { DRAFT: 'Draft AO', ADMIN: 'Pemeriksaan Admin', LEGAL: 'Review Legal', DIREKSI: 'Persetujuan Direksi', SIAP_AKAD: 'Siap Akad' };
  const TAHAP_CLS = { DRAFT: 'pill-draft', ADMIN: 'pill-admin', LEGAL: 'pill-legal', DIREKSI: 'pill-direksi', SIAP_AKAD: 'pill-siap' };
  const KELAS_KLAS = { A: 'Perorangan menikah (harta bersama)', B: 'Belum menikah, cerai, janda/duda', C: 'Pemilik jaminan meninggal (waris)', D: 'Perseroan Terbatas (PT)', E: 'CV, firma, koperasi, yayasan' };
  const KELAS_IKAT = { HT: 'Hak Tanggungan (SKMHT/APHT)', FIDUSIA: 'Jaminan Fidusia' };
  const MAX_UPLOAD = 10 * 1024 * 1024;

  const st = { me: null, filter: {}, halaman: 1, det: null, detId: '', tab: 'kelengkapan', klas: 'A', ikat: 'HT', previewUrl: '', master: 'PERORANGAN' };

  // ---------- Utilitas UI ----------
  function toast(msg, tipe) {
    const el = document.createElement('div');
    el.className = 'toast ' + (tipe || 'ok');
    el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(function () { el.remove(); }, 3800);
  }
  function loading(on) { $('#overlay').classList.toggle('hidden', !on); }
  function gagal(res) { toast((res && res.message) || 'Terjadi kesalahan. Coba lagi.', 'error'); }
  function pill(tahap) { return '<span class="pill ' + (TAHAP_CLS[tahap] || '') + '">' + esc(TAHAP[tahap] || tahap) + '</span>'; }
  function skeleton(judul) {
    return '<div class="page-head"><h1>' + esc(judul) + '</h1></div><div class="card"><div class="skeleton" style="width:60%"></div><br><div class="skeleton" style="width:90%"></div><br><div class="skeleton" style="width:75%"></div></div>';
  }
  function kosong(teks) { return '<div class="empty">' + esc(teks) + '</div>'; }

  function modal(judul, isiHtml, tombol) {
    return new Promise(function (resolve) {
      $('#modalTitle').textContent = judul;
      $('#modalBody').innerHTML = isiHtml;
      const aksi = $('#modalActions');
      aksi.innerHTML = tombol.map(function (t, i) { return '<button class="btn ' + (t.cls || '') + '" data-i="' + i + '">' + esc(t.label) + '</button>'; }).join('');
      $('#modal').classList.remove('hidden');
      aksi.onclick = function (e) {
        const b = e.target.closest('button[data-i]');
        if (!b) return;
        const nilai = tombol[Number(b.dataset.i)].nilai();
        if (nilai === undefined) return;
        $('#modal').classList.add('hidden');
        aksi.onclick = null;
        resolve(nilai);
      };
    });
  }
  function tanyaTeks(judul, label) {
    return modal(judul, '<label class="field"><span>' + esc(label) + '</span><textarea id="mTxt" maxlength="500"></textarea></label>', [
      { label: 'Batal', cls: 'ghost', nilai: function () { return null; } },
      { label: 'Kirim', cls: 'primary', nilai: function () {
        const t = $('#mTxt').value.trim();
        if (!t) { toast('Catatan wajib diisi.', 'error'); return undefined; }
        return t;
      } }
    ]);
  }
  function tanyaYa(judul, pesan) {
    return modal(judul, '<p>' + esc(pesan) + '</p>', [
      { label: 'Batal', cls: 'ghost', nilai: function () { return false; } },
      { label: 'Ya, lanjutkan', cls: 'primary', nilai: function () { return true; } }
    ]);
  }
  function unduhBase64(base64, mime, nama) {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    const a = document.createElement('a');
    a.href = url; a.download = nama;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function bacaBerkas(file) {
    return new Promise(function (resolve, reject) {
      const r = new FileReader();
      r.onload = function () { resolve(String(r.result).split(',')[1]); };
      r.onerror = function () { reject(new Error('Berkas tidak dapat dibaca.')); };
      r.readAsDataURL(file);
    });
  }

  // ---------- Login & sesi ----------
  function tampilkan(bagian) {
    $('#login').classList.toggle('hidden', bagian !== 'login');
    $('#app').classList.toggle('hidden', bagian !== 'app');
  }

  function tampilkanLogin(pesan) {
    tampilkan('login');
    $('#loginMsg').textContent = pesan || '';
    $('#loginNama').focus();
  }

  async function prosesLogin(e) {
    e.preventDefault();
    const btn = $('#btnLogin');
    const sandi = $('#loginSandi').value;
    btn.disabled = true;
    loading(true);
    const r = await API.panggil('login', { username: $('#loginNama').value.trim(), password: sandi });
    loading(false);
    btn.disabled = false;
    if (!r.success) { $('#loginMsg').textContent = r.message; return; }
    API.setSesi(r.token, r.exp);
    st.me = r.me;
    $('#loginSandi').value = '';
    $('#loginMsg').textContent = '';
    if (st.me.wajibGanti) return gantiSandiWajib(sandi);
    masuk();
  }

  function masuk() {
    tampilkan('app');
    pasangShell();
    route();
  }

  function keluar(pesan) {
    API.hapusSesi();
    st.me = null;
    st.detId = '';
    location.hash = '';
    tampilkanLogin(pesan || '');
  }

  // Form sandi baru. Bila sandiSementara kosong, pengguna diminta mengisi sandi lama.
  function formSandi(judul, teks, tampilLama) {
    const lama = tampilLama ? '<label class="field"><span>Sandi lama</span><input id="mLama" type="password" autocomplete="current-password"></label>' : '';
    return modal(judul, '<p>' + esc(teks) + '</p>' + lama +
      '<label class="field"><span>Sandi baru (minimal 8 karakter, huruf dan angka)</span><input id="mBaru" type="password" autocomplete="new-password"></label>', [
      { label: 'Batal', cls: 'ghost', nilai: function () { return null; } },
      { label: 'Simpan sandi', cls: 'primary', nilai: function () {
        const baru = $('#mBaru').value;
        const l = tampilLama ? $('#mLama').value : '';
        if (baru.length < 8 || !/[A-Za-z]/.test(baru) || !/[0-9]/.test(baru)) {
          toast('Sandi minimal 8 karakter, memuat huruf dan angka.', 'error');
          return undefined;
        }
        if (tampilLama && !l) { toast('Isi sandi lama.', 'error'); return undefined; }
        return { lama: l, baru: baru };
      } }
    ]);
  }

  async function gantiSandiWajib(sandiSementara) {
    const h = await formSandi('Ganti sandi', sandiSementara ? 'Anda masuk dengan sandi sementara. Buat sandi baru untuk melanjutkan.' : 'Anda wajib mengganti sandi sebelum melanjutkan.', !sandiSementara);
    if (!h) return keluar('Silakan masuk kembali bila sudah siap mengganti sandi.');
    loading(true);
    const r = await API.panggil('gantiSandi', { sandiLama: sandiSementara || h.lama, sandiBaru: h.baru });
    loading(false);
    if (!r.success) { toast(r.message, 'error'); return gantiSandiWajib(sandiSementara); }
    keluar('Sandi berhasil diganti. Silakan masuk dengan sandi baru.');
  }

  async function boot() {
    if (!API.punyaSesi()) return tampilkanLogin('');
    loading(true);
    const r = await API.panggil('me');
    loading(false);
    if (!r.success) {
      API.hapusSesi();
      return tampilkanLogin(r.code === 401 || r.code === 403 ? r.message : '');
    }
    st.me = r.me;
    if (st.me.wajibGanti) return gantiSandiWajib('');
    masuk();
  }

  function pasangShell() {
    const nama = st.me.nama || st.me.email;
    $('#rolePill').textContent = ROLE_LABEL[st.me.role] || st.me.role;
    $('#avatar').textContent = nama.split(' ').slice(0, 2).map(function (k) { return k.charAt(0); }).join('').toUpperCase();
    $('#meBox').innerHTML = '<b>' + esc(nama) + '</b>' + esc(ROLE_LABEL[st.me.role] || st.me.role) + '<br><span class="muted" style="color:#9DB8FF">' + esc(st.me.email) + '</span>';
    document.querySelectorAll('.nav a[data-role]').forEach(function (a) {
      const peran = a.dataset.role.split(',');
      a.classList.toggle('hidden', peran.indexOf(st.me.role) < 0);
    });
  }

  // ---------- Routing ----------
  const RUTE = [
    [/^#?\/?$|^#\/beranda$/, function () { return viewBeranda(); }],
    [/^#\/pengajuan\/baru$/, function () { return viewBaru(); }],
    [/^#\/pengajuan\/(.+)$/, function (m) { return viewDetail(decodeURIComponent(m[1])); }],
    [/^#\/pengajuan$/, function () { return viewDaftar(); }],
    [/^#\/laporan$/, function () { return viewLaporan(); }],
    [/^#\/master$/, function () { return viewMaster(); }],
    [/^#\/pengguna$/, function () { return viewPengguna(); }]
  ];

  function route() {
    if (!st.me) return;
    const h = location.hash || '#/beranda';
    document.querySelectorAll('.nav a').forEach(function (a) {
      const r = a.dataset.route;
      const aktif = (r === 'beranda' && (h === '#/beranda' || h === '' || h === '#/')) ||
        (r === 'pengajuan' && /^#\/pengajuan(\/(?!baru).*)?$/.test(h)) ||
        (r === 'baru' && h === '#/pengajuan/baru') ||
        (r === 'laporan' && h === '#/laporan') || (r === 'master' && h === '#/master') || (r === 'pengguna' && h === '#/pengguna');
      a.classList.toggle('active', aktif);
    });
    for (let i = 0; i < RUTE.length; i++) {
      const m = h.match(RUTE[i][0]);
      if (m) return RUTE[i][1](m);
    }
    location.hash = '#/beranda';
  }

  // ---------- Beranda ----------
  function kartuKpi(label, nilai, sub, kelas) {
    return '<div class="kpi ' + kelas + '"><span class="lbl">' + esc(label) + '</span><span class="val">' + esc(nilai) + '</span><span class="sub2">' + esc(sub) + '</span></div>';
  }

  function tabelRingkas(items, dengan) {
    if (!items || !items.length) return kosong('Belum ada pengajuan.');
    return '<div class="table-wrap"><table><thead><tr><th>No. Pengajuan</th><th>Debitur</th><th>Fasilitas</th><th class="r">Plafond</th><th>Tahap</th><th>Tahap sejak</th><th></th></tr></thead><tbody>' +
      items.map(function (r) {
        return '<tr><td><a href="#/pengajuan/' + encodeURIComponent(r.id) + '"><b>' + esc(r.id) + '</b></a></td>' +
          '<td>' + esc(r.nama) + '<div class="muted">' + esc(r.ao) + '</div></td>' +
          '<td><span class="tag">' + esc(r.jenisKredit) + '</span></td>' +
          '<td class="r">' + rp(r.plafond) + '</td>' +
          '<td>' + pill(r.tahap) + (r.revisi ? ' <span class="pill pill-revisi">* Revisi</span>' : '') + '</td>' +
          '<td class="num">' + esc(r.hari) + ' hari</td>' +
          '<td>' + (dengan ? '<a class="btn sm primary" href="#/pengajuan/' + encodeURIComponent(r.id) + '">Proses</a>' : '<a class="btn sm" href="#/pengajuan/' + encodeURIComponent(r.id) + '">Lihat</a>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function barTahap(perTahap) {
    const maks = Math.max(1, Math.max.apply(null, Object.keys(perTahap).map(function (k) { return perTahap[k]; })));
    return Object.keys(TAHAP).map(function (k) {
      const n = perTahap[k] || 0;
      return '<div style="display:grid;gap:4px;margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>' + esc(TAHAP[k]) + '</span><b class="num">' + n + '</b></div><div class="progress"><i style="width:' + Math.round(n / maks * 100) + '%"></i></div></div>';
    }).join('');
  }

  function daftarLog(logs) {
    if (!logs || !logs.length) return kosong('Belum ada aktivitas.');
    return '<div class="logs">' + logs.map(function (l) {
      return '<div class="log"><i></i><div><b>' + esc(l.nama) + '</b> <span class="tag">' + esc(l.role) + '</span> — ' + esc(l.aksi) +
        (l.pengajuan ? ' · <a href="#/pengajuan/' + encodeURIComponent(l.pengajuan) + '">' + esc(l.pengajuan) + '</a>' : '') +
        '<small>' + esc(l.waktu) + '</small></div></div>';
    }).join('') + '</div>';
  }

  async function viewBeranda() {
    $('#view').innerHTML = skeleton('Beranda');
    API.swr('dashboard', {}, 30000, function (res) { renderBeranda(res); });
  }

  function renderBeranda(res) {
    if (!res || !res.success) return;
    const k = res.kpi;
    const aksiBaru = st.me.role === 'AO' ? '<a class="btn primary" href="#/pengajuan/baru">+ Pengajuan Baru</a>' : '';
    $('#view').innerHTML =
      '<div class="page-head"><div><h1>Selamat datang, ' + esc(st.me.nama) + '</h1><p class="sub">PT BPR Mitra Lestari · ' + esc(ROLE_LABEL[st.me.role]) + '</p></div>' +
      '<div class="actions">' + aksiBaru + '<a class="btn" href="#/pengajuan">Daftar Pengajuan</a></div></div>' +
      '<div class="kpi-row">' +
      kartuKpi('Menunggu tindakan saya', k.menungguSaya, 'pengajuan', 'primary') +
      kartuKpi('Total dalam proses', k.aktif, 'berkas aktif · ' + rp(k.plafondAktif) + ' plafon', '') +
      kartuKpi('Siap akad minggu ini', k.siapAkadMinggu, 'pengajuan', 'success') +
      kartuKpi('Perlu revisi', k.revisi, 'berkas dikembalikan', 'danger') +
      '</div>' +
      '<div class="grid-2">' +
      '<section class="card"><div class="card-h"><h2>Tugas Saya</h2><span class="tag">' + res.tugas.length + ' berkas</span></div>' + tabelRingkas(res.tugas, true) + '</section>' +
      '<section class="card"><div class="card-h"><h2>Tertahan lebih dari 7 hari</h2><span class="tag">' + res.tertahan.length + ' berkas</span></div>' +
      (res.tertahan.length ? tabelRingkas(res.tertahan) : kosong('Tidak ada pengajuan tertahan.')) +
      '<h3 class="mt">Distribusi per tahap</h3>' + barTahap(res.perTahap) + '</section>' +
      '</div>' +
      '<section class="card"><div class="card-h"><h2>Pengajuan Terbaru</h2><a href="#/pengajuan">Lihat semua</a></div>' + tabelRingkas(res.terbaru) + '</section>' +
      '<section class="card"><div class="card-h"><h2>Aktivitas Terbaru</h2><span class="muted">Jejak audit</span></div>' + daftarLog(res.logs) + '</section>';
  }

  // ---------- Daftar pengajuan ----------
  function opsi(obj, pilih, kosongLabel) {
    return '<option value="">' + esc(kosongLabel) + '</option>' + Object.keys(obj).map(function (k) {
      return '<option value="' + k + '"' + (pilih === k ? ' selected' : '') + '>' + esc(obj[k]) + '</option>';
    }).join('');
  }

  async function viewDaftar() {
    const f = st.filter;
    $('#view').innerHTML =
      '<div class="page-head"><div><h1>Daftar Pengajuan Kredit</h1><p class="sub" id="totalTxt">Memuat…</p></div>' +
      '<div class="actions"><button class="btn" id="btnCsv">Export Excel (.csv)</button>' +
      (st.me.role === 'AO' ? '<a class="btn primary" href="#/pengajuan/baru">+ Pengajuan Baru</a>' : '') + '</div></div>' +
      '<section class="card"><div class="filters">' +
      '<input id="fQ" placeholder="Cari nama, no. rekening, no. PK…" value="' + esc(f.q || '') + '">' +
      '<select id="fTahap">' + opsi(TAHAP, f.tahap, 'Semua tahap') + '</select>' +
      '<select id="fKredit">' + opsi({ KAB: 'KAB · Investasi/Angsuran', KB: 'KB · Konsumtif', PRK: 'PRK · Rekening Koran' }, f.kredit, 'Semua fasilitas') + '</select>' +
      '<select id="fDebitur">' + opsi({ PERORANGAN: 'Perorangan', BADAN_USAHA: 'Badan Usaha' }, f.debitur, 'Semua debitur') + '</select>' +
      '<button class="btn primary" id="fApply">Terapkan</button><button class="ghost" id="fReset">Reset</button></div>' +
      '<div id="tblWrap">' + skeleton('') + '</div><div class="pager" id="pager"></div></section>';
    $('#fApply').onclick = function () {
      st.filter = { q: $('#fQ').value.trim(), tahap: $('#fTahap').value, kredit: $('#fKredit').value, debitur: $('#fDebitur').value };
      st.halaman = 1; muatDaftar();
    };
    $('#fReset').onclick = function () { st.filter = {}; st.halaman = 1; viewDaftar(); };
    $('#btnCsv').onclick = async function () {
      loading(true);
      const r = await API.panggil('exportCsv', st.filter);
      loading(false);
      if (!r.success) return gagal(r);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\uFEFF' + r.csv], { type: 'text/csv;charset=utf-8' }));
      a.download = r.namaBerkas; document.body.appendChild(a); a.click(); a.remove();
    };
    muatDaftar();
  }

  async function muatDaftar() {
    const res = await API.panggil('listPengajuan', Object.assign({}, st.filter, { halaman: st.halaman }));
    if (!res.success) return gagal(res);
    $('#totalTxt').textContent = res.total + ' pengajuan';
    $('#tblWrap').innerHTML = tabelRingkas(res.items);
    $('#pager').innerHTML = '<span>Halaman ' + res.halaman + ' dari ' + res.halamanTotal + '</span><span class="actions">' +
      '<button class="btn sm" id="pPrev"' + (res.halaman <= 1 ? ' disabled' : '') + '>‹ Sebelumnya</button>' +
      '<button class="btn sm" id="pNext"' + (res.halaman >= res.halamanTotal ? ' disabled' : '') + '>Berikutnya ›</button></span>';
    const prev = $('#pPrev'), next = $('#pNext');
    if (prev) prev.onclick = function () { st.halaman--; muatDaftar(); };
    if (next) next.onclick = function () { st.halaman++; muatDaftar(); };
  }

  // ---------- Pengajuan baru (AO) ----------
  function viewBaru() {
    if (st.me.role !== 'AO') { $('#view').innerHTML = kosong('Pengajuan baru hanya dapat dibuat oleh Account Officer.'); return; }
    $('#view').innerHTML =
      '<div class="page-head"><div><h1>Pengajuan Fasilitas Kredit Baru</h1><p class="sub">Tahap: Draft — Account Officer. Data tersimpan saat Anda mengirim ke Loan Admin.</p></div></div>' +
      '<form class="card" id="formBaru" style="display:grid;gap:18px">' +
      '<h2>01 · Klasifikasi pengajuan</h2>' +
      '<div class="field"><span>Jenis subjek hukum debitur</span><div class="radio-cards">' +
      '<label class="radio-card"><input type="radio" name="debitur" value="PERORANGAN" checked><b>Perorangan</b><span>43 dokumen checklist</span></label>' +
      '<label class="radio-card"><input type="radio" name="debitur" value="BADAN_USAHA"><b>Badan Usaha (PT/CV/Koperasi)</b><span>38 dokumen checklist</span></label></div></div>' +
      '<div class="field"><span>Jenis fasilitas kredit</span><div class="radio-cards">' +
      '<label class="radio-card"><input type="radio" name="kredit" value="KAB" checked><b>KAB</b><span>Kredit angsuran berjangka</span></label>' +
      '<label class="radio-card"><input type="radio" name="kredit" value="KB"><b>KB</b><span>Kredit konsumtif</span></label>' +
      '<label class="radio-card"><input type="radio" name="kredit" value="PRK"><b>PRK</b><span>Kredit rekening koran</span></label></div></div>' +
      '<h2>02 · Data debitur dan fasilitas</h2>' +
      '<div class="grid-form">' +
      '<label class="field full"><span>Nama lengkap debitur / entitas usaha *</span><input id="fNama" required></label>' +
      '<label class="field"><span>No. rekening *</span><input id="fRek" required></label>' +
      '<label class="field"><span>No. perjanjian kredit (PK) *</span><input id="fPk" required></label>' +
      '<label class="field"><span>Plafond diajukan (Rp) *</span><input id="fPlafond" type="number" min="1" required><small>Di atas Rp 50 juta wajib NPWP. Di atas Rp 500 juta wajib Memo Manrisk.</small></label>' +
      '<label class="field"><span>Jangka waktu (bulan) *</span><input id="fJangka" type="number" min="1" max="120" required></label>' +
      '<label class="field"><span>Kredit sindikasi?</span><select id="fSindikasi"><option value="TIDAK">Tidak</option><option value="YA">Ya</option></select></label>' +
      '<label class="field"><span>Jaminan atas nama berbeda dengan debitur?</span><select id="fBeda"><option value="TIDAK">Tidak</option><option value="YA">Ya</option></select></label>' +
      '</div>' +
      '<div class="actions" style="justify-content:flex-end;border-top:1px solid var(--line);padding-top:14px">' +
      '<a class="btn ghost" href="#/pengajuan">Batal</a><button class="btn primary" type="submit" id="btnKirimBaru">Simpan dan Buat Pengajuan</button></div>' +
      '</form>';
    $('#formBaru').addEventListener('submit', async function (e) {
      e.preventDefault();
      const btn = $('#btnKirimBaru');
      btn.disabled = true;
      const data = {
        jenis_debitur: document.querySelector('input[name=debitur]:checked').value,
        jenis_kredit: document.querySelector('input[name=kredit]:checked').value,
        nama_debitur: $('#fNama').value, no_rekening: $('#fRek').value, no_pk: $('#fPk').value,
        plafond: $('#fPlafond').value, jangka_bulan: $('#fJangka').value,
        sindikasi: $('#fSindikasi').value, jaminan_beda_nama: $('#fBeda').value
      };
      loading(true);
      const r = await API.panggil('createPengajuan', data);
      loading(false);
      btn.disabled = false;
      if (!r.success) return gagal(r);
      toast('Pengajuan ' + r.id + ' dibuat. Lengkapi checklist awal.');
      location.hash = '#/pengajuan/' + encodeURIComponent(r.id);
    });
  }

  // ---------- Detail pengajuan (split-screen) ----------
  async function viewDetail(id) {
    if (st.detId !== id) { st.detId = id; st.tab = 'kelengkapan'; st.previewUrl = ''; }
    $('#view').innerHTML = skeleton('Pengajuan ' + id);
    const res = await API.panggil('getPengajuan', { id: id });
    if (!res.success) { $('#view').innerHTML = kosong(res.message); return; }
    st.det = res;
    renderDetail();
  }

  function stepper(tahap) {
    const urut = ['DRAFT', 'ADMIN', 'LEGAL', 'DIREKSI', 'SIAP_AKAD'];
    const idx = urut.indexOf(tahap);
    return '<div class="stepper">' + urut.map(function (t, i) {
      const kelas = i < idx || tahap === 'SIAP_AKAD' ? 'done' : (i === idx ? 'now' : '');
      return '<div class="step ' + kelas + '"><span class="n">' + (i < idx || tahap === 'SIAP_AKAD' ? '✓' : i + 1) + '</span><div><b>' + esc(TAHAP[t]) + '</b></div></div>';
    }).join('') + '</div>';
  }

  function renderDetail() {
    const d = st.det, p = d.pengajuan, a = d.aksi;
    const tabs = [['kelengkapan', 'Kelengkapan (' + d.items.length + ')'], ['pengikatan', 'Pengikatan Jaminan'], ['klasifikasi', 'Klasifikasi Nasabah']];
    const tombol = [];
    if (a.isiCekAO) tombol.push('<button class="btn" data-aksi="simpanCek">Simpan Checklist</button>', '<button class="btn primary" data-aksi="maju">Kirim ke Loan Admin</button>');
    if (a.isiCekAdmin) tombol.push('<button class="btn" data-aksi="simpanCek">Simpan Pemeriksaan</button>', '<button class="btn danger" data-aksi="revisi">Kembalikan untuk Revisi</button>', '<button class="btn primary" data-aksi="maju">Teruskan ke Bagian Legal</button>');
    if (a.reviewLegal) tombol.push('<button class="btn danger" data-aksi="revisi">Kembalikan ke Admin</button>', '<button class="btn primary" data-aksi="maju">Teruskan ke Direksi</button>');
    if (a.setujuiDireksi) tombol.push('<button class="btn danger" data-aksi="revisi">Kembalikan ke Legal</button>', '<button class="btn primary" data-aksi="maju">Setujui & Siap Akad</button>');
    tombol.push('<button class="btn" data-aksi="pdf">Unduh PDF Resmi</button>');

    $('#view').innerHTML =
      '<div class="page-head"><div><a href="#/pengajuan" class="muted">← Daftar pengajuan</a>' +
      '<h1 style="margin-top:6px">' + esc(p.nama) + '</h1>' +
      '<p class="sub">' + esc(p.id) + ' · ' + esc(p.jenisKredit) + ' · ' + esc(p.jenisDebitur === 'PERORANGAN' ? 'Perorangan' : 'Badan Usaha') + ' · Plafond ' + rp(p.plafond) + ' · ' + esc(p.jangkaBulan) + ' bulan</p>' +
      '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">' + pill(p.tahap) + (p.revisi ? '<span class="pill pill-revisi">* Revisi</span>' : '') + '</div></div>' +
      '<div class="dock">' + tombol.join('') + '</div></div>' +
      stepper(p.tahap) +
      (p.revisi && p.catatanRevisi ? '<div class="note warn"><b>Catatan revisi:</b> ' + esc(p.catatanRevisi) + '</div>' : '') +
      '<div class="split">' +
      '<section class="card" id="panelDokumen"></section>' +
      '<section class="card"><div class="seg" role="tablist" id="tabs">' + tabs.map(function (t) {
        return '<button role="tab" data-tab="' + t[0] + '" class="' + (st.tab === t[0] ? 'on' : '') + '">' + esc(t[1]) + '</button>';
      }).join('') + '</div><div id="panelTab" style="margin-top:14px"></div></section>' +
      '</div>' +
      '<section class="card"><div class="card-h"><h2>Jejak aktivitas pengajuan</h2></div>' + daftarLog(d.logs) + '</section>';

    document.querySelectorAll('#tabs button').forEach(function (b) {
      b.onclick = function () { st.tab = b.dataset.tab; renderDetail(); };
    });
    document.querySelectorAll('.dock button').forEach(function (b) {
      b.onclick = function () { aksiDetail(b.dataset.aksi); };
    });
    renderDokumen();
    renderTab();
  }

  function renderDokumen() {
    const d = st.det, a = d.aksi;
    const daftar = d.dokumen.length ? '<div class="doc-list">' + d.dokumen.map(function (x) {
      return '<button class="doc-item' + (st.previewUrl && st.previewId === x.id ? ' on' : '') + '" data-doc="' + esc(x.id) + '"><span><b>' + esc(x.nama) + '</b><br><span class="muted">' + esc(x.kode ? 'Item ' + x.kode : 'Tanpa item') + ' · ' + esc(x.pengunggah) + ' · ' + esc(x.at) + '</span></span><span class="tag">Lihat</span></button>';
    }).join('') + '</div>' : kosong('Belum ada dokumen scan.');
    const unggah = a.unggahDokumen ? '<label class="dropzone" id="dzone">Tarik &amp; lepas PDF / JPG / PNG di sini, atau <b>pilih berkas</b><input type="file" id="fileDok" accept=".pdf,.jpg,.jpeg,.png"><br><span class="muted">Maks. 10 MB per berkas</span></label>' +
      '<div class="field" style="margin-top:10px"><span>Hubungkan ke item checklist</span><select id="dokKode"><option value="">— tanpa item —</option>' +
      d.items.map(function (it) { return '<option value="' + esc(it.kode) + '">' + esc(it.kode) + ' · ' + esc(it.nama) + '</option>'; }).join('') + '</select></div>' : '';
    $('#panelDokumen').innerHTML = '<div class="card-h"><h2>Berkas scan (' + d.dokumen.length + ')</h2>' +
      (st.previewUrl ? '<button class="ghost sm" id="tutupPrev">Tutup pratinjau</button>' : '') + '</div>' +
      unggah + daftar +
      '<div class="preview" id="preview">' + (st.previewUrl ? '' : '<span class="muted">Pilih berkas untuk pratinjau</span>') + '</div>';

    document.querySelectorAll('[data-doc]').forEach(function (b) {
      b.onclick = function () { lihatDokumen(b.dataset.doc); };
    });
    if ($('#tutupPrev')) $('#tutupPrev').onclick = function () { tutupPratinjau(); renderDokumen(); };
    if (st.previewUrl) tampilPratinjau();
    if (a.unggahDokumen) {
      const z = $('#dzone'), f = $('#fileDok');
      f.onchange = function () { if (f.files[0]) unggahBerkas(f.files[0]); };
      z.ondragover = function (e) { e.preventDefault(); };
      z.ondrop = function (e) { e.preventDefault(); if (e.dataTransfer.files[0]) unggahBerkas(e.dataTransfer.files[0]); };
    }
  }

  function tutupPratinjau() {
    if (st.previewUrl) URL.revokeObjectURL(st.previewUrl);
    st.previewUrl = ''; st.previewId = '';
  }

  function tampilPratinjau() {
    const box = $('#preview');
    if (!box || !st.previewUrl) return;
    if (st.previewMime && st.previewMime.indexOf('image/') === 0) {
      box.innerHTML = '<img alt="Pratinjau berkas" src="' + st.previewUrl + '">';
    } else {
      box.innerHTML = '<iframe title="Pratinjau berkas" src="' + st.previewUrl + '"></iframe>';
    }
  }

  async function lihatDokumen(dokId) {
    tutupPratinjau();
    loading(true);
    const r = await API.panggil('fileDokumen', { dokumenId: dokId });
    loading(false);
    if (!r.success) return gagal(r);
    const bin = atob(r.base64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    st.previewUrl = URL.createObjectURL(new Blob([bytes], { type: r.mime || 'application/octet-stream' }));
    st.previewMime = r.mime || '';
    st.previewId = dokId;
    renderDokumen();
  }

  async function unggahBerkas(file) {
    if (file.size > MAX_UPLOAD) return toast('Ukuran berkas melebihi 10 MB.', 'error');
    loading(true);
    try {
      const base64 = await bacaBerkas(file);
      const r = await API.panggil('uploadDokumen', {
        id: st.detId, kode: $('#dokKode') ? $('#dokKode').value : '', nama_file: file.name,
        mime: file.type || 'application/octet-stream', base64: base64
      });
      loading(false);
      if (!r.success) return gagal(r);
      toast('Berkas "' + file.name + '" berhasil diunggah.');
      viewDetail(st.detId);
    } catch (err) {
      loading(false);
      toast(err.message, 'error');
    }
  }

  function renderTab() {
    const d = st.det, box = $('#panelTab'), a = d.aksi;
    if (st.tab === 'kelengkapan') {
      const sel = function (it) {
        if (a.isiCekAO) return '<select data-kode="' + esc(it.kode) + '" data-f="cekAo"><option value="">—</option><option value="ADA"' + (it.cekAo === 'ADA' ? ' selected' : '') + '>Ada</option><option value="TIDAK"' + (it.cekAo === 'TIDAK' ? ' selected' : '') + '>Tidak</option></select>';
        if (a.isiCekAdmin) return '<select data-kode="' + esc(it.kode) + '" data-f="cekAdmin"><option value="">—</option><option value="SESUAI"' + (it.cekAdmin === 'SESUAI' ? ' selected' : '') + '>Sesuai</option><option value="REVISI"' + (it.cekAdmin === 'REVISI' ? ' selected' : '') + '>Revisi</option><option value="TIDAK"' + (it.cekAdmin === 'TIDAK' ? ' selected' : '') + '>Tidak</option></select>';
        return esc(it.cekAo || '-') + ' / ' + esc(it.cekAdmin || '-');
      };
      const wajib = d.items.filter(function (it) { return it.sifat === 'WAJIB'; });
      const sudah = wajib.filter(function (it) { return it.cekAdmin === 'SESUAI' || (it.cekAo === 'ADA' && d.pengajuan.tahap === 'DRAFT'); }).length;
      const persen = wajib.length ? Math.round(sudah / wajib.length * 100) : 0;
      box.innerHTML =
        '<div style="display:grid;gap:8px;margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>Progres item wajib</span><b class="num">' + sudah + ' / ' + wajib.length + ' (' + persen + '%)</b></div><div class="progress"><i style="width:' + persen + '%"></i></div></div>' +
        '<div class="table-wrap"><table><thead><tr><th>No</th><th>Dokumen / persyaratan</th><th>Cek AO</th><th>Cek Admin</th><th>Catatan</th></tr></thead><tbody>' +
        d.items.map(function (it, i) {
          return '<tr data-row="' + esc(it.kode) + '"><td class="num">' + (i + 1) + '</td><td class="item-cell">' + esc(it.nama) +
            '<small>' + esc(it.sumber) + ' · ' + (it.sifat === 'WAJIB' ? 'Wajib' : 'Opsional') + '</small></td>' +
            '<td>' + sel(it) + '</td>' +
            '<td>' + (a.isiCekAdmin ? sel(it) : esc(it.cekAdmin || '-')) + '</td>' +
            '<td>' + ((a.isiCekAO || a.isiCekAdmin) ? '<input data-kode="' + esc(it.kode) + '" data-f="catatan" value="' + esc(it.catatan) + '" maxlength="300">' : esc(it.catatan || '-')) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
      // Pada tahap Admin, kolom Cek AO hanya tampilan.
      if (a.isiCekAdmin) box.querySelectorAll('td select[data-f="cekAo"]').forEach(function (s) { s.disabled = true; });
      return;
    }
    if (st.tab === 'pengikatan') {
      const ik = st.ikat;
      const list = d.pengikatan[ik] || [];
      box.innerHTML = '<div class="seg" id="segIkat">' + Object.keys(KELAS_IKAT).map(function (k) {
        return '<button data-k="' + k + '" class="' + (ik === k ? 'on' : '') + '">' + esc(KELAS_IKAT[k]) + '</button>';
      }).join('') + '</div>' + tabelSub(list, 'PENGIKATAN', ik) + keputusanBlok('keputusanPengikatan', d.pengajuan.keputusanPengikatan);
      box.querySelectorAll('#segIkat button').forEach(function (b) { b.onclick = function () { st.ikat = b.dataset.k; renderTab(); }; });
      return;
    }
    if (st.tab === 'klasifikasi') {
      const k = st.klas;
      box.innerHTML = '<div class="seg" id="segKlas">' + ['A', 'B', 'C', 'D', 'E'].map(function (x) {
        return '<button data-k="' + x + '" class="' + (k === x ? 'on' : '') + '">' + x + '</button>';
      }).join('') + '</div><p class="muted" style="margin:10px 0">' + esc(KELAS_KLAS[k]) + '</p>' +
        tabelSub(d.klasifikasi[k] || [], 'KLASIFIKASI', k) + keputusanBlok('keputusanKlasifikasi', d.pengajuan.keputusanKlasifikasi);
      box.querySelectorAll('#segKlas button').forEach(function (b) { b.onclick = function () { st.klas = b.dataset.k; renderTab(); }; });
    }
  }

  function tabelSub(list, tipe, kelas) {
    const bisaAdmin = st.me.role === 'LOAN_ADMIN' && st.det.pengajuan.tahap === 'ADMIN';
    const bisaLegal = st.me.role === 'LEGAL' && st.det.pengajuan.tahap === 'LEGAL';
    if (!list.length) return kosong('Tidak ada item untuk kelas ini.');
    const pilihAdmin = function (it) { return '<select data-kode="' + esc(it.kode) + '" data-f="status"><option value="">—</option><option value="ADA"' + (it.statusAdmin === 'ADA' ? ' selected' : '') + '>Ada</option><option value="TIDAK"' + (it.statusAdmin === 'TIDAK' ? ' selected' : '') + '>Tidak</option></select>'; };
    const pilihLegal = function (it) { return '<select data-kode="' + esc(it.kode) + '" data-f="status"><option value="">—</option><option value="VALID"' + (it.statusLegal === 'VALID' ? ' selected' : '') + '>Valid</option><option value="SYARAT"' + (it.statusLegal === 'SYARAT' ? ' selected' : '') + '>Syarat</option><option value="REVISI"' + (it.statusLegal === 'REVISI' ? ' selected' : '') + '>Revisi</option></select>'; };
    const sim = !bisaAdmin && !bisaLegal;
    return '<div class="table-wrap" style="margin-top:12px"><table><thead><tr><th>Persyaratan</th><th>Sumber</th><th>Status admin</th><th>Review legal</th><th>Catatan</th></tr></thead><tbody>' +
      list.map(function (it) {
        return '<tr data-row="' + esc(it.kode) + '"><td class="item-cell">' + esc(it.nama) + '</td><td class="muted">' + esc(it.sumber) + '</td>' +
          '<td>' + (bisaAdmin ? pilihAdmin(it) : esc(it.statusAdmin || '-')) + '</td>' +
          '<td>' + (bisaLegal ? pilihLegal(it) : esc(it.statusLegal || '-')) + '</td>' +
          '<td>' + (sim ? esc(it.catatan || '-') : '<input data-kode="' + esc(it.kode) + '" data-f="catatan" value="' + esc(it.catatan) + '" maxlength="300">') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      ((bisaAdmin || bisaLegal) ? '<div class="actions" style="justify-content:flex-end;margin-top:12px"><button class="btn primary" data-simpan-sub="' + tipe + '" data-kelas="' + esc(kelas) + '">Simpan ' + (tipe === 'PENGIKATAN' ? 'pengikatan' : 'klasifikasi') + '</button></div>' : '');
  }

  function keputusanBlok(nama, nilai) {
    const bisaLegal = st.me.role === 'LEGAL' && st.det.pengajuan.tahap === 'LEGAL';
    const pilihan = [
      ['SESUAI', 'Dapat dilakukan / memenuhi syarat', 'ok'],
      ['PENDING', 'Pending / perlu dokumen tambahan', ''],
      ['TIDAK', 'Tidak dapat dilakukan / cacat yuridis', 'bad']
    ];
    const jenis = nama === 'keputusanPengikatan' ? 'pengikatan' : 'klasifikasi';
    return '<div style="margin-top:16px"><h3>Keputusan legal ' + jenis + '</h3>' +
      '<div class="decision ' + (bisaLegal ? '' : '') + '">' + pilihan.map(function (p) {
        return '<label><input type="radio" name="' + nama + '" value="' + p[0] + '"' + (nilai === p[0] ? ' checked' : '') + (bisaLegal ? '' : ' disabled') + '><b>' + esc(p[1]) + '</b><span>' + (nilai === p[0] ? 'Keputusan tersimpan' : '') + '</span></label>';
      }).join('') + '</div>' +
      (bisaLegal ? '<div class="actions" style="justify-content:flex-end;margin-top:10px"><button class="btn primary" data-simpan-keputusan="' + jenis + '">Simpan keputusan</button></div>' : '') +
      '</div>';
  }

  // Kumpulkan isian dari tabel dan kirim ke server.
  function kumpulItem(baris) {
    const hasil = {};
    baris.querySelectorAll('tr[data-row]').forEach(function (tr) {
      const kode = tr.dataset.row;
      hasil[kode] = hasil[kode] || { kode: kode };
      tr.querySelectorAll('[data-f]').forEach(function (el) {
        if (el.disabled) return;
        hasil[kode][el.dataset.f] = el.value;
      });
    });
    return Object.keys(hasil).map(function (k) { return hasil[k]; });
  }

  async function simpanKelengkapan() {
    const a = st.det.aksi;
    const items = kumpulItem($('#panelTab'));
    const konversi = items.map(function (it) {
      const o = { kode: it.kode };
      if (it.catatan !== undefined) o.catatan = it.catatan;
      if (a.isiCekAO && it.cekAo !== undefined) o.cek_ao = it.cekAo;
      if (a.isiCekAdmin && it.cekAdmin !== undefined) o.cek_admin = it.cekAdmin;
      return o;
    });
    loading(true);
    const r = await API.panggil('saveKelengkapan', { id: st.detId, items: konversi });
    loading(false);
    if (!r.success) return gagal(r);
    toast('Checklist tersimpan (' + r.diperbarui + ' item).');
    viewDetail(st.detId);
  }

  async function simpanSub(tipe, kelas) {
    const items = kumpulItem($('#panelTab')).map(function (it) {
      return { kode: it.kode, status: it.status || '', catatan: it.catatan || '' };
    });
    loading(true);
    const r = await API.panggil('saveSubChecklist', { id: st.detId, tipe: tipe, kelas: kelas, items: items });
    loading(false);
    if (!r.success) return gagal(r);
    toast('Checklist ' + (tipe === 'PENGIKATAN' ? 'pengikatan' : 'klasifikasi') + ' tersimpan.');
    viewDetail(st.detId);
  }

  async function simpanKeputusan(jenis) {
    const nama = jenis === 'pengikatan' ? 'keputusanPengikatan' : 'keputusanKlasifikasi';
    const pilih = document.querySelector('input[name=' + nama + ']:checked');
    if (!pilih) return toast('Pilih keputusan terlebih dahulu.', 'error');
    loading(true);
    const r = await API.panggil('saveSubChecklist', {
      id: st.detId, tipe: jenis === 'pengikatan' ? 'PENGIKATAN' : 'KLASIFIKASI',
      kelas: jenis === 'pengikatan' ? st.ikat : st.klas, items: [], keputusan: pilih.value
    });
    loading(false);
    if (!r.success) return gagal(r);
    toast('Keputusan legal tersimpan.');
    viewDetail(st.detId);
  }

  async function aksiDetail(aksi) {
    if (aksi === 'simpanCek') return simpanKelengkapan();
    if (aksi === 'pdf') {
      loading(true);
      const r = await API.panggil('pdfPengajuan', { id: st.detId });
      loading(false);
      if (!r.success) return gagal(r);
      return unduhBase64(r.base64, 'application/pdf', r.namaBerkas);
    }
    if (aksi === 'revisi') {
      const catatan = await tanyaTeks('Kembalikan untuk revisi', 'Tulis alasan dan bagian yang perlu diperbaiki');
      if (!catatan) return;
      loading(true);
      const r = await API.panggil('advance', { id: st.detId, aksi: 'REVISI', catatan: catatan });
      loading(false);
      if (!r.success) return gagal(r);
      toast('Pengajuan dikembalikan untuk revisi.', 'warn');
      return viewDetail(st.detId);
    }
    if (aksi === 'maju') {
      const ok = await tanyaYa('Teruskan pengajuan', 'Tindakan ini dicatat di Log Aktivitas dan tidak dapat dibatalkan oleh Anda sendiri.');
      if (!ok) return;
      loading(true);
      const r = await API.panggil('advance', { id: st.detId, aksi: 'MAJU' });
      loading(false);
      if (!r.success) return gagal(r);
      toast('Pengajuan diteruskan ke tahap ' + (TAHAP[r.tahap] || r.tahap) + '.');
      return viewDetail(st.detId);
    }
  }

  document.addEventListener('click', function (e) {
    const t = e.target;
    if (t.closest && t.closest('[data-simpan-sub]')) {
      const b = t.closest('[data-simpan-sub]');
      return simpanSub(b.dataset.simpanSub, b.dataset.kelas);
    }
    if (t.closest && t.closest('[data-simpan-keputusan]')) {
      return simpanKeputusan(t.closest('[data-simpan-keputusan]').dataset.simpanKeputusan);
    }
  });

  // ---------- Laporan & audit ----------
  async function viewLaporan() {
    $('#view').innerHTML = skeleton('Laporan & Audit Log');
    const [rep, log] = await Promise.all([API.panggil('laporan'), API.panggil('activityLog', {})]);
    if (!rep.success) return gagal(rep);
    const r = rep.ringkas;
    $('#view').innerHTML =
      '<div class="page-head"><div><h1>Laporan &amp; Jejak Audit</h1><p class="sub">Monitoring pipeline kredit, SLA, dan log aktivitas sistem.</p></div>' +
      '<div class="actions"><button class="btn" id="btnCsvLap">Export Excel (.csv)</button></div></div>' +
      '<div class="kpi-row">' +
      kartuKpi('Total pengajuan aktif', r.totalAktif, 'berkas', '') +
      kartuKpi('Total plafond aktif', rp(r.plafondAktif), 'nilai portofolio', 'primary') +
      kartuKpi('Rata-rata hari di tahap', r.rataHari, 'hari (SLA maks. 7)', '') +
      kartuKpi('Siap akad', r.siapAkad, 'pengajuan', 'success') +
      '</div>' +
      '<div class="grid-2"><section class="card"><div class="card-h"><h2>Distribusi per tahap</h2></div>' + rep.perTahap.map(function (t) {
        return '<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line-2)"><span>' + esc(t.label) + '</span><span class="num"><b>' + t.jumlah + '</b> berkas · ' + rp(t.plafond) + '</span></div>';
      }).join('') + '</section>' +
      '<section class="card"><div class="card-h"><h2>Tertahan lebih dari 7 hari</h2><span class="tag">' + rep.tertahan.length + '</span></div>' + tabelRingkas(rep.tertahan) + '</section></div>' +
      '<section class="card"><div class="card-h"><h2>Jejak audit sistem</h2><input id="fLog" placeholder="Cari nama, aksi, ID…" style="max-width:320px"></div>' +
      '<div id="logWrap">' + (log.success ? tabelLog(log.items) : kosong(log.message)) + '</div></section>';
    $('#btnCsvLap').onclick = async function () {
      loading(true);
      const c = await API.panggil('exportCsv', {});
      loading(false);
      if (!c.success) return gagal(c);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\uFEFF' + c.csv], { type: 'text/csv;charset=utf-8' }));
      a.download = c.namaBerkas; document.body.appendChild(a); a.click(); a.remove();
    };
    let t = null;
    $('#fLog').oninput = function () {
      clearTimeout(t);
      t = setTimeout(async function () {
        const r2 = await API.panggil('activityLog', { q: $('#fLog').value.trim() });
        $('#logWrap').innerHTML = r2.success ? tabelLog(r2.items) : kosong(r2.message);
      }, 300);
    };
  }

  function tabelLog(items) {
    if (!items.length) return kosong('Tidak ada aktivitas yang cocok.');
    return '<div class="table-wrap" style="margin-top:12px"><table><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>ID pengajuan</th><th>Perubahan</th></tr></thead><tbody>' +
      items.map(function (l) {
        return '<tr><td class="num">' + esc(l.waktu) + '</td><td>' + esc(l.nama) + '<div class="muted">' + esc(ROLE_LABEL[l.role] || l.role) + '</div></td>' +
          '<td><span class="tag">' + esc(l.aksi) + '</span></td><td>' + (l.pengajuan ? '<a href="#/pengajuan/' + encodeURIComponent(l.pengajuan) + '">' + esc(l.pengajuan) + '</a>' : '-') + '</td>' +
          '<td class="muted">' + esc(l.sebelum) + (l.sebelum || l.sesudah ? ' → ' : '') + esc(l.sesudah) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  // ---------- Pengaturan master checklist (Loan Admin) ----------
  async function viewMaster() {
    if (st.me.role !== 'LOAN_ADMIN') { $('#view').innerHTML = kosong('Pengaturan hanya untuk Loan Admin.'); return; }
    $('#view').innerHTML = skeleton('Pengaturan Master Checklist');
    const res = await API.panggil('getMaster');
    if (!res.success) return gagal(res);
    const jenisOpsi = { PERORANGAN: 'Perorangan', BADAN_USAHA: 'Badan Usaha', PENGIKATAN: 'Pengikatan jaminan', KLASIFIKASI: 'Klasifikasi nasabah' };
    function gambar() {
      const list = res.items.filter(function (m) { return m.jenis === st.master; });
      $('#mWrap').innerHTML = '<div class="table-wrap"><table><thead><tr><th>Kode</th><th>Nama berkas</th><th>Sumber</th><th>Sifat</th><th>Aturan</th><th>Aktif</th></tr></thead><tbody>' +
        list.map(function (m) {
          return '<tr><td class="num">' + esc(m.kode) + '</td><td class="item-cell">' + esc(m.nama) + (m.kelas ? '<small>Kelas ' + esc(m.kelas) + '</small>' : '') + '</td>' +
            '<td class="muted">' + esc(m.sumber) + '</td><td><span class="pill ' + (m.sifat === 'WAJIB' ? 'pill-direksi' : 'pill-draft') + '">' + esc(m.sifat) + '</span></td>' +
            '<td class="muted">' + esc(m.aturan) + '</td><td><label><input type="checkbox" data-kode="' + esc(m.kode) + '"' + (m.aktif ? ' checked' : '') + ' style="width:18px;min-height:18px"></label></td></tr>';
        }).join('') + '</tbody></table></div>';
      $('#mWrap').querySelectorAll('input[type=checkbox]').forEach(function (cb) {
        cb.onchange = async function () {
          const r = await API.panggil('toggleMaster', { kode: cb.dataset.kode, aktif: cb.checked });
          if (!r.success) { cb.checked = !cb.checked; return gagal(r); }
          toast('Status item ' + r.kode + ' diperbarui.');
        };
      });
    }
    $('#view').innerHTML = '<div class="page-head"><div><h1>Pengaturan Master Checklist</h1><p class="sub">Daftar dokumen per jenis debitur dan kelas. Perubahan berlaku untuk pengajuan baru.</p></div></div>' +
      '<section class="card"><div class="seg" id="segMaster">' + Object.keys(jenisOpsi).map(function (k) {
        return '<button data-j="' + k + '" class="' + (st.master === k ? 'on' : '') + '">' + esc(jenisOpsi[k]) + '</button>';
      }).join('') + '</div><div id="mWrap" style="margin-top:14px"></div></section>';
    document.querySelectorAll('#segMaster button').forEach(function (b) {
      b.onclick = function () {
        st.master = b.dataset.j;
        document.querySelectorAll('#segMaster button').forEach(function (x) { x.classList.toggle('on', x === b); });
        gambar();
      };
    });
    gambar();
  }

  // ---------- Pengguna & akses (Administrator Sistem) ----------
  async function viewPengguna() {
    if (st.me.role !== 'ADMINISTRATOR') { $('#view').innerHTML = kosong('Halaman ini hanya untuk Administrator Sistem.'); return; }
    $('#view').innerHTML = skeleton('Pengguna & Akses');
    const r = await API.panggil('listPengguna');
    if (!r.success) return gagal(r);
    function gambar(items) {
      $('#tblPengguna').innerHTML = '<div class="table-wrap"><table><thead><tr><th>Nama pengguna</th><th>Nama lengkap</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
        items.map(function (u) {
          return '<tr><td class="num"><b>' + esc(u.username) + '</b></td><td>' + esc(u.nama) + (u.wajibGanti ? '<div class="muted">Wajib ganti sandi</div>' : '') + '</td>' +
            '<td><span class="tag">' + esc(ROLE_LABEL[u.role] || u.role) + '</span></td>' +
            '<td><span class="pill ' + (u.aktif ? 'pill-ok' : 'pill-bad') + '">' + (u.aktif ? 'Aktif' : 'Nonaktif') + '</span></td>' +
            '<td><div class="actions"><button class="btn sm" data-reset="' + esc(u.username) + '">Reset sandi</button>' +
            '<button class="btn sm" data-aktif="' + esc(u.username) + '" data-nilai="' + (u.aktif ? 'false' : 'true') + '">' + (u.aktif ? 'Nonaktifkan' : 'Aktifkan') + '</button></div></td></tr>';
        }).join('') + '</tbody></table></div>';
      document.querySelectorAll('[data-reset]').forEach(function (b) {
        b.onclick = async function () {
          const ok = await tanyaYa('Reset sandi', 'Sandi ' + b.dataset.reset + ' akan diganti dan semua sesinya diakhiri.');
          if (!ok) return;
          loading(true);
          const x = await API.panggil('resetSandi', { username: b.dataset.reset });
          loading(false);
          if (!x.success) return gagal(x);
          await tampilSandi(x.username, x.sandiSementara);
          viewPengguna();
        };
      });
      document.querySelectorAll('[data-aktif]').forEach(function (b) {
        b.onclick = async function () {
          loading(true);
          const x = await API.panggil('ubahAktifPengguna', { username: b.dataset.aktif, aktif: b.dataset.nilai === 'true' });
          loading(false);
          if (!x.success) return gagal(x);
          toast('Status ' + x.username + ' diperbarui.');
          viewPengguna();
        };
      });
    }
    $('#view').innerHTML = '<div class="page-head"><div><h1>Pengguna &amp; Akses</h1><p class="sub">Kelola akun login dan peran. Sandi sementara ditampilkan sekali dan wajib diganti pengguna saat masuk pertama.</p></div>' +
      '<div class="actions"><button class="btn primary" id="btnTambahUser">+ Tambah pengguna</button></div></div>' +
      '<section class="card"><div id="tblPengguna"></div></section>';
    gambar(r.items);
    $('#btnTambahUser').onclick = tambahPenggunaForm;
  }

  async function tambahPenggunaForm() {
    const opsiRole = Object.keys(ROLE_LABEL).map(function (k) { return '<option value="' + k + '">' + esc(ROLE_LABEL[k]) + '</option>'; }).join('');
    const h = await modal('Tambah pengguna', '<div class="grid-form" style="grid-template-columns:1fr">' +
      '<label class="field"><span>Nama pengguna (huruf kecil, angka, titik, strip)</span><input id="uNama" autocapitalize="off"></label>' +
      '<label class="field"><span>Nama lengkap</span><input id="uLengkap"></label>' +
      '<label class="field"><span>Peran</span><select id="uRole">' + opsiRole + '</select></label></div>', [
      { label: 'Batal', cls: 'ghost', nilai: function () { return null; } },
      { label: 'Buat akun', cls: 'primary', nilai: function () {
        const v = { username: $('#uNama').value.trim().toLowerCase(), nama: $('#uLengkap').value.trim(), role: $('#uRole').value };
        if (!v.username || !v.nama) { toast('Nama pengguna dan nama lengkap wajib diisi.', 'error'); return undefined; }
        return v;
      } }
    ]);
    if (!h) return;
    loading(true);
    const r = await API.panggil('tambahPengguna', h);
    loading(false);
    if (!r.success) return gagal(r);
    await tampilSandi(r.username, r.sandiSementara);
    viewPengguna();
  }

  function tampilSandi(username, sandi) {
    return modal('Sandi sementara', '<p>Catat dan berikan kepada pengguna. Sandi <b>hanya tampil sekali</b> dan wajib diganti saat masuk pertama.</p>' +
      '<div class="note info">Nama pengguna: <b>' + esc(username) + '</b><br>Sandi sementara: <b class="num">' + esc(sandi) + '</b></div>',
      [{ label: 'Sudah saya catat', cls: 'primary', nilai: function () { return true; } }]);
  }

  // ---------- Pengaturan umum ----------
  $('#formCari').addEventListener('submit', function (e) {
    e.preventDefault();
    st.filter = { q: $('#globalCari').value.trim() };
    st.halaman = 1;
    location.hash = '#/pengajuan';
    if (location.hash === '#/pengajuan') viewDaftar();
  });
  $('#btnMenu').onclick = function () { $('#sidebar').classList.toggle('open'); };
  $('#btnLogout').onclick = function () { keluar('Anda sudah keluar dari sesi.'); };
  $('#formLogin').addEventListener('submit', prosesLogin);
  window.addEventListener('hashchange', function () {
    $('#sidebar').classList.remove('open');
    route();
  });

  // ---------- Mulai ----------
  document.addEventListener('DOMContentLoaded', function () { boot(); });
})();
