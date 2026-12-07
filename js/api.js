/*
 * api.js — komunikasi ke Google Apps Script.
 * POST JSON dengan Content-Type text/plain (menghindari preflight CORS), cache SWR di localStorage,
 * dedupe permintaan baca yang sama, dan pengukur waktu (Perf) untuk memantau kecepatan.
 */
(function () {
  'use strict';
  const TOKEN_KEY = 'elaon.token';
  const SWR_PREFIX = 'elaon.swr.';
  const BACA = /^(config|me|loginContent|listPengguna|dashboard|listPengajuan|getPengajuan|fileDokumen|getMaster|dataJaminan|laporan|activityLog|exportCsv|pdfPengajuan|batch|arsipDaftar|arsipDetail|arsipCocok|listPersetujuan)$/;
  const inflight = {};
  const perf = [];
  let epochTulis = 0;

  // Sesi disimpan di localStorage bersama masa berlakunya.
  function bacaSesi() {
    try { return JSON.parse(localStorage.getItem(TOKEN_KEY)) || null; } catch (e) { return null; }
  }
  function token() { const s = bacaSesi(); return s && s.token ? s.token : ''; }
  function setSesi(t, exp) { localStorage.setItem(TOKEN_KEY, JSON.stringify({ token: t, exp: exp })); }
  function hapusSesi() { localStorage.removeItem(TOKEN_KEY); }
  function punyaSesi() { const s = bacaSesi(); return !!(s && s.token && s.exp > Date.now() + 30000); }

  async function kirim(aksi, data) {
    const t0 = performance.now();
    let res;
    try {
      const r = await fetch(window.APP_CONFIG.GAS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: aksi, data: data || {}, token: token() })
      });
      res = await r.json();
    } catch (e) {
      res = { success: false, code: 0, message: 'Tidak dapat terhubung ke server. Periksa koneksi internet, lalu coba lagi.' };
    }
    const total = Math.round(performance.now() - t0);
    perf.push({ aksi: aksi, totalMs: total, serverMs: res.ms || 0, jaringanMs: total - (res.ms || 0), dariCache: !!res.cached });
    return res;
  }

  // Baca: identik dan sedang berjalan → menumpang. Tulis: menaikkan epoch agar baca berikutnya tidak basi.
  function panggil(aksi, data) {
    if (!BACA.test(aksi)) { epochTulis++; return kirim(aksi, data); }
    const kunci = epochTulis + '|' + aksi + '|' + JSON.stringify(data || {});
    if (inflight[kunci]) return inflight[kunci];
    const p = kirim(aksi, data).finally(function () { delete inflight[kunci]; });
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
    const kunci = SWR_PREFIX + aksi + JSON.stringify(data || {});
    let lokal = null;
    try { lokal = JSON.parse(localStorage.getItem(kunci)); } catch (e) { lokal = null; }
    if (lokal && lokal.res) onData(lokal.res, true);
    if (lokal && lokal.res && Date.now() - lokal.at < ttlMs) return Promise.resolve(lokal.res);
    return panggil(aksi, data).then(function (res) {
      if (res.success) {
        const berubah = !lokal || bandingkan(lokal.res) !== bandingkan(res);
        try { localStorage.setItem(kunci, JSON.stringify({ at: Date.now(), res: res })); } catch (e) { /* kuota penuh: abaikan */ }
        if (berubah) onData(res, false);
      }
      return res;
    });
  }

  window.API = {
    panggil: panggil,
    swr: swr,
    setSesi: setSesi,
    hapusSesi: hapusSesi,
    punyaSesi: punyaSesi,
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
