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
  const KELAS_KLAS = { A: 'Perorangan menikah, jaminan harta bersama', B: 'Belum menikah, cerai, atau janda atau duda', C: 'Pemilik jaminan sudah meninggal (waris)', D: 'Perseroan Terbatas (PT)', E: 'CV, firma, koperasi dan yayasan' };
  const KELAS_IKAT = { HT: 'Hak Tanggungan (SKMHT/APHT)', FIDUSIA: 'Jaminan Fidusia' };
  const MAX_UPLOAD = 10 * 1024 * 1024;
  const MAX_GAMBAR = 1024 * 1024;
  const MAKS_TAMBAHAN = 10, MAKS_FITUR = 6;
  // Peran yang tidak menampilkan panel pratinjau berkas di halaman detail pengajuan.
  const TANPA_PANEL = ['AO', 'LEGAL', 'LOAN_ADMIN', 'DIREKSI'];
  const ROLE_CABANG = ['AO', 'LOAN_ADMIN'];
  const CABANG_LABEL = { KANTOR_PUSAT: 'Kantor Pusat', KANTOR_CABANG_TEMBESI: 'Kantor Cabang Tembesi' };
  const JAMINAN_JENIS = { SHM: 'Sertipikat Hak Milik (SHM)', SHGB: 'Sertifikat HGB', BPKB: 'BPKB Kendaraan', INVOICE: 'Invoice / Faktur', LAINNYA: 'Lainnya' };
  const KEPUTUSAN = { SESUAI: 'Dapat dilakukan / memenuhi syarat', PENDING: 'Pending / perlu dokumen tambahan', TIDAK: 'Tidak dapat dilakukan / cacat yuridis' };
  const STATUS_LEGAL_LABEL = { LENGKAP: 'Lengkap', TIDAK_LENGKAP: 'Tidak lengkap', VALID: 'Lengkap', SYARAT: 'Tidak lengkap', REVISI: 'Tidak lengkap' };
  const angka = function (v) { return String(v == null ? '' : v).replace(/\D/g, ''); };
  const fmtRp = function (v) { const d = angka(v); return d ? d.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : ''; };

  const st = { draft: {}, kep: {}, jalur: '', me: null, filter: {}, halaman: 1, det: null, detId: '', tab: 'kelengkapan', klas: 'A', ikat: 'HT', previewUrl: '', master: 'PERORANGAN' };

  const IKON_BULAN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z"/></svg>';
  const IKON_MATAHARI = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';

  // ---------- Utilitas UI ----------
  function toast(msg, tipe) {
    const el = document.createElement('div');
    el.className = 'toast ' + (tipe || 'ok');
    el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(function () { el.remove(); }, 3800);
  }
  // Indikator sibuk: bilah tipis di atas layar. Layar tetap bisa dipakai saat server bekerja.
  let sibukHitung = 0;
  function loading(on) {
    sibukHitung = Math.max(0, sibukHitung + (on ? 1 : -1));
    const bilah = $('#bilahSibuk');
    if (bilah) bilah.classList.toggle('aktif', sibukHitung > 0);
  }
  function gagal(res) { toast((res && res.message) || 'Terjadi kesalahan. Coba lagi.', 'error'); }
  function pill(tahap) { return '<span class="pill ' + (TAHAP_CLS[tahap] || '') + '">' + esc(TAHAP[tahap] || tahap) + '</span>'; }
  function skeleton(judul) {
    return '<div class="page-head"><h1>' + esc(judul) + '</h1></div><div class="card"><div class="skeleton" style="width:60%"></div><br><div class="skeleton" style="width:90%"></div><br><div class="skeleton" style="width:75%"></div></div>';
  }
  function kosong(teks) { return '<div class="empty">' + esc(teks) + '</div>'; }

  // Stale-while-revalidate: data terakhir tampil seketika; server hanya mengirim ulang bila isinya berubah.
  function muat(aksi, data, render) {
    let tampil = false;
    return API.swr(aksi, data, 30000, function (res) {
      if (!res || !res.success) return;
      tampil = true;
      render(res);
    }).then(function (res) {
      if (res && !res.success && !tampil) $('#view').innerHTML = kosong(res.message || 'Data belum dapat dimuat. Coba lagi.');
      return res;
    });
  }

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

  // Mengecilkan gambar di peramban: sisi terpanjang dibatasi, lalu kualitas diturunkan sampai muat di maksBytes.
  function kecilkanGambar(file, maksSisi, maksBytes, tipe) {
    return new Promise(function (resolve, reject) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        const coba = function (q, sisiNow) {
          const skala = Math.min(1, sisiNow / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * skala));
          c.height = Math.max(1, Math.round(img.height * skala));
          const ctx = c.getContext('2d');
          if (tipe === 'image/jpeg') { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height); }
          ctx.drawImage(img, 0, 0, c.width, c.height);
          c.toBlob(function (blob) {
            if (!blob) return reject(new Error('Gambar tidak dapat diproses.'));
            if (blob.size <= maksBytes) {
              const fr = new FileReader();
              fr.onload = function () { resolve({ mime: tipe, base64: String(fr.result).split(',')[1] }); };
              fr.readAsDataURL(blob);
              return;
            }
            if (tipe === 'image/jpeg' && q > 0.5) return coba(q - 0.1, sisiNow);
            if (sisiNow > 320) return coba(0.9, Math.round(sisiNow * 0.8));
            reject(new Error('Gambar masih terlalu besar. Pilih gambar lain.'));
          }, tipe, q);
        };
        coba(0.9, maksSisi);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Berkas gambar tidak dapat dibaca.')); };
      img.src = url;
    });
  }

  // ---------- Login & sesi ----------
  function tampilkan(bagian) {
    $('#login').classList.toggle('hidden', bagian !== 'login');
    $('#app').classList.toggle('hidden', bagian !== 'app');
  }

  const IKON_FITUR = [
    '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z"/><path d="M9 12l2 2 4-4"/></svg>',
    '<svg viewBox="0 0 24 24"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>',
    '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>'
  ];
  const IKON_MATA = '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const IKON_MATA_CORET = '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 6.1A10 10 0 0112 6c6.4 0 10 6 10 6a17 17 0 01-3.2 3.9M6.6 6.6A17 17 0 002 12s3.6 7 10 7a9.8 9.8 0 005.4-1.6"/></svg>';

  function tampilkanLogin(pesan) {
    tampilkan('login');
    $('#loginMsg').textContent = pesan || '';
    const ingat = localStorage.getItem('elaon.ingat') || '';
    $('#loginNama').value = ingat;
    $('#loginIngat').checked = !!ingat;
    (ingat ? $('#loginSandi') : $('#loginNama')).focus();
    muatTampilanLogin();
  }

  async function muatTampilanLogin() {
    let cache = null;
    try { cache = JSON.parse(localStorage.getItem('elaon.loginCache')); } catch (e) { cache = null; }
    if (cache && cache.r) renderLogin(cache.r);
    const r = await API.panggil('loginContent');
    if (r.success) {
      renderLogin(r);
      try { localStorage.setItem('elaon.loginCache', JSON.stringify({ r: r })); } catch (e) { /* kuota penuh: abaikan */ }
    }
  }

  function renderLogin(r) {
    const c = r.content;
    $('#lJudul').innerHTML = esc(c.judul).replace(/\n/g, '<br>');
    $('#lSub').textContent = c.sub || '';
    $('#lSub').classList.toggle('hidden', !c.sub);
    $('#lDesc').textContent = c.deskripsi || '';
    $('#lDesc').classList.toggle('hidden', !c.deskripsi);
    $('#lExtra').innerHTML = (c.tambahan || []).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
    $('#lFitur').innerHTML = (c.fitur || []).map(function (f, i) {
      return '<li><span class="ico">' + IKON_FITUR[i % IKON_FITUR.length] + '</span>' + esc(f) + '</li>';
    }).join('');
    $('#lSambut').textContent = c.sambutJudul;
    $('#lSambutSub').textContent = c.sambutSub;
    $('#btnLogin').innerHTML = esc(c.tombol) + ' &rarr;';
    $('#lFoot').textContent = c.catatanKaki;
    const hero = $('#loginHero');
    hero.classList.toggle('has-hero', !!r.hero);
    hero.style.backgroundImage = r.hero ? "url('" + r.hero + "')" : '';
    hero.style.backgroundSize = 'auto ' + (Number(c.heroSkala) || 100) + '%';
    hero.style.backgroundPosition = (c.heroX == null ? 50 : c.heroX) + '% ' + (c.heroY == null ? 50 : c.heroY) + '%';
    hero.style.backgroundRepeat = 'no-repeat';
    $('#loginJudul').style.transform = 'translate(' + (Number(c.judulGeserX) || 0) + 'px, ' + (Number(c.judulGeserY) || 0) + 'px)';
    $('#lJudul').style.color = c.judulWarna || '';
    $('#lJudul').style.fontSize = (Number(c.judulUkuran) || 44) + 'px';
    $('#lSub').style.color = c.subWarna || '';
    $('#lSub').style.fontSize = (Number(c.subUkuran) || 22) + 'px';
  }

  function toggleSandi() {
    const inp = $('#loginSandi'), btn = $('#btnToggleSandi');
    const terlihat = inp.type === 'password';
    inp.type = terlihat ? 'text' : 'password';
    btn.innerHTML = terlihat ? IKON_MATA_CORET : IKON_MATA;
    btn.classList.toggle('on', terlihat);
    btn.setAttribute('aria-pressed', String(terlihat));
    btn.setAttribute('aria-label', terlihat ? 'Sembunyikan sandi' : 'Tampilkan sandi');
  }

  async function prosesLogin(e) {
    e.preventDefault();
    const btn = $('#btnLogin');
    const sandi = $('#loginSandi').value;
    btn.disabled = true;
    loading(true);
    const r = await API.panggil('login', { username: $('#loginNama').value.trim(), password: sandi }, { sesudah: [['dashboard', {}]] });
    loading(false);
    btn.disabled = false;
    if (!r.success) { $('#loginMsg').textContent = r.message; return; }
    if ($('#loginIngat').checked) localStorage.setItem('elaon.ingat', $('#loginNama').value.trim());
    else localStorage.removeItem('elaon.ingat');
    API.setSesi(r.token, r.exp);
    st.me = r.me;
    API.simpanMe(r.me);
    $('#loginSandi').value = '';
    $('#loginMsg').textContent = '';
    if (st.me.wajibGanti) return gantiSandiWajib(sandi);
    masuk();
  }

  // Ambil lebih dulu data daftar peran ini saat idle, agar pindah menu terasa instan.
  function prefetchPeran() {
    const r = st.me && st.me.role;
    const daftar = [['dashboard', {}]];
    if (r === 'AO') daftar.push(['listPengajuan', { halaman: 1 }], ['listPengajuan', { grup: 'AO_DRAFT', halaman: 1 }]);
    if (r === 'LEGAL') daftar.push(['listPengajuan', { grup: 'LEGAL', halaman: 1 }]);
    if (r === 'LOAN_ADMIN') daftar.push(['listPengajuan', { halaman: 1 }], ['arsipDaftar', { q: '', halaman: 1 }]);
    if (r === 'DIREKSI') daftar.push(['listPengajuan', { grup: 'DIREKSI_ADMIN', halaman: 1 }], ['listPengajuan', { grup: 'DIREKSI_LEGAL', halaman: 1 }]);
    if (r === 'ADMINISTRATOR') daftar.push(['listPengajuan', { halaman: 1 }], ['getMaster', {}], ['getKopPdf', {}], ['loginContent', {}], ['listPengguna', {}], ['laporan', {}]);
    const jalankan = function () { API.prefetch(daftar); };
    if (window.requestIdleCallback) requestIdleCallback(jalankan, { timeout: 1500 }); else setTimeout(jalankan, 500);
  }

  function masuk() {
    tampilkan('app');
    pasangShell();
    pasangLogo();
    route();
    prefetchPeran();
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
    if (/GANTI|XXXX/.test((window.APP_CONFIG && window.APP_CONFIG.GAS_URL) || '')) return tampilkanLogin('Konfigurasi belum lengkap. Hubungi Administrator Sistem.');
    if (!API.punyaSesi()) return tampilkanLogin('');
    const tersimpan = API.bacaMe();
    if (tersimpan && !tersimpan.wajibGanti) {
      // Layar utama tampil seketika; sesi diverifikasi di latar.
      st.me = tersimpan;
      masuk();
      API.panggil('me').then(function (r) {
        if (r.success) { st.me = r.me; API.simpanMe(r.me); pasangShell(); return; }
        if (r.code === 401 || r.code === 403) { API.hapusSesi(); tampilkanLogin(r.message || ''); }
      }).catch(function () { /* jaringan gagal: tetap di layar, dicoba lagi saat navigasi */ });
      return;
    }
    loading(true);
    const r = await API.panggil('me');
    loading(false);
    if (!r.success) {
      API.hapusSesi();
      return tampilkanLogin(r.code === 401 || r.code === 403 ? r.message : '');
    }
    st.me = r.me;
    API.simpanMe(r.me);
    if (st.me.wajibGanti) return gantiSandiWajib('');
    masuk();
  }

  function pasangShell() {
    const nama = st.me.nama || st.me.email;
    $('#rolePill').textContent = ROLE_LABEL[st.me.role] || st.me.role;
    $('#branchBox').textContent = ROLE_CABANG.indexOf(st.me.role) >= 0
      ? (CABANG_LABEL[st.me.cabang] || 'Kantor belum diatur')
      : 'Seluruh kantor';
    const inisial = nama.split(' ').slice(0, 2).map(function (k) { return k.charAt(0); }).join('').toUpperCase();
    $('#avatar').innerHTML = st.me.logo ? '<img alt="" src="' + st.me.logo + '">' : esc(inisial);
    $('#meBox').innerHTML = '<b>' + esc(nama) + '</b>' + esc(ROLE_LABEL[st.me.role] || st.me.role) + '<br><span class="muted" style="color:#9DB8FF">' + esc(st.me.email) + '</span>';
    document.querySelectorAll('.nav a[data-role]').forEach(function (a) {
      const peran = a.dataset.role.split(',');
      a.classList.toggle('hidden', peran.indexOf(st.me.role) < 0);
    });
  }

  // ---------- Routing ----------
  // Halaman detail pengajuan menyorot menu asal peran (Review Legal atau Daftar Persetujuan).
  function aktifMenu(sec) {
    if (sec === 'pengajuan' && st.me.role === 'LEGAL') return 'legal';
    if (sec === 'pengajuan' && st.me.role === 'DIREKSI') return 'persetujuan';
    return sec;
  }
  function kembaliUrl() {
    if (st.me.role === 'LEGAL') return '#/legal';
    if (st.me.role === 'DIREKSI') return '#/persetujuan';
    return '#/pengajuan';
  }
  const RUTE = [
    [/^#\/kop$/, function () { return viewKop(); }],
    [/^#\/checklist(?:\/(.+))?$/, function (m) { return viewChecklist(m[1] ? decodeURIComponent(m[1]) : ''); }],
    [/^#?\/?$|^#\/beranda$/, function () { return viewBeranda(); }],
    [/^#\/pengajuan\/baru$/, function () { return viewBaru(); }],
    [/^#\/pengajuan\/(.+)$/, function (m) { var q = decodeURIComponent(m[1]).split('?'); var ps = new URLSearchParams(q[1] || ''); return viewDetail(q[0], ps.get('jalur') || '', ps.get('tab') || ''); }],
    [/^#\/pengajuan$/, function () { return viewDaftar(); }],
    [/^#\/arsip(\/.*)?$/, function () { return window.ArsipUI.route(location.hash); }],
    [/^#\/laporan$/, function () { return viewLaporan(); }],
    [/^#\/master$/, function () { return viewMaster(); }],
    [/^#\/tampilan$/, function () { return viewTampilan(); }],
    [/^#\/pengguna$/, function () { return viewPengguna(); }],
    [/^#\/profil$/, function () { return viewProfil(); }],
    [/^#\/legal$/, function () { return viewLegal(); }],
    [/^#\/persetujuan$/, function () { return viewPersetujuan(); }]
  ];

  function route() {
    if (!st.me) return;
    const h = location.hash || '#/beranda';
    const sec = h === '#/pengajuan/baru' ? 'baru' : ((h.replace(/^#\/?/, '').split('/')[0]) || 'beranda');
    if (st.me.role === 'ADMINISTRATOR' && sec === 'beranda') { location.hash = '#/pengajuan'; return; }
    document.querySelectorAll('.nav a').forEach(function (a) { a.classList.toggle('active', a.dataset.route === aktifMenu(sec)); });
    for (let i = 0; i < RUTE.length; i++) {
      const m = h.match(RUTE[i][0]);
      if (m) return RUTE[i][1](m);
    }
    location.hash = '#/beranda';
  }

  function bisaDaftar() { return ['AO', 'LOAN_ADMIN', 'ADMINISTRATOR'].indexOf(st.me.role) >= 0; }

  // ---------- Beranda ----------
  function kartuKpi(label, nilai, sub, kelas) {
    return '<div class="kpi ' + kelas + '"><span class="lbl">' + esc(label) + '</span><span class="val">' + esc(nilai) + '</span><span class="sub2">' + esc(sub) + '</span></div>';
  }

  function tujuanRingkas(id, jalur) {
    return '#/pengajuan/' + encodeURIComponent(id) + (jalur ? '?jalur=' + jalur : '');
  }

  // Loan Admin tidak melihat nomor pengajuan pada tahap Review Legal dan Siap Akad.
  function sembunyiNomor(r) {
    return st.me.role === 'LOAN_ADMIN' && ['LEGAL', 'SIAP_AKAD'].indexOf(r.tahap) >= 0;
  }

  function tabelRingkas(items, dengan, bisaHapus, jalur) {
    if (!items || !items.length) return kosong('Belum ada pengajuan.');
    const ao = st.me.role === 'AO';
    const kepala = '<th>Tanggal pengajuan</th><th>No. Pengajuan</th><th>Debitur</th><th>Fasilitas</th><th class="r">Plafond</th><th>Tahap</th><th>Tahap sejak</th><th>Aksi</th>';
    return '<div class="table-wrap"><table><thead><tr>' + kepala + '</tr></thead><tbody>' +
      items.map(function (r) {
        const nomor = sembunyiNomor(r) ? '<td><span class="muted">—</span></td>' : '<td><a href="' + tujuanRingkas(r.id, jalur) + '"><b>' + esc(r.id) + '</b></a></td>';
        const tahap = ao ? tahapAo(r) : pill(r.tahap) + (r.revisi ? ' <span class="pill pill-revisi">* Revisi</span>' : '');
        const aksi = ao ? aksiAo(r) : (dengan ? '<a class="btn sm primary" href="' + tujuanRingkas(r.id, jalur) + '">Proses</a>' : '<a class="btn sm" href="' + tujuanRingkas(r.id, jalur) + '">Lihat</a>') + (bisaHapus ? ' <button class="btn sm danger" data-hapus-pengajuan="' + esc(r.id) + '">Hapus</button>' : '');
        return '<tr><td class="num">' + esc(r.dibuat || '-') + '</td>' + nomor +
          '<td>' + esc(r.nama) + (r.adminKurang ? ' <span class="pill pill-revisi">Dokumen kurang ' + r.adminKurang + '</span>' : '') + '<div class="muted">' + esc(r.ao) + '</div></td>' +
          '<td><span class="tag">' + esc(r.jenisKredit) + '</span></td>' +
          '<td class="r">' + rp(r.plafond) + '</td>' +
          '<td>' + tahap + '</td>' +
          '<td class="num">' + esc(r.hari) + ' hari</td>' +
          '<td>' + aksi + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  // Tahap untuk AO: pill tahap saat ini, langkah yang sudah dilalui, dan alasan bila belum siap akad.
  const URUT_TAHAP_AO = ['Draft AO', 'Pemeriksaan Admin', 'Review Legal', 'Persetujuan Direksi', 'Siap Akad'];
  function tahapAo(r) {
    if (r.tahap === 'SIAP_AKAD') return pill('SIAP_AKAD');
    const langkah = r.langkah < 0 ? 0 : r.langkah;
    const jejak = URUT_TAHAP_AO.map(function (n, i) {
      const tanda = i < langkah ? '✓' : (i === langkah ? '●' : '○');
      return '<span' + (i === langkah ? ' style="color:var(--navy);font-weight:700"' : '') + '>' + tanda + ' ' + esc(n) + '</span>';
    }).join(' · ');
    const belum = (r.belum && r.belum.length)
      ? '<div class="belum">Belum siap akad: ' + r.belum.map(esc).join('; ') + '.</div>'
      : '';
    return pill(r.tahap) + (r.revisi ? ' <span class="pill pill-revisi">* Revisi</span>' : '') +
      '<div class="progres-tahap">' + jejak + '</div>' + belum;
  }

  // Dua tombol untuk AO: kelengkapan (selalu) dan pengikatan & klasifikasi (setelah Direksi menyetujui hasil legal).
  function aksiAo(r) {
    const dasar = '#/pengajuan/' + encodeURIComponent(r.id);
    const kelengkapan = '<a class="btn sm" href="' + dasar + '?tab=kelengkapan">Lihat kelengkapan berkas</a>';
    const siapLegal = r.legalStatus === 'DISETUJUI';
    const ikat = siapLegal
      ? '<a class="btn sm" href="' + dasar + '?tab=pengikatan">Lihat pengikatan &amp; klasifikasi</a>'
      : '<span class="btn sm" aria-disabled="true" title="Tersedia setelah Direksi menyetujui hasil legal" style="opacity:.5;cursor:not-allowed">Lihat pengikatan &amp; klasifikasi</span>';
    return '<div class="aksi-ao">' + kelengkapan + ikat + '</div>';
  }

  function barTahap(perTahap) {
    const maks = Math.max(1, Math.max.apply(null, Object.keys(perTahap).map(function (k) { return perTahap[k]; })));
    return Object.keys(TAHAP).filter(function (k) { return perTahap[k] !== undefined; }).map(function (k) {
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

  // Tugas Saya: Direksi melihat permohonan Loan Admin dan Legal dalam dua bagian, sama seperti Daftar Persetujuan.
  function tugasCards(res) {
    if (st.me.role !== 'DIREKSI') {
      return '<section class="card"><div class="card-h"><h2>Tugas Saya</h2><span class="tag">' + res.tugas.length + ' berkas</span></div>' + tabelRingkas(res.tugas, true) + '</section>';
    }
    const admin = res.tugasAdmin || [];
    const legal = res.tugasLegal || [];
    return '<section class="card"><div class="card-h"><h2>Permohonan dari Bagian Loan Admin</h2><span class="tag">' + admin.length + ' berkas</span></div>' + tabelRingkas(admin, true, false, 'admin') + '</section>' +
      '<section class="card" style="margin-top:16px"><div class="card-h"><h2>Permohonan dari Bagian Legal</h2><span class="tag">' + legal.length + ' berkas</span></div>' + tabelRingkas(legal, true, false, 'legal') + '</section>';
  }

  function renderBeranda(res) {
    if (!res || !res.success) return;
    const k = res.kpi;
    const aksiBaru = '';
    $('#view').innerHTML =
      '<div class="page-head"><div><h1>Selamat datang, ' + esc(st.me.nama) + '</h1><p class="sub">PT BPR Mitra Lestari · ' + esc(ROLE_LABEL[st.me.role]) + '</p></div>' +
      '<div class="actions">' + aksiBaru + (bisaDaftar() ? '<a class="btn" href="#/pengajuan">Daftar Pengajuan</a>' : '') + '</div></div>' +
      '<div class="kpi-row">' +
      kartuKpi('Menunggu tindakan saya', k.menungguSaya, 'pengajuan', 'primary') +
      kartuKpi(st.me.role === 'ADMINISTRATOR' ? 'Total dalam proses' : 'Berkas di tahap saya', k.aktif, 'berkas · ' + rp(k.plafondAktif) + ' plafon', '') +
      kartuKpi('Siap akad minggu ini', k.siapAkadMinggu, 'pengajuan', 'success') +
      kartuKpi('Perlu revisi', k.revisi, 'berkas dikembalikan', 'danger') +
      '</div>' +
      tugasCards(res) +
      // Direksi hanya melihat Tugas Saya. Peran lain melihat Tertahan lebih dari 7 hari di bawah Tugas Saya.
      (st.me.role === 'DIREKSI' ? '' :
        '<section class="card" style="margin-top:16px"><div class="card-h"><h2>Tertahan lebih dari 7 hari</h2><span class="tag">' + res.tertahan.length + ' berkas</span></div>' +
        (res.tertahan.length ? tabelRingkas(res.tertahan) : kosong('Tidak ada pengajuan tertahan.')) +
        '<h3 class="mt">Distribusi per tahap</h3>' + barTahap(res.perTahap) + '</section>') +
      (st.me.role === 'ADMINISTRATOR' ? '<section class="card"><div class="card-h"><h2>Pengajuan Terbaru</h2><a href="#/pengajuan">Lihat semua</a></div>' + tabelRingkas(res.terbaru) + '</section>' : '') +
      (st.me.role === 'ADMINISTRATOR' ? '<section class="card"><div class="card-h"><h2>Aktivitas Terbaru</h2><span class="muted">Jejak audit</span></div>' + daftarLog(res.logs) + '</section>' : '');
  }

  // ---------- Daftar pengajuan ----------
  function opsi(obj, pilih, kosongLabel) {
    return '<option value="">' + esc(kosongLabel) + '</option>' + Object.keys(obj).map(function (k) {
      return '<option value="' + k + '"' + (pilih === k ? ' selected' : '') + '>' + esc(obj[k]) + '</option>';
    }).join('');
  }

  async function viewDaftar() {
    if (!bisaDaftar()) { $('#view').innerHTML = kosong('Halaman ini tidak tersedia untuk peran Anda. Gunakan menu di sebelah kiri.'); return; }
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
    API.swr('listPengajuan', Object.assign({}, st.filter, { halaman: st.halaman }), 30000, function (res) { if (!res.success) return; (function (res) {    $('#totalTxt').textContent = res.total + ' pengajuan';
    $('#tblWrap').innerHTML = tabelRingkas(res.items, false, st.me.role === 'ADMINISTRATOR');
    $('#pager').innerHTML = '<span>Halaman ' + res.halaman + ' dari ' + res.halamanTotal + '</span><span class="actions">' +
      '<button class="btn sm" id="pPrev"' + (res.halaman <= 1 ? ' disabled' : '') + '>‹ Sebelumnya</button>' +
      '<button class="btn sm" id="pNext"' + (res.halaman >= res.halamanTotal ? ' disabled' : '') + '>Berikutnya ›</button></span>';
    const prev = $('#pPrev'), next = $('#pNext');
    if (prev) prev.onclick = function () { st.halaman--; muatDaftar(); };
    if (next) next.onclick = function () { st.halaman++; muatDaftar(); };})(res); }).then(function (res) { if (!res.success) return gagal(res); });

  }

  // ---------- Dokumen checklist (AO): kelengkapan yang dikirim ke Loan Admin ----------
  async function viewChecklist(id) {
    if (st.me.role !== 'AO') { $('#view').innerHTML = kosong('Halaman ini hanya untuk Account Officer.'); return; }
    if (!id) return viewChecklistDaftar();
    $('#view').innerHTML = skeleton('Dokumen Checklist');
    muat('getPengajuan', { id: id }, function (res) { renderChecklist(res, id); });
  }

  function renderChecklist(res, id) {
    st.det = res; st.detId = id; st.dj = null;
    const p = res.pengajuan;
    const bisaKirim = res.aksi.isiCekAO && p.tahap === 'DRAFT' && sudahSimpanCek(res);
    $('#view').innerHTML =
      '<div class="page-head"><div><a href="#/checklist" class="muted">← Daftar dokumen checklist</a>' +
      '<h1 style="margin-top:6px">' + esc(p.nama) + '</h1>' +
      '<p class="sub">' + esc(p.id) + ' · ' + esc(p.jenisKredit) + ' · ' + esc(p.jenisDebitur === 'PERORANGAN' ? 'Perorangan' : 'Badan Usaha') + ' · <span id="checklistSub"></span></p>' +
      (p.revisi && p.catatanRevisi ? '<div class="note warn" style="margin-top:10px"><b>Catatan revisi:</b> ' + esc(p.catatanRevisi) + '</div>' : '') +
      '</div>' +
      (bisaKirim ? '<div class="dock"><button class="btn primary" id="btnKirimChecklist">Kirim ke Loan Admin</button></div>' : '') + '</div>' +
      '<section class="card">' + (bisaKirim ? '' : (res.aksi.isiCekAO
        ? '<div class="note info" style="margin-bottom:12px">Isi checklist lalu klik Simpan Checklist. Setelah disimpan, tombol kirim ke Loan Admin muncul. Item wajib yang belum Ada tercatat sebagai kekurangan untuk Direksi.</div>'
        : '<div class="note info" style="margin-bottom:12px">Checklist ini sudah dikirim ke Loan Admin dan tidak dapat diubah lagi.</div>')) +
      '<div id="panelTab">' + tabKelengkapan() + '</div></section>';
    hubungkanProgres();
    hitungProgres();
    const sv = $('#btnSimpanCekBawah'); if (sv) sv.onclick = simpanChecklistAO;
    const kr = $('#btnKirimChecklist'); if (kr) kr.onclick = function () { aksiDetail('maju'); };
  }

  async function simpanChecklistAO() {
    const items = kumpulItem($('#panelTab'));
    const konversi = items.map(function (it) {
      const o = { kode: it.kode };
      if (it.catatan !== undefined) o.catatan = it.catatan;
      if (it.cekAo !== undefined) o.cek_ao = it.cekAo;
      return o;
    });
    const r = await API.panggil('saveKelengkapan', { id: st.detId, items: konversi }, { sesudah: SESUDAH_DETAIL(st.detId) });
    if (!r.success) return gagal(r);
    toast('Checklist tersimpan (' + r.diperbarui + ' item).');
    tandaiSimpanCek(st.detId);
    viewChecklist(st.detId);
  }

  async function viewChecklistDaftar() {
    $('#view').innerHTML = skeleton('Dokumen Checklist');
    API.swr('listPengajuan', { grup: 'AO_DRAFT', halaman: 1 }, 30000, function (r) { if (!r.success) return; (function (r) {    const baris = r.items.map(function (p) {
      return '<tr><td><b>' + esc(p.id) + '</b></td><td>' + esc(p.nama) + (p.revisi ? ' <span class="pill pill-revisi">* Revisi</span>' : '') + '</td>' +
        '<td><span class="tag">' + esc(p.jenisKredit) + '</span></td><td class="r">' + rp(p.plafond) + '</td>' +
        '<td class="num">' + esc(p.hari) + ' hari</td>' +
        '<td><a class="btn sm primary" href="#/checklist/' + encodeURIComponent(p.id) + '">Buka checklist</a></td></tr>';
    }).join('');
    $('#view').innerHTML = '<div class="page-head"><div><h1>Dokumen Checklist</h1>' +
      '<p class="sub">Kelengkapan berkas pengajuan yang sedang Anda siapkan. Setelah lengkap, kirim ke Loan Admin.</p></div></div>' +
      '<section class="card"><div class="card-h"><h2>Pengajuan yang belum dikirim</h2><span class="tag">' + r.total + ' pengajuan</span></div>' +
      (r.items.length
        ? '<div class="table-wrap"><table><thead><tr><th>No. Pengajuan</th><th>Debitur</th><th>Fasilitas</th><th class="r">Plafond</th><th>Sejak</th><th></th></tr></thead><tbody>' + baris + '</tbody></table></div>'
        : kosong('Belum ada checklist yang perlu dikirim. Buat pengajuan baru terlebih dahulu.')) + '</section>';})(r); }).then(function (r) { if (!r.success) return gagal(r); });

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
      '<label class="field"><span>Plafond diajukan (Rp) *</span><input id="fPlafond" inputmode="numeric" autocomplete="off" placeholder="0" required></label>' +
      '<label class="field"><span>Jangka waktu (bulan) *</span><input id="fJangka" type="number" min="1" max="120" required></label>' +
      '<label class="field"><span>Kredit sindikasi?</span><select id="fSindikasi"><option value="TIDAK">Tidak</option><option value="YA">Ya</option></select></label>' +
      '<label class="field"><span>Jaminan atas nama berbeda dengan debitur?</span><select id="fBeda"><option value="TIDAK">Tidak</option><option value="YA">Ya</option></select></label>' +
      '</div>' +
      '<div class="actions" style="justify-content:flex-end;border-top:1px solid var(--line);padding-top:14px">' +
      '<a class="btn ghost" href="#/pengajuan">Batal</a><button class="btn primary" type="submit" id="btnKirimBaru">Simpan dan Buat Pengajuan</button></div>' +
      '</form>';
    $('#fPlafond').addEventListener('input', function () { this.value = fmtRp(this.value); });
    $('#formBaru').addEventListener('submit', async function (e) {
      e.preventDefault();
      const btn = $('#btnKirimBaru');
      btn.disabled = true;
      const data = {
        jenis_debitur: document.querySelector('input[name=debitur]:checked').value,
        jenis_kredit: document.querySelector('input[name=kredit]:checked').value,
        nama_debitur: $('#fNama').value, no_rekening: $('#fRek').value, no_pk: $('#fPk').value,
        plafond: angka($('#fPlafond').value), jangka_bulan: $('#fJangka').value,
        sindikasi: $('#fSindikasi').value, jaminan_beda_nama: $('#fBeda').value
      };
      const r = await API.panggil('createPengajuan', data, { sesudah: [['listPengajuan', { halaman: 1 }]] });
      btn.disabled = false;
      if (!r.success) return gagal(r);
      toast('Pengajuan ' + r.id + ' dibuat. Lengkapi checklist awal.');
      st.filter = {}; st.halaman = 1;
      location.hash = '#/checklist/' + encodeURIComponent(r.id);
    });
  }

  // ---------- Detail pengajuan (split-screen) ----------
  async function viewDetail(id, jalur, tab) {
    if (jalur !== undefined) st.jalur = jalur;
    if (st.detId !== id) {
      st.detId = id;
      st.draft = {}; st.kep = {}; st.dj = null;
      st.tab = st.me.role === 'DIREKSI' ? 'direksi' : (st.me.role === 'LEGAL' ? 'pengikatan' : 'kelengkapan');
    }
    if (tab) st.tab = tab;
    $('#view').innerHTML = skeleton('Pengajuan ' + id);
    if (st.me.role !== 'AO') {
      API.swr('dataJaminan', { id: id }, 30000, function (dj) {
        if (!dj || !dj.success) return;
        st.dj = dj;
        if (st.det && st.det.pengajuan.id === id) renderDetail();
      });
    }
    muat('getPengajuan', { id: id }, function (res) {
      st.det = res;
      renderDetail();
    });
  }

  function stepper(p) {
    const tahap = p.tahap;
    let urut = ['DRAFT', 'ADMIN', 'LEGAL', 'DIREKSI', 'SIAP_AKAD'];
    if (st.me.role === 'LOAN_ADMIN') urut = urut.filter(function (t) { return t !== 'LEGAL'; });
    if (st.me.role === 'AO') urut = urut.filter(function (t) { return t !== 'LEGAL'; });
    if (st.me.role === 'DIREKSI') urut = urut.filter(function (t) { return t !== (jalurDireksi() === 'admin' ? 'LEGAL' : 'ADMIN'); });
    if (st.me.role === 'LEGAL') urut = urut.filter(function (t) { return t !== 'ADMIN'; });
    const idx = urut.indexOf(tahap);
    // Pemeriksaan Admin dianggap selesai hanya setelah Loan Admin menyerahkan ke Direksi.
    const sudahKeDireksi = ['DIREKSI', 'SIAP_AKAD'].indexOf(tahap) >= 0 || ['MENUNGGU', 'DISETUJUI'].indexOf(String(p.adminStatus || '')) >= 0;
    return '<div class="stepper">' + urut.map(function (t, i) {
      let selesai = i < idx || tahap === 'SIAP_AKAD';
      if (t === 'ADMIN') selesai = sudahKeDireksi && tahap !== 'ADMIN';
      const kelas = selesai ? 'done' : (i === idx ? 'now' : '');
      return '<div class="step ' + kelas + '"><span class="n">' + (selesai ? '✓' : i + 1) + '</span><div><b>' + esc(TAHAP[t]) + '</b></div></div>';
    }).join('') + '</div>';
  }

  // Permohonan yang sedang diproses Direksi: dari Loan Admin ('admin') atau Bagian Legal ('legal').
  function jalurDireksi() {
    if (st.me.role !== 'DIREKSI') return '';
    if (st.jalur) return st.jalur;
    return ['MENUNGGU', 'DISETUJUI', 'REVISI'].indexOf(st.det && st.det.pengajuan.adminStatus) >= 0 ? 'admin' : 'legal';
  }

  // Checklist dianggap sudah disimpan bila ada minimal satu item yang sudah diberi Ada atau Tidak.
  function sudahSimpanCek(d) {
    return d.items.some(function (it) { return it.cekAo === 'ADA' || it.cekAo === 'TIDAK'; });
  }

  function renderDetail() {
    const d = st.det, p = d.pengajuan, a = d.aksi;
    let tabs = [['kelengkapan', 'Kelengkapan (' + d.items.length + ')'], ['data', 'Data & Jaminan'], ['pengikatan', 'Pengikatan Jaminan'], ['klasifikasi', 'Klasifikasi Nasabah']];
    if (st.me.role === 'DIREKSI') tabs.push(['direksi', 'Persetujuan Direksi']);
    if (st.me.role === 'AO' || st.me.role === 'LOAN_ADMIN') {
      tabs = tabs.filter(function (t) { return t[0] === 'kelengkapan'; });
      if (st.me.role === 'AO' && p.legalStatus === 'DISETUJUI') tabs.push(['pengikatan', 'Pengikatan Jaminan'], ['klasifikasi', 'Klasifikasi Nasabah']);
      if (tabs.map(function (t) { return t[0]; }).indexOf(st.tab) < 0) st.tab = 'kelengkapan';
    }
    // Bagian Legal hanya mengisi pengikatan dan klasifikasi; kelengkapan dan data jaminan tidak ditampilkan.
    if (st.me.role === 'LEGAL') {
      tabs = tabs.filter(function (t) { return t[0] === 'pengikatan' || t[0] === 'klasifikasi'; });
      if (['kelengkapan', 'data'].indexOf(st.tab) >= 0) st.tab = 'pengikatan';
    }
    // Direksi tidak lagi melihat menu Data & Jaminan.
    if (st.me.role === 'DIREKSI') {
      tabs = tabs.filter(function (t) { return t[0] !== 'data'; });
      if (st.tab === 'data') st.tab = 'direksi';
    }
    if (st.me.role === 'DIREKSI' && jalurDireksi() !== 'legal') {
      tabs = tabs.filter(function (t) { return t[0] !== 'pengikatan' && t[0] !== 'klasifikasi'; });
      if (st.tab === 'pengikatan' || st.tab === 'klasifikasi') st.tab = 'direksi';
    }
    // Permohonan dari Bagian Legal: hanya pengikatan jaminan dan klasifikasi nasabah yang ditampilkan.
    if (st.me.role === 'DIREKSI' && jalurDireksi() === 'legal') {
      tabs = tabs.filter(function (t) { return t[0] === 'pengikatan' || t[0] === 'klasifikasi'; });
      if (['pengikatan', 'klasifikasi'].indexOf(st.tab) < 0) st.tab = 'pengikatan';
    }
    const tombol = [];
    // Tombol kirim muncul setelah semua item wajib diisi (Ada atau Tidak).
    const wajibOk = function (kolom) {
      return d.items.filter(function (it) { return it.sifat === 'WAJIB'; })
        .every(function (it) { return it[kolom] === 'ADA' || it[kolom] === 'TIDAK'; });
    };
    if (a.isiCekAO) tombol.push('<button class="btn" data-aksi="simpanCek">Simpan Checklist</button>');
    if (a.isiCekAO && p.tahap === 'DRAFT' && sudahSimpanCek(d)) tombol.push('<button class="btn primary" data-aksi="maju">Kirim ke Loan Admin</button>');
    if (a.isiCekAdmin) tombol.push('<button class="btn" data-aksi="simpanCek">Simpan Checklist</button>');
    if (a.kirimDireksi && wajibOk('cekAdmin')) tombol.push('<button class="btn primary" data-aksi="kirimDireksi">Kirim ke Direksi</button>');
    if (a.reviewLegal && p.keputusanPengikatan === 'SESUAI' && p.keputusanKlasifikasi === 'SESUAI') tombol.push('<button class="btn primary" data-aksi="legalKirim">Kirim Hasil Legal ke Direksi</button>');
    if (jalurDireksi() === 'legal' && st.me.role === 'DIREKSI' && (a.setujuiLegal || (p.legalKirim && p.legalSelesai && p.legalStatus !== 'DISETUJUI' && p.tahap !== 'SIAP_AKAD'))) tombol.push('<button class="btn danger" data-aksi="legal_tolak">Tolak Permohonan</button>', '<button class="btn primary" data-aksi="legal_setuju">Setujui Permohonan</button>');
    if (a.siapAkad) tombol.push('<button class="btn primary" data-aksi="siapAkad">Setujui & Siap Akad</button>');
    if (a.setujuiAdmin && jalurDireksi() === 'admin') tombol.push('<button class="btn danger" data-aksi="admin_revisi">Tolak Permohonan</button>', '<button class="btn primary" data-aksi="admin_setuju">Setujui Permohonan Loan Admin</button>');
    if (st.me.role === 'LEGAL') tombol.push('<button class="btn" data-aksi="pdf" data-bagian="LEGAL">Unduh PDF Hasil Legal</button>');
    else if (st.me.role === 'DIREKSI') tombol.push('<button class="btn" data-aksi="pdf" data-bagian="' + (jalurDireksi() === 'legal' ? 'LEGAL' : 'ADMIN') + '">Unduh PDF</button>');
    else if (st.me.role === 'AO' && (st.tab === 'pengikatan' || st.tab === 'klasifikasi')) tombol.push('<button class="btn" data-aksi="pdf" data-bagian="LEGAL">Unduh PDF Pengikatan &amp; Klasifikasi</button>');
    else tombol.push('<button class="btn" data-aksi="pdf" data-bagian="ADMIN">Unduh PDF</button>');

    $('#view').innerHTML =
      '<div class="page-head"><div><a href="' + kembaliUrl() + '" class="muted">← Kembali ke daftar</a>' +
      '<h1 style="margin-top:6px">' + esc(p.nama) + '</h1>' +
      (st.me.role === 'DIREKSI' && jalurDireksi() === 'legal'
        ? '<p class="sub">' + esc(p.id) + ' · Pengikatan jaminan &amp; klasifikasi nasabah</p>'
        : '<p class="sub">' + esc(p.id) + ' · ' + esc(p.jenisKredit) + ' · ' + esc(p.jenisDebitur === 'PERORANGAN' ? 'Perorangan' : 'Badan Usaha') + ' · Plafond ' + rp(p.plafond) + ' · ' + esc(p.jangkaBulan) + ' bulan</p>') +
      '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">' + pill(p.tahap) + (p.revisi ? '<span class="pill pill-revisi">* Revisi</span>' : '') + '</div></div>' +
      '<div class="dock">' + tombol.filter(function (t, i, arr) { return arr.indexOf(t) === i; }).join('') + '</div></div>' +
      stepper(p) +
      (p.revisi && p.catatanRevisi ? '<div class="note warn"><b>Catatan revisi:</b> ' + esc(p.catatanRevisi) + '</div>' : '') +
      (p.legalStatus === 'REVISI' && p.legalCatatan ? '<div class="note warn"><b>Catatan Direksi (legal):</b> ' + esc(p.legalCatatan) + '</div>' : '') +
      (a.reviewLegal && !(p.keputusanPengikatan === 'SESUAI' && p.keputusanKlasifikasi === 'SESUAI')
        ? '<div class="note warn" style="margin-bottom:12px"><b>Kirim hasil ke Direksi belum tersedia.</b> Keputusan pengikatan: ' + esc(KEPUTUSAN[p.keputusanPengikatan] || 'belum diisi') + '; klasifikasi: ' + esc(KEPUTUSAN[p.keputusanKlasifikasi] || 'belum diisi') + '. Keduanya harus Dapat dilakukan, lalu simpan.</div>'
        : '') +
      '<div class="split"' + (TANPA_PANEL.indexOf(st.me.role) >= 0 ? ' style="grid-template-columns:1fr"' : '') + '>' +
      (TANPA_PANEL.indexOf(st.me.role) >= 0 ? '' : '<section class="card" id="panelDokumen"></section>') +
      '<section class="card"><div class="seg" role="tablist" id="tabs">' + tabs.map(function (t) {
        return '<button role="tab" data-tab="' + t[0] + '" class="' + (st.tab === t[0] ? 'on' : '') + '">' + esc(t[1]) + '</button>';
      }).join('') + '</div><div id="panelTab" style="margin-top:14px"></div></section>' +
      '</div>' +
      (st.me.role === 'ADMINISTRATOR' ? '<section class="card"><div class="card-h"><h2>Jejak aktivitas pengajuan</h2></div>' + daftarLog(d.logs) + '</section>' : '');

    document.querySelectorAll('#tabs button').forEach(function (b) {
      b.onclick = function () { catatDraft(); st.tab = b.dataset.tab; renderDetail(); };
    });
    document.querySelectorAll('.dock button').forEach(function (b) {
      b.onclick = function () { aksiDetail(b.dataset.aksi, b.dataset.bagian); };
    });
    renderDokumen();
    renderTab();
  }

  // Panel kiri: berkas yang diunggah AO/sistem lama. Unggah dokumen scan kini di menu Arsip.
  function renderDokumen() {
    const d = st.det;
    if (!$('#panelDokumen')) return;
    const daftar = d.dokumen.length ? '<div class="doc-list">' + d.dokumen.map(function (x) {
      return '<div class="doc-item"><span><b>' + esc(x.nama) + '</b><br><span class="muted">' + esc(x.kode ? 'Item ' + x.kode : 'Tanpa item') + ' · ' + esc(x.pengunggah) + ' · ' + esc(x.at) + '</span></span>' +
        '<button class="btn sm" data-unduh="' + esc(x.id) + '" data-nama="' + esc(x.nama) + '">Unduh</button></div>';
    }).join('') + '</div>' : kosong('Belum ada dokumen pada pengajuan ini. Dokumen scan diunggah Loan Admin di menu Arsip Debitur & Dokumen.');
    $('#panelDokumen').innerHTML = '<div class="card-h"><h2>Berkas pengajuan (' + d.dokumen.length + ')</h2></div>' + daftar;
    document.querySelectorAll('[data-unduh]').forEach(function (b) {
      b.onclick = function () { unduhDokumen(b.dataset.unduh, b.dataset.nama); };
    });
  }

  async function unduhDokumen(dokId, nama) {
    loading(true);
    const r = await API.panggil('fileDokumen', { dokumenId: dokId });
    loading(false);
    if (!r.success) return gagal(r);
    unduhBase64(r.base64, r.mime || 'application/octet-stream', nama || 'berkas');
  }

  function selAdaTidak(it, field, nilai, aktif) {
    if (!aktif) return esc(nilai === 'ADA' ? 'Ada' : nilai === 'TIDAK' ? 'Tidak' : '-');
    return '<select data-kode="' + esc(it.kode) + '" data-f="' + field + '"><option value="">—</option>' +
      '<option value="ADA"' + (nilai === 'ADA' ? ' selected' : '') + '>Ada</option>' +
      '<option value="TIDAK"' + (nilai === 'TIDAK' ? ' selected' : '') + '>Tidak</option></select>';
  }

  // Tombol kirim di kanan bawah. Muncul setelah checklist disimpan (sama dengan tombol di bagian atas).
  function tombolKirim(aksi, label) {
    return '<button class="btn primary" style="margin-left:8px" data-kirim-bawah="' + aksi + '">' + esc(label) + '</button>';
  }
  // Penanda "checklist sudah disimpan" per pengguna dan pengajuan. Berlaku walau tidak ada pilihan Ada/Tidak
  // (misalnya hanya catatan), dan bertahan selama tab terbuka.
  function kunciSimpanCek(id) { return 'elaon.cekSimpan.' + (st.me ? st.me.email : '') + '.' + id; }
  function tandaiSimpanCek(id) { try { sessionStorage.setItem(kunciSimpanCek(id), '1'); } catch (e) { /* abaikan */ } }
  function sudahSimpanCekTanda(id) { try { return sessionStorage.getItem(kunciSimpanCek(id)) === '1'; } catch (e) { return false; } }

  function tombolKirimBawah() {
    const d = st.det;
    if (!d) return '';
    const kolom = st.me.role === 'AO' ? 'cekAo' : 'cekAdmin';
    const sudah = sudahSimpanCekTanda(d.pengajuan.id) || d.items.some(function (it) { return it[kolom] === 'ADA' || it[kolom] === 'TIDAK'; });
    if (!sudah) return '';
    if (d.aksi.isiCekAO && d.pengajuan.tahap === 'DRAFT') return tombolKirim('maju', 'Kirim ke Loan Admin');
    if (d.aksi.kirimDireksi) return tombolKirim('kirimDireksi', 'Kirim ke Direksi');
    return '';
  }

  function tabKelengkapan() {
    const d = st.det, a = d.aksi;
    const kolomSaya = st.me.role === 'AO' ? 'cekAo' : 'cekAdmin';
    const wajib = d.items.filter(function (it) { return it.sifat === 'WAJIB'; });
    const sudah = wajib.filter(function (it) { return it[kolomSaya] === 'ADA'; }).length;
    const persen = wajib.length ? Math.round(sudah / wajib.length * 100) : 0;
    return '<div style="display:grid;gap:8px;margin-bottom:12px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>Progres item wajib</span><b class="num" id="progresTeks">' + sudah + ' / ' + wajib.length + ' (' + persen + '%)</b></div><div class="progress"><i id="progresBar" style="width:' + persen + '%"></i></div>' +
      '<small class="muted">Item opsional tidak wajib diisi dan tidak dihitung dalam progres.</small></div>' +
      '<div class="table-wrap"><table><thead><tr><th>No</th><th>Dokumen / persyaratan</th><th>Cek AO</th><th>Cek Admin</th><th>Catatan</th></tr></thead><tbody>' +
      d.items.map(function (it, i) {
        return '<tr data-row="' + esc(it.kode) + '" data-wajib="' + (it.sifat === 'WAJIB' ? '1' : '0') + '"><td class="num">' + (i + 1) + '</td><td class="item-cell">' + esc(it.nama) +
          '<small>' + esc(it.sumber) + ' · ' + (it.sifat === 'WAJIB' ? 'Wajib' : 'Opsional') + '</small></td>' +
          '<td>' + selAdaTidak(it, 'cekAo', it.cekAo, a.isiCekAO) + '</td>' +
          '<td>' + selAdaTidak(it, 'cekAdmin', it.cekAdmin, a.isiCekAdmin) + '</td>' +
          '<td>' + ((a.isiCekAO || a.isiCekAdmin) ? '<textarea class="catatan-box" data-kode="' + esc(it.kode) + '" data-f="catatan" maxlength="300">' + esc(it.catatan) + '</textarea>' : esc(it.catatan || '-')) + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      (a.isiCekAO || a.isiCekAdmin
        ? '<div style="display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;margin-top:14px;padding-top:12px;border-top:1px solid var(--line)"><button class="btn primary" id="btnSimpanCekBawah">Simpan Checklist</button>' + tombolKirimBawah() + '</div>'
        : '');
  }

  // Progres dihitung ulang setiap kali pilihan Ada/Tidak berubah. Item opsional tidak masuk hitungan.
  function hubungkanProgres() {
    const box = $('#panelTab');
    if (!box) return;
    box.onchange = function (e) {
      if (e.target && e.target.matches && e.target.matches('select[data-f]')) hitungProgres();
    };
  }
  function hitungProgres() {
    const kolom = st.me.role === 'AO' ? 'cekAo' : 'cekAdmin';
    const baris = document.querySelectorAll('#panelTab tr[data-wajib="1"]');
    let sudah = 0;
    baris.forEach(function (tr) {
      const s = tr.querySelector('select[data-f="' + kolom + '"]');
      if (s && s.value === 'ADA') sudah++;
    });
    const n = baris.length, persen = n ? Math.round(sudah / n * 100) : 0;
    const t = $('#progresTeks'), b = $('#progresBar'), sub = $('#checklistSub');
    if (t) t.textContent = sudah + ' / ' + n + ' (' + persen + '%)';
    if (b) b.style.width = persen + '%';
    if (sub) sub.textContent = sudah + ' / ' + n + ' item wajib sudah dicek';
  }

  function tabData() {
    const j = (st.dj && st.dj.data) || null;
    if (!j) return kosong('Belum ada arsip debitur yang tertaut ke pengajuan ini. Loan Admin menautkannya di menu Arsip Debitur & Dokumen, dengan mencocokkan nomor rekening atau nama debitur.');
    const tautan = st.me.role !== 'AO'
      ? '<p style="margin-top:12px"><a class="btn" href="#/arsip/' + encodeURIComponent(j.arsipId) + '">Buka arsip debitur &amp; dokumen scan →</a></p>'
      : '';
    return '<dl class="ringkas">' + [
      ['Nama debitur', j.namaDebitur],
      ['Jenis jaminan', JAMINAN_JENIS[j.jaminanJenis] || '-'],
      ['No. sertipikat / BPKB / rangka', j.jaminanNomor || '-'],
      ['Pemilik jaminan', j.jaminanPemilik || '-'],
      ['Nilai taksasi', j.jaminanNilai ? rp(j.jaminanNilai) : '-'],
      ['Alamat jaminan', j.jaminanAlamat || '-'],
      ['Jumlah jaminan', j.jumlahJaminan || 0]
    ].map(function (x) {
      return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>';
    }).join('') + '</dl>' + tautan;
  }

  // Laporan untuk Direksi: dokumen wajib yang belum Ada, serta catatan legal yang perlu perbaikan.
  function laporanKelengkapan() {
    const d = st.det;
    const kurang = [];
    const legalPerlu = [];
    const kumpul = function (jenis, kelas, list) {
      (list || []).forEach(function (it) {
        if (['TIDAK_LENGKAP', 'REVISI', 'SYARAT'].indexOf(it.statusLegal) >= 0) {
          legalPerlu.push({ jenis: jenis, kelas: kelas, nama: it.nama, status: it.statusLegal, catatan: it.catatan });
        }
      });
    };
    Object.keys(d.pengikatan || {}).forEach(function (k) { kumpul('Pengikatan', k, d.pengikatan[k]); });
    Object.keys(d.klasifikasi || {}).forEach(function (k) { kumpul('Klasifikasi', k, d.klasifikasi[k]); });
    const keputusan = [['Pengikatan', d.pengajuan.keputusanPengikatan], ['Klasifikasi', d.pengajuan.keputusanKlasifikasi]]
      .filter(function (x) { return x[1] !== 'SESUAI'; });
    if (!kurang.length && !legalPerlu.length && !keputusan.length) {
      return '<div class="note info" style="margin-bottom:12px">Tidak ada catatan dari Bagian Legal.</div>';
    }
    let html = '<div class="note warn" style="margin-bottom:12px"><b>Laporan kelengkapan</b>';
    if (kurang.length) {
      html += '<p style="margin:8px 0 4px"><b>Dokumen wajib yang belum lengkap (' + kurang.length + ')</b></p><ul class="berkas-list">' +
        kurang.map(function (it) {
          return '<li><span>' + esc(it.nama) + ' <small class="muted">' + (it.cekAdmin === 'TIDAK' ? 'Tidak ada' : 'Belum diperiksa') + (it.catatan ? ' · ' + esc(it.catatan) : '') + '</small></span></li>';
        }).join('') + '</ul>';
    }
    if (legalPerlu.length) {
      html += '<p style="margin:8px 0 4px"><b>Catatan Bagian Legal (' + legalPerlu.length + ')</b></p><ul class="berkas-list">' +
        legalPerlu.map(function (it) {
          return '<li><span>' + esc(it.jenis) + ' kelas ' + esc(it.kelas) + ': ' + esc(it.nama) + ' <small class="muted">' + esc(STATUS_LEGAL_LABEL[it.status] || it.status) + (it.catatan ? ' · ' + esc(it.catatan) : '') + '</small></span></li>';
        }).join('') + '</ul>';
    }
    if (keputusan.length) {
      html += '<p style="margin:8px 0 4px"><b>Keputusan legal belum sesuai</b></p><ul class="berkas-list">' +
        keputusan.map(function (x) {
          return '<li><span>Keputusan ' + esc(x[0]) + ': ' + esc(KEPUTUSAN[x[1]] || 'belum diisi') + '</span></li>';
        }).join('') + '</ul>';
    }
    return html + '</div>';
  }

  // Laporan kekurangan dokumen dari Loan Admin (dikirim saat meminta persetujuan Direksi).
  function laporanAdmin() {
    const p = st.det.pengajuan;
    if (!p.adminStatus) return '';
    const daftar = p.adminKekurangan ? p.adminKekurangan.split('; ') : [];
    const status = { MENUNGGU: 'menunggu keputusan', DISETUJUI: 'disetujui', REVISI: 'dikembalikan untuk revisi' }[p.adminStatus] || p.adminStatus;
    return '<div class="note ' + (daftar.length ? 'warn' : 'info') + '" style="margin-bottom:12px"><b>Permohonan Loan Admin (' + esc(status) + ')</b>' +
      (p.adminKirimAt ? ' · dikirim ' + esc(p.adminKirimAt) : '') +
      '<p style="margin:8px 0 4px">' + (daftar.length ? 'Dokumen wajib yang belum diupload (' + daftar.length + ' berkas):' : 'Seluruh dokumen wajib sudah diupload.') + '</p>' +
      (daftar.length ? '<ul class="berkas-list">' + daftar.map(function (x) { return '<li><span>' + esc(x) + '</span></li>'; }).join('') + '</ul>' : '') +
      '</div>';
  }

  // Tombol putusan Direksi di dalam tab (sama dengan tombol di atas, agar selalu terlihat).
  function panelAksiDireksi() {
    const a = st.det.aksi, p = st.det.pengajuan;
    const legal = jalurDireksi() === 'legal';
    const legalSiap = p.legalKirim && p.legalSelesai && p.legalStatus !== 'DISETUJUI' && p.tahap !== 'SIAP_AKAD';
    const tombol = [];
    if (legal && (a.setujuiLegal || legalSiap)) tombol.push('<button class="btn danger" data-aksi="legal_tolak">Tolak Permohonan</button>', '<button class="btn primary" data-aksi="legal_setuju">Setujui Permohonan</button>');
    if (!legal && a.setujuiAdmin) tombol.push('<button class="btn danger" data-aksi="admin_revisi">Tolak Permohonan</button>', '<button class="btn primary" data-aksi="admin_setuju">Setujui Permohonan Loan Admin</button>');
    return tombol.length ? '<div class="actions" style="justify-content:flex-end;margin-top:14px">' + tombol.join('') + '</div>' : '';
  }

  function tabDireksi() {
    const p = st.det.pengajuan, j = (st.dj && st.dj.data) || {};
    const label = function (k) { return KEPUTUSAN[k] || '-'; };
    const ringkas = [
      ['Debitur', p.nama], ['Fasilitas', p.jenisKredit], ['Plafond', rp(p.plafond)], ['Jangka', p.jangkaBulan + ' bulan'],
      ['Jenis jaminan', JAMINAN_JENIS[j.jaminanJenis] || '-'], ['Nilai taksasi', j.jaminanNilai ? rp(j.jaminanNilai) : '-'],
      ['Keputusan legal pengikatan', label(p.keputusanPengikatan)], ['Keputusan legal klasifikasi', label(p.keputusanKlasifikasi)]
    ];
    return laporanAdmin() + (jalurDireksi() === 'legal' ? laporanKelengkapan() : '') + '<dl class="ringkas">' + ringkas.map(function (x) {
      return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>';
    }).join('') + '</dl>' +
      panelAksiDireksi();
  }

  function renderTab() {
    const box = $('#panelTab'), t = st.tab;
    if (t === 'kelengkapan') {
      box.innerHTML = tabKelengkapan();
      hubungkanProgres();
      const bt = $('#btnSimpanCekBawah');
      if (bt) bt.onclick = simpanKelengkapan;
      return;
    }
    if (t === 'data') { box.innerHTML = tabData(); return; }
    if (t === 'direksi') {
      box.innerHTML = tabDireksi();
      box.querySelectorAll('[data-aksi]').forEach(function (b) { b.onclick = function () { aksiDetail(b.dataset.aksi); }; });
      return;
    }
    if (t === 'pengikatan') {
      const ik = st.ikat;
      box.innerHTML = '<div class="seg" id="segIkat">' + Object.keys(KELAS_IKAT).map(function (k) {
        return '<button data-k="' + k + '" class="' + (ik === k ? 'on' : '') + '">' + esc(KELAS_IKAT[k]) + '</button>';
      }).join('') + '</div>' + tabelSub(st.det.pengikatan[ik] || [], 'PENGIKATAN|' + ik) +
        keputusanBlok('keputusanPengikatan', st.det.pengajuan.keputusanPengikatan, 'PENGIKATAN') +
        (bisaIsiLegal() ? '<p class="muted" style="margin-top:12px">Simpan pengikatan dan klasifikasi dilakukan bersama lewat tombol di tab Klasifikasi Nasabah.</p>' : '');
      box.querySelectorAll('#segIkat button').forEach(function (b) { b.onclick = function () { catatDraft(); st.ikat = b.dataset.k; renderTab(); }; });
      return;
    }
    if (t === 'klasifikasi') {
      const k = st.klas;
      box.innerHTML = '<div class="klas-list" id="segKlas">' + ['A', 'B', 'C', 'D', 'E'].map(function (x) {
        return '<button type="button" data-k="' + x + '" class="' + (k === x ? 'on' : '') + '"><b>' + x + '.</b> ' + esc(KELAS_KLAS[x]) + '</button>';
      }).join('') + '</div>' +
        tabelSub(st.det.klasifikasi[k] || [], 'KLASIFIKASI|' + k) +
        keputusanBlok('keputusanKlasifikasi', st.det.pengajuan.keputusanKlasifikasi, 'KLASIFIKASI') + tombolLegal();
      box.querySelectorAll('#segKlas button').forEach(function (b) { b.onclick = function () { catatDraft(); st.klas = b.dataset.k; renderTab(); }; });
    }
  }

  // Pengikatan dan klasifikasi: hanya Bagian Legal yang dapat mengisi (pada tahap Review Legal).
  function bisaIsiLegal() {
    return st.me.role === 'LEGAL' && !st.det.pengajuan.legalKirim && st.det.pengajuan.tahap !== 'SIAP_AKAD';
  }

  // Isian tab yang sedang terbuka disimpan ke memori sebelum berpindah tab.
  function catatDraft() {
    const box = $('#panelTab');
    const k = st.tab === 'pengikatan' ? 'PENGIKATAN|' + st.ikat : (st.tab === 'klasifikasi' ? 'KLASIFIKASI|' + st.klas : '');
    if (!k || !box || !bisaIsiLegal()) return;
    const d = st.draft[k] || (st.draft[k] = { items: {} });
    box.querySelectorAll('tr[data-row]').forEach(function (tr) {
      const s = tr.querySelector('[data-f=status]'), c = tr.querySelector('[data-f=catatan]');
      d.items[tr.dataset.row] = { status: s ? s.value : '', catatan: c ? c.value : '' };
    });
    const r = box.querySelector('input[type=radio]:checked');
    if (r) st.kep[k.split('|')[0]] = r.value;
  }

  function tabelSub(list, kunci) {
    const legal = bisaIsiLegal();
    if (!list.length) return kosong('Tidak ada item untuk kelas ini.');
    const dr = (st.draft[kunci] && st.draft[kunci].items) || {};
    const nilai = function (it) {
      return dr[it.kode] || { status: it.statusLegal || '', catatan: it.catatan || '' };
    };
    // Pilihan status per item: null = tanpa status (isi catatan), daftar = pilihan yang ditentukan master.
    const pilihanItem = function (it) {
      const o = String(it.opsi || '');
      if (o === '-') return null;
      if (o === '') return ['LENGKAP', 'TIDAK_LENGKAP'];
      return o.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    };
    const LABEL = { LENGKAP: 'Lengkap', TIDAK_LENGKAP: 'Tidak lengkap' };
    const pilih = function (it, daftar) {
      const n = nilai(it).status;
      return '<select data-kode="' + esc(it.kode) + '" data-f="status"><option value="">—</option>' +
        daftar.map(function (k) {
          return '<option value="' + esc(k) + '"' + (n === k ? ' selected' : '') + '>' + esc(LABEL[k] || k) + '</option>';
        }).join('') + '</select>';
    };
    return '<div class="table-wrap" style="margin-top:12px"><table><thead><tr><th>Persyaratan</th><th>Sumber</th><th>Status legal</th><th>Catatan</th></tr></thead><tbody>' +
      list.map(function (it) {
        const v = nilai(it);
        const daftar = pilihanItem(it);
        let status;
        if (!legal) status = daftar === null ? '<span class="muted">Tanpa status</span>' : esc(LABEL[it.statusLegal] || it.statusLegal || '-');
        else status = daftar === null ? '<span class="muted">Tanpa status</span>' : pilih(it, daftar);
        const catatan = legal
          ? '<textarea class="catatan-box" data-kode="' + esc(it.kode) + '" data-f="catatan" maxlength="300">' + esc(v.catatan) + '</textarea>'
          : esc(it.catatan || '-');
        return '<tr data-row="' + esc(it.kode) + '"><td class="item-cell">' + esc(it.nama) + '</td><td class="muted">' + esc(it.sumber) + '</td>' +
          '<td>' + status + '</td><td>' + catatan + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  // Satu tombol untuk pengikatan dan klasifikasi sekaligus.
  function tombolLegal() {
    if (!bisaIsiLegal()) return '';
    const p = st.det.pengajuan, a = st.det.aksi;
    const kirim = a.reviewLegal && p.keputusanPengikatan === 'SESUAI' && p.keputusanKlasifikasi === 'SESUAI'
      ? tombolKirim('legalKirim', 'Kirim ke Direksi') : '';
    return '<div class="actions" style="justify-content:flex-end;align-items:center;flex-wrap:wrap;margin-top:12px"><button class="btn primary" data-simpan-legal="1">Simpan Pengikatan &amp; Klasifikasi</button>' + kirim + '</div>';
  }

  function keputusanBlok(nama, nilai, tipe) {
    const legal = bisaIsiLegal();
    const jenis = tipe === 'PENGIKATAN' ? 'pengikatan' : 'klasifikasi';
    const pilihNilai = st.kep[tipe] !== undefined ? st.kep[tipe] : nilai;
    return '<div style="margin-top:16px"><h3>Keputusan legal ' + jenis + '</h3>' +
      '<div class="decision">' + [['SESUAI', 'ok'], ['PENDING', ''], ['TIDAK', 'bad']].map(function (p) {
        return '<label><input type="radio" name="' + nama + '" value="' + p[0] + '"' + (pilihNilai === p[0] ? ' checked' : '') + (legal ? '' : ' disabled') + '><b>' + esc(KEPUTUSAN[p[0]]) + '</b><span>' + (pilihNilai === p[0] ? 'Dipilih' : '') + '</span></label>';
      }).join('') + '</div></div>';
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

  const SESUDAH_DETAIL = function (id) { return [['getPengajuan', { id: id }]]; };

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
    const r = await API.panggil('saveKelengkapan', { id: st.detId, items: konversi }, { sesudah: SESUDAH_DETAIL(st.detId) });
    if (!r.success) return gagal(r);
    toast('Checklist tersimpan (' + r.diperbarui + ' item).');
    tandaiSimpanCek(st.detId);
    viewDetail(st.detId);
  }

  // Pengikatan dan klasifikasi dikirim sekaligus dalam SATU panggilan (jobs), bukan satu panggilan per kelas.
  async function simpanLegal() {
    catatDraft();
    const jobs = Object.keys(st.draft).map(function (k) {
      const kp = k.split('|'), d = st.draft[k];
      return { tipe: kp[0], kelas: kp[1], items: Object.keys(d.items).map(function (kode) {
        return { kode: kode, status: d.items[kode].status, catatan: d.items[kode].catatan };
      }) };
    });
    ['PENGIKATAN', 'KLASIFIKASI'].forEach(function (tipe) {
      if (st.kep[tipe] === undefined) return;
      const satu = jobs.find(function (j) { return j.tipe === tipe; });
      if (satu) satu.keputusan = st.kep[tipe];
      else jobs.push({ tipe: tipe, kelas: tipe === 'PENGIKATAN' ? st.ikat : st.klas, items: [], keputusan: st.kep[tipe] });
    });
    if (!jobs.length) return toast('Belum ada perubahan untuk disimpan.', 'warn');
    const r = await API.panggil('saveSubChecklist', { id: st.detId, jobs: jobs }, { sesudah: SESUDAH_DETAIL(st.detId) });
    if (!r.success) return gagal(r);
    st.draft = {}; st.kep = {};
    toast('Pengikatan jaminan dan klasifikasi nasabah tersimpan.');
    viewDetail(st.detId);
  }

  // Berapa item wajib yang belum Ada pada tahap ini (ditampilkan sebelum meneruskan).
  function pesanKirimCek() {
    const d = st.det;
    if (['DRAFT', 'ADMIN'].indexOf(d.pengajuan.tahap) < 0) return '';
    const kolom = d.pengajuan.tahap === 'DRAFT' ? 'cekAo' : 'cekAdmin';
    const n = d.items.filter(function (it) { return it.sifat === 'WAJIB' && it[kolom] !== 'ADA'; }).length;
    return n ? n + ' item wajib belum ditandai Ada. ' + (d.pengajuan.tahap === 'DRAFT' ? 'Pengajuan tetap dapat dikirim ke Loan Admin.' : 'Item tersebut tercatat pada laporan kelengkapan untuk Direksi.') + ' ' : '';
  }

  // Daftar yang dipakai Daftar Persetujuan dan Beranda (Direksi) dimuat ulang dalam satu panggilan.
  const SESUDAH_PERSETUJUAN = [
    ['listPengajuan', { grup: 'DIREKSI_ADMIN', halaman: 1 }],
    ['listPengajuan', { grup: 'DIREKSI_LEGAL', halaman: 1 }],
    ['dashboard', {}]
  ];

  // Optimistis: permohonan yang baru diputuskan dibuang dari salinan daftar di sessionStorage.
  function buangDariCache(id) {
    try {
      Object.keys(sessionStorage).forEach(function (k) {
        if (k.indexOf('elaon.swr.') !== 0) return;
        const e = JSON.parse(sessionStorage.getItem(k));
        if (!e || !e.res) return;
        let ubah = false;
        ['items', 'tugas', 'tugasAdmin', 'tugasLegal'].forEach(function (f) {
          if (!Array.isArray(e.res[f])) return;
          const n = e.res[f].filter(function (x) { return x.id !== id; });
          if (n.length !== e.res[f].length) { e.res[f] = n; ubah = true; }
        });
        if (ubah) sessionStorage.setItem(k, JSON.stringify(e));
      });
    } catch (err) { /* abaikan */ }
  }

  function segarkanDaftar() {
    try {
      Object.keys(sessionStorage).forEach(function (k) {
        if (k.indexOf('elaon.swr.listPengajuan') === 0 || k.indexOf('elaon.swr.dashboard') === 0) sessionStorage.removeItem(k);
      });
    } catch (err) { /* abaikan */ }
  }

  async function putusanDireksi(o) {
    const id = st.detId;
    buangDariCache(id);
    st.detId = '';
    toast(o.pesan, o.tipe || 'ok');
    location.hash = '#/persetujuan';
    const r = await API.panggil(o.aksi, o.data, { sesudah: SESUDAH_PERSETUJUAN });
    if (!r.success) {
      segarkanDaftar();
      gagal(r);
      if (location.hash === '#/persetujuan') location.hash = '#/pengajuan/' + encodeURIComponent(id);
      return;
    }
    if (location.hash === '#/persetujuan') route();
  }

  async function aksiDetail(aksi, bagian) {
    if (aksi === 'simpanCek') return simpanKelengkapan();
    if (aksi === 'pdf') {
      loading(true);
      const r = await API.panggil('pdfPengajuan', { id: st.detId, bagian: bagian || 'ADMIN' });
      loading(false);
      if (!r.success) return gagal(r);
      return unduhBase64(r.base64, 'application/pdf', r.namaBerkas);
    }
    if (aksi === 'admin_setuju' || aksi === 'admin_revisi') {
      if (aksi === 'admin_revisi') {
        const catatan = await tanyaTeks('Kembalikan ke Loan Admin', 'Tulis dokumen atau bagian yang harus dilengkapi Loan Admin');
        if (!catatan) return;
        return putusanDireksi({ aksi: 'adminPutusan', data: { id: st.detId, aksi: 'REVISI', catatan: catatan },
          pesan: 'Permohonan dikembalikan ke Loan Admin.', tipe: 'warn' });
      }
      const ok = await tanyaYa('Setujui permohonan Loan Admin', 'Permohonan kelengkapan dokumen dari Loan Admin akan ditandai disetujui dan tercatat di Log Aktivitas.');
      if (!ok) return;
      return putusanDireksi({ aksi: 'adminPutusan', data: { id: st.detId, aksi: 'SETUJUI' },
        pesan: 'Permohonan Loan Admin disetujui.', tipe: 'ok' });
    }
    if (aksi === 'legal_setuju' || aksi === 'legal_tolak') {
      if (aksi === 'legal_tolak') {
        const catatan = await tanyaTeks('Tolak permohonan legal', 'Tulis alasan penolakan dan bagian yang harus diperbaiki Bagian Legal');
        if (!catatan) return;
        return putusanDireksi({ aksi: 'legalPutusanDireksi', data: { id: st.detId, aksi: 'TOLAK', catatan: catatan },
          pesan: 'Permohonan dikembalikan ke Bagian Legal.', tipe: 'warn' });
      }
      const ok = await tanyaYa('Setujui permohonan legal', 'Hasil review pengikatan dan klasifikasi akan disetujui. Tindakan ini dicatat di Log Aktivitas.');
      if (!ok) return;
      return putusanDireksi({ aksi: 'legalPutusanDireksi', data: { id: st.detId, aksi: 'SETUJUI' },
        pesan: 'Permohonan legal disetujui.', tipe: 'ok' });
    }
    if (aksi === 'kirimDireksi') {
      const ok = await tanyaYa('Kirim ke Direksi', 'Permohonan kelengkapan berkas akan dikirim ke Direksi beserta laporan dokumen wajib yang belum ada. Tindakan ini dicatat di Log Aktivitas.');
      if (!ok) return;
      const r = await API.panggil('adminKirimDireksi', { id: st.detId }, { sesudah: [['listPengajuan', { halaman: 1 }], ['dashboard', {}]] });
      if (!r.success) return gagal(r);
      toast('Permohonan dikirim ke Direksi.');
      // Permohonan keluar dari proses dan halaman kembali ke Daftar Pengajuan.
      st.detId = ''; st.filter = {}; st.halaman = 1;
      location.hash = '#/pengajuan';
      return;
    }
    if (aksi === 'legalKirim') {
      const ok = await tanyaYa('Kirim hasil legal ke Direksi', 'Hasil review pengikatan dan klasifikasi akan dikirim ke Direksi. Setelah dikirim, hasil ini tidak dapat diubah lagi.');
      if (!ok) return;
      const r = await API.panggil('legalKirim', { id: st.detId }, { sesudah: SESUDAH_DETAIL(st.detId) });
      if (!r.success) return gagal(r);
      toast('Hasil review legal dikirim ke Direksi.');
      return viewDetail(st.detId);
    }
    if (aksi === 'siapAkad') {
      const ok = await tanyaYa('Setujui & siap akad', 'Pengajuan akan berstatus Siap Akad. Tindakan ini dicatat di Log Aktivitas.');
      if (!ok) return;
      return putusanDireksi({ aksi: 'siapAkad', data: { id: st.detId }, pesan: 'Pengajuan berstatus Siap Akad.', tipe: 'ok' });
    }
    if (aksi === 'revisi') {
      const catatan = await tanyaTeks('Kembalikan untuk revisi', 'Tulis alasan dan bagian yang perlu diperbaiki');
      if (!catatan) return;
      const r = await API.panggil('advance', { id: st.detId, aksi: 'REVISI', catatan: catatan }, { sesudah: SESUDAH_DETAIL(st.detId) });
      if (!r.success) return gagal(r);
      toast('Pengajuan dikembalikan untuk revisi.', 'warn');
      return viewDetail(st.detId);
    }
    if (aksi === 'maju') {
      const judul = st.me.role === 'AO' ? 'Kirim ke Loan Admin' : (st.me.role === 'LEGAL' ? 'Kirim persetujuan ke Direksi' : 'Teruskan pengajuan');
      const ok = await tanyaYa(judul, pesanKirimCek() + 'Tindakan ini dicatat di Log Aktivitas dan tidak dapat dibatalkan oleh Anda sendiri.');
      if (!ok) return;
      const sesudah = st.me.role === 'AO' ? [['listPengajuan', { grup: 'AO_DRAFT', halaman: 1 }]] : SESUDAH_DETAIL(st.detId);
      const r = await API.panggil('advance', { id: st.detId, aksi: 'MAJU' }, { sesudah: sesudah });
      if (!r.success) return gagal(r);
      toast('Pengajuan diteruskan ke tahap ' + (TAHAP[r.tahap] || r.tahap) + '.');
      if (st.me.role === 'AO') { location.hash = '#/checklist'; return; }
      return viewDetail(st.detId);
    }
  }

  // Tombol kirim di kanan bawah memakai alur putusan yang sama dengan tombol di bagian atas.
  document.addEventListener('click', function (e) {
    const b = e.target.closest && e.target.closest('[data-kirim-bawah]');
    if (b) aksiDetail(b.dataset.kirimBawah);
  });

  document.addEventListener('click', function (e) {
    const t = e.target;
    if (t.closest && t.closest('[data-simpan-legal]')) {
      const b = t.closest('[data-simpan-legal]');
      return simpanLegal();
    }
  });

  document.addEventListener('click', async function (e) {
    const b = e.target.closest && e.target.closest('[data-hapus-pengajuan]');
    if (!b) return;
    const id = b.dataset.hapusPengajuan;
    const ok = await tanyaYa('Hapus pengajuan', 'Pengajuan ' + id + ' akan dihapus permanen beserta checklist dan berkas awalnya. Data arsip debitur tetap tersimpan. Tindakan ini tidak dapat dibatalkan. Lanjutkan?');
    if (!ok) return;
    const r = await API.panggil('hapusPengajuan', { id: id }, { sesudah: [['listPengajuan', Object.assign({}, st.filter, { halaman: st.halaman })]] });
    if (!r.success) return gagal(r);
    toast('Pengajuan ' + id + ' dihapus.', 'warn');
    route();
  });

  // ---------- Laporan & audit ----------
  async function viewLaporan() {
    if (st.me.role !== 'ADMINISTRATOR') { $('#view').innerHTML = kosong('Halaman ini hanya untuk Administrator Sistem.'); return; }
    $('#view').innerHTML = skeleton('Laporan & Audit Log');
    muat('laporan', {}, function (rep) {
      muat('activityLog', {}, function (log) { tampilLaporan(rep, log); });
    });
  }

  function tampilLaporan(rep, log) {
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
  function formMaster() {
    const jenis = st.master;
    const adaSifat = jenis === 'PERORANGAN' || jenis === 'BADAN_USAHA';
    const adaKelas = jenis === 'KLASIFIKASI';
    const adaStatus = jenis === 'PENGIKATAN' || jenis === 'KLASIFIKASI';
    const kelasOpsi = ['A', 'B', 'C', 'D', 'E'].map(function (k) {
      return '<option value="' + k + '">' + esc(k + '. ' + KELAS_KLAS[k]) + '</option>';
    }).join('');
    return '<div class="card" style="margin-bottom:14px;background:var(--line-2)"><h3>Tambah persyaratan</h3><div class="grid-form">' +
      '<label class="field"><span>Kode *</span><input id="mKode" maxlength="30" placeholder="contoh: PR-44" autocapitalize="characters"></label>' +
      '<label class="field"><span>Nama persyaratan *</span><input id="mNama" maxlength="200"></label>' +
      (adaKelas ? '<label class="field full"><span>Kelas *</span><select id="mKelas">' + kelasOpsi + '</select></label>' : '') +
      '<div class="field full"><span>Sumber (boleh pilih lebih dari satu) *</span><div class="chk-row">' +
      '<label><input type="checkbox" name="mSumber" value="Bank"> Bank</label>' +
      '<label><input type="checkbox" name="mSumber" value="Nasabah"> Nasabah</label></div></div>' +
      (adaSifat ? '<label class="field"><span>Sifat</span><select id="mSifat"><option value="WAJIB">Wajib</option><option value="OPSIONAL">Opsional</option></select></label>' : '') +
      (adaStatus ? '<label class="field full"><span>Status legal: pilihan dipisah koma, misalnya SKMHT, APHT. Kosongkan bila tidak ada pilihan.</span><input id="mOpsi" maxlength="120" placeholder="kosongkan untuk tanpa pilihan status"></label>' : '') +
      '</div><div class="actions" style="justify-content:flex-end;margin-top:10px"><button class="btn primary" id="btnTambahMaster">+ Tambah persyaratan</button></div></div>';
  }

  async function viewMaster() {
    if (st.me.role !== 'ADMINISTRATOR') { $('#view').innerHTML = kosong('Pengaturan master hanya untuk Administrator Sistem.'); return; }
    if (!st.masterKelas) st.masterKelas = 'HT';
    $('#view').innerHTML = skeleton('Pengaturan Master Checklist');
    muat('getMaster', {}, function (res) {
      const jenisOpsi = { PERORANGAN: 'Perorangan', BADAN_USAHA: 'Badan Usaha', PENGIKATAN: 'Pengikatan jaminan', KLASIFIKASI: 'Klasifikasi nasabah' };
      const labelStatus = function (o) {
        if (o === '') return 'Lengkap / Tidak lengkap';
        if (o === '-') return 'Tanpa status (catatan)';
        return o.split(',').join(' / ');
      };
      const gambar = function () {
        const list = res.items.filter(function (m) {
          return m.jenis === st.master && (st.master !== 'PENGIKATAN' || String(m.kelas) === st.masterKelas);
        });
        const segIkat = st.master === 'PENGIKATAN'
          ? '<div class="seg" id="segKelasIkat" style="margin-bottom:12px">' + Object.keys(KELAS_IKAT).map(function (k) {
            return '<button data-k="' + k + '" class="' + (st.masterKelas === k ? 'on' : '') + '">' + esc(KELAS_IKAT[k]) + '</button>';
          }).join('') + '</div>'
          : '';
        const adaStatusLegal = st.master === 'PENGIKATAN' || st.master === 'KLASIFIKASI';
        const baris = list.map(function (m) {
          return '<tr><td class="num">' + esc(m.kode) + '</td><td class="item-cell">' + esc(m.nama) + (m.kelas ? '<small>Kelas ' + esc(m.kelas) + '</small>' : '') + '</td>' +
            '<td class="muted">' + esc(m.sumber) + '</td>' +
            '<td><select data-sifat="' + esc(m.kode) + '"><option value="WAJIB"' + (m.sifat === 'WAJIB' ? ' selected' : '') + '>Wajib</option><option value="OPSIONAL"' + (m.sifat !== 'WAJIB' ? ' selected' : '') + '>Opsional</option></select></td>' +
            (adaStatusLegal ? '<td class="muted">' + esc(labelStatus(String(m.opsi || ''))) + '</td>' : '') +
            '<td><label><input type="checkbox" data-kode="' + esc(m.kode) + '"' + (m.aktif ? ' checked' : '') + ' style="width:18px;min-height:18px"></label></td>' +
            '<td><button class="btn sm danger" data-hapus-master="' + esc(m.kode) + '">Hapus</button></td></tr>';
        }).join('');
        const kepala = '<th>Kode</th><th>Nama persyaratan</th><th>Sumber</th><th>Sifat</th>' + (adaStatusLegal ? '<th>Status legal</th>' : '') + '<th>Aktif</th><th>Hapus</th>';
        const kolom = adaStatusLegal ? 7 : 6;
        $('#mWrap').innerHTML = segIkat + formMaster() +
          '<div class="table-wrap"><table><thead><tr>' + kepala + '</tr></thead><tbody>' +
          (baris || '<tr><td colspan="' + kolom + '" class="muted">Belum ada persyaratan pada daftar ini.</td></tr>') + '</tbody></table></div>';

        document.querySelectorAll('#segKelasIkat button').forEach(function (b) {
          b.onclick = function () { st.masterKelas = b.dataset.k; gambar(); };
        });
        const kustom = $('#mOpsi');
        if (kustom) kustom.oninput = function () { kustom.value = kustom.value.toUpperCase(); };
        $('#btnTambahMaster').onclick = async function () {
          const kode = $('#mKode').value.trim().toUpperCase();
          if (!kode) return toast('Kode wajib diisi.', 'error');
          const nama = $('#mNama').value.trim();
          if (!nama) return toast('Nama persyaratan wajib diisi.', 'error');
          const sumber = Array.from(document.querySelectorAll('input[name=mSumber]:checked')).map(function (x) { return x.value; });
          if (!sumber.length) return toast('Pilih minimal satu sumber.', 'error');
          const r = await API.panggil('tambahMaster', {
            jenis: st.master,
            kode: kode,
            kelas: st.master === 'PENGIKATAN' ? st.masterKelas : ($('#mKelas') ? $('#mKelas').value : ''),
            nama: nama,
            sumber: sumber,
            sifat: $('#mSifat') ? $('#mSifat').value : 'WAJIB',
            opsi: $('#mOpsi') ? $('#mOpsi').value : ''
          }, { sesudah: [['getMaster', {}]] });
          if (!r.success) return gagal(r);
          toast('Persyaratan ' + r.kode + ' ditambahkan.');
          viewMaster();
        };
        $('#mWrap').querySelectorAll('[data-hapus-master]').forEach(function (b) {
          b.onclick = async function () {
            const item = res.items.find(function (x) { return x.kode === b.dataset.hapusMaster; });
            const ok = await tanyaYa('Hapus persyaratan', 'Persyaratan "' + (item ? item.nama : b.dataset.hapusMaster) + '" akan dihapus dari master dan dari checklist pengajuan yang masih berjalan. Lanjutkan?');
            if (!ok) return;
            const r = await API.panggil('hapusMaster', { kode: b.dataset.hapusMaster }, { sesudah: [['getMaster', {}]] });
            if (!r.success) return gagal(r);
            toast('Persyaratan dihapus.', 'warn');
            viewMaster();
          };
        });
        $('#mWrap').querySelectorAll('select[data-sifat]').forEach(function (sel) {
          sel.onchange = async function () {
            const r = await API.panggil('ubahSifatMaster', { kode: sel.dataset.sifat, sifat: sel.value });
            if (!r.success) { gagal(r); return viewMaster(); }
            const m = res.items.find(function (x) { return x.kode === r.kode; });
            if (m) m.sifat = r.sifat;
            toast('Sifat ' + r.kode + ' diubah menjadi ' + (r.sifat === 'WAJIB' ? 'Wajib' : 'Opsional') + '.');
          };
        });
        $('#mWrap').querySelectorAll('input[type=checkbox][data-kode]').forEach(function (cb) {
          cb.onchange = async function () {
            const r = await API.panggil('toggleMaster', { kode: cb.dataset.kode, aktif: cb.checked });
            if (!r.success) { cb.checked = !cb.checked; return gagal(r); }
            toast('Status persyaratan ' + r.kode + ' diperbarui.');
          };
        });
      };
      $('#view').innerHTML = '<div class="page-head"><div><h1>Pengaturan Master Checklist</h1><p class="sub">Daftar persyaratan per jenis debitur, pengikatan jaminan, dan klasifikasi nasabah. Perubahan sifat langsung berlaku pada pengajuan yang sedang berjalan.</p></div></div>' +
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
    });
  }

  // ---------- Pengguna & akses (Administrator Sistem) ----------
  function selKantor(username, nilai) {
    return '<select data-cabang="' + esc(username) + '">' + (nilai ? '' : '<option value="">— pilih —</option>') +
      Object.keys(CABANG_LABEL).map(function (k) {
        return '<option value="' + k + '"' + (k === nilai ? ' selected' : '') + '>' + esc(CABANG_LABEL[k]) + '</option>';
      }).join('') + '</select>';
  }

  async function viewPengguna() {
    if (st.me.role !== 'ADMINISTRATOR') { $('#view').innerHTML = kosong('Halaman ini hanya untuk Administrator Sistem.'); return; }
    $('#view').innerHTML = skeleton('Pengguna & Akses');
    muat('listPengguna', {}, function (r) {
      $('#view').innerHTML = '<div class="page-head"><div><h1>Pengguna &amp; Akses</h1><p class="sub">Kelola akun login, peran, dan kantor. Sandi sementara ditampilkan sekali dan wajib diganti pengguna saat masuk pertama.</p></div>' +
        '<div class="actions"><button class="btn primary" id="btnTambahUser">+ Tambah pengguna</button></div></div>' +
        '<section class="card"><div id="tblPengguna"></div></section>';
      gambarPengguna(r.items);
      $('#btnTambahUser').onclick = tambahPenggunaForm;
    });
  }

  function opsiRolePilih(pilih) {
    return Object.keys(ROLE_LABEL).map(function (k) {
      return '<option value="' + k + '"' + (k === pilih ? ' selected' : '') + '>' + esc(ROLE_LABEL[k]) + '</option>';
    }).join('');
  }
  function opsiKantorDengan(pilih) {
    return '<option value="">— belum diatur —</option>' + Object.keys(CABANG_LABEL).map(function (k) {
      return '<option value="' + k + '"' + (k === pilih ? ' selected' : '') + '>' + esc(CABANG_LABEL[k]) + '</option>';
    }).join('');
  }

  function gambarPengguna(items) {
    const emailSaya = String(st.me.email).toLowerCase();
    $('#tblPengguna').innerHTML = '<div class="table-wrap"><table><thead><tr><th>Nama pengguna</th><th>Nama lengkap</th><th>Peran</th><th>Kantor</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
      items.map(function (u) {
        const sendiri = String(u.username).toLowerCase() === emailSaya;
        const perlu = ROLE_CABANG.indexOf(u.role) >= 0;
        return '<tr data-user="' + esc(u.username) + '">' +
          '<td class="num"><b>' + esc(u.username) + '</b></td>' +
          '<td><input data-f="nama" value="' + esc(u.nama) + '" maxlength="120" disabled>' + (u.wajibGanti ? '<div class="muted">Wajib ganti sandi</div>' : '') + '</td>' +
          '<td><select data-f="role" disabled>' + opsiRolePilih(u.role) + '</select></td>' +
          '<td><select data-f="cabang" disabled class="' + (perlu ? '' : 'hidden') + '">' + opsiKantorDengan(u.cabang) + '</select>' +
          '<span class="muted kantor-txt ' + (perlu ? 'hidden' : '') + '">Tidak berlaku</span><div class="peringatan muted"></div></td>' +
          '<td><span class="pill ' + (u.aktif ? 'pill-ok' : 'pill-bad') + '">' + (u.aktif ? 'Aktif' : 'Nonaktif') + '</span></td>' +
          '<td><div class="actions">' +
          '<button class="btn sm" data-edit>Edit</button>' +
          '<button class="btn sm primary hidden" data-simpan>Simpan</button>' +
          '<button class="btn sm hidden" data-batal>Batal</button>' +
          '<button class="btn sm" data-reset="' + esc(u.username) + '">Reset sandi</button>' +
          '<button class="btn sm" data-aktif="' + esc(u.username) + '" data-nilai="' + (u.aktif ? 'false' : 'true') + '">' + (u.aktif ? 'Nonaktifkan' : 'Aktifkan') + '</button>' +
          (sendiri ? '' : '<button class="btn sm danger" data-hapus="' + esc(u.username) + '">Hapus</button>') +
          '</div></td></tr>';
      }).join('') + '</tbody></table></div>';

    pasangEditPengguna(items);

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
    document.querySelectorAll('[data-hapus]').forEach(function (b) {
      b.onclick = async function () {
        const ok = await tanyaYa('Hapus pengguna', 'Akun ' + b.dataset.hapus + ' akan dihapus permanen dan tidak dapat masuk lagi. Riwayat pengajuan yang pernah dibuatnya tetap tersimpan. Lanjutkan?');
        if (!ok) return;
        const x = await API.panggil('hapusPengguna', { username: b.dataset.hapus }, { sesudah: [['listPengguna', {}]] });
        if (!x.success) return gagal(x);
        toast('Akun ' + x.username + ' dihapus.', 'warn');
        viewPengguna();
      };
    });
  }

  function pasangEditPengguna(items) {
    const awal = {};
    items.forEach(function (u) { awal[u.username] = { nama: u.nama, role: u.role, cabang: u.cabang || '' }; });
    const ambil = function (tr) {
      return {
        nama: tr.querySelector('[data-f=nama]').value.trim(),
        role: tr.querySelector('[data-f=role]').value,
        cabang: tr.querySelector('[data-f=cabang]').value
      };
    };
    // Kantor hanya aktif untuk AO dan Loan Admin. Peringatan muncul bila kantor belum dipilih.
    const segar = function (tr) {
      const v = ambil(tr);
      const perlu = ROLE_CABANG.indexOf(v.role) >= 0;
      const sedangEdit = !tr.querySelector('[data-f=nama]').disabled;
      const sel = tr.querySelector('[data-f=cabang]');
      sel.disabled = !sedangEdit || !perlu;
      sel.classList.toggle('hidden', !perlu);
      tr.querySelector('.kantor-txt').classList.toggle('hidden', perlu);
      if (!perlu && sedangEdit) sel.value = '';
      const kurang = sedangEdit && perlu && !sel.value;
      const pesan = tr.querySelector('.peringatan');
      pesan.textContent = kurang ? 'Belum memiliki kantor. Pilih lalu simpan.' : '';
      pesan.style.color = kurang ? '#B42318' : '';
      const a = awal[tr.dataset.user];
      const cabangNilai = perlu ? sel.value : '';
      const cabangAwal = ROLE_CABANG.indexOf(a.role) >= 0 ? a.cabang : '';
      const berubah = v.nama !== a.nama || v.role !== a.role || cabangNilai !== cabangAwal;
      tr.querySelector('[data-simpan]').classList.toggle('hidden', !(sedangEdit && berubah));
    };

    document.querySelectorAll('[data-edit]').forEach(function (b) {
      b.onclick = function () {
        const tr = b.closest('tr');
        tr.querySelectorAll('[data-f]').forEach(function (el) { el.disabled = false; });
        b.classList.add('hidden');
        tr.querySelector('[data-batal]').classList.remove('hidden');
        segar(tr);
        tr.addEventListener('input', function () { segar(tr); });
        tr.addEventListener('change', function () { segar(tr); });
      };
    });
    document.querySelectorAll('[data-batal]').forEach(function (b) {
      b.onclick = function () { viewPengguna(); };
    });
    document.querySelectorAll('[data-simpan]').forEach(function (b) {
      b.onclick = async function () {
        const tr = b.closest('tr');
        const v = ambil(tr);
        const perlu = ROLE_CABANG.indexOf(v.role) >= 0;
        if (!v.nama) return toast('Nama lengkap wajib diisi.', 'error');
        if (perlu && !v.cabang) return toast('Pilih kantor untuk peran ini.', 'error');
        loading(true);
        const r = await API.panggil('ubahPengguna', { username: tr.dataset.user, nama: v.nama, role: v.role, cabang: perlu ? v.cabang : '' });
        loading(false);
        if (!r.success) return gagal(r);
        toast('Data ' + tr.dataset.user + ' disimpan.');
        viewPengguna();
      };
    });
  }

  async function tambahPenggunaForm() {
    const opsiRole = Object.keys(ROLE_LABEL).map(function (k) { return '<option value="' + k + '">' + esc(ROLE_LABEL[k]) + '</option>'; }).join('');
    const opsiKantor = Object.keys(CABANG_LABEL).map(function (k) { return '<option value="' + k + '">' + esc(CABANG_LABEL[k]) + '</option>'; }).join('');
    const p = modal('Tambah pengguna', '<div class="grid-form" style="grid-template-columns:1fr">' +
      '<label class="field"><span>Nama pengguna (huruf kecil, angka, titik, strip)</span><input id="uNama" autocapitalize="off"></label>' +
      '<label class="field"><span>Nama lengkap</span><input id="uLengkap"></label>' +
      '<label class="field"><span>Peran</span><select id="uRole">' + opsiRole + '</select></label>' +
      '<label class="field" id="uCabWrap"><span>Kantor (wajib untuk AO dan Loan Admin)</span><select id="uCabang">' + opsiKantor + '</select></label></div>', [
      { label: 'Batal', cls: 'ghost', nilai: function () { return null; } },
      { label: 'Buat akun', cls: 'primary', nilai: function () {
        const role = $('#uRole').value;
        const v = {
          username: $('#uNama').value.trim().toLowerCase(),
          nama: $('#uLengkap').value.trim(),
          role: role,
          cabang: ROLE_CABANG.indexOf(role) >= 0 ? $('#uCabang').value : ''
        };
        if (!v.username || !v.nama) { toast('Nama pengguna dan nama lengkap wajib diisi.', 'error'); return undefined; }
        return v;
      } }
    ]);
    const sinkron = function () { $('#uCabWrap').classList.toggle('hidden', ROLE_CABANG.indexOf($('#uRole').value) < 0); };
    $('#uRole').onchange = sinkron;
    sinkron();
    const h = await p;
    if (!h) return;
    const r = await API.panggil('tambahPengguna', h, { sesudah: [['listPengguna', {}]] });
    if (!r.success) return gagal(r);
    await tampilSandi(r.username, r.sandiSementara);
    viewPengguna();
  }

  function tampilSandi(username, sandi) {
    return modal('Sandi sementara', '<p>Catat dan berikan kepada pengguna. Sandi <b>hanya tampil sekali</b> dan wajib diganti saat masuk pertama.</p>' +
      '<div class="note info">Nama pengguna: <b>' + esc(username) + '</b><br>Sandi sementara: <b class="num">' + esc(sandi) + '</b></div>',
      [{ label: 'Sudah saya catat', cls: 'primary', nilai: function () { return true; } }]);
  }

  // ---------- Tampilan halaman masuk (Administrator Sistem) ----------
  async function viewTampilan() {
    if (st.me.role !== 'ADMINISTRATOR') { $('#view').innerHTML = kosong('Halaman ini hanya untuk Administrator Sistem.'); return; }
    $('#view').innerHTML = skeleton('Tampilan Halaman Login');
    muat('loginContent', {}, function (r) {
      try { localStorage.setItem('elaon.loginCache', JSON.stringify({ r: r })); } catch (e) { /* abaikan */ }
      st.tampilan = { c: JSON.parse(JSON.stringify(r.content)), logo: r.logo, logoGelap: r.logoGelap, hero: r.hero };
      gambarTampilan();
    });
  }

  // Membaca isian form ke state agar teks yang sudah diketik tidak hilang saat daftar diubah.
  function ambilFormTampilan() {
    const c = st.tampilan.c;
    const f = function (id) { const el = $('#' + id); return el ? el.value : ''; };
    const num = function (id, def, min, maks) {
      const v = f(id);
      if (v === '' || isNaN(Number(v))) return def;
      return Math.min(maks, Math.max(min, Math.round(Number(v))));
    };
    c.sub = f('lfSub'); c.judul = f('lfJudul'); c.deskripsi = f('lfDesk');
    c.sambutJudul = f('lfSambut'); c.sambutSub = f('lfSambutSub'); c.tombol = f('lfTombol'); c.catatanKaki = f('lfFoot');
    c.heroSkala = num('lfSkala', 100, 50, 300); c.heroX = num('lfHeroX', 50, 0, 100); c.heroY = num('lfHeroY', 50, 0, 100);
    c.judulGeserX = num('lfGeserX', 0, -400, 400); c.judulGeserY = num('lfGeserY', 0, -400, 400);
    c.judulUkuran = num('lfJudulUkuran', 44, 16, 120); c.subUkuran = num('lfSubUkuran', 22, 12, 60);
    c.judulWarna = f('lfJudulWarna') || '#0B2E6F'; c.subWarna = f('lfSubWarna') || '#1F5BD1';
    ['tambahan', 'fitur'].forEach(function (k) {
      document.querySelectorAll('[data-list="' + k + '"] input[data-idx]').forEach(function (inp) {
        c[k][Number(inp.dataset.idx)] = inp.value;
      });
    });
  }

  function fieldTeks(id, label, val, maks) {
    return '<label class="field"><span>' + esc(label) + '</span><input id="' + id + '" value="' + esc(val) + '" maxlength="' + maks + '"></label>';
  }

  function daftarEdit(kunci, arr, maks, batas) {
    return arr.map(function (v, i) {
      return '<div class="row"><input data-idx="' + i + '" value="' + esc(v) + '" maxlength="' + maks + '">' +
        '<button type="button" class="ghost sm" data-hapus-item="' + kunci + '" data-idx="' + i + '">Hapus</button></div>';
    }).join('') + '<div><button type="button" class="btn sm" data-tambah-item="' + kunci + '"' + (arr.length >= batas ? ' disabled' : '') + '>+ Tambah</button>' +
      '<span class="muted" style="margin-left:8px">' + arr.length + ' / ' + batas + '</span></div>';
  }

  function slotGambar(kunci, label, src) {
    return '<div class="slot"><b>' + esc(label) + '</b>' +
      (src ? '<img alt="" src="' + src + '">' : '<span class="muted">Belum ada gambar (memakai bawaan)</span>') +
      '<div class="actions"><label class="btn sm">Pilih gambar<input type="file" accept="image/png,image/jpeg,image/webp" data-slot-file="' + kunci + '" hidden></label>' +
      (src ? '<button type="button" class="ghost sm" data-slot-hapus="' + kunci + '">Hapus</button>' : '') + '</div></div>';
  }

  // Pengatur angka: slider dan kotak angka yang saling sinkron.
  function pengatur(id, label, min, max, step, nilai, satuan) {
    return '<div class="field full"><span>' + esc(label) + '</span><div class="pengatur">' +
      '<input type="range" id="' + id + 'R" min="' + min + '" max="' + max + '" step="' + step + '" value="' + esc(nilai) + '" data-pair="' + id + '">' +
      '<input type="number" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + esc(nilai) + '">' +
      '<b>' + esc(satuan) + '</b></div></div>';
  }

  function setAngka(id, nilai) {
    const n = $('#' + id), r = $('#' + id + 'R');
    if (n) n.value = nilai;
    if (r) r.value = nilai;
  }

  function clampBulat(v, min, maks) { return Math.min(maks, Math.max(min, Math.round(v))); }

  function gambarTampilan() {
    const t = st.tampilan, c = t.c;
    const nilai = function (v, def) { return v == null || v === '' ? def : v; };
    $('#view').innerHTML =
      '<div class="page-head"><div><h1>Tampilan Halaman Login</h1><p class="sub">Atur gambar latar, posisi dan warna judul, lalu simpan. Pratinjau menampilkan perkiraan hasilnya. Teks judul dapat digeser langsung di pratinjau.</p></div></div>' +
      '<section class="card"><div class="card-h"><h2>1. Gambar latar</h2></div><div class="logo-slots">' +
      slotGambar('logo', 'Logo mode terang', t.logo) + slotGambar('logoGelap', 'Logo mode gelap', t.logoGelap) + slotGambar('hero', 'Gambar latar panel kiri', t.hero) + '</div></section>' +
      '<form class="card" id="formTampilan" style="display:grid;gap:16px;margin-top:16px">' +
      '<h2>2. Ukuran dan posisi gambar latar</h2><div class="grid-form">' +
      pengatur('lfSkala', 'Ukuran gambar latar (naikkan angka untuk memperbesar)', 50, 300, 1, nilai(c.heroSkala, 100), '%') +
      pengatur('lfHeroX', 'Posisi gambar ke kiri (0) sampai kanan (100)', 0, 100, 1, nilai(c.heroX, 50), '%') +
      pengatur('lfHeroY', 'Posisi gambar ke atas (0) sampai bawah (100)', 0, 100, 1, nilai(c.heroY, 50), '%') +
      '</div>' +
      '<h2>3. Posisi judul dan sub judul</h2><div class="grid-form">' +
      pengatur('lfGeserX', 'Geser judul dan sub judul ke kiri (-) atau kanan (+)', -400, 400, 1, nilai(c.judulGeserX, 0), 'px') +
      pengatur('lfGeserY', 'Geser judul dan sub judul ke atas (-) atau bawah (+)', -400, 400, 1, nilai(c.judulGeserY, 0), 'px') +
      '</div>' +
      '<h2>4. Warna dan ukuran teks (judul dan sub judul)</h2><div class="grid-form">' +
      '<label class="field"><span>Warna judul utama</span><input id="lfJudulWarna" type="color" value="' + esc(c.judulWarna || '#0B2E6F') + '"></label>' +
      '<label class="field"><span>Warna sub judul</span><input id="lfSubWarna" type="color" value="' + esc(c.subWarna || '#1F5BD1') + '"></label>' +
      pengatur('lfJudulUkuran', 'Ukuran judul utama', 16, 120, 1, nilai(c.judulUkuran, 44), 'px') +
      pengatur('lfSubUkuran', 'Ukuran sub judul', 12, 60, 1, nilai(c.subUkuran, 22), 'px') +
      '</div>' +
      '<div class="field"><span>5. Pratinjau (geser teks langsung di kotak ini)</span>' +
      '<div class="lp-kotak" id="lpKotak"><div class="lp-gambar" id="lpGambar"></div>' +
      '<div class="lp-panel"><div class="lp-kartu"></div></div>' +
      '<div class="lp-judul" id="lpJudul"><div class="lp-h" id="lpH"></div><div class="lp-s" id="lpS"></div></div></div></div>' +
      '<h2>6. Teks</h2><div class="grid-form">' +
      fieldTeks('lfSub', 'Sub judul', c.sub, 60) +
      '<label class="field full"><span>Judul utama (Enter untuk baris baru)</span><textarea id="lfJudul" maxlength="160">' + esc(c.judul) + '</textarea></label>' +
      '<label class="field full"><span>Deskripsi (tampil di pojok kiri bawah)</span><textarea id="lfDesk" maxlength="400">' + esc(c.deskripsi) + '</textarea></label>' +
      fieldTeks('lfSambut', 'Judul kartu login', c.sambutJudul, 60) +
      fieldTeks('lfSambutSub', 'Teks kartu login', c.sambutSub, 160) +
      fieldTeks('lfTombol', 'Label tombol masuk', c.tombol, 30) +
      fieldTeks('lfFoot', 'Catatan kaki', c.catatanKaki, 200) +
      '</div>' +
      '<div class="field"><span>Paragraf tambahan (opsional)</span><div class="list-edit" data-list="tambahan">' + daftarEdit('tambahan', c.tambahan, 300, MAKS_TAMBAHAN) + '</div></div>' +
      '<div class="field"><span>Keunggulan (ikon mengikuti urutan: perisai, petir, grafik)</span><div class="list-edit" data-list="fitur">' + daftarEdit('fitur', c.fitur, 60, MAKS_FITUR) + '</div></div>' +
      '<div class="actions" style="justify-content:flex-end"><button class="btn primary" type="submit">Simpan pengaturan login</button></div></form>';

    const form = $('#formTampilan');
    form.onsubmit = simpanTampilan;
    form.addEventListener('input', updatePratinjauLogin);
    document.querySelectorAll('input[type=range][data-pair]').forEach(function (r) {
      const n = $('#' + r.dataset.pair);
      r.addEventListener('input', function () { n.value = r.value; });
      n.addEventListener('input', function () { r.value = n.value; });
    });
    pasangSeretPratinjau();
    updatePratinjauLogin();
    form.onclick = function (e) {
      const h = e.target.closest('[data-hapus-item]'), tb = e.target.closest('[data-tambah-item]');
      if (h) {
        ambilFormTampilan();
        st.tampilan.c[h.dataset.hapusItem].splice(Number(h.dataset.idx), 1);
        gambarTampilan();
      } else if (tb) {
        ambilFormTampilan();
        st.tampilan.c[tb.dataset.tambahItem].push('');
        gambarTampilan();
      }
    };
    document.querySelectorAll('[data-slot-file]').forEach(function (inp) {
      inp.onchange = function () { if (inp.files[0]) unggahGambarLogin(inp.dataset.slotFile, inp.files[0]); };
    });
    document.querySelectorAll('[data-slot-hapus]').forEach(function (b) {
      b.onclick = async function () {
        loading(true);
        const r = await API.panggil('uploadLoginAsset', { slot: b.dataset.slotHapus, hapus: true });
        loading(false);
        if (!r.success) return gagal(r);
        toast('Gambar dihapus.');
        viewTampilan();
      };
    });
  }

  // Pratinjau mengikuti isian. Skala 1 px pratinjau = lebar pratinjau / 1440 (lebar layar acuan).
  function updatePratinjauLogin() {
    const v = function (id) { const el = $('#' + id); return el ? el.value : ''; };
    const box = $('#lpKotak');
    if (!box) return;
    const sc = box.clientWidth / 1440 || 0.5;
    const gbr = $('#lpGambar');
    gbr.style.backgroundImage = st.tampilan.hero ? "url('" + st.tampilan.hero + "')" : '';
    gbr.style.backgroundSize = 'auto ' + (Number(v('lfSkala')) || 100) + '%';
    gbr.style.backgroundPosition = (Number(v('lfHeroX')) || 0) + '% ' + (Number(v('lfHeroY')) || 0) + '%';
    const j = $('#lpJudul');
    j.style.left = (56 * sc) + 'px';
    j.style.top = (48 * sc) + 'px';
    j.style.transform = 'translate(' + ((Number(v('lfGeserX')) || 0) * sc) + 'px, ' + ((Number(v('lfGeserY')) || 0) * sc) + 'px)';
    const h = $('#lpH'), s = $('#lpS');
    h.textContent = v('lfJudul');
    h.style.fontSize = ((Number(v('lfJudulUkuran')) || 44) * sc) + 'px';
    h.style.color = v('lfJudulWarna');
    s.textContent = v('lfSub');
    s.style.fontSize = ((Number(v('lfSubUkuran')) || 22) * sc) + 'px';
    s.style.color = v('lfSubWarna');
  }

  // Geser judul di pratinjau: selisih kursor (dalam px pratinjau) diubah menjadi px layar acuan.
  function pasangSeretPratinjau() {
    const el = $('#lpJudul'), box = $('#lpKotak');
    if (!el || !box) return;
    let mulai = null;
    el.addEventListener('pointerdown', function (e) {
      mulai = {
        x: e.clientX, y: e.clientY,
        gx: Number($('#lfGeserX').value) || 0, gy: Number($('#lfGeserY').value) || 0,
        sc: box.clientWidth / 1440 || 0.5
      };
      el.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    el.addEventListener('pointermove', function (e) {
      if (!mulai) return;
      setAngka('lfGeserX', clampBulat(mulai.gx + (e.clientX - mulai.x) / mulai.sc, -400, 400));
      setAngka('lfGeserY', clampBulat(mulai.gy + (e.clientY - mulai.y) / mulai.sc, -400, 400));
      updatePratinjauLogin();
    });
    const selesai = function () { mulai = null; };
    el.addEventListener('pointerup', selesai);
    el.addEventListener('pointercancel', selesai);
  }

  async function unggahGambarLogin(kunci, file) {
    if (['image/png', 'image/jpeg', 'image/webp'].indexOf(file.type) < 0) return toast('Gunakan PNG, JPG, atau WEBP.', 'error');
    loading(true);
    try {
      const tipe = (kunci === 'logo' || kunci === 'logoGelap') ? 'image/png' : 'image/jpeg';
      const hasil = await kecilkanGambar(file, kunci === 'hero' ? 1920 : 600, MAX_GAMBAR, tipe);
      const r = await API.panggil('uploadLoginAsset', { slot: kunci, mime: hasil.mime, base64: hasil.base64 });
      loading(false);
      if (!r.success) return gagal(r);
      toast('Gambar diperbarui.');
      viewTampilan();
    } catch (err) {
      loading(false);
      toast(err.message, 'error');
    }
  }

  async function simpanTampilan(e) {
    e.preventDefault();
    ambilFormTampilan();
    loading(true);
    const r = await API.panggil('saveLoginContent', { content: st.tampilan.c });
    loading(false);
    if (!r.success) return gagal(r);
    toast('Teks halaman login tersimpan.');
    viewTampilan();
  }

  // ---------- Review Legal: pengajuan baru dan yang sedang direview legal ----------
  async function viewLegal() {
    if (st.me.role !== 'LEGAL') { $('#view').innerHTML = kosong('Halaman ini hanya untuk Bagian Legal.'); return; }
    $('#view').innerHTML = skeleton('Review Legal');
    API.swr('listPengajuan', { grup: 'LEGAL', halaman: 1 }, 30000, function (res) { if (!res.success) return; (function (res) {    $('#view').innerHTML = '<div class="page-head"><div><h1>Review Legal</h1><p class="sub">Pengajuan baru dari Account Officer yang menunggu hasil review pengikatan jaminan dan klasifikasi nasabah. Isi pada halaman detail, lalu kirim ke Direksi.</p></div></div>' +
      '<section class="card"><div class="card-h"><h2>Daftar pengajuan</h2><span class="tag">' + res.total + ' pengajuan</span></div>' + tabelRingkas(res.items, true) + '</section>';})(res); }).then(function (res) { if (!res.success) return gagal(res); });

  }

  // ---------- Daftar persetujuan (Direksi): hanya pengajuan yang menunggu keputusan Direksi ----------
  async function viewPersetujuan() {
    if (['DIREKSI', 'ADMINISTRATOR'].indexOf(st.me.role) < 0) { $('#view').innerHTML = kosong('Halaman ini hanya untuk Direksi.'); return; }
    $('#view').innerHTML = skeleton('Daftar Persetujuan');
    muat('listPengajuan', { grup: 'DIREKSI_ADMIN', halaman: 1 }, function (a) {
      muat('listPengajuan', { grup: 'DIREKSI_LEGAL', halaman: 1 }, function (l) {
        $('#view').innerHTML = '<div class="page-head"><div><h1>Daftar Persetujuan</h1><p class="sub">Permohonan yang menunggu keputusan Direksi, dipisah menurut bagian pengirim.</p></div></div>' +
          '<section class="card"><div class="card-h"><h2>Permohonan dari Loan Admin</h2><span class="tag">' + a.total + ' pengajuan</span></div>' + tabelRingkas(a.items, true, false, 'admin') + '</section>' +
          '<section class="card" style="margin-top:16px"><div class="card-h"><h2>Permohonan dari Bagian Legal</h2><span class="tag">' + l.total + ' pengajuan</span></div>' + tabelRingkas(l.items, true, false, 'legal') + '</section>';
      });
    });
  }

  // ---------- Profil saya: ubah sandi dan logo akun ----------
  function viewProfil() {
    const logo = st.me.logo
      ? '<img alt="" src="' + st.me.logo + '" style="max-height:80px;max-width:100%">'
      : '<span class="muted">Belum ada logo. Logo ini tampil di pojok kiri atas sebagai avatar akun Anda.</span>';
    $('#view').innerHTML = '<div class="page-head"><div><h1>Profil Saya</h1><p class="sub">Ubah sandi dan logo akun Anda.</p></div></div>' +
      '<div class="grid-2">' +
      '<section class="card"><h2>Logo akun</h2><p class="muted">PNG, JPG, atau WEBP. Gambar besar dikecilkan otomatis.</p>' +
      '<div class="slot" style="display:grid;gap:10px">' + logo + '</div>' +
      '<div class="actions" style="margin-top:12px"><label class="btn primary">Pilih logo<input type="file" id="pLogo" accept="image/png,image/jpeg,image/webp" hidden></label></div></section>' +
      '<section class="card"><h2>Ubah sandi</h2><div class="grid-form" style="grid-template-columns:1fr">' +
      '<label class="field"><span>Sandi lama</span><input id="pLama" type="password" autocomplete="current-password"></label>' +
      '<label class="field"><span>Sandi baru (minimal 8 karakter, huruf dan angka)</span><input id="pBaru" type="password" autocomplete="new-password"></label>' +
      '<label class="field"><span>Ulangi sandi baru</span><input id="pUlang" type="password" autocomplete="new-password"></label>' +
      '<div class="actions" style="justify-content:flex-end"><button class="btn primary" id="btnGantiSandi">Simpan sandi</button></div>' +
      '</div></section></div>';

    $('#btnGantiSandi').onclick = async function () {
      const lama = $('#pLama').value, baru = $('#pBaru').value;
      if (!lama) return toast('Isi sandi lama.', 'error');
      if (baru.length < 8 || !/[A-Za-z]/.test(baru) || !/[0-9]/.test(baru)) return toast('Sandi baru minimal 8 karakter, memuat huruf dan angka.', 'error');
      if (baru !== $('#pUlang').value) return toast('Ulangi sandi baru belum sama.', 'error');
      loading(true);
      const r = await API.panggil('gantiSandi', { sandiLama: lama, sandiBaru: baru });
      loading(false);
      if (!r.success) return gagal(r);
      keluar('Sandi berhasil diganti. Silakan masuk dengan sandi baru.');
    };

    $('#pLogo').onchange = async function () {
      const file = this.files[0];
      if (!file) return;
      if (['image/png', 'image/jpeg', 'image/webp'].indexOf(file.type) < 0) return toast('Gunakan PNG, JPG, atau WEBP.', 'error');
      loading(true);
      try {
        const hasil = await kecilkanGambar(file, 512, MAX_GAMBAR, 'image/png');
        const r = await API.panggil('uploadLogoPengguna', { mime: hasil.mime, base64: hasil.base64 });
        loading(false);
        if (!r.success) return gagal(r);
        st.me.logo = r.url;
        pasangShell();
        toast('Logo akun diperbarui.');
        viewProfil();
      } catch (err) {
        loading(false);
        toast(err.message, 'error');
      }
    };
  }

  // ---------- Kop dokumen PDF (Administrator Sistem) ----------
  async function viewKop() {
    if (st.me.role !== 'ADMINISTRATOR') { $('#view').innerHTML = kosong('Halaman ini hanya untuk Administrator Sistem.'); return; }
    $('#view').innerHTML = skeleton('Kop Dokumen PDF');
    muat('getKopPdf', {}, function (r) {
      const k = r.kop;
      const logo = r.logo || '';
      const ket = r.keterangan || { PUSAT: '', TEMBESI: '' };
      const POS_H = [['kiri', 'Kiri'], ['tengah', 'Tengah'], ['kanan', 'Kanan']];
      const POS_V = [['atas', 'Atas'], ['tengah', 'Tengah (di samping teks)'], ['bawah', 'Bawah']];
      const pilih = function (id, label, opsi, nilai) {
        return '<label class="field"><span>' + esc(label) + '</span><select id="' + id + '">' + opsi.map(function (x) {
          return '<option value="' + x[0] + '"' + (nilai === x[0] ? ' selected' : '') + '>' + esc(x[1]) + '</option>';
        }).join('') + '</select></label>';
      };
      const angkaIn = function (id, label, v, min, maks) {
        return '<label class="field"><span>' + esc(label) + ' (' + min + '–' + maks + ')</span><input id="' + id + '" type="number" min="' + min + '" max="' + maks + '" value="' + esc(v) + '"></label>';
      };
      $('#view').innerHTML = '<div class="page-head"><div><h1>Kop Dokumen PDF</h1><p class="sub">Kop di bagian atas lembar PDF checklist kelengkapan dan hasil review legal. Garis kop selalu hitam.</p></div></div>' +
        '<div class="grid-2">' +
        '<form class="card" id="formKop" style="display:grid;gap:14px"><h2>Teks kop</h2><div class="grid-form">' +
        '<label class="field full"><span>Nama organisasi</span><input id="kNama" maxlength="120" value="' + esc(k.namaOrg) + '"></label>' +
        '<label class="field full"><span>Keterangan kop (dipakai bila kantor belum punya keterangan sendiri)</span><input id="kSub" maxlength="120" value="' + esc(k.sub) + '"></label>' +
        '<label class="field full"><span>Judul dokumen (checklist)</span><input id="kJudul" maxlength="160" value="' + esc(k.judul) + '"></label></div>' +
        '<h2>Posisi teks</h2><div class="grid-form">' +
        pilih('kPosNama', 'Posisi nama organisasi', POS_H, k.posNama) +
        pilih('kPosSub', 'Posisi keterangan kop', POS_H, k.posSub) + '</div>' +
        '<h2>Posisi dan ukuran logo</h2><div class="grid-form">' +
        pilih('kPosLogoH', 'Logo ke kiri, tengah, atau kanan', POS_H, k.posLogoH) +
        pilih('kPosLogoV', 'Logo ke atas, tengah, atau bawah', POS_V, k.posLogoV) +
        '<label class="field"><span>Warna teks kop</span><input id="kWarna" type="color" value="' + esc(k.warna) + '"></label>' +
        angkaIn('kLogo', 'Tinggi logo (px)', k.logo, 24, 120) +
        angkaIn('kUkNama', 'Ukuran nama organisasi (pt)', k.ukNama, 9, 28) +
        angkaIn('kUkSub', 'Ukuran keterangan kop (pt)', k.ukSub, 7, 18) +
        angkaIn('kUkJudul', 'Ukuran judul dokumen (pt)', k.ukJudul, 8, 24) + '</div>' +
        '<p class="muted">Logo di samping teks (Tengah): logo di kiri teks, atau di kanan teks bila posisi logo horizontal Kanan.</p>' +
        '<div class="actions" style="justify-content:flex-end"><button class="btn primary" type="submit">Simpan kop</button></div></form>' +
        '<section class="card" style="display:grid;gap:12px"><h2>Logo</h2>' +
        '<div class="slot">' + (logo ? '<img alt="Logo kop" src="' + logo + '" style="max-height:90px;max-width:100%">' : '<span class="muted">Belum ada logo.</span>') + '</div>' +
        '<div class="actions"><label class="btn primary">Pilih logo<input type="file" id="kFile" accept="image/png,image/jpeg,image/webp" hidden></label>' +
        (logo ? '<button class="btn danger" id="btnHapusLogoKop">Hapus logo</button>' : '') + '</div>' +
        '<p class="muted">PNG, JPG, atau WEBP, maksimal 1 MB. Gambar besar dikecilkan otomatis.</p></section></div>' +
        '<section class="card" style="margin-top:16px"><h2>Pratinjau kop</h2>' +
        '<div id="kPratinjau" style="border:1px solid var(--line);padding:18px;border-radius:12px;background:#fff;color:#000"></div>' +
        '<p class="muted" style="margin-top:8px">Pratinjau memakai keterangan kop. Di PDF, keterangan kantor pengajuan menggantikan baris keterangan kop.</p></section>' +
        '<section class="card" style="margin-top:16px"><h2>Keterangan per kantor</h2>' +
        '<p class="muted">Tampil di bawah nama organisasi pada kop PDF untuk pengajuan dari kantor tersebut, menggantikan keterangan kop. Bila kosong, keterangan kop yang dipakai.</p>' +
        '<form id="formKet" style="display:grid;gap:12px">' +
        '<label class="field"><span>Kantor Pusat</span><textarea id="kKetPusat" maxlength="500">' + esc(ket.PUSAT) + '</textarea></label>' +
        '<label class="field"><span>Kantor Cabang Tembesi</span><textarea id="kKetTembesi" maxlength="500">' + esc(ket.TEMBESI) + '</textarea></label>' +
        '<div class="actions" style="justify-content:flex-end"><button class="btn primary" type="submit">Simpan keterangan</button></div></form></section>';

      // Pratinjau: meniru susunan kop PDF (kopHtml_ di backend).
      const rata = function (p) { return p === 'kanan' ? 'right' : (p === 'tengah' ? 'center' : 'left'); };
      const pratinjau = function () {
        const v = function (id) { const el = $('#' + id); return el ? el.value : ''; };
        const warna = v('kWarna') || '#000000';
        const tinggi = Number(v('kLogo')) || 56;
        const gambar = logo ? '<img src="' + logo + '" alt="" style="height:' + tinggi + 'px">' : '';
        const teks = '<div style="font-weight:700;color:' + esc(warna) + ';font-size:' + (Number(v('kUkNama')) || 16) + 'px;text-align:' + rata(v('kPosNama')) + '">' + esc(v('kNama')) + '</div>' +
          '<div style="font-size:' + (Number(v('kUkSub')) || 10) + 'px;text-align:' + rata(v('kPosSub')) + '">' + esc(v('kSub')) + '</div>';
        let isi;
        if (v('kPosLogoV') === 'tengah') {
          const sel = gambar ? '<div style="flex:0 0 auto">' + gambar + '</div>' : '';
          const box = '<div style="flex:1">' + teks + '</div>';
          isi = '<div style="display:flex;align-items:center;gap:12px">' + (v('kPosLogoH') === 'kanan' ? box + sel : sel + box) + '</div>';
        } else {
          const blok = gambar ? '<div style="text-align:' + rata(v('kPosLogoH')) + ';margin:4px 0">' + gambar + '</div>' : '';
          isi = v('kPosLogoV') === 'atas' ? blok + teks : teks + blok;
        }
        $('#kPratinjau').innerHTML = '<div style="border-bottom:3px solid #000;padding-bottom:8px">' + isi + '</div>' +
          '<div style="text-align:center;font-weight:700;margin-top:12px;font-size:' + (Number(v('kUkJudul')) || 13) + 'px">' + esc(v('kJudul')) + '</div>';
      };
      ['kNama', 'kSub', 'kJudul', 'kPosNama', 'kPosSub', 'kPosLogoH', 'kPosLogoV', 'kWarna', 'kUkNama', 'kUkSub', 'kUkJudul', 'kLogo'].forEach(function (id) {
        $('#' + id).addEventListener('input', pratinjau);
        $('#' + id).addEventListener('change', pratinjau);
      });
      pratinjau();

      $('#formKop').onsubmit = async function (e) {
        e.preventDefault();
        loading(true);
        const x = await API.panggil('saveKopPdf', {
          namaOrg: $('#kNama').value, sub: $('#kSub').value, judul: $('#kJudul').value,
          posNama: $('#kPosNama').value, posSub: $('#kPosSub').value,
          posLogoH: $('#kPosLogoH').value, posLogoV: $('#kPosLogoV').value,
          warna: $('#kWarna').value,
          ukNama: $('#kUkNama').value, ukSub: $('#kUkSub').value, ukJudul: $('#kUkJudul').value, logoTinggi: $('#kLogo').value
        });
        loading(false);
        if (!x.success) return gagal(x);
        toast('Kop dokumen tersimpan.');
        viewKop();
      };
      $('#formKet').onsubmit = async function (e) {
        e.preventDefault();
        loading(true);
        const x = await API.panggil('saveKeterangan', { PUSAT: $('#kKetPusat').value, TEMBESI: $('#kKetTembesi').value });
        loading(false);
        if (!x.success) return gagal(x);
        toast('Keterangan per kantor tersimpan.');
        viewKop();
      };
      $('#kFile').onchange = async function () {
        const file = this.files[0];
        if (!file) return;
        if (['image/png', 'image/jpeg', 'image/webp'].indexOf(file.type) < 0) return toast('Gunakan PNG, JPG, atau WEBP.', 'error');
        loading(true);
        try {
          const hasil = await kecilkanGambar(file, 600, MAX_GAMBAR, 'image/png');
          const x = await API.panggil('uploadLoginAsset', { slot: 'kop', mime: hasil.mime, base64: hasil.base64 });
          loading(false);
          if (!x.success) return gagal(x);
          toast('Logo kop diperbarui.');
          viewKop();
        } catch (err) { loading(false); toast(err.message, 'error'); }
      };
      const hapus = $('#btnHapusLogoKop');
      if (hapus) hapus.onclick = async function () {
        const ok = await tanyaYa('Hapus logo kop', 'Logo akan dihapus dari kop dokumen PDF.');
        if (!ok) return;
        loading(true);
        const x = await API.panggil('uploadLoginAsset', { slot: 'kop', hapus: true });
        loading(false);
        if (!x.success) return gagal(x);
        toast('Logo kop dihapus.', 'warn');
        viewKop();
      };
    });
  }
  // ---------- Pengaturan umum ----------
  $('#formCari').addEventListener('submit', function (e) {
    e.preventDefault();
    st.filter = { q: $('#globalCari').value.trim() };
    st.halaman = 1;
    location.hash = '#/pengajuan';
    if (location.hash === '#/pengajuan') viewDaftar();
  });
  const PREFETCH_NAV = {
    pengajuan: ['listPengajuan', { halaman: 1 }],
    legal: ['listPengajuan', { grup: 'LEGAL', halaman: 1 }],
    checklist: ['listPengajuan', { grup: 'AO_DRAFT', halaman: 1 }],
    arsip: ['arsipDaftar', { q: '', halaman: 1 }]
  };
  $('.nav').addEventListener('pointerover', function (e) {
    const a = e.target.closest && e.target.closest('a[data-route]');
    const pf = a && PREFETCH_NAV[a.dataset.route];
    if (pf) API.prefetch([pf]);
  }, { passive: true });
  $('#btnMenu').onclick = function () { $('#sidebar').classList.toggle('open'); };
  $('#btnLogout').onclick = function () { keluar('Anda sudah keluar dari sesi.'); };
  $('#formLogin').addEventListener('submit', prosesLogin);
  $('#btnToggleSandi').innerHTML = IKON_MATA;
  $('#btnToggleSandi').onclick = toggleSandi;
  $('#btnLupa').onclick = function () { $('#loginMsg').textContent = 'Silakan hubungi Administrator Sistem untuk mereset sandi Anda.'; };
  window.addEventListener('hashchange', function () {
    $('#sidebar').classList.remove('open');
    route();
  });

  // Jembatan untuk modul arsip (js/arsip.js).
  window.ELOAN = {
    $: $, esc: esc, rp: rp, fmtRp: fmtRp, angka: angka, st: st,
    toast: toast, loading: loading, gagal: gagal, modal: modal, tanyaYa: tanyaYa,
    bacaBerkas: bacaBerkas, unduhBase64: unduhBase64, kosong: kosong, skeleton: skeleton
  };

  // ---------- Mode tampilan (terang / gelap) ----------
  const TEMA_KEY = 'elaon.tema';
  function terapkanTema(t) {
    const gelap = t === 'gelap';
    document.documentElement.setAttribute('data-theme', gelap ? 'gelap' : 'terang');
    try { localStorage.setItem(TEMA_KEY, gelap ? 'gelap' : 'terang'); } catch (e) { /* abaikan */ }
    pasangLogo();
    const label = gelap ? 'Mode terang' : 'Mode gelap';
    const ikon = gelap ? IKON_MATAHARI : IKON_BULAN;
    document.querySelectorAll('[data-tema-btn]').forEach(function (b) {
      b.innerHTML = ikon + '<span>' + label + '</span>';
      b.setAttribute('aria-label', label);
    });
  }
  // Logo sidebar: mode gelap memakai logo gelap bila ada; bila tidak, memakai logo terang.
  function pasangLogo() {
    let c = {};
    try { c = (JSON.parse(localStorage.getItem('elaon.loginCache')) || {}).r || {}; } catch (e) { c = {}; }
    const gelap = document.documentElement.getAttribute('data-theme') === 'gelap';
    const terang = c.logo || 'assets/logo_mitra.png';
    const src = gelap ? (c.logoGelap || terang) : terang;
    document.querySelectorAll('.brand img').forEach(function (img) { if (img.getAttribute('src') !== src) img.src = src; });
  }
  function gantiTema() {
    terapkanTema(document.documentElement.getAttribute('data-theme') === 'gelap' ? 'terang' : 'gelap');
  }
  document.querySelectorAll('[data-tema-btn]').forEach(function (b) { b.addEventListener('click', gantiTema); });
  let temaAwal = 'terang';
  try { temaAwal = localStorage.getItem(TEMA_KEY) === 'gelap' ? 'gelap' : 'terang'; } catch (e) { /* abaikan */ }
  terapkanTema(temaAwal);

  // ---------- Mulai ----------
  document.addEventListener('DOMContentLoaded', function () { boot(); });
})();
