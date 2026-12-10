/*
 * api.js — komunikasi ke Google Apps Script.
 * POST JSON dengan Content-Type text/plain (menghindari preflight CORS), cache SWR (sessionStorage per tab),
 * dedupe permintaan baca yang sama, dan pengukur waktu (Perf) untuk memantau kecepatan.
 * Setiap tulis membersihkan cache tampilan; data baca yang basi tidak pernah tampil setelah user menyimpan.
 */
(function () {
  'use strict';
  const TOKEN_KEY = 'elaon.token';
  const ME_KEY = 'elaon.me';
  const SWR_PREFIX = 'elaon.swr.';
  const BACA = /^(config|me|loginContent|listPengguna|dashboard|listPengajuan|getPengajuan|fileDokumen|getMaster|dataJaminan|laporan|activityLog|exportCsv|pdfPengajuan|batch|arsipDaftar|arsipDetail|arsipCocok|getKopPdf)$/;
  const inflight = {};
  const perf = [];
  let epochTulis = 0;

  // Sesi (token) tetap di localStorage agar tetap masuk saat tab baru dibuka.
  function bacaSesi() {
    try { return JSON.parse(sessionStorage.getItem(TOKEN_KEY)) || null; } catch (e) { return null; }
  }
  function token() { const s = bacaSesi(); return s && s.token ? s.token : ''; }
  function setSesi(t, exp) { sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token: t, exp: exp })); }
  function hapusSesi() { sessionStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(ME_KEY); bersihSwr(); }
  function punyaSesi() { const s = bacaSesi(); return !!(s && s.token && s.exp > Date.now() + 30000); }

  // Data profil pengguna disimpan agar layar utama bisa tampil seketika saat halaman dimuat ulang.
  function simpanMe(me) { try { sessionStorage.setItem(ME_KEY, JSON.stringify(me)); } catch (e) { /* abaikan */ } }
  function bacaMe() { try { return JSON.parse(sessionStorage.getItem(ME_KEY)) || null; } catch (e) { return null; } }

  function swrKunci(aksi, data) { return SWR_PREFIX + aksi + JSON.stringify(data || {}); }
  function bersihSwr() {
    try { Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf(SWR_PREFIX) === 0) sessionStorage.removeItem(k); }); } catch (e) { /* abaikan */ }
  }
  function isiSwr(aksi, data, res) {
    try { if (res && res.success) sessionStorage.setItem(swrKunci(aksi, data), JSON.stringify({ at: Date.now(), res: res })); } catch (e) { /* kuota penuh: abaikan */ }
  }

  async function kirim(aksi, data, sesudah) {
    const t0 = performance.now();
    let res;
    try {
      const body = { action: aksi, data: data || {}, token: token() };
      if (sesudah) body.sesudah = sesudah;
      const r = await fetch(window.APP_CONFIG.GAS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body)
      });
      res = await r.json();
    } catch (e) {
      res = { success: false, code: 0, message: 'Tidak dapat terhubung ke server. Periksa koneksi internet, lalu coba lagi.' };
    }
    const total = Math.round(performance.now() - t0);
    perf.push({ aksi: aksi, totalMs: total, serverMs: res.ms || 0, jaringanMs: total - (res.ms || 0), dariCache: !!res.cached });
    return res;
  }

  function isiSesudah(daftar, res) {
    if (!daftar || !res || !res.sesudah) return;
    daftar.forEach(function (c, i) { isiSwr(c[0], c[1], res.sesudah[i]); });
  }

  // Baca: identik dan sedang berjalan → menumpang. Tulis: menaikkan epoch dan membersihkan cache tampilan.
  function panggil(aksi, data, opsi) {
    const sesudah = opsi && opsi.sesudah;
    if (!BACA.test(aksi)) {
      epochTulis++;
      return kirim(aksi, data, sesudah).then(function (res) {
        if (res.success) bersihSwr();
        isiSesudah(sesudah, res);
        return res;
      });
    }
    const kunci = epochTulis + '|' + aksi + '|' + JSON.stringify(data || {});
    if (inflight[kunci]) return inflight[kunci];
    const p = kirim(aksi, data, sesudah).finally(function () { delete inflight[kunci]; });
    inflight[kunci] = p;
    return p;
  }

  function bandingkan(res) {
    const c = Object.assign({}, res);
    delete c.ms; delete c.v; delete c.cached;
    return JSON.stringify(c);
  }

  // SWR: tampilkan data lokal segera, lalu segarkan dari server bila sudah lewat ttlMs.
  function swr(aksi, data, ttlMs, onData) {
    const kunci = swrKunci(aksi, data);
    let lokal = null;
    try { lokal = JSON.parse(sessionStorage.getItem(kunci)); } catch (e) { lokal = null; }
    if (lokal && lokal.res) onData(lokal.res, true);
    if (lokal && lokal.res && Date.now() - lokal.at < ttlMs) return Promise.resolve(lokal.res);
    return panggil(aksi, data).then(function (res) {
      if (res.success) {
        const berubah = !(lokal && lokal.res) || bandingkan(lokal.res) !== bandingkan(res);
        isiSwr(aksi, data, res);
        if (berubah) onData(res, false);
      }
      return res;
    });
  }

  // Ambil lebih dulu data daftar: SATU panggilan 'batch' untuk semua data yang belum segar.
  function prefetch(daftar) {
    const perlu = daftar.filter(function (c) {
      let lokal = null;
      try { lokal = JSON.parse(sessionStorage.getItem(swrKunci(c[0], c[1]))); } catch (e) { lokal = null; }
      return !(lokal && Date.now() - lokal.at < 30000);
    });
    if (!perlu.length) return;
    panggil('batch', { calls: perlu.map(function (c) { return { action: c[0], data: c[1] }; }) })
      .then(function (res) {
        (res && res.hasil || []).forEach(function (r, i) {
          if (r && r.success && perlu[i]) isiSwr(perlu[i][0], perlu[i][1], r);
        });
      })
      .catch(function () { /* abaikan: prefetch hanya mempercepat */ });
  }

  window.API = {
    prefetch: prefetch,
    panggil: panggil,
    swr: swr,
    setSesi: setSesi,
    hapusSesi: hapusSesi,
    punyaSesi: punyaSesi,
    simpanMe: simpanMe,
    bacaMe: bacaMe,
    perf: perf
  };

  // Pengukur: buka console dan ketik Perf.table() atau Perf.summary().
  window.Perf = {
    table: function () { console.table(perf.slice(-40)); },
    summary: function () {
      const grup = {};
      perf.forEach(function (p) {
        const g = grup[p.aksi] || (grup[p.aksi] = { aksi: p.aksi, jumlah: 0, totalMs: 0, serverMs: 0 });
        g.jumlah++; g.totalMs += p.totalMs; g.serverMs += p.serverMs;
      });
      console.table(Object.keys(grup).map(function (k) {
        const g = grup[k];
        return { aksi: k, jumlah: g.jumlah, rataTotalMs: Math.round(g.totalMs / g.jumlah), rataServerMs: Math.round(g.serverMs / g.jumlah) };
      }));
    }
  };
})();
