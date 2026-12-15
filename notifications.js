// ── Helper tampilan jam: "13:00 – 15:00" → ["13:00", "15:00"] (dipakai untuk tampil atas-bawah).
// Hanya mengubah TAMPILAN; string data aslinya tidak diubah.
globalThis.wsTimeLines = function (t) {
  const str = (t === null || t === undefined) ? '' : String(t);
  const m = str.match(/^\s*(\d{1,2}[:.]\d{2})\s*[\u2013\u2014-]\s*(\d{1,2}[:.]\d{2})\s*$/);
  return m ? [m[1], m[2]] : [str];
};
// ============================================================================
// NOTIFICATION SYSTEM — notifications.js
// ============================================================================
//
// NotifSound        — Web Audio engine (playNotif, playCheck)
//
// ReminderPopup     — Popup otomatis, 3 mode:
//   • "open"   → buka web, semua jam belum lewat → list semua pending (SELALU muncul)
//   • "missed" → buka web, ada jam sudah lewat & belum dikerjakan → carousel slide
//   • "live"   → web sedang buka, jam task tiba tepat waktu (polling 30 detik)
//   Setelah missed di-dismiss → mode open langsung muncul otomatis (jika ada upcoming)
//   Bell goyang + bunyi setiap 8 menit selama masih ada notif pending
//
// NotificationPanel — Panel slide dari kanan, dibuka via bell icon
//   Section 1: Hari Ini  (Task Plan + Content urgen dari Supabase)
//   Section 2: Pengingat (action items dengan status done/undone)
//
// Storage: WorkspaceStorage (Supabase-synced, cross-device)
//   ws_notif_action_status  → { "YYYY-MM-DD": { id: true/false } }
//   ws_timed_popup_shown    → { "YYYY-MM-DD": { id: true } }
// ============================================================================

// ── Web Audio: generate suara pakai AudioContext (no file needed) ──
// Pilihan suara bisa diganti user lewat tombol 🔔 di menu ✦ Pengaturan & Tema.
// Pilihan disimpan di key BARU 'ws_notif_sound_prefs' (tidak menyentuh data lama).
// Default = suara lama (marimba / ceria), jadi tampilan awal tidak berubah.
const NotifSoundLib = {
  PREFS_KEY: 'ws_notif_sound_prefs',

  // Helper: satu nada dengan envelope attack → decay
  tone(ctx, dest, o) {
    const now = o.now, t = o.t || 0;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, now + t);
    if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(o.freqEnd, now + t + o.dur);
    const a = o.attack || 0.012, vol = o.vol == null ? 0.4 : o.vol;
    g.gain.setValueAtTime(0, now + t);
    g.gain.linearRampToValueAtTime(vol, now + t + a);
    g.gain.exponentialRampToValueAtTime(0.001, now + t + o.dur);
    osc.connect(g); g.connect(dest);
    osc.start(now + t); osc.stop(now + t + o.dur + 0.05);
  },

  // ── Suara NOTIFIKASI (pengingat) ──
  notif: [
    { id: 'marimba', name: 'Marimba Hangat', emoji: '🎹', desc: 'Suara bawaan', play(c, d, n, L) {
      [{f:523.25,t:0,dur:.55,v:.55},{f:659.25,t:.18,dur:.55,v:.5},{f:783.99,t:.36,dur:.75,v:.48},{f:1046.5,t:.54,dur:.65,v:.38}].forEach(x => {
        L.tone(c, d, { now:n, t:x.t, freq:x.f, dur:x.dur, vol:x.v, type:'triangle', attack:.015 });
        L.tone(c, d, { now:n, t:x.t, freq:x.f*2, dur:x.dur*.6, vol:x.v*.2, type:'sine', attack:.01 });
      });
      L.tone(c, d, { now:n, t:.5, freq:2093, dur:.8, vol:.12, type:'sine', attack:.02 });
    }},
    { id: 'bell', name: 'Lonceng', emoji: '🔔', desc: 'Dentang jernih', play(c, d, n, L) {
      [[880,0,1.6,.4],[1760,0,1.1,.16],[2637,0,.8,.08],[880,.55,1.6,.3],[1760,.55,1.1,.12]].forEach(([f,t,dur,v]) =>
        L.tone(c, d, { now:n, t, freq:f, dur, vol:v, type:'sine', attack:.004 }));
    }},
    { id: 'chime', name: 'Chime Kaca', emoji: '🎐', desc: 'Lembut & menenangkan', play(c, d, n, L) {
      [1318.5,1568,1976,2349.3].forEach((f,i) => {
        L.tone(c, d, { now:n, t:i*.14, freq:f, dur:1.2, vol:.28, type:'sine', attack:.005 });
        L.tone(c, d, { now:n, t:i*.14, freq:f*2.01, dur:.5, vol:.07, type:'sine', attack:.005 });
      });
    }},
    { id: 'xylophone', name: 'Xilofon', emoji: '🥁', desc: 'Ceria & renyah', play(c, d, n, L) {
      [523.25,659.25,783.99,1046.5,783.99,1046.5].forEach((f,i) =>
        L.tone(c, d, { now:n, t:i*.11, freq:f, dur:.35, vol:.45, type:'triangle', attack:.004 }));
    }},
    { id: 'harp', name: 'Harpa', emoji: '🎼', desc: 'Arpeggio mengalun', play(c, d, n, L) {
      [392,493.9,587.3,784,987.8,1174.7].forEach((f,i) => {
        L.tone(c, d, { now:n, t:i*.09, freq:f, dur:1.0, vol:.3, type:'triangle', attack:.006 });
        L.tone(c, d, { now:n, t:i*.09, freq:f*2, dur:.5, vol:.06, type:'sine', attack:.006 });
      });
    }},
    { id: 'ding', name: 'Ding Singkat', emoji: '✨', desc: 'Satu nada bersih', play(c, d, n, L) {
      L.tone(c, d, { now:n, freq:1318.5, dur:.9, vol:.5, type:'sine', attack:.004 });
      L.tone(c, d, { now:n, freq:2637, dur:.5, vol:.12, type:'sine', attack:.004 });
    }},
    { id: 'dingdong', name: 'Ding Dong', emoji: '🚪', desc: 'Bel pintu', play(c, d, n, L) {
      L.tone(c, d, { now:n, t:0, freq:739.99, dur:.9, vol:.5, type:'sine', attack:.01 });
      L.tone(c, d, { now:n, t:.45, freq:587.33, dur:1.3, vol:.5, type:'sine', attack:.01 });
    }},
    { id: 'drop', name: 'Tetes Air', emoji: '💧', desc: 'Pop lembut', play(c, d, n, L) {
      L.tone(c, d, { now:n, t:0, freq:900, freqEnd:420, dur:.22, vol:.5, type:'sine', attack:.005 });
      L.tone(c, d, { now:n, t:.25, freq:1200, freqEnd:560, dur:.25, vol:.4, type:'sine', attack:.005 });
    }},
    { id: 'retro', name: 'Retro 8-bit', emoji: '👾', desc: 'Gaya game lawas', play(c, d, n, L) {
      [523.25,659.25,783.99,1046.5,1318.5].forEach((f,i) =>
        L.tone(c, d, { now:n, t:i*.08, freq:f, dur:.12, vol:.22, type:'square', attack:.003 }));
    }},
    { id: 'digital', name: 'Beep Digital', emoji: '📟', desc: 'Dua beep tegas', play(c, d, n, L) {
      [0,.22].forEach(t => L.tone(c, d, { now:n, t, freq:1000, dur:.14, vol:.3, type:'square', attack:.003 }));
    }},
    { id: 'magic', name: 'Bintang Ajaib', emoji: '🪄', desc: 'Sparkle naik', play(c, d, n, L) {
      [1046.5,1318.5,1568,2093,2637,3136].forEach((f,i) => {
        L.tone(c, d, { now:n, t:i*.07, freq:f, dur:.7, vol:.2, type:'sine', attack:.004 });
      });
    }},
    { id: 'melody', name: 'Melodi Pagi', emoji: '🌅', desc: 'Nada riang 5 langkah', play(c, d, n, L) {
      [[659.25,0],[783.99,.16],[880,.32],[783.99,.5],[1046.5,.68]].forEach(([f,t]) =>
        L.tone(c, d, { now:n, t, freq:f, dur:.5, vol:.38, type:'triangle', attack:.01 }));
    }},
    { id: 'gentle', name: 'Alarm Lembut', emoji: '🌙', desc: 'Berulang pelan', play(c, d, n, L) {
      [0,.5,1.0].forEach(t => {
        L.tone(c, d, { now:n, t, freq:660, dur:.4, vol:.3, type:'sine', attack:.05 });
        L.tone(c, d, { now:n, t:t+.18, freq:880, dur:.4, vol:.26, type:'sine', attack:.05 });
      });
    }},
    { id: 'pluck', name: 'Petikan Gitar', emoji: '🎸', desc: 'Dawai akustik', play(c, d, n, L) {
      [329.6,440,554.4,659.25].forEach((f,i) => {
        L.tone(c, d, { now:n, t:i*.1, freq:f, dur:.9, vol:.34, type:'sawtooth', attack:.003 });
      });
    }},
    { id: 'kalimba', name: 'Kalimba', emoji: '🪕', desc: 'Dentingan jari yang manis', play(c, d, n, L) {
      [[523.25,0],[659.25,.13],[783.99,.26],[659.25,.45],[880,.6]].forEach(([f,t]) => {
        L.tone(c, d, { now:n, t, freq:f, dur:.7, vol:.38, type:'sine', attack:.004 });
        L.tone(c, d, { now:n, t, freq:f*4, dur:.08, vol:.1, type:'sine', attack:.002 });
      });
    }},
    { id: 'piano', name: 'Piano Lembut', emoji: '🎹', desc: 'Akor naik yang tenang', play(c, d, n, L) {
      [[392,0],[523.25,.12],[659.25,.24],[783.99,.36]].forEach(([f,t]) => {
        L.tone(c, d, { now:n, t, freq:f, dur:1.1, vol:.3, type:'triangle', attack:.008 });
        L.tone(c, d, { now:n, t, freq:f*2, dur:.6, vol:.09, type:'sine', attack:.008 });
      });
    }},
    { id: 'flute', name: 'Seruling', emoji: '🪈', desc: 'Tiupan lembut', play(c, d, n, L) {
      [[784,0,.45],[988,.3,.45],[1175,.6,.7]].forEach(([f,t,dur]) =>
        L.tone(c, d, { now:n, t, freq:f, dur, vol:.28, type:'sine', attack:.09 }));
    }},
    { id: 'birds', name: 'Kicau Burung', emoji: '🐦', desc: 'Cuit-cuit pagi', play(c, d, n, L) {
      [[2200,3200,0],[2800,3600,.16],[2400,3400,.32],[3000,2200,.55]].forEach(([a,b,t]) =>
        L.tone(c, d, { now:n, t, freq:a, freqEnd:b, dur:.13, vol:.22, type:'sine', attack:.01 }));
    }},
    { id: 'message', name: 'Pesan Masuk', emoji: '💬', desc: 'Dua nada ala chat', play(c, d, n, L) {
      L.tone(c, d, { now:n, t:0, freq:880, dur:.2, vol:.4, type:'sine', attack:.006 });
      L.tone(c, d, { now:n, t:.12, freq:1318.5, dur:.5, vol:.4, type:'sine', attack:.006 });
    }},
    { id: 'sonar', name: 'Sonar', emoji: '📡', desc: 'Ping gema', play(c, d, n, L) {
      [0,.5].forEach((t,i) => L.tone(c, d, { now:n, t, freq:1200, dur:1.0-i*.3, vol:.4-i*.18, type:'sine', attack:.005 }));
    }},
    { id: 'gong', name: 'Gong', emoji: '🥢', desc: 'Dentum dalam & panjang', play(c, d, n, L) {
      [[196,2.2,.45],[293.7,1.8,.2],[392,1.4,.14],[587,1.0,.08]].forEach(([f,dur,v]) =>
        L.tone(c, d, { now:n, freq:f, dur, vol:v, type:'sine', attack:.01 }));
    }},
    { id: 'levelup', name: 'Level Up', emoji: '🎮', desc: 'Naik level!', play(c, d, n, L) {
      [[523.25,0],[659.25,.08],[783.99,.16],[1046.5,.24],[1318.5,.32],[1568,.4]].forEach(([f,t]) =>
        L.tone(c, d, { now:n, t, freq:f, dur:.18, vol:.2, type:'square', attack:.003 }));
      L.tone(c, d, { now:n, t:.5, freq:2093, dur:.6, vol:.18, type:'triangle', attack:.01 });
    }},
    { id: 'radar', name: 'Radar', emoji: '🛰️', desc: 'Nada menyapu naik', play(c, d, n, L) {
      L.tone(c, d, { now:n, t:0, freq:500, freqEnd:1800, dur:.45, vol:.3, type:'sine', attack:.03 });
      L.tone(c, d, { now:n, t:.55, freq:500, freqEnd:1800, dur:.45, vol:.22, type:'sine', attack:.03 });
    }},
    { id: 'wood', name: 'Ketukan Kayu', emoji: '🪵', desc: 'Tok-tok-tok', play(c, d, n, L) {
      [0,.16,.32].forEach((t,i) => L.tone(c, d, { now:n, t, freq:i===2?820:620, freqEnd:i===2?700:520, dur:.09, vol:.5, type:'triangle', attack:.002 }));
    }},
    { id: 'off', name: 'Senyap', emoji: '🔇', desc: 'Tanpa suara', play() {} }
  ],

  // ── Suara CHECKLIST (centang tugas) ──
  check: [
    { id: 'cheer', name: 'Ceria', emoji: '🎵', desc: 'Suara bawaan', play(c, d, n, L) {
      [[523,0,.18,.45],[659,.14,.18,.42],[784,.28,.28,.4]].forEach(([f,t,dur,v]) =>
        L.tone(c, d, { now:n, t, freq:f, dur, vol:v, type:'triangle' }));
      L.tone(c, d, { now:n, t:.38, freq:1568, dur:.32, vol:.22, type:'sine', attack:.01 });
    }},
    { id: 'pop', name: 'Pop', emoji: '🫧', desc: 'Gelembung kecil', play(c, d, n, L) {
      L.tone(c, d, { now:n, freq:700, freqEnd:1200, dur:.12, vol:.45, type:'sine', attack:.003 });
    }},
    { id: 'tick', name: 'Tik', emoji: '✔️', desc: 'Klik halus', play(c, d, n, L) {
      L.tone(c, d, { now:n, freq:1800, freqEnd:1200, dur:.06, vol:.4, type:'triangle', attack:.002 });
    }},
    { id: 'ding', name: 'Ding', emoji: '✨', desc: 'Satu nada jernih', play(c, d, n, L) {
      L.tone(c, d, { now:n, freq:1318.5, dur:.5, vol:.42, type:'sine', attack:.004 });
      L.tone(c, d, { now:n, freq:2637, dur:.25, vol:.1, type:'sine', attack:.004 });
    }},
    { id: 'coin', name: 'Koin', emoji: '🪙', desc: 'Dua nada naik cepat', play(c, d, n, L) {
      L.tone(c, d, { now:n, t:0, freq:987.8, dur:.08, vol:.25, type:'square', attack:.003 });
      L.tone(c, d, { now:n, t:.08, freq:1318.5, dur:.4, vol:.25, type:'square', attack:.003 });
    }},
    { id: 'tada', name: 'Tada!', emoji: '🎉', desc: 'Fanfare mini', play(c, d, n, L) {
      [[523.25,0],[659.25,.09],[783.99,.18],[1046.5,.3]].forEach(([f,t]) =>
        L.tone(c, d, { now:n, t, freq:f, dur:t>.2?.5:.2, vol:.4, type:'triangle' }));
    }},
    { id: 'harp', name: 'Harpa Kecil', emoji: '🎼', desc: 'Petikan naik', play(c, d, n, L) {
      [659.25,880,1174.7].forEach((f,i) => L.tone(c, d, { now:n, t:i*.07, freq:f, dur:.5, vol:.3, type:'triangle', attack:.005 }));
    }},
    { id: 'kalimba', name: 'Kalimba', emoji: '🪕', desc: 'Dentingan manis', play(c, d, n, L) {
      [[783.99,0],[1046.5,.09]].forEach(([f,t]) => L.tone(c, d, { now:n, t, freq:f, dur:.4, vol:.34, type:'sine', attack:.004 }));
    }},
    { id: 'swoosh', name: 'Swoosh', emoji: '💨', desc: 'Sapuan cepat naik', play(c, d, n, L) {
      L.tone(c, d, { now:n, freq:400, freqEnd:1600, dur:.2, vol:.3, type:'sine', attack:.05 });
    }},
    { id: 'sparkle', name: 'Kilau', emoji: '🌟', desc: 'Percikan bintang', play(c, d, n, L) {
      [2093,2637,3136].forEach((f,i) => L.tone(c, d, { now:n, t:i*.05, freq:f, dur:.3, vol:.18, type:'sine', attack:.003 }));
    }},
    { id: 'bubble', name: 'Gelembung', emoji: '🫧', desc: 'Blup naik', play(c, d, n, L) {
      L.tone(c, d, { now:n, freq:300, freqEnd:900, dur:.14, vol:.5, type:'sine', attack:.01 });
    }},
    { id: 'levelup', name: 'Level Up', emoji: '🎮', desc: 'Naik level mini', play(c, d, n, L) {
      [523.25,659.25,783.99,1046.5].forEach((f,i) => L.tone(c, d, { now:n, t:i*.06, freq:f, dur:.14, vol:.2, type:'square', attack:.003 }));
    }},
    { id: 'wood', name: 'Ketukan Kayu', emoji: '🪵', desc: 'Tok pendek', play(c, d, n, L) {
      L.tone(c, d, { now:n, freq:700, freqEnd:520, dur:.09, vol:.5, type:'triangle', attack:.002 });
    }},
    { id: 'chimeup', name: 'Chime Naik', emoji: '🎐', desc: 'Tiga denting kaca', play(c, d, n, L) {
      [1318.5,1760,2349.3].forEach((f,i) => L.tone(c, d, { now:n, t:i*.08, freq:f, dur:.45, vol:.24, type:'sine', attack:.004 }));
    }},
    { id: 'off', name: 'Senyap', emoji: '🔇', desc: 'Tanpa suara', play() {} }
  ],

  defaults() { return { notif: 'marimba', check: 'cheer', volume: 1 }; },

  getPrefs() {
    const d = this.defaults();
    try {
      const raw = WorkspaceStorage.getItem(this.PREFS_KEY);
      if (!raw) return d;
      const p = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!p || typeof p !== 'object') return d;
      const vol = Number(p.volume);
      return {
        notif: this.notif.some(s => s.id === p.notif) ? p.notif : d.notif,
        check: this.check.some(s => s.id === p.check) ? p.check : d.check,
        volume: isFinite(vol) ? Math.min(1, Math.max(0, vol)) : 1
      };
    } catch (e) { return d; }
  },

  setPrefs(p) {
    try { WorkspaceStorage.setItem(this.PREFS_KEY, JSON.stringify(p)); } catch (e) { console.error('[NotifSound] gagal simpan pilihan suara', e); }
  }
};

// ── Samakan pilihan Pengingat & Centang Tugas ──
// Suara yang hanya ada di satu daftar otomatis ditambahkan ke daftar lainnya
// (versi pendek untuk centang). Kalau nanti menambah suara baru di salah satu
// daftar di atas, blok ini yang menyamakannya — tidak perlu diubah.
(function syncNotifSoundLists() {
  const L = NotifSoundLib;
  const T = (c, d, n, L2, o) => L2.tone(c, d, Object.assign({ now: n }, o));
  // Versi PENDEK (untuk centang tugas) dari suara yang tadinya hanya ada di Pengingat
  const shortPlay = {
    marimba:   (c,d,n,L2) => [[523.25,0],[659.25,.1],[783.99,.2]].forEach(([f,t]) => T(c,d,n,L2,{t,freq:f,dur:.3,vol:.4,type:'triangle',attack:.012})),
    bell:      (c,d,n,L2) => { T(c,d,n,L2,{freq:880,dur:.9,vol:.35,attack:.004}); T(c,d,n,L2,{freq:1760,dur:.6,vol:.14,attack:.004}); },
    chime:     (c,d,n,L2) => [1318.5,1976].forEach((f,i) => T(c,d,n,L2,{t:i*.1,freq:f,dur:.6,vol:.26,attack:.005})),
    xylophone: (c,d,n,L2) => [783.99,1046.5].forEach((f,i) => T(c,d,n,L2,{t:i*.08,freq:f,dur:.25,vol:.42,type:'triangle',attack:.004})),
    dingdong:  (c,d,n,L2) => { T(c,d,n,L2,{freq:739.99,dur:.35,vol:.42,attack:.01}); T(c,d,n,L2,{t:.2,freq:587.33,dur:.6,vol:.42,attack:.01}); },
    drop:      (c,d,n,L2) => T(c,d,n,L2,{freq:900,freqEnd:420,dur:.18,vol:.45,attack:.005}),
    retro:     (c,d,n,L2) => [523.25,783.99,1046.5].forEach((f,i) => T(c,d,n,L2,{t:i*.06,freq:f,dur:.09,vol:.2,type:'square',attack:.003})),
    digital:   (c,d,n,L2) => T(c,d,n,L2,{freq:1000,dur:.12,vol:.28,type:'square',attack:.003}),
    magic:     (c,d,n,L2) => [1568,2093,2637].forEach((f,i) => T(c,d,n,L2,{t:i*.06,freq:f,dur:.4,vol:.2,attack:.004})),
    melody:    (c,d,n,L2) => [[659.25,0],[880,.12],[1046.5,.24]].forEach(([f,t]) => T(c,d,n,L2,{t,freq:f,dur:.3,vol:.36,type:'triangle',attack:.01})),
    gentle:    (c,d,n,L2) => { T(c,d,n,L2,{freq:660,dur:.3,vol:.28,attack:.04}); T(c,d,n,L2,{t:.14,freq:880,dur:.3,vol:.24,attack:.04}); },
    pluck:     (c,d,n,L2) => [329.6,440,554.4].forEach((f,i) => T(c,d,n,L2,{t:i*.07,freq:f,dur:.4,vol:.3,type:'sawtooth',attack:.003})),
    piano:     (c,d,n,L2) => [523.25,659.25,783.99].forEach((f,i) => T(c,d,n,L2,{t:i*.08,freq:f,dur:.6,vol:.28,type:'triangle',attack:.008})),
    flute:     (c,d,n,L2) => [784,1175].forEach((f,i) => T(c,d,n,L2,{t:i*.2,freq:f,dur:.35,vol:.26,attack:.07})),
    birds:     (c,d,n,L2) => [[2200,3200,0],[2800,3600,.14]].forEach(([a,b,t]) => T(c,d,n,L2,{t,freq:a,freqEnd:b,dur:.12,vol:.2,attack:.01})),
    message:   (c,d,n,L2) => { T(c,d,n,L2,{freq:880,dur:.15,vol:.38,attack:.006}); T(c,d,n,L2,{t:.1,freq:1318.5,dur:.35,vol:.38,attack:.006}); },
    sonar:     (c,d,n,L2) => T(c,d,n,L2,{freq:1200,dur:.7,vol:.38,attack:.005}),
    gong:      (c,d,n,L2) => { T(c,d,n,L2,{freq:196,dur:1.2,vol:.4,attack:.01}); T(c,d,n,L2,{freq:293.7,dur:.9,vol:.18,attack:.01}); },
    radar:     (c,d,n,L2) => T(c,d,n,L2,{freq:500,freqEnd:1800,dur:.35,vol:.28,attack:.03})
  };

  const ownCheck = new Set(L.check.map(x => x.id));
  const ownNotif = new Set(L.notif.map(x => x.id));
  const nm = {}; L.notif.forEach(x => { nm[x.id] = x; });

  // 1) Pengingat → Centang (versi pendek)
  L.notif.forEach(x => {
    if (x.id === 'off' || ownCheck.has(x.id) || !shortPlay[x.id]) return;
    L.check.push({ id: x.id, name: x.name, emoji: x.emoji, desc: x.desc, play: shortPlay[x.id] });
  });
  // 2) Centang → Pengingat (pakai suara yang sama, sudah cukup panjang untuk notif)
  L.check.forEach(x => {
    if (x.id === 'off' || ownNotif.has(x.id)) return;
    L.notif.push({ id: x.id, name: x.name, emoji: x.emoji, desc: x.desc, play: x.play });
  });

  // 3) Urutan sama di kedua daftar; suara bawaan masing-masing selalu paling atas
  const order = L.notif.map(x => x.id).filter(id => id !== 'off').concat('off');
  const defs = L.defaults();
  const sortList = (list, def) => list.sort((a, b) => {
    const ra = a.id === def ? -1 : order.indexOf(a.id);
    const rb = b.id === def ? -1 : order.indexOf(b.id);
    return ra - rb;
  });
  sortList(L.notif, defs.notif);
  sortList(L.check, defs.check);
})();

const NotifSound = {
  _ctx: null,
  _pendingSound: false,  // flag: ada suara pending menunggu interaksi user
  _get() {
    if (!this._ctx) {
      try { this._ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch(e) {}
    }
    // Resume context kalau suspended (browser autoplay policy)
    if (this._ctx && this._ctx.state === 'suspended') this._ctx.resume();
    return this._ctx;
  },

  // Versi aman: kalau AudioContext masih suspended (belum ada interaksi user),
  // tandai _pendingSound supaya suara diputar saat user pertama kali klik popup.
  playNotifSafe() {
    const ctx = this._get();
    if (!ctx || ctx.state === 'suspended') {
      // AudioContext belum bisa dimainkan, tandai pending
      this._pendingSound = true;
      return;
    }
    this._pendingSound = false;
    this.playNotif();
  },

  // Dipanggil saat user berinteraksi dengan popup (klik tombol apapun)
  // Mainkan suara pending jika ada
  flushPendingSound() {
    if (!this._pendingSound) return;
    this._pendingSound = false;
    const ctx = this._get();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().then(() => this.playNotif()).catch(() => {});
    } else {
      this.playNotif();
    }
  },

  // Mainkan satu suara dari library. Volume diatur lewat master gain.
  _play(list, id, volume) {
    const ctx = this._get(); if (!ctx) return;
    const s = NotifSoundLib[list].find(x => x.id === id) || NotifSoundLib[list][0];
    try {
      const master = ctx.createGain();
      master.gain.value = volume;
      master.connect(ctx.destination);
      s.play(ctx, master, ctx.currentTime, NotifSoundLib);
    } catch (e) { console.error('[NotifSound]', e); }
  },

  // Suara notif: sesuai pilihan user (default: marimba hangat)
  playNotif() {
    const p = NotifSoundLib.getPrefs();
    this._play('notif', p.notif, p.volume);
  },

  // Suara checklist: sesuai pilihan user (default: ceria)
  playCheck() {
    const p = NotifSoundLib.getPrefs();
    this._play('check', p.check, p.volume);
  },

  // Dipakai tombol "coba dengar" di panel pengaturan (tidak menyimpan apa pun)
  preview(list, id, volume) { this._play(list, id, volume); }
};

// ── Tampilan popup pengingat: "new" (desain baru) / "classic" (desain sebelumnya) ──
// Murni tampilan: cuma menyetel atribut html[data-notif-design] yang dipakai CSS di index.html.
// Pilihan disimpan lewat WorkspaceStorage (ikut tersinkron antar perangkat).
const NotifDesign = {
  KEY: 'ws_notif_popup_design',
  VALID: ['new', 'classic'],
  get() {
    try {
      const v = WorkspaceStorage.getItem(this.KEY);
      return this.VALID.includes(v) ? v : 'new';
    } catch (e) { return 'new'; }
  },
  set(v) {
    if (!this.VALID.includes(v)) return;
    try { WorkspaceStorage.setItem(this.KEY, v); } catch (e) { console.error('[NotifDesign] gagal simpan pilihan tampilan', e); }
    this.apply(v);
  },
  apply(v) {
    document.documentElement.setAttribute('data-notif-design', this.VALID.includes(v) ? v : this.get());
  }
};
window.NotifDesign = NotifDesign;
NotifDesign.apply('new'); // default dulu, lalu ikuti pilihan tersimpan begitu storage siap
Promise.resolve(globalThis._workspaceStorageReady).then(() => NotifDesign.apply()).catch(() => {});

// ── Panel pengaturan suara — dibuka dari tombol 🔔 di menu ✦ ──
(function injectNotifSoundStyle() {
  const old = document.getElementById('nsp-style'); if (old) old.remove();
  const st = document.createElement('style');
  st.id = 'nsp-style';
  st.textContent = `
  .nsp-backdrop{position:fixed;inset:0;z-index:9000;background:rgba(44,38,33,.25);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;}
  .nsp-card{background:var(--bg-cream,#FDFBF7);border:1.5px solid var(--color-sand);border-radius:var(--border-radius-lg,24px);width:100%;max-width:480px;max-height:88vh;display:flex;flex-direction:column;box-shadow:var(--shadow-lg);overflow:hidden;font-family:'Outfit',sans-serif;color:var(--text-dark);}
  .nsp-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:20px 22px 14px;}
  .nsp-title{font-family:'Playfair Display',serif;font-size:21px;font-weight:700;margin:0;}
  .nsp-sub{font-size:12.5px;color:var(--text-muted);margin-top:3px;}
  .nsp-x{background:none;border:none;font-size:26px;line-height:1;cursor:pointer;color:var(--text-muted);padding:0 4px;}
  .nsp-x:hover{color:var(--color-terracotta);}
  .nsp-tabs{display:flex;gap:6px;padding:0 22px 12px;}
  .nsp-tab{flex:1;border:1.5px solid var(--color-sand);background:#fff;color:var(--text-muted);border-radius:999px;padding:7px 0;font-size:12.5px;font-weight:500;cursor:pointer;font-family:inherit;}
  .nsp-tab.on{background:var(--color-terracotta);border-color:var(--color-terracotta);color:var(--bg-cream,#FDFBF7);}
  .nsp-body{padding:14px 22px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;flex:1;border-top:1.5px solid var(--color-sand);}
  .nsp-item{display:flex;align-items:center;gap:12px;padding:10px 12px;background:var(--bg-card,#fff);border:1.5px solid var(--color-sand);border-radius:var(--border-radius-sm,12px);cursor:pointer;text-align:left;font-family:inherit;color:var(--text-dark);width:100%;transition:border-color .15s;}
  .nsp-item:hover{border-color:var(--color-terracotta);}
  .nsp-item.on{border-color:var(--color-terracotta);background:rgba(var(--color-terracotta-rgb,214,123,82),.08);}
  .nsp-emoji{font-size:22px;width:30px;text-align:center;flex-shrink:0;}
  .nsp-name{font-size:14px;font-weight:600;}
  .nsp-desc{font-size:11.5px;color:var(--text-muted);margin-top:1px;}
  .nsp-info{flex:1;min-width:0;}
  .nsp-play{flex-shrink:0;width:32px;height:32px;border-radius:50%;border:none;background:var(--color-sand);color:var(--color-terracotta);cursor:pointer;font-size:12px;display:flex;align-items:center;justify-content:center;}
  .nsp-play:hover{background:var(--color-terracotta);color:#fff;}
  .nsp-check{flex-shrink:0;color:var(--color-terracotta);font-weight:700;width:16px;}
  .nsp-foot{padding:14px 22px 18px;border-top:1.5px solid var(--color-sand);display:flex;align-items:center;gap:12px;}
  .nsp-foot label{font-family:'Space Mono',monospace;font-size:10.5px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em;}
  .nsp-foot input[type=range]{flex:1;accent-color:var(--color-terracotta);}
  .nsp-vol{font-family:'Space Mono',monospace;font-size:11.5px;width:38px;text-align:right;}
  .nsp-design{display:flex;flex-direction:column;gap:10px;}
  .nsp-dopt{display:flex;align-items:center;gap:14px;padding:12px;background:var(--bg-card,#fff);border:1.5px solid var(--color-sand);border-radius:var(--border-radius-sm,12px);cursor:pointer;text-align:left;font-family:inherit;color:inherit;}
  .nsp-dopt:hover{border-color:var(--color-terracotta);}
  .nsp-dopt.on{border-color:var(--color-terracotta);background:rgba(var(--color-terracotta-rgb,214,123,82),.08);}
  .nsp-dopt-info{flex:1;min-width:0;}
  .nsp-dopt-name{font-size:14px;font-weight:700;}
  .nsp-dopt-desc{font-size:11.5px;color:var(--text-muted);margin-top:2px;line-height:1.45;}
  .nsp-dnote{font-size:11.5px;color:var(--text-muted);line-height:1.5;padding:2px 2px 0;}
  .nsp-pv{width:92px;flex-shrink:0;border-radius:10px;overflow:hidden;border:1.5px solid rgba(0,0,0,.1);height:70px;background:#fff;position:relative;}
  .nsp-pv i,.nsp-pv b,.nsp-pv u{display:block;border-radius:4px;}
  .nsp-pv-new{background-color:#fff;background-image:linear-gradient(rgba(var(--color-terracotta-rgb,214,123,82),.1),rgba(var(--color-terracotta-rgb,214,123,82),.1));border-color:rgba(var(--color-terracotta-rgb,214,123,82),.35);padding:7px;}
  .nsp-pv-new .h{display:flex;align-items:center;gap:5px;margin-bottom:6px;}
  .nsp-pv-new .h i{width:14px;height:14px;border-radius:5px;background:var(--color-terracotta);}
  .nsp-pv-new .h b{width:34px;height:5px;background:rgba(0,0,0,.45);}
  .nsp-pv-new u{background:#fff;border:1px solid rgba(0,0,0,.08);height:14px;margin-bottom:4px;border-radius:6px;text-decoration:none;}
  .nsp-pv-classic{background:var(--color-paper,#FAF7F2);}
  .nsp-pv-classic .h{background:var(--color-terracotta);height:20px;}
  .nsp-pv-classic .r{margin:6px 6px 0;height:13px;border-radius:4px;background:#F3E2D0;border-left:3px solid var(--color-terracotta);}
  @media (max-width:480px){.nsp-backdrop{align-items:flex-end;padding:0;}.nsp-card{border-radius:var(--border-radius-lg,24px) var(--border-radius-lg,24px) 0 0;max-height:92vh;}}
  `;
  document.head.appendChild(st);
})();

const NotifSoundSettings = {
  props: { show: { type: Boolean, default: false } },
  emits: ['close'],
  data() { return { tab: 'notif', prefs: NotifSoundLib.getPrefs(), design: NotifDesign.get() }; },
  computed: {
    list() { return NotifSoundLib[this.tab]; },
    volPct() { return Math.round(this.prefs.volume * 100); }
  },
  watch: { show(v) { if (v) { this.prefs = NotifSoundLib.getPrefs(); this.design = NotifDesign.get(); } } },
  template: `
    <div v-if="show" class="nsp-backdrop" @click.self="$emit('close')">
      <div class="nsp-card" role="dialog" aria-label="Pengaturan Notifikasi">
        <div class="nsp-head">
          <div>
            <h3 class="nsp-title">🔔 Pengaturan Notifikasi</h3>
            <div class="nsp-sub">{{ tab === 'design' ? 'Pilih tampilan popup pengingat' : 'Pilih suara favoritmu · ketuk ▶ untuk mencoba' }}</div>
          </div>
          <button class="nsp-x" @click="$emit('close')" title="Tutup">&times;</button>
        </div>
        <div class="nsp-tabs">
          <button class="nsp-tab" :class="{on: tab==='notif'}" @click="tab='notif'">Pengingat</button>
          <button class="nsp-tab" :class="{on: tab==='check'}" @click="tab='check'">Centang Tugas</button>
          <button class="nsp-tab" :class="{on: tab==='design'}" @click="tab='design'">Tampilan</button>
        </div>
        <div v-if="tab === 'design'" class="nsp-body nsp-design">
          <button class="nsp-dopt" :class="{on: design==='new'}" @click="chooseDesign('new')">
            <div class="nsp-pv nsp-pv-new"><div class="h"><i></i><b></b></div><u></u><u></u></div>
            <div class="nsp-dopt-info"><div class="nsp-dopt-name">Desain Baru</div><div class="nsp-dopt-desc">Kartu putih bersih dengan warna tema, judul di atas deskripsi, header &amp; tombol tetap terlihat.</div></div>
            <span class="nsp-check">{{ design==='new' ? '✓' : '' }}</span>
          </button>
          <button class="nsp-dopt" :class="{on: design==='classic'}" @click="chooseDesign('classic')">
            <div class="nsp-pv nsp-pv-classic"><div class="h"></div><div class="r"></div><div class="r"></div></div>
            <div class="nsp-dopt-info"><div class="nsp-dopt-name">Klasik (sebelumnya)</div><div class="nsp-dopt-desc">Tampilan lama dengan pita warna di bagian atas dan item berwarna krem.</div></div>
            <span class="nsp-check">{{ design==='classic' ? '✓' : '' }}</span>
          </button>
          <div class="nsp-dnote">Berlaku untuk popup Pengingat Hari Ini, Waktunya Sekarang, dan Notifikasi Kelewat. Warna mengikuti warna tema di beranda.</div>
        </div>
        <div v-else class="nsp-body">
          <button v-for="s in list" :key="s.id" class="nsp-item" :class="{on: prefs[tab]===s.id}" @click="choose(s)">
            <span class="nsp-emoji">{{ s.emoji }}</span>
            <span class="nsp-info"><div class="nsp-name">{{ s.name }}</div><div class="nsp-desc">{{ s.desc }}</div></span>
            <span class="nsp-play" role="button" title="Coba dengar" @click.stop="preview(s)">▶</span>
            <span class="nsp-check">{{ prefs[tab]===s.id ? '✓' : '' }}</span>
          </button>
        </div>
        <div v-if="tab !== 'design'" class="nsp-foot">
          <label>Volume</label>
          <input type="range" min="0" max="100" step="5" :value="volPct" @input="onVol($event.target.value)" @change="onVolDone" />
          <span class="nsp-vol">{{ volPct }}%</span>
        </div>
      </div>
    </div>
  `,
  methods: {
    chooseDesign(v) { this.design = v; NotifDesign.set(v); },
    save() { NotifSoundLib.setPrefs({ notif: this.prefs.notif, check: this.prefs.check, volume: this.prefs.volume }); },
    choose(s) { this.prefs[this.tab] = s.id; this.save(); this.preview(s); },
    preview(s) { NotifSound.preview(this.tab, s.id, this.prefs.volume); },
    onVol(v) { this.prefs.volume = Number(v) / 100; },
    onVolDone() { this.save(); NotifSound.preview(this.tab, this.prefs[this.tab], this.prefs.volume); }
  }
};
window.NotifSoundSettings = NotifSoundSettings;

// ── ExpandableText: teks panjang dipotong "..." (3 baris), klik untuk buka/tutup ──
// Murni tampilan. Tidak menyentuh data / storage sama sekali.
const ExpandableText = {
  props: {
    text: { type: String, default: '' },
    pre: { type: Boolean, default: true },
    // lines  : jumlah baris saat tertutup (default 3, dari CSS .rp-sub-clamped)
    // toggle : kalau true → tampil tombol panah buka/tutup di kanan teks (hanya muncul kalau teksnya terpotong)
    lines: { type: Number, default: 0 },
    toggle: { type: Boolean, default: false }
  },
  data() { return { expanded: false, overflowing: false }; },
  template: `<div v-if="toggle" style="display:flex; align-items:flex-start; gap:6px;">
                <div ref="el" class="reminder-popup-item-sub rp-sub-expandable"
                     :class="{ 'rp-sub-pre': pre }"
                     :style="expanded ? { flex: '1 1 auto', minWidth: 0 } : clampStyle"
                     @click="onClick">{{ text }}</div>
                <button v-if="overflowing || expanded" type="button"
                        :title="expanded ? 'Tutup keterangan' : 'Buka keterangan'"
                        :aria-expanded="expanded"
                        @click.stop="expanded = !expanded"
                        style="flex-shrink:0; width:20px; height:20px; padding:0; border:none; border-radius:50%; background:rgba(0,0,0,0.06); color:var(--text-muted); cursor:pointer; display:inline-flex; align-items:center; justify-content:center; transition:transform 0.2s;"
                        :style="{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)' }">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                </button>
              </div>
              <div v-else ref="el" class="reminder-popup-item-sub rp-sub-expandable"
                  :class="{ 'rp-sub-clamped': !expanded, 'rp-sub-clickable': overflowing, 'rp-sub-pre': pre }"
                  :style="(!expanded && lines) ? { WebkitLineClamp: lines } : null"
                  :title="overflowing ? (expanded ? 'Klik untuk ringkas' : 'Klik untuk lihat selengkapnya') : ''"
                  @click="onClick">{{ text }}</div>`,
  computed: {
    clampStyle() {
      return {
        flex: '1 1 auto', minWidth: 0,
        display: '-webkit-box', WebkitBoxOrient: 'vertical',
        WebkitLineClamp: this.lines || 1, overflow: 'hidden'
      };
    }
  },
  watch: { text() { this.expanded = false; this.$nextTick(this.measure); } },
  mounted() {
    this.$nextTick(this.measure);
    requestAnimationFrame(this.measure);
    setTimeout(this.measure, 400); // jaga-jaga kalau popup masih animasi / font belum siap
  },
  methods: {
    measure() {
      const el = this.$refs.el;
      if (!el || this.expanded) return;
      this.overflowing = el.scrollHeight > el.clientHeight + 1;
    },
    onClick(e) {
      if (this.toggle) return;            // mode tombol: teks tidak ikut toggle, klik tetap lewat ke kartu
      if (!this.overflowing) return;      // teks pendek: biarkan klik lewat seperti biasa
      e.stopPropagation();                // supaya tidak ikut memicu klik kartu (buka halaman, dll)
      this.expanded = !this.expanded;
    }
  }
};

// ============================================================================
// REMINDER CHECKLIST — task kecil di dalam setiap popup pengingat
// ============================================================================
// Disimpan di key TERPISAH 'ws_reminder_checklists' (bukan di dalam objek
// pengingat), jadi data pengingat lama (ws_manual_notifs dll) TIDAK disentuh
// sama sekali dan tidak bisa ikut ketimpa saat pengingat diedit/digeser.
//
// Bentuk data:
//   { "<idPengingat>": [ { id, text, doneOn: { "YYYY-MM-DD": true }, createdAt } ] }
//
// "doneOn" per tanggal → untuk pengingat berulang, centang hari ini tidak
// otomatis mencentang hari besok.
//
// Pengaman: kalau data lama gagal dibaca, operasi tulis DIBATALKAN (tidak
// menimpa dengan data kosong).
// ============================================================================
const ReminderChecklistStore = {
  KEY: 'ws_reminder_checklists',

  _norm(id) {
    // habit_xxx (panel notif) dan habit-xxx (agenda) dianggap id yang sama
    return String(id == null ? '' : id).replace(/^habit[-_]/, 'habit_');
  },

  _today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  },

  _read() {
    try {
      const raw = WorkspaceStorage.getItem(this.KEY);
      if (!raw) return { ok: true, data: {} };
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return { ok: true, data: parsed };
      return { ok: false, data: {} };
    } catch (e) {
      console.error('[ReminderChecklist] Gagal baca data checklist:', e);
      return { ok: false, data: {} };
    }
  },

  _write(data) {
    try {
      WorkspaceStorage.setItem(this.KEY, JSON.stringify(data));
      window.dispatchEvent(new CustomEvent('ws-checklist-changed'));
      return true;
    } catch (e) {
      console.error('[ReminderChecklist] Gagal simpan checklist:', e);
      return false;
    }
  },

  list(itemId, date) {
    const r = this._read();
    const arr = Array.isArray(r.data[this._norm(itemId)]) ? r.data[this._norm(itemId)] : [];
    const ds = date || this._today();
    return arr.map(it => ({ id: it.id, text: it.text, done: !!(it.doneOn && it.doneOn[ds]) }));
  },

  add(itemId, text) {
    text = String(text || '').trim();
    if (!text) return false;
    const r = this._read();
    if (!r.ok) return false;
    const k = this._norm(itemId);
    const arr = Array.isArray(r.data[k]) ? r.data[k].slice() : [];
    arr.push({ id: 'cl_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text, doneOn: {}, createdAt: new Date().toISOString() });
    r.data[k] = arr;
    return this._write(r.data);
  },

  toggle(itemId, checkId, date) {
    const r = this._read();
    if (!r.ok) return false;
    const k = this._norm(itemId);
    const ds = date || this._today();
    const arr = Array.isArray(r.data[k]) ? r.data[k] : [];
    r.data[k] = arr.map(it => {
      if (it.id !== checkId) return it;
      const doneOn = { ...(it.doneOn || {}) };
      if (doneOn[ds]) delete doneOn[ds]; else doneOn[ds] = true;
      return { ...it, doneOn };
    });
    return this._write(r.data);
  },

  remove(itemId, checkId) {
    const r = this._read();
    if (!r.ok) return false;
    const k = this._norm(itemId);
    const arr = Array.isArray(r.data[k]) ? r.data[k] : [];
    r.data[k] = arr.filter(it => it.id !== checkId);
    return this._write(r.data);
  },

  // Dipakai saat edit pengingat berulang ("acara ini saja" / "dan seterusnya")
  // yang membuat id baru — checklist lama ikut disalin, tidak hilang.
  copy(fromId, toId) {
    const r = this._read();
    if (!r.ok) return false;
    const from = this._norm(fromId), to = this._norm(toId);
    if (from === to || !Array.isArray(r.data[from]) || r.data[from].length === 0) return true;
    if (Array.isArray(r.data[to]) && r.data[to].length > 0) return true; // jangan timpa
    r.data[to] = JSON.parse(JSON.stringify(r.data[from]));
    return this._write(r.data);
  }
};
window.ReminderChecklistStore = ReminderChecklistStore;

const ReminderChecklist = {
  props: {
    itemId: { type: [String, Number], required: true },
    date:   { type: String, default: '' }
  },
  template: `
    <div @click.stop @mousedown.stop @touchstart.stop style="margin-top:8px; text-align:left; cursor:default;">
      <div v-if="items.length" style="display:flex; align-items:center; justify-content:space-between; font-size:10.5px; font-weight:700; color:var(--text-muted); margin-bottom:3px; letter-spacing:0.04em; text-transform:uppercase;">
        <span>Checklist</span>
        <span>{{ doneCount }}/{{ items.length }}</span>
      </div>

      <div v-for="it in items" :key="it.id" style="display:flex; align-items:flex-start; gap:8px; padding:3px 0;">
        <button type="button" @click.stop="toggle(it)" :aria-pressed="it.done" :title="it.done ? 'Batalkan centang' : 'Tandai selesai'"
                :style="{ flex:'0 0 auto', width:'18px', height:'18px', marginTop:'1px', padding:'0', borderRadius:'5px', cursor:'pointer', display:'flex', alignItems:'center', justifyContent:'center',
                          border: it.done ? '1.5px solid var(--color-terracotta,#D67B52)' : '1.5px solid var(--color-sand,#D9D0C3)',
                          background: it.done ? 'var(--color-terracotta,#D67B52)' : '#fff' }">
          <svg v-if="it.done" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        </button>
        <span @click.stop="toggle(it)"
              :style="{ flex:'1', minWidth:'0', fontSize:'12.5px', lineHeight:'1.45', wordBreak:'break-word', cursor:'pointer',
                        color: it.done ? 'var(--text-muted)' : 'var(--text-dark)',
                        textDecoration: it.done ? 'line-through' : 'none',
                        opacity: it.done ? 0.6 : 1 }">{{ it.text }}</span>
        <button type="button" @click.stop="remove(it)" title="Hapus task ini"
                style="flex:0 0 auto; background:none; border:none; padding:0 2px; font-size:15px; line-height:1; color:var(--text-muted); opacity:0.5; cursor:pointer;">×</button>
      </div>

      <div style="display:flex; gap:6px; margin-top:4px;">
        <input v-model="newText" @keydown="onKey" type="text" maxlength="120" placeholder="+ Tambah task kecil..."
               style="flex:1; min-width:0; padding:6px 10px; border:1.5px solid var(--color-sand,#D9D0C3); border-radius:8px; font-size:12px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box;" />
        <button type="button" @click.stop="add" :disabled="!newText.trim()"
                :style="{ flex:'0 0 auto', padding:'6px 12px', border:'none', borderRadius:'8px', fontSize:'12px', fontWeight:'700', color:'#fff', background:'var(--color-terracotta,#D67B52)', cursor: newText.trim() ? 'pointer' : 'default', opacity: newText.trim() ? 1 : 0.45 }">Tambah</button>
      </div>
      <div v-if="error" style="font-size:11px; color:#C23939; margin-top:4px;">{{ error }}</div>
    </div>
  `,
  data() {
    return { items: [], newText: '', error: '' };
  },
  computed: {
    doneCount() { return this.items.filter(i => i.done).length; }
  },
  watch: {
    itemId() { this.load(); },
    date()   { this.load(); }
  },
  mounted() {
    this.load();
    this._onChange = () => this.load();
    window.addEventListener('ws-checklist-changed', this._onChange);
  },
  beforeUnmount() {
    window.removeEventListener('ws-checklist-changed', this._onChange);
  },
  methods: {
    load() {
      this.items = ReminderChecklistStore.list(this.itemId, this.date);
    },
    _fail() {
      this.error = 'Checklist gagal disimpan. Data lama tidak diubah, coba lagi.';
      setTimeout(() => { this.error = ''; }, 4000);
    },
    onKey(e) {
      e.stopPropagation(); // supaya shortcut keyboard global tidak ikut jalan saat mengetik
      if (e.key === 'Enter') { e.preventDefault(); this.add(); }
    },
    add() {
      const t = this.newText.trim();
      if (!t) return;
      if (ReminderChecklistStore.add(this.itemId, t)) { this.newText = ''; this.error = ''; this.load(); }
      else this._fail();
    },
    toggle(it) {
      if (!ReminderChecklistStore.toggle(this.itemId, it.id, this.date)) { this._fail(); return; }
      this.load();
      // Semua task kecil sudah tercentang (dan baru saja dicentang, bukan di-uncheck)
      // → kabari komponen induk supaya pengingatnya ikut ditandai selesai.
      const nowItem = this.items.find(x => x.id === it.id);
      if (nowItem && nowItem.done && this.items.length > 0 && this.items.every(x => x.done)) {
        this.$emit('all-done');
      }
    },
    remove(it) {
      if (!confirm('Hapus task "' + it.text + '" dari checklist?')) return;
      if (ReminderChecklistStore.remove(this.itemId, it.id)) this.load();
      else this._fail();
    }
  }
};
ReminderChecklist.emits = ['all-done'];
window.ReminderChecklist = ReminderChecklist;

// ── ReminderChecklistView: daftar checklist HANYA-LIHAT untuk panel notif ──
// Membaca dari ReminderChecklistStore yang sama dengan popup pengingat di page Daily,
// tapi tidak punya tombol tambah / centang / hapus. Aksi tetap dilakukan dari page Daily.
// Murni tampilan: tidak menulis ke storage sama sekali.
const ReminderChecklistView = {
  props: {
    itemId: { type: [String, Number], required: true },
    date:   { type: String, default: '' }
  },
  template: `
    <div v-if="items.length" class="rcv-wrap" @click.stop @mousedown.stop @touchstart.stop
         title="Hanya tampilan — centang / ubah checklist dari halaman Daily"
         style="margin-top:6px; text-align:left; cursor:default;">
      <div style="display:flex; align-items:center; justify-content:space-between; font-size:9.5px; font-weight:700; color:var(--text-muted); margin-bottom:2px; letter-spacing:0.05em; text-transform:uppercase;">
        <span>Checklist</span>
        <span>{{ doneCount }}/{{ items.length }}</span>
      </div>
      <div v-for="it in items" :key="it.id" style="display:flex; align-items:flex-start; gap:6px; padding:1.5px 0;">
        <span :style="{ flex:'0 0 auto', width:'13px', height:'13px', marginTop:'2px', borderRadius:'4px', display:'inline-flex', alignItems:'center', justifyContent:'center', boxSizing:'border-box',
                        border: it.done ? '1.5px solid var(--color-terracotta,#D67B52)' : '1.5px solid var(--color-sand,#D9D0C3)',
                        background: it.done ? 'var(--color-terracotta,#D67B52)' : '#fff' }">
          <svg v-if="it.done" viewBox="0 0 24 24" width="8" height="8" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        </span>
        <span :style="{ flex:'1', minWidth:'0', fontSize:'11.5px', lineHeight:'1.4', wordBreak:'break-word',
                        color: it.done ? 'var(--text-muted)' : 'var(--text-dark)',
                        textDecoration: it.done ? 'line-through' : 'none',
                        opacity: it.done ? 0.6 : 1 }">{{ it.text }}</span>
      </div>
    </div>
  `,
  data() { return { items: [] }; },
  computed: {
    doneCount() { return this.items.filter(i => i.done).length; }
  },
  watch: {
    itemId() { this.load(); },
    date()   { this.load(); }
  },
  mounted() {
    this.load();
    this._onChange = () => this.load();
    window.addEventListener('ws-checklist-changed', this._onChange);
  },
  beforeUnmount() {
    window.removeEventListener('ws-checklist-changed', this._onChange);
  },
  methods: {
    load() {
      this.items = ReminderChecklistStore.list(this.itemId, this.date);
    }
  }
};
window.ReminderChecklistView = ReminderChecklistView;

const ReminderPopup = {
  components: { 'reminder-checklist-view': ReminderChecklistView },
  template: `
    <transition name="reminder-popup-fade">
      <div v-if="visible" class="reminder-popup-overlay" @click.self="dismiss">
        <div class="reminder-popup-card">

          <!-- ── Header ── -->
          <div class="reminder-popup-header" :class="headerClass">
            <div class="reminder-popup-icon-wrap">
              <!-- mode missed: icon warning -->
              <svg v-if="mode === 'missed'" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              <!-- mode streak-alert: icon jadwal ulang -->
              <svg v-else-if="mode === 'streak-alert'" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/>
              </svg>
              <!-- mode live / open: icon bell -->
              <svg v-else viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
              </svg>
            </div>
            <div style="flex:1; min-width:0;">
              <div class="reminder-popup-title">{{ headerTitle }}</div>
              <div class="reminder-popup-date">{{ todayLabel }}</div>
            </div>
            <!-- Counter slide (mode missed / streak-alert, >1 item) -->
            <div v-if="mode === 'missed' && queue.length > 1" class="reminder-popup-counter">
              {{ currentIdx + 1 }} / {{ queue.length }}
            </div>
            <div v-if="mode === 'streak-alert' && streakQueue.length > 1" class="reminder-popup-counter">
              {{ streakIdx + 1 }} / {{ streakQueue.length }}
            </div>
          </div>

          <!-- ══════════════════════════════════════════════════
               MODE: open  —  review harian: Hari Ini + Pengingat
          ══════════════════════════════════════════════════ -->
          <template v-if="mode === 'open'">
            <div class="reminder-popup-body reminder-popup-body-scroll">

              <!-- Section terpisah: Daily Block hari ini (penanda jam saja, tidak bisa dicentang) -->
              <template v-if="dailyBlockItems.length > 0">
                <div class="reminder-popup-section-label">
                  <span class="reminder-popup-dot reminder-popup-dot-sage"></span> Daily Block
                </div>
                <div v-for="blk in dailyBlockItems" :key="'dblock-' + blk.id" class="reminder-popup-item reminder-popup-item-info">
                  <div class="reminder-popup-item-time"><span v-for="(ln, li) in timeLines(blk.time)" :key="li" class="ws-time-line">{{ ln }}</span></div>
                  <div class="reminder-popup-item-info" style="flex:1; min-width:0;">
                    <div class="reminder-popup-item-title">{{ blk.title }}</div>
                    <expandable-text v-if="blk.subtitle" :text="blk.subtitle" :lines="1" :toggle="true"></expandable-text>
                  </div>
                </div>
              </template>

              <!-- Section gabungan: Hari Ini (info items + pengingat), diurutkan berdasarkan waktu -->
              <div class="reminder-popup-section-label" :style="dailyBlockItems.length > 0 ? 'margin-top:14px;' : ''">
                <span class="reminder-popup-dot reminder-popup-dot-terra"></span> Hari Ini
              </div>
              <template v-for="entry in mergedTodayItems" :key="entry.key">
                <!-- Info item (task plan / content) -->
                <div v-if="entry.kind === 'info'"
                     class="reminder-popup-item reminder-popup-item-info"
                     :class="{ 'reminder-popup-item-clickable': !!entry.item.page }"
                     :title="entry.item.page ? 'Klik untuk buka halaman terkait' : ''"
                     @click="handleMergedItemClick(entry)">
                  <div v-if="entry.item.time" class="reminder-popup-item-time"><span v-for="(ln, li) in timeLines(entry.item.time)" :key="li" class="ws-time-line">{{ ln }}</span></div>
                  <div class="reminder-popup-item-icon">{{ entry.item.icon }}</div>
                  <div class="reminder-popup-item-info-text" style="flex:1; min-width:0;">
                    <div class="reminder-popup-item-title">{{ entry.item.title }}</div>
                    <expandable-text v-if="noteText(entry.item)" :text="noteText(entry.item)" :pre="false" :lines="1" :toggle="true"></expandable-text>
                    <div v-if="linkText(entry.item)" title="Buka halaman ini" @click.stop="handleMergedItemClick(entry)" style="font-size:11px; font-weight:600; color:var(--color-terracotta, #D67B52); margin-top:3px; line-height:1.5; cursor:pointer; text-decoration:underline; text-decoration-style:dotted; text-underline-offset:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">{{ linkText(entry.item) }}</div>
                  </div>
                  <svg v-if="entry.item.page" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color:var(--text-muted); opacity:0.55; flex-shrink:0; align-self:center;"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                </div>

                <!-- Pengingat item -->
                <div v-else
                     class="reminder-popup-item"
                     :class="{ 'reminder-popup-item-clickable': !!entry.item.page }"
                     :title="entry.item.page ? 'Klik untuk buka halaman terkait' : ''"
                     @click="handleMergedItemClick(entry)">
                  <div class="reminder-popup-item-time"><span v-for="(ln, li) in timeLines(entry.item.time)" :key="li" class="ws-time-line">{{ ln }}</span></div>
                  <div class="reminder-popup-item-info" style="flex:1; min-width:0;">
                    <div class="reminder-popup-item-title">{{ entry.item.title }}</div>
                    <expandable-text v-if="noteText(entry.item)" :text="noteText(entry.item)" :lines="1" :toggle="true"></expandable-text>
                    <div v-if="linkText(entry.item)" title="Buka halaman ini" @click.stop="handleMergedItemClick(entry)" style="font-size:11px; font-weight:600; color:var(--color-terracotta, #D67B52); margin-top:3px; line-height:1.5; cursor:pointer; text-decoration:underline; text-decoration-style:dotted; text-underline-offset:2px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">{{ linkText(entry.item) }}</div>
                    <reminder-checklist-view :item-id="entry.item.id" :date="todayStr"></reminder-checklist-view>
                  </div>
                  <svg v-if="entry.item.page" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color:var(--text-muted); opacity:0.55; flex-shrink:0; align-self:center;"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                </div>
              </template>

              <!-- Kalau tidak ada apa-apa -->
              <p v-if="mergedTodayItems.length === 0 && dailyBlockItems.length === 0"
                 style="font-size:12px; color:var(--text-muted); text-align:center; padding:8px 0;">
                Tidak ada agenda hari ini 🎉
              </p>
            </div>
            <div class="reminder-popup-footer">
              <button class="reminder-popup-btn-open" @click="flushSoundThenOpenNotif">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                Lihat Notifikasi
              </button>
              <button class="reminder-popup-btn-dismiss" @click="flushSoundThenDismiss">Nanti saja</button>
            </div>
          </template>

          <!-- ══════════════════════════════════════════════════
               MODE: live  —  1 notif, jam tepat waktu
          ══════════════════════════════════════════════════ -->
          <template v-else-if="mode === 'live'">
            <div class="reminder-popup-body">
              <div class="reminder-popup-item" style="border-left-color: var(--color-terracotta, #D67B52);">
                <!-- Icon: task plan vs pengingat biasa -->
                <div v-if="currentItem.isTaskPlan" class="reminder-popup-item-time" style="display:flex; flex-direction:column; align-items:center; gap:3px; min-width:38px;">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="var(--color-terracotta,#D67B52)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                  <span style="font-size:10px; font-weight:700; color:var(--color-terracotta,#D67B52); white-space:nowrap; text-align:center; line-height:1.25;"><span v-for="(ln, li) in timeLines(currentItem.time)" :key="li" class="ws-time-line">{{ ln }}</span></span>
                </div>
                <div v-else class="reminder-popup-item-time"><span v-for="(ln, li) in timeLines(currentItem.time)" :key="li" class="ws-time-line">{{ ln }}</span></div>
                <div class="reminder-popup-item-info">
                  <div class="reminder-popup-item-title">{{ currentItem.title }}</div>
                  <expandable-text v-if="noteText(currentItem)" :text="noteText(currentItem)"></expandable-text>
                </div>
              </div>
            </div>
            <div class="reminder-popup-footer">
              <button class="reminder-popup-btn-open" @click="openNotifPanel">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                Lihat Notifikasi
              </button>
              <button class="reminder-popup-btn-dismiss" @click="dismiss">Oke, Siap!</button>
            </div>
          </template>

          <!-- ══════════════════════════════════════════════════
               MODE: missed  —  mirip mode open, slide nav kalau > 1 item
          ══════════════════════════════════════════════════ -->
          <template v-else-if="mode === 'missed'">

            <!-- 1 item: langsung tampil, footer mirip mode open -->
            <template v-if="queue.length === 1">
              <div class="reminder-popup-body">
                <p class="reminder-popup-intro">
                  Kamu punya <strong>1 pengingat</strong> yang kelewat hari ini:
                </p>
                <div class="reminder-popup-item reminder-popup-item-missed">
                  <div class="reminder-popup-item-time reminder-popup-item-time-missed"><span v-for="(ln, li) in timeLines(queue[0].time)" :key="li" class="ws-time-line">{{ ln }}</span></div>
                  <div class="reminder-popup-item-info">
                    <div class="reminder-popup-item-title">{{ queue[0].title }}</div>
                    <expandable-text v-if="noteText(queue[0])" :text="noteText(queue[0])"></expandable-text>
                    <reminder-checklist-view :item-id="queue[0].id" :date="todayStr"></reminder-checklist-view>
                  </div>
                </div>

                <!-- Per-item actions: Selesai + Jadwal Ulang + Libur (habit saja) + Missed (icon-only, ada tooltip) -->
                <div class="notif-missed-task-actions" style="padding:6px 2px 0; justify-content:flex-end;">
                  <button class="notif-missed-action-btn notif-missed-action-done notif-missed-action-btn-icon" title="Selesai" @click="markPopupItemDone(queue[0])">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                  </button>
                  <button class="notif-missed-action-btn notif-missed-action-reschedule notif-missed-action-btn-icon" title="Jadwal Ulang" @click="openPopupReschedule(queue[0])">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
                  </button>
                  <button v-if="queue[0].isHabit" class="notif-missed-action-btn notif-missed-action-libur notif-missed-action-btn-icon" title="Libur" @click="markPopupItemLibur(queue[0])">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m14.5 14-5 4"/><path d="m9.5 14 5 4"/></svg>
                  </button>
                  <button class="notif-missed-action-btn notif-missed-action-missed notif-missed-action-btn-icon" title="Missed" @click="markPopupItemMissed(queue[0])">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                  </button>
                </div>
              </div>
              <div class="reminder-popup-footer">
                <button class="reminder-popup-btn-open reminder-popup-btn-amber" @click="openNotifPanel">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                  Lihat Notifikasi
                </button>
                <button class="reminder-popup-btn-dismiss" @click="dismiss">Oke</button>
              </div>
            </template>

            <!-- > 1 item: carousel dengan slide nav, footer ada Sebelumnya/Berikutnya/Oke -->
            <template v-else>
              <transition :name="slideDir === 'next' ? 'rp-slide-left' : 'rp-slide-right'" mode="out-in">
                <div :key="currentItem.id" class="reminder-popup-body">
                  <p class="reminder-popup-intro">
                    Kamu punya <strong>{{ queue.length }} pengingat</strong> yang kelewat hari ini:
                  </p>
                  <div class="reminder-popup-item reminder-popup-item-missed">
                    <div class="reminder-popup-item-time reminder-popup-item-time-missed"><span v-for="(ln, li) in timeLines(currentItem.time)" :key="li" class="ws-time-line">{{ ln }}</span></div>
                    <div class="reminder-popup-item-info">
                      <div class="reminder-popup-item-title">{{ currentItem.title }}</div>
                      <expandable-text v-if="noteText(currentItem)" :text="noteText(currentItem)"></expandable-text>
                      <reminder-checklist-view :item-id="currentItem.id" :date="todayStr"></reminder-checklist-view>
                    </div>
                  </div>
                </div>
              </transition>

              <!-- Progress dots -->
              <div class="reminder-popup-dots">
                <span
                  v-for="(_, i) in queue"
                  :key="i"
                  class="reminder-popup-dot"
                  :class="{ 'reminder-popup-dot-active': i === currentIdx }"
                  @click="jumpTo(i)">
                </span>
              </div>

              <!-- Per-item actions: Selesai + Jadwal Ulang + Libur (habit saja) + Missed (icon-only, ada tooltip) -->
              <div class="notif-missed-task-actions" style="padding:2px 0 10px; justify-content:center;">
                <button class="notif-missed-action-btn notif-missed-action-done notif-missed-action-btn-icon" title="Selesai" @click="markPopupItemDone(currentItem)">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                </button>
                <button class="notif-missed-action-btn notif-missed-action-reschedule notif-missed-action-btn-icon" title="Jadwal Ulang" @click="openPopupReschedule(currentItem)">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
                </button>
                <button v-if="currentItem.isHabit" class="notif-missed-action-btn notif-missed-action-libur notif-missed-action-btn-icon" title="Libur" @click="markPopupItemLibur(currentItem)">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m14.5 14-5 4"/><path d="m9.5 14 5 4"/></svg>
                </button>
                <button class="notif-missed-action-btn notif-missed-action-missed notif-missed-action-btn-icon" title="Missed" @click="markPopupItemMissed(currentItem)">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                </button>
              </div>

              <!-- Footer: slide nav, Oke di slide terakhir -->
              <div class="reminder-popup-footer">
                <button v-if="currentIdx > 0" class="reminder-popup-btn-nav" @click="prev">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
                  Sebelumnya
                </button>
                <div style="flex:1"></div>
                <button v-if="currentIdx < queue.length - 1" class="reminder-popup-btn-open reminder-popup-btn-amber" @click="next">
                  Berikutnya
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
                <button v-else class="reminder-popup-btn-dismiss" @click="dismiss">Oke</button>
              </div>
            </template>

          </template>

          <!-- ══════════════════════════════════════════════════
               MODE: streak-alert  —  pengingat kelewat 3 (kelipatan) hari
               berturut-turut, mengajak user mikir ulang jadwalnya
          ══════════════════════════════════════════════════ -->
          <template v-else-if="mode === 'streak-alert'">
            <transition :name="slideDir === 'next' ? 'rp-slide-left' : 'rp-slide-right'" mode="out-in">
              <div :key="currentStreakItem.id" class="reminder-popup-body">
                <p class="reminder-popup-intro">
                  <strong>"{{ currentStreakItem.title }}"</strong> udah kelewat
                  <strong>{{ currentStreakItem.streakCount }} hari berturut-turut</strong> —
                  kayaknya jadwalnya perlu dipikirin ulang nih:
                </p>
                <div class="reminder-popup-item reminder-popup-item-missed">
                  <div class="reminder-popup-item-info">
                    <div class="reminder-popup-item-title">{{ currentStreakItem.title }}</div>
                    <expandable-text v-if="currentStreakItem.subtitle" :text="currentStreakItem.subtitle"></expandable-text>
                  </div>
                </div>

                <!-- Per-item actions: Jadwal Ulang + Oke, Nanti -->
                <div class="notif-missed-task-actions" style="padding:6px 2px 0;">
                  <button class="notif-missed-action-btn notif-missed-action-reschedule" @click="openPopupReschedule(currentStreakItem)">
                    <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
                    Jadwal Ulang
                  </button>
                  <button class="notif-missed-action-btn notif-missed-action-missed" @click="dismissStreakAlertItem(currentStreakItem)">
                    <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                    Oke, Nanti
                  </button>
                </div>
              </div>
            </transition>

            <!-- Progress dots (kalau > 1 reminder yang butuh direview) -->
            <div v-if="streakQueue.length > 1" class="reminder-popup-dots">
              <span
                v-for="(_, i) in streakQueue"
                :key="i"
                class="reminder-popup-dot"
                :class="{ 'reminder-popup-dot-active': i === streakIdx }"
                @click="jumpToStreak(i)">
              </span>
            </div>

            <div class="reminder-popup-footer">
              <button v-if="streakIdx > 0" class="reminder-popup-btn-nav" @click="prevStreak">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
                Sebelumnya
              </button>
              <div style="flex:1"></div>
              <button v-if="streakIdx < streakQueue.length - 1" class="reminder-popup-btn-open reminder-popup-btn-amber" @click="nextStreak">
                Berikutnya
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
              </button>
              <button v-else class="reminder-popup-btn-dismiss" @click="dismiss">Tutup</button>
            </div>
          </template>

        </div>
      </div>
    </transition>

    <!-- RESCHEDULE MODAL (popup missed item) -->
    <transition name="insight-modal-fade">
      <div v-if="showPopupReschedule"
           style="position:fixed; inset:0; z-index:100001; display:flex; align-items:center; justify-content:center; background:rgba(30,22,16,0.45); backdrop-filter:blur(4px); padding:16px;"
           @click.self="closePopupReschedule">
        <div style="background:var(--color-paper,#FAF7F2); width:min(380px,95vw); border-radius:16px; box-shadow:0 24px 64px rgba(0,0,0,0.28); overflow:hidden;">
          <div style="display:flex; align-items:center; gap:10px; padding:14px 18px 12px; background:var(--color-terracotta,#D67B52); color:#fff;">
            <div style="width:32px; height:32px; background:rgba(255,255,255,0.2); border-radius:9px; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            </div>
            <div style="flex:1; min-width:0;">
              <div style="font-size:13px; font-weight:800;">Jadwal Ulang Pengingat</div>
              <div style="font-size:10.5px; opacity:0.82; margin-top:1px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">{{ popupRescheduleItem ? popupRescheduleItem.title : '' }}</div>
            </div>
            <button @click="closePopupReschedule"
              style="background:rgba(255,255,255,0.18); border:none; border-radius:7px; width:28px; height:28px; display:flex; align-items:center; justify-content:center; cursor:pointer; color:#fff; font-size:14px; flex-shrink:0;">✕</button>
          </div>
          <div style="padding:16px 18px 18px;">
            <div style="margin-bottom:10px;">
              <label style="font-size:11px; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.04em; display:block; margin-bottom:5px;">Tanggal Baru</label>
              <input v-model="popupRescheduleDate" type="date"
                     style="width:100%; padding:8px 12px; border:1.5px solid var(--color-sand); border-radius:8px; font-size:13px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box;" />
            </div>
            <div style="margin-bottom:14px;">
              <label style="font-size:11px; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.04em; display:block; margin-bottom:5px;">Jam Baru</label>
              <input v-model="popupRescheduleTime" type="time"
                     style="width:100%; padding:8px 12px; border:1.5px solid var(--color-sand); border-radius:8px; font-size:13px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box;" />
            </div>
            <div style="display:flex; gap:8px;">
              <button @click="closePopupReschedule"
                      style="flex:1; padding:9px; background:transparent; border:1.5px solid var(--color-sand); border-radius:8px; font-size:13px; font-weight:600; color:var(--text-muted); cursor:pointer;">
                Batal
              </button>
              <button @click="confirmPopupReschedule"
                      :disabled="!popupRescheduleDate || !popupRescheduleTime"
                      style="flex:2; padding:9px; background:var(--color-terracotta,#D67B52); border:none; border-radius:8px; font-size:13px; font-weight:700; color:#fff; cursor:pointer;"
                      :style="{ opacity: (!popupRescheduleDate || !popupRescheduleTime) ? 0.5 : 1 }">
                Simpan Jadwal Baru
              </button>
            </div>
          </div>
        </div>
      </div>
    </transition>

    <!-- Toast confirmation (popup missed item actions) -->
    <transition name="notif-missed-toast-fade">
      <div v-if="popupToastMsg" class="notif-missed-toast">{{ popupToastMsg }}</div>
    </transition>
  `,

  emits: ['open-notif', 'dismiss', 'navigate', 'trigger-habit'],

  data() {
    return {
      visible: false,
      mode: 'open',       // 'open' | 'live' | 'missed' | 'streak-alert'
      todayStr: '',
      // mode open — Section 2 (actionable pending)
      pendingNotifs: [],
      // mode open — Section 1 (task plan + content hari ini)
      infoItems: [],
      // mode live & missed
      queue: [],
      currentIdx: 0,
      slideDir: 'next',
      // mode streak-alert — reminder yang kelewat 3 (kelipatan 3) hari berturut-turut
      streakQueue: [],
      streakIdx: 0,
      _checkInterval: null,
      _bellInterval: null,
      _pendingOpenAfterMissed: null,
      // Jadwal Ulang + Missed (per-item, popup mode missed)
      showPopupReschedule: false,
      popupRescheduleItem: null,
      popupRescheduleDate: '',
      popupRescheduleTime: '',
      popupToastMsg: '',
      _popupToastTimer: null
    };
  },

  computed: {
    currentItem() {
      return this.queue[this.currentIdx] || {};
    },
    currentStreakItem() {
      return this.streakQueue[this.streakIdx] || {};
    },
    headerTitle() {
      if (this.mode === 'missed') return 'Notifikasi Kelewat';
      if (this.mode === 'streak-alert') return 'Perlu Dijadwal Ulang';
      if (this.mode === 'live') {
        return this.currentItem && this.currentItem.isTaskPlan
          ? '⏰ Task Plan Dimulai!'
          : 'Waktunya Sekarang!';
      }
      return 'Pengingat Hari Ini';
    },
    headerClass() {
      return (this.mode === 'missed' || this.mode === 'streak-alert') ? 'reminder-popup-header-amber' : '';
    },
    todayLabel() {
      const now = new Date();
      const days   = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
      const months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
      return `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`;
    },

    // ── Gabungan Section 1 (info) + Section 2 (pengingat), diurutkan berdasarkan waktu ──
    // Item tanpa waktu diletakkan paling atas.
    mergedTodayItems() {
      const result = [];

      this.infoItems.forEach(item => {
        let timeVal = -1; // tanpa waktu → paling atas
        if (item.time) {
          const m = String(item.time).match(/^(\d{1,2}):(\d{2})/);
          if (m) timeVal = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
        }
        result.push({ kind: 'info', key: 'info-' + item.id, timeVal, item });
      });

      this.pendingNotifs.forEach(notif => {
        let timeVal = -1;
        if (notif.time) {
          const m = String(notif.time).match(/^(\d{1,2}):(\d{2})/);
          if (m) timeVal = parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
          else if (typeof notif.timeVal === 'number') timeVal = notif.timeVal;
        } else if (typeof notif.timeVal === 'number') {
          timeVal = notif.timeVal;
        }
        result.push({ kind: 'notif', key: 'notif-' + notif.id, timeVal, item: notif });
      });

      return result.sort((a, b) => a.timeVal - b.timeVal);
    },

    // ── Daily Block hari ini — penanda jam saja (bukan aksi): TIDAK bisa dicentang, tidak memicu notif,
    // tidak dihitung terlewat. Ditampilkan di section terpisah supaya kelihatan hari ini ada block apa saja. ──
    dailyBlockItems() {
      void this.mode; // recompute tiap popup dibuka, supaya data terbaru dari storage terbaca
      const out = [];
      try {
        const raw = WorkspaceStorage.getItem('ws_manual_notifs');
        const manuals = raw ? JSON.parse(raw) : [];
        manuals.filter(m => reminderOccursOnDate(m, this.todayStr) && isDailyBlockReminder(m) && m.time).forEach(m => {
          const t = String(m.time).match(/^(\d{1,2}):(\d{2})/);
          const timeVal = t ? parseInt(t[1], 10) * 60 + parseInt(t[2], 10) : 0;
          const sub = (m.subtitle && m.subtitle !== 'Pengingat manual') ? m.subtitle : '';
          out.push({
            id: m.id, title: m.title, subtitle: sub, timeVal,
            time: m.endTime ? m.time + ' – ' + m.endTime : m.time
          });
        });
      } catch (e) {}
      return out.sort((a, b) => a.timeVal - b.timeVal);
    }
  },

  mounted() {
    this.todayStr = this._getTodayStr();
    // Cek missed / open saat web dibuka (delay 900ms biar WorkspaceStorage selesai init)
    setTimeout(() => this._checkOnOpen(), 900);
    // Polling live setiap 30 detik
    this._checkInterval = setInterval(() => this._checkLive(), 20000);
    // Bell reminder: goyang + bunyi setiap 8 menit kalau masih ada notif pending & popup tidak visible
    this._bellInterval  = setInterval(() => this._checkBellReminder(), 8 * 60 * 1000);

    // Sinkron real-time: kalau item yang sedang tampil di popup ini ditandai
    // selesai/missed dari tempat lain (panel notifikasi) atau diliburkan dari tempat
    // lain (panel notifikasi / Habit Tracker) selagi popup masih terbuka, langsung
    // hilangkan dari daftar yang tampil — konsisten dengan panel & daftar harian,
    // tanpa perlu menunggu polling 20 detik.
    this._onExternalItemChange = () => this._pruneVisibleItems();
    window.addEventListener('ws-notif-status-updated', this._onExternalItemChange);
    window.addEventListener('ws-habit-skip-changed', this._onExternalItemChange);
  },

  beforeUnmount() {
    clearInterval(this._checkInterval);
    clearInterval(this._bellInterval);
    window.removeEventListener('ws-notif-status-updated', this._onExternalItemChange);
    window.removeEventListener('ws-habit-skip-changed', this._onExternalItemChange);
    if (this._popupToastTimer) clearTimeout(this._popupToastTimer);
  },

  methods: {
    timeLines(t) { return globalThis.wsTimeLines(t); },
    _getTodayStr() {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    },

    _nowMinutes() {
      const n = new Date();
      return n.getHours() * 60 + n.getMinutes();
    },

    _allActions() {
      const base = [];
      // Kumpulkan skipDays dari habits untuk filter libur hari ini
      const todayStr = this.todayStr;
      let skippedHabitNotifIds = new Set();
      try {
        const raw = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
        if (raw) {
          const habits = JSON.parse(raw);
          habits.forEach(h => {
            if (Array.isArray(h.skipDays) && h.skipDays.includes(todayStr)) {
              skippedHabitNotifIds.add('habit_' + h.id);
            }
          });
        }
      } catch(e) {}
      try {
        const raw = WorkspaceStorage.getItem('ws_habit_notifs');
        if (raw) {
          const habits = JSON.parse(raw);
          habits.forEach(h => {
            // Juga skip jika kebetulan masih ada di ws_habit_notifs (safety fallback)
            if (skippedHabitNotifIds.has(h.id)) return;
            if (!base.find(b => b.id === h.id)) base.push({ ...h, isHabit: true, page: 'habitTracker' });
          });
        }
      } catch(e) {}
      // Manual reminders hari ini
      try {
        const raw = WorkspaceStorage.getItem('ws_manual_notifs');
        if (raw) {
          const manuals = JSON.parse(raw);
          manuals.filter(m => reminderOccursOnDate(m, this.todayStr) && !isDailyBlockReminder(m)).forEach(m => {
            if (!base.find(b => b.id === m.id)) {
              // Pengingat yang diarahkan ke konten: keterangan = catatan konten itu (bukan teks otomatis "Content Tracker · platform")
              const extra = {};
              if (m.page === 'contentTracker' && m.targetItem) {
                try {
                  const c = JSON.parse(WorkspaceStorage.getItem('personal_workspace_content_items') || '[]')
                    .find(i => String(i.id) === String(m.targetItem));
                  extra.note = c ? String(c.notes || '').trim() : '';
                } catch (e) { extra.note = ''; }
              }
              base.push({
                id: m.id,
                title: m.title,
                subtitle: m.subtitle || 'Pengingat manual',
                time: m.time,
                timeVal: m.timeVal,
                page: m.page || null,
                section: m.section || '',
                targetItem: m.targetItem || '',
                isHabit: false,
                isManual: true,
                ...extra
              });
            }
          });
        }
      } catch(e) {}
      return base.sort((a, b) => a.timeVal - b.timeVal);
    },

    // ── Task Plan hari ini yang punya waktu mulai (TERPISAH dari _allActions) ──
    // Tidak masuk pendingNotifs/actionable — hanya untuk live polling jam mulai
    _allTaskPlanActions() {
      const list = [];
      try {
        const raw = WorkspaceStorage.getItem('personal_workspace_job_plans');
        if (raw) {
          const plans = JSON.parse(raw);
          plans.filter(p => p.date === this.todayStr && p.time && p.phase !== 'Completed').forEach(p => {
            const id = 'taskplan-' + p.id;
            const [hh, mm] = p.time.split(':').map(Number);
            const timeVal  = hh * 60 + mm;
            const timeLabel = p.timeEnd ? p.time + ' – ' + p.timeEnd : p.time;
            list.push({
              id,
              title: p.tasks,
              subtitle: 'Task Plan · ' + (p.category || 'Umum') + (p.requester ? ' · dari ' + p.requester : ''),
              note: String(p.notes || p.description || '').trim(),
              time: timeLabel,
              timeVal,
              isTaskPlan: true
            });
          });
        }
      } catch(e) {}
      return list.sort((a, b) => a.timeVal - b.timeVal);
    },

    _isDone(id) {
      try {
        const raw = WorkspaceStorage.getItem('ws_notif_action_status');
        const s = JSON.parse(raw || '{}');
        return !!(s[this.todayStr] || {})[id];
      } catch(e) { return false; }
    },

    _getShownLog() {
      try {
        const raw = WorkspaceStorage.getItem('ws_timed_popup_shown');
        return JSON.parse(raw || '{}');
      } catch(e) { return {}; }
    },

    _markShown(id) {
      const log = this._getShownLog();
      if (!log[this.todayStr]) log[this.todayStr] = {};
      log[this.todayStr][id] = true;
      WorkspaceStorage.setItem('ws_timed_popup_shown', JSON.stringify(log));
    },

    // ── Dipanggil sekali saat web dibuka ──────────────────────────────────
    // Jalur tujuan item: "Halaman › Bagian › Item" — sama seperti detail block di Daily N.
    // Kosong kalau item tidak terhubung ke halaman manapun.
    linkText(item) {
      if (!item || !item.page) return '';
      const labels = {
        jobLogbook: 'Job Logbook', calendarMoment: 'Calendar Moment', contentTracker: 'Content Tracker',
        interviewPractice: 'Interview Practice', dailyNutrition: 'Daily Nutrition (Insight)', habitTracker: 'Habit Tracker',
        pomodoroTimer: 'Pomodoro Timer', googleCalendar: 'Daily n (Kalender)', financialTracker: 'Financial Tracker'
      };
      const names = {
        plans: item.page === 'dailyNutrition' ? 'Plan Insight Berikutnya' : 'Task Plan',
        logs: 'Log Harian', notes: 'Catatan / Notes', moments: 'Momen / Kenangan',
        focus: 'Sesi Fokus', shortBreak: 'Istirahat Pendek', longBreak: 'Istirahat Panjang',
        income: 'Pemasukan', expense: 'Pengeluaran', reimburse: 'Reimburse', transfer: 'Transfer',
        month: 'Tampilan Bulan', week: 'Tampilan Minggu', agenda: 'Tampilan Agenda', all: 'Semua'
      };
      const read = (k) => { try { const v = JSON.parse(WorkspaceStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
      let section = String(item.section || '');
      // Habit dari Habit Tracker: bagiannya = kategori habit (dari "Kategori · Habit harian")
      if (!section && item.isHabit) {
        const mm = String(item.subtitle || '').match(/^(.*) · Habit harian$/);
        if (mm && mm[1]) section = 'cat_' + mm[1];
      }
      let sectionLabel = names[section] || section.replace(/^(col_|cat_)/, '');
      if (section.startsWith('bank_')) {
        const bank = read('fin_banks').find(b => 'bank_' + b.id === section);
        sectionLabel = bank ? bank.name : '';
      }
      let itemLabel = '';
      const target = String(item.targetItem || '');
      if (target) {
        const find = (key, pick) => {
          const f = read(key).find(x => x && String(x.id || x.title) === target);
          return f ? String(pick(f) || '') : '';
        };
        if (item.page === 'contentTracker') itemLabel = find('personal_workspace_content_items', x => x.title);
        else if (item.page === 'jobLogbook') {
          if (section === 'plans') itemLabel = find('personal_workspace_job_plans', x => x.tasks);
          else if (section === 'logs') itemLabel = find('personal_workspace_job_logs', x => x.tasks);
          else if (section === 'notes') itemLabel = find('personal_workspace_job_notes', x => x.title || x.body);
        }
        else if (item.page === 'interviewPractice') itemLabel = find('personal_workspace_interview_questions', x => x.text);
        else if (item.page === 'dailyNutrition') itemLabel = find(section === 'plans' ? 'personal_workspace_next_plans' : 'personal_workspace_nutrition_insights', x => x.title);
        else if (item.page === 'habitTracker') itemLabel = find('aesthetic_habit_tracker_habits', x => x.name);
        else if (item.page === 'financialTracker') itemLabel = find('fin_transactions', x => x.description || x.category);
      }
      // Judul sudah memuat nama item → jangan ditulis dobel
      const norm = (v) => String(v || '').toLowerCase().replace(/\s+/g, ' ').trim();
      if (itemLabel && norm(item.title).includes(norm(itemLabel))) itemLabel = '';
      return [labels[item.page] || item.page, sectionLabel, itemLabel].filter(Boolean).join(' › ');
    },

    // Keterangan item untuk ditampilkan di popup (Pengingat Hari Ini / Kelewat / Waktunya Sekarang).
    // Yang ditampilkan isi keterangan task-nya, BUKAN nama kategori. Kosong → tidak ada baris sama sekali.
    noteText(item) {
      if (!item) return '';
      if (typeof item.note === 'string') return item.note;
      const s = String(item.subtitle || item.sub || '').trim();
      if (!s || s === 'Pengingat manual' || /(^|· )Habit harian$/.test(s) || /^(Task Plan|Content|Content Tracker)( · |$)/.test(s)) return '';
      return s;
    },

    _checkOnOpen() {
      const all    = this._allActions();
      const nowMin = this._nowMinutes();

      const pendingItems  = all.filter(a => !this._isDone(a.id));

      // Task Plan hari ini yang jamnya sudah lewat & belum ditandai selesai/dijadwal ulang.
      // Digabung ke deteksi "missed" supaya SEMUA kategori (habit, manual, task plan)
      // ikut ke-detect kelewat — bukan cuma habit/manual saja.
      const pendingTaskPlans = this._allTaskPlanActions().filter(a => !this._isDone(a.id));
      const missedTaskPlans  = pendingTaskPlans.filter(a => a.timeVal >= 0 && nowMin > a.timeVal);

      if (pendingItems.length === 0 && missedTaskPlans.length === 0) {
        // Semua sudah selesai hari ini → tetap cek kalau ada reminder yang butuh dijadwal ulang
        this._maybeShowStreakAlerts();
        return;
      }

      // Item tanpa waktu (timeVal -1 / allDay) tidak pernah "missed" — selalu upcoming
      // Gunakan > (bukan >=) agar item yang waktunya TEPAT saat ini masuk upcoming,
      // beri grace 1 menit sebelum dianggap missed.
      const missedItems   = pendingItems.filter(a => a.timeVal >= 0 && nowMin > a.timeVal)
        .concat(missedTaskPlans)
        .sort((a, b) => a.timeVal - b.timeVal);
      const upcomingItems = pendingItems.filter(a => a.timeVal < 0 || nowMin <= a.timeVal);

      // PRIORITAS 1 — ada yang kelewat (kategori apapun: habit / manual / task plan) → muncul mode missed dulu
      if (missedItems.length > 0) {
        this.mode       = 'missed';
        this.queue      = missedItems;
        this.currentIdx = 0;
        // Kalau masih ada upcoming juga → antri mode open setelah missed di-dismiss
        // Kalau tidak ada upcoming, tetap tampilkan mode open dengan semua pendingItems
        // supaya user tetap bisa lihat ringkasan hari ini (fix: muncul di malam hari)
        this._pendingOpenAfterMissed = pendingItems;
        this.visible    = true;
        this._triggerBellShake();
        NotifSound.playNotifSafe();
        return;
      }

      // PRIORITAS 2 — semua jam belum lewat → mode open (SELALU tampil, tanpa cek dismiss)
      // Juga muncul kalau semua sudah missed tapi ada yang pending (fix malam hari sudah ditangani di atas)
      if (pendingItems.length > 0) {
        this.mode          = 'open';
        // Tampilkan semua pending (upcoming dulu, lalu missed) supaya muncul di semua jam
        this.pendingNotifs = pendingItems;
        this.infoItems     = this._loadInfoItems();
        this._pendingOpenAfterMissed = null;
        this.visible       = true;
        this._triggerBellShake();
        NotifSound.playNotifSafe();
      }
    },

    // ── Cek antrian reminder yang kelewat 3 (kelipatan) hari berturut-turut ──
    // Dipanggil setelah mode open/missed selesai, atau langsung saat semua sudah selesai hari ini.
    _maybeShowStreakAlerts() {
      const alerts = _getRescheduleAlertQueue();
      if (!alerts || alerts.length === 0) return false;
      this.mode        = 'streak-alert';
      this.streakQueue = alerts;
      this.streakIdx   = 0;
      this.visible     = true;
      this._triggerBellShake();
      NotifSound.playNotifSafe();
      return true;
    },

    // ── Load Section 1 items (Task Plan + Content urgen) untuk mode open ──
    _loadInfoItems() {
      const items = [];
      const today = this.todayStr;

      // Task Plan hari ini
      // Catatan: selain cek phase !== 'Completed', juga exclude task plan yang sudah
      // ditandai selesai lewat tombol "Selesai" di popup Kelewat (ws_notif_action_status
      // dengan id 'taskplan-{id}') — supaya begitu ditandai selesai, task itu langsung
      // hilang dari popup "Pengingat Hari Ini" juga, walau field phase-nya belum diubah.
      try {
        const plans = JSON.parse(WorkspaceStorage.getItem('personal_workspace_job_plans') || '[]');
        plans.filter(p => p.date === today && p.phase !== 'Completed' && !this._isDone('taskplan-' + p.id)).forEach(p => {
          const timeLabel = p.time ? (p.timeEnd ? p.time + ' – ' + p.timeEnd : p.time) : null;
          items.push({
            id: 'task-' + p.id,
            icon: '📋',
            title: p.tasks,
            sub: `Task Plan · ${p.category || 'Umum'}`,
            note: String(p.notes || p.description || '').trim(),
            time: timeLabel,
            page: 'jobLogbook',
            section: 'plans'
          });
        });
      } catch(e) {}

      // Content Plan urgen (hari ini, H-1, H-2, terlambat)
      try {
        const contents = JSON.parse(WorkspaceStorage.getItem('personal_workspace_content_items') || '[]');
        const todayDate = new Date(today);
        contents.forEach(item => {
          if (!item.dueDate) return;
          if (item.status === 'Published') return; // sudah rilis, jangan ingatkan lagi
          const diff = Math.round((new Date(item.dueDate) - todayDate) / 86400000);
          if (diff > 2) return;
          const label = diff < 0 ? `Terlambat ${Math.abs(diff)}h` : diff === 0 ? 'Rilis Hari Ini' : `H-${diff}`;
          items.push({
            id: 'content-' + item.id,
            icon: '🎬',
            title: '[Target Publish] ' + item.title,
            sub: `Content · ${item.platform || ''} · ${label}`,
            note: String(item.notes || '').trim(),
            time: item.dueTime || null,
            page: 'contentTracker',
            section: item.status ? 'col_' + item.status : ''
          });
        });
      } catch(e) {}

      return items;
    },

    // ── Polling live: muncul tepat saat jam task tiba ─────────────────────
    _checkLive() {
      if (this.visible) return;
      const nowMin   = this._nowMinutes();
      const shownLog = this._getShownLog()[this.todayStr] || {};

      // Cek habit/manual reminders — skip item tanpa waktu (timeVal -1) dari live trigger
      let due = this._allActions().find(a => {
        if (a.timeVal < 0) return false; // allDay/tanpa waktu → tidak perlu live trigger jam
        const diff = nowMin - a.timeVal;
        return diff >= 0 && diff < 2 && !this._isDone(a.id) && !shownLog[a.id];
      });

      // Cek task plans (terpisah, tidak ada done-state)
      if (!due) {
        due = this._allTaskPlanActions().find(a => {
          const diff = nowMin - a.timeVal;
          return diff >= 0 && diff < 2 && !shownLog[a.id];
        });
      }

      if (!due) return;

      this._markShown(due.id);
      this.mode       = 'live';
      this.queue      = [due];
      this.currentIdx = 0;
      this.visible    = true;
      this._triggerBellShake();
      NotifSound.playNotif();
    },

    // ── Bell goyang berkala (setiap 8 menit) kalau masih ada notif pending ──
    _checkBellReminder() {
      if (this.visible) return; // popup sedang tampil, skip
      const all     = this._allActions();
      const pending = all.filter(a => !this._isDone(a.id));
      if (pending.length === 0) return; // semua selesai, tidak perlu goyang
      this._triggerBellShake();
      NotifSound.playNotif();
    },

    // Cek apakah sebuah habit sedang diliburkan hari ini (dibaca langsung dari storage,
    // supaya selalu dapat data terbaru walau perubahannya datang dari tempat lain).
    _isSkippedToday(item) {
      if (!item || !item.isHabit) return false;
      try {
        const raw = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
        if (!raw) return false;
        const habitId = String(item.id).replace(/^habit_/, '');
        const habits = JSON.parse(raw);
        const h = habits.find(x => x.id === habitId);
        return !!(h && Array.isArray(h.skipDays) && h.skipDays.includes(this.todayStr));
      } catch(e) { return false; }
    },

    // Buang item dari daftar yang SEDANG tampil (queue mode missed, pendingNotifs mode open,
    // streakQueue mode streak-alert) begitu item itu ditandai selesai/missed/libur dari tempat
    // LAIN (panel notifikasi, Habit Tracker, dst) — supaya popup selalu konsisten dengan panel
    // & daftar harian tanpa perlu menunggu polling 20 detik atau ditutup-buka ulang.
    _pruneVisibleItems() {
      if (!this.visible) return;
      const stillRelevant = (item) => !this._isDone(item.id) && !this._isSkippedToday(item);

      if (this.mode === 'missed') {
        const before = this.queue.length;
        this.queue = this.queue.filter(stillRelevant);
        if (this.queue.length === 0 && before > 0) { this.dismiss(); return; }
        if (this.currentIdx >= this.queue.length) this.currentIdx = Math.max(0, this.queue.length - 1);
      } else if (this.mode === 'open') {
        this.pendingNotifs = this.pendingNotifs.filter(stillRelevant);
        // Mode "open" boleh kosong tanpa auto-dismiss — biar user tetap lihat ringkasan
        // (Info items tetap relevan meski semua Pengingat sudah beres).
      } else if (this.mode === 'streak-alert') {
        const before = this.streakQueue.length;
        this.streakQueue = this.streakQueue.filter(item => !this._isSkippedToday(item));
        if (this.streakQueue.length === 0 && before > 0) { this.dismiss(); return; }
        if (this.streakIdx >= this.streakQueue.length) this.streakIdx = Math.max(0, this.streakQueue.length - 1);
      }
    },

    // ── Trigger bell shake on all bell buttons ────────────────────────────
    _triggerBellShake() {
      const bells = document.querySelectorAll('.desk-notif-float-btn, .ws-notif-btn');
      bells.forEach(btn => {
        btn.classList.remove('bell-has-notif');
        void btn.offsetWidth;
        btn.classList.add('bell-has-notif');
        setTimeout(() => btn.classList.remove('bell-has-notif'), 4000);
      });
    },

    // ── Carousel navigation (mode missed) ────────────────────────────────
    next() {
      if (this.currentIdx < this.queue.length - 1) {
        this.slideDir = 'next';
        this.currentIdx++;
      }
    },

    prev() {
      if (this.currentIdx > 0) {
        this.slideDir = 'prev';
        this.currentIdx--;
      }
    },

    jumpTo(i) {
      this.slideDir   = i > this.currentIdx ? 'next' : 'prev';
      this.currentIdx = i;
    },

    // ── Carousel navigation (mode streak-alert) ───────────────────────────
    nextStreak() {
      if (this.streakIdx < this.streakQueue.length - 1) {
        this.slideDir = 'next';
        this.streakIdx++;
      }
    },
    prevStreak() {
      if (this.streakIdx > 0) {
        this.slideDir = 'prev';
        this.streakIdx--;
      }
    },
    jumpToStreak(i) {
      this.slideDir  = i > this.streakIdx ? 'next' : 'prev';
      this.streakIdx = i;
    },

    // ── Actions ──────────────────────────────────────────────────────────
    openNotifPanel() {
      this.dismiss();
      this.$emit('open-notif');
    },

    // ── Klik item di mode "open" (Pengingat Hari Ini) → langsung arahkan ke
    // halaman/popup terkait (Habit Tracker, Job Logbook, Content Tracker, dst).
    // Kalau item habit → ikut trigger animasi/highlight-nya di Habit Tracker,
    // sama seperti klik item "Hari Ini" di Panel Notifikasi.
    handleMergedItemClick(entry) {
      const item = entry && entry.item;
      if (!item || !item.page) return; // tidak ada tujuan → tidak melakukan apa-apa
      NotifSound.flushPendingSound();
      this.dismiss();
      if (entry.kind === 'notif' && item.isHabit) {
        const habitId = String(item.id).replace(/^habit_/, '');
        this.$emit('trigger-habit', habitId);
      }
      this.$emit('navigate', item.page);
    },

    // Flush suara pending (akibat autoplay policy) sebelum dismiss/open panel
    // Dipanggil saat user klik tombol di mode open — ini adalah "interaksi pertama"
    flushSoundThenDismiss() {
      NotifSound.flushPendingSound();
      this.dismiss();
    },

    flushSoundThenOpenNotif() {
      NotifSound.flushPendingSound();
      this.openNotifPanel();
    },

    dismiss() {
      const wasMissed = this.mode === 'missed';
      const wasOpen   = this.mode === 'open';
      this.visible = false;

      // Kalau setelah missed → selalu cek ulang upcoming secara langsung,
      // jangan hanya andalkan _pendingOpenAfterMissed (bisa null kalau race condition).
      if (wasMissed) {
        const savedPending = this._pendingOpenAfterMissed;
        this._pendingOpenAfterMissed = null;
        setTimeout(() => {
          // Re-check langsung: ambil semua actions yang belum done (termasuk yang sudah missed)
          // supaya mode open tetap muncul di malam hari meski semua jam sudah lewat
          const all    = this._allActions();
          const allPendingItems = all.filter(a => !this._isDone(a.id));

          // Gunakan hasil re-check; fallback ke savedPending kalau re-check kosong.
          // savedPending adalah snapshot LAMA (sebelum aksi Selesai/Missed/Libur di popup),
          // jadi tetap difilter ulang via _isDone supaya item yang barusan ditandai selesai
          // tidak nyangkut/muncul lagi di popup "Pengingat Hari Ini".
          const pendingToShow = allPendingItems.length > 0
            ? allPendingItems
            : (savedPending || []).filter(a => !this._isDone(a.id));

          if (pendingToShow.length > 0) {
            this.mode          = 'open';
            this.pendingNotifs = pendingToShow;
            this.infoItems     = this._loadInfoItems();
            this.visible       = true;
            NotifSound.playNotifSafe();
          } else {
            // Tidak ada lagi yang perlu ditampilkan → cek reminder yang butuh dijadwal ulang
            this._maybeShowStreakAlerts();
          }
        }, 600);
      } else if (wasOpen) {
        // Setelah mode open ditutup user → cek reminder yang butuh dijadwal ulang
        setTimeout(() => { this._maybeShowStreakAlerts(); }, 400);
      }

      this.$emit('dismiss');
    },

    // ── Jadwal Ulang + Missed (per-item, popup mode missed) ────────────────

    // Tandai id sebagai selesai/diakui hari ini (tanpa menyentuh histori habit tracker,
    // supaya tidak dianggap "done" beneran — cuma menghilangkan dari daftar kelewat).
    _markPopupStatusHandled(id) {
      try {
        const raw = WorkspaceStorage.getItem('ws_notif_action_status');
        const status = raw ? JSON.parse(raw) : {};
        if (!status[this.todayStr]) status[this.todayStr] = {};
        status[this.todayStr][id] = true;
        WorkspaceStorage.setItem('ws_notif_action_status', JSON.stringify(status));
        window.dispatchEvent(new CustomEvent('ws-notif-status-updated', {
          detail: { date: this.todayStr, id, done: true, source: 'reminderPopup' }
        }));
      } catch(e) {}
    },

    // Tandai id sebagai "missed" (beda dari done) — dipakai tombol Missed di popup,
    // supaya di panel notifikasi tampil dicoret merah, BUKAN dicoret seperti sudah dikerjakan.
    _markPopupStatusMissed(id) {
      try {
        const raw = WorkspaceStorage.getItem('ws_notif_action_status');
        const status = raw ? JSON.parse(raw) : {};
        if (!status[this.todayStr]) status[this.todayStr] = {};
        status[this.todayStr][id] = 'missed';
        WorkspaceStorage.setItem('ws_notif_action_status', JSON.stringify(status));
        window.dispatchEvent(new CustomEvent('ws-notif-status-updated', {
          detail: { date: this.todayStr, id, missed: true, source: 'reminderPopup' }
        }));
      } catch(e) {}
    },

    // Hapus item dari queue (setelah reschedule/missed), rapikan currentIdx & carousel
    _removePopupQueueItem(id) {
      const idx = this.queue.findIndex(q => q.id === id);
      if (idx === -1) return;
      this.queue = this.queue.filter(q => q.id !== id);
      if (this.queue.length === 0) {
        // Semua item kelewat sudah ditangani → lanjut ke alur normal (cek upcoming/open)
        this.dismiss();
        return;
      }
      if (this.currentIdx >= this.queue.length) {
        this.currentIdx = this.queue.length - 1;
      }
    },

    showPopupToast(msg) {
      this.popupToastMsg = msg;
      if (this._popupToastTimer) clearTimeout(this._popupToastTimer);
      this._popupToastTimer = setTimeout(() => { this.popupToastMsg = ''; }, 2200);
    },

    // Buka modal jadwal ulang (custom tanggal & jam) untuk item kelewat di popup
    openPopupReschedule(item) {
      this.popupRescheduleItem = item;
      // Default: besok, jam yang sama seperti sebelumnya
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      this.popupRescheduleDate = tomorrow.toISOString().split('T')[0];
      const timeMatch = (item.time || '').match(/(\d{1,2}:\d{2})/);
      this.popupRescheduleTime = timeMatch ? timeMatch[1] : '';
      this.showPopupReschedule = true;
    },

    closePopupReschedule() {
      this.showPopupReschedule = false;
      this.popupRescheduleItem = null;
    },

    confirmPopupReschedule() {
      if (!this.popupRescheduleItem || !this.popupRescheduleDate || !this.popupRescheduleTime) return;
      const item = this.popupRescheduleItem;
      try {
        // Sama seperti penjadwalan manual di halaman masing-masing: habit → Habit Tracker,
        // task plan → Job Logbook/Daily N, sisanya → Pengingat manual.
        const result = _routeReschedule(item, this.popupRescheduleDate, this.popupRescheduleTime, {
          title: item.title,
          subtitle: item.subtitle,
          sourceDate: this.todayStr
        });

        if (result.ok) {
          // Tandai item asli hari ini sebagai sudah ditangani supaya tidak nyangkut di daftar kelewat
          this._markPopupStatusHandled(item.id);
          // Reminder sudah dijadwal ulang → putus rentetan kelewatnya & hapus dari antrian alert
          try { _resetReminderMissStreak(item.id); } catch(e) {}
          const msg = result.kind === 'habit'
            ? `Jadwal harian "${item.title}" diubah ke pukul ${this.popupRescheduleTime}`
            : `Dijadwalkan ulang ke ${this._formatPopupDate(this.popupRescheduleDate)} pukul ${this.popupRescheduleTime}`;
          this.showPopupToast(msg);
        }
      } catch(e) {}
      this.showPopupReschedule = false;
      const rescheduledId = item.id;
      this.popupRescheduleItem = null;
      if (this.mode === 'streak-alert') {
        this._removeStreakQueueItem(rescheduledId);
      } else {
        this._removePopupQueueItem(rescheduledId);
      }
    },

    // Hapus item dari antrian streak-alert (setelah reschedule/dismiss), rapikan streakIdx
    _removeStreakQueueItem(id) {
      _dequeueRescheduleAlert(id);
      const idx = this.streakQueue.findIndex(q => q.id === id);
      if (idx === -1) return;
      this.streakQueue = this.streakQueue.filter(q => q.id !== id);
      if (this.streakQueue.length === 0) {
        this.dismiss();
        return;
      }
      if (this.streakIdx >= this.streakQueue.length) {
        this.streakIdx = this.streakQueue.length - 1;
      }
    },

    // Tombol "Oke, Nanti" di popup streak-alert: akui dulu, tapi rentetan tetap jalan
    // (kalau kelewat lagi sampai kelipatan 3 berikutnya, bakal diingatkan lagi).
    dismissStreakAlertItem(item) {
      this.showPopupToast(`Oke, "${item.title}" diingat lagi nanti`);
      this._removeStreakQueueItem(item.id);
    },

    // Tombol "Selesai": fungsinya sama seperti klik item di tab "Hari Ini" panel notifikasi
    // (handleActionClick) — akui item kelewat ini sebenarnya sudah dikerjakan hari ini.
    // Sync ke actionStatus, histori Habit Tracker (kalau habit), Agenda view, dan
    // putus rentetan kelewat berturut-turut.
    markPopupItemDone(item) {
      // Dzikir Waktu belum tuntas → tutup popup & arahkan ke panel Dzikir (tidak ditandai selesai)
      if (item.isHabit) {
        const _r = _habitGateBlocksId(item.id);
        if (_r) { if (_r === 'dzikir') this.visible = false; return; }
      }
      try { NotifSound.playCheck(); } catch(e) {}

      // Tandai selesai di notif status hari ini + dispatch ws-notif-status-updated
      this._markPopupStatusHandled(item.id);

      // Kalau habit → centang juga di Habit Tracker, pada tanggal hari ini
      if (item.isHabit) {
        try {
          const habitId = item.id.replace(/^habit_/, '');
          const raw = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
          if (raw) {
            const habits = JSON.parse(raw);
            const today = new Date();
            const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
            const day = today.getDate();
            const updated = habits.map(h => {
              if (h.id !== habitId) return h;
              const hist = { ...h.history };
              const arr = hist[ym] ? [...hist[ym]] : [];
              if (!arr.includes(day)) arr.push(day);
              hist[ym] = arr.sort((a, b) => a - b);
              return { ...h, history: hist };
            });
            WorkspaceStorage.setItem('aesthetic_habit_tracker_habits', JSON.stringify(updated));
            window.dispatchEvent(new CustomEvent('ws-plans-updated'));
          }
        } catch(e) {}
      }

      // Akhirnya dikerjakan → putus rentetan kelewat berturut-turut
      try { _resetReminderMissStreak(item.id); } catch(e) {}

      this.showPopupToast(`"${item.title}" ditandai selesai ✓`);
      this._removePopupQueueItem(item.id);
    },

    // Tombol "Libur": fungsinya sama seperti tombol "Libur Hari Ini" di Habit Tracker.
    // Cuma muncul untuk item habit. Menandai habit itu libur hari ini (skipDays),
    // lalu hilang dari antrian kelewat karena memang sengaja diliburkan, bukan lupa.
    markPopupItemLibur(item) {
      if (!item.isHabit) return;
      try { NotifSound.playCheck(); } catch(e) {}

      try {
        const habitId = item.id.replace(/^habit_/, '');
        const raw = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
        if (raw) {
          const habits = JSON.parse(raw);
          const updated = habits.map(h => {
            if (h.id !== habitId) return h;
            const skipDays = Array.isArray(h.skipDays) ? [...h.skipDays] : [];
            if (!skipDays.includes(this.todayStr)) skipDays.push(this.todayStr);
            return { ...h, skipDays };
          });
          WorkspaceStorage.setItem('aesthetic_habit_tracker_habits', JSON.stringify(updated));
          // Sinkronisasi ke Habit Tracker & panel lain supaya langsung update
          window.dispatchEvent(new CustomEvent('ws-habit-skip-changed', {
            detail: { habitId, notifId: item.id, skipped: true, date: this.todayStr }
          }));
          window.dispatchEvent(new CustomEvent('ws-plans-updated'));
        }
      } catch(e) {}

      // Putus rentetan kelewat berturut-turut karena sudah "resolved" (diliburkan, bukan lupa)
      try { _resetReminderMissStreak(item.id); } catch(e) {}

      this.showPopupToast(`"${item.title}" ditandai libur 🏖️`);
      this._removePopupQueueItem(item.id);
    },

    // Tombol "Missed": akui item ini terlewat, hilangkan dari daftar tanpa jadwal ulang.
    // Ditandai 'missed' (bukan done) supaya di panel notifikasi tampil coret merah,
    // bukan coret abu-abu seperti item yang sudah benar-benar dikerjakan.
    markPopupItemMissed(item) {
      this._markPopupStatusMissed(item.id);
      // Ditandai missed = tetap dihitung kelewat buat rentetan berturut-turut
      try { _bumpReminderMissStreak(item.id, this.todayStr, { title: item.title, subtitle: item.subtitle }); } catch(e) {}
      this.showPopupToast(`"${item.title}" ditandai missed`);
      this._removePopupQueueItem(item.id);
    },

    _formatPopupDate(dateStr) {
      try {
        const d = new Date(dateStr);
        const days = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
        const months = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
        return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
      } catch(e) { return dateStr; }
    },
  }
};


// ── Helper: pengingat kategori "Daily Block" = penanda jam saja di Agenda (strip tipis).
// Tidak boleh memicu notifikasi, masuk daftar aksi, atau dihitung "terlewat". ──
if (typeof isDailyBlockReminder === 'undefined') {
  var isDailyBlockReminder = function(m) {
    if (!m || !m.category) return false;
    const norm = String(m.category).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (norm.includes('daily block')) return true;
    try {
      const raw = WorkspaceStorage.getItem('gcal_custom_reminder_categories');
      const custom = raw ? JSON.parse(raw) : [];
      const cat = custom.find(c => c.key === m.category);
      if (cat) return String(cat.label).toLowerCase().trim() === 'daily block';
    } catch(e) {}
    return false;
  };
}

// ── Helper: cek apakah pengingat manual berlaku pada tanggal tertentu ──
// Mendukung recurrence ala Google Calendar: none, daily, weekly, monthly, yearly, weekday, custom
// startDate (m.date) = tanggal mulai berlaku; recurrence menentukan pengulangan setelahnya
if (typeof reminderOccursOnDate === 'undefined') {
  var reminderOccursOnDate = function(m, dateStr) {
    if (!m || !m.date || !dateStr) return false;
    const rec = m.recurrence || 'none';
    if (dateStr < m.date) return false; // belum mulai
    if (m.endDate && dateStr > m.endDate) return false; // sudah berakhir
    // Tanggal yang di-exclude (mode "acara ini saja" saat edit seri)
    if (m.excludedDates && m.excludedDates.includes(dateStr)) return false;

    // ── Custom recurrence (interval bebas, bisa harian/mingguan/bulanan/tahunan) ──
    if (rec === 'custom' && m.customRecurrence) {
      const c = m.customRecurrence;
      const start = new Date(m.date + 'T00:00:00');
      const target = new Date(dateStr + 'T00:00:00');
      if (isNaN(start) || isNaN(target)) return m.date === dateStr;
      // cek endDate / count
      if (c.endType === 'date' && c.endDate && dateStr > c.endDate) return false;
      const msPerDay = 86400000;
      const diffDays = Math.round((target - start) / msPerDay);
      const interval = Math.max(1, c.interval || 1);
      if (c.unit === 'day') {
        if (diffDays % interval !== 0) return false;
        if (c.endType === 'count') return Math.floor(diffDays / interval) < c.count;
        return true;
      }
      if (c.unit === 'week') {
        const days = c.days && c.days.length > 0 ? c.days : [start.getDay()];
        if (!days.includes(target.getDay())) return false;
        const weekDiff = Math.floor(diffDays / 7);
        if (weekDiff % interval !== 0) return false;
        if (c.endType === 'count') {
          let count = 0;
          const cur = new Date(start);
          while (cur <= target) {
            const wd = Math.round((cur - start) / msPerDay);
            const wk = Math.floor(wd / 7);
            if (wk % interval === 0 && days.includes(cur.getDay())) count++;
            cur.setDate(cur.getDate() + 1);
          }
          return count <= c.count;
        }
        return true;
      }
      if (c.unit === 'month') {
        if (target.getDate() !== start.getDate()) return false;
        const monthDiff = (target.getFullYear() - start.getFullYear()) * 12 + (target.getMonth() - start.getMonth());
        if (monthDiff % interval !== 0) return false;
        if (c.endType === 'count') return Math.floor(monthDiff / interval) < c.count;
        return true;
      }
      if (c.unit === 'year') {
        if (target.getDate() !== start.getDate() || target.getMonth() !== start.getMonth()) return false;
        const yearDiff = target.getFullYear() - start.getFullYear();
        if (yearDiff % interval !== 0) return false;
        if (c.endType === 'count') return Math.floor(yearDiff / interval) < c.count;
        return true;
      }
      return false;
    }

    if (rec === 'none') return m.date === dateStr;

    const start = new Date(m.date + 'T00:00:00');
    const target = new Date(dateStr + 'T00:00:00');
    if (isNaN(start) || isNaN(target)) return m.date === dateStr;

    switch (rec) {
      case 'daily':
        return true;
      case 'weekday': {
        const day = target.getDay(); // 0=Minggu, 6=Sabtu
        return day >= 1 && day <= 5;
      }
      case 'weekly': {
        return start.getDay() === target.getDay();
      }
      case 'monthly': {
        return start.getDate() === target.getDate();
      }
      case 'yearly': {
        return start.getDate() === target.getDate() && start.getMonth() === target.getMonth();
      }
      default:
        return m.date === dateStr;
    }
  };
}

// ── Helper: ambil jumlah putaran dzikir yang sudah tuntas hari ini ──
function _getDzikirCompletedCountToday() {
  try {
    const raw = WorkspaceStorage.getItem('dzikir_completed_today');
    if (!raw) return 0;
    const data = JSON.parse(raw);
    const now = new Date();
    const todayStr = now.getFullYear() + '-' +
      String(now.getMonth() + 1).padStart(2, '0') + '-' +
      String(now.getDate()).padStart(2, '0');
    if (data.date !== todayStr) return 0;
    return data.count || 0;
  } catch (e) {
    return 0;
  }
}

// ── Helper: apakah ada sesi dzikir TUNTAS yang selesai di dalam jendela 4 jam habit ini? ──
// Mengembalikan true/false; null kalau data lama belum menyimpan waktu sesi (→ pakai hitungan putaran).
function _dzikirSessionInWindow(timeVal, windowMin) {
  try {
    if (typeof timeVal !== 'number' || isNaN(timeVal)) return null;
    const raw = WorkspaceStorage.getItem('dzikir_completed_today');
    if (!raw) return false;
    const data = JSON.parse(raw);
    const n = new Date();
    const todayStr = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
    if (data.date !== todayStr) return false;
    if (!Array.isArray(data.times) || !data.times.length) return null;
    const midnight = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
    const sMs = midnight + timeVal * 60000;
    const eMs = midnight + Math.min(timeVal + _wsWinMin(windowMin), 1440) * 60000;
    return data.times.some(t => t >= sMs && t < eMs);
  } catch (e) { return null; }
}
globalThis.wsDzikirSessionInWindow = _dzikirSessionInWindow;

// ── Helper: cek apakah habit Dzikir Waktu ke-N sudah terbuka ──
// Dipakai untuk gating habit berkategori "Dzikir Waktu" di Panel Notifikasi.
// Habit diurutkan berdasarkan timeVal (jam); putaran dzikir ke-N membuka habit urutan ke-N.
// "habitIndex" = posisi habit ini di antara semua habit Dzikir Waktu (0-based),
// diurutkan ascending berdasarkan timeVal.
if (typeof isDzikirReadyForHabit === 'undefined') {
  var isDzikirReadyForHabit = function(timeVal, habitIndex, windowMin) {
    try {
      const _w = _dzikirSessionInWindow(timeVal, windowMin);
      if (_w !== null) return _w;
      const completedCount = _getDzikirCompletedCountToday();
      if (completedCount <= 0) return false;
      // habitIndex 0-based: putaran ke-1 buka index 0, putaran ke-2 buka index 1, dst.
      const idx = (typeof habitIndex === 'number' && habitIndex >= 0) ? habitIndex : 0;
      return completedCount > idx;
    } catch (e) {
      return false;
    }
  };
}


// ── GERBANG HABIT: jendela waktu 4 jam + Dzikir Waktu ─────────────────────────
// Aturan untuk SEMUA habit berjadwal jam (yang masuk ws_habit_notifs), HARI INI saja:
//   • Jendela checklist = jam jadwal s/d +N jam (bawaan 4 jam, bisa diatur per habit; dipotong sampai 23:59, tidak lewat tengah malam).
//   • Sebelum jam jadwal  → belum bisa dicentang ("Belum waktunya").
//   • Lewat jendela       → terkunci untuk hari itu.
//   • Habit "Dzikir Waktu" tetap wajib tuntaskan dzikir dulu (buka panel Dzikir).
// Tanggal lampau tidak dikunci. Un-check selalu bebas (tidak lewat gerbang ini).
const WS_HABIT_WINDOW_MIN = 240; // durasi BAWAAN (4 jam) kalau habit belum punya pengaturan sendiri
// Durasi jendela per habit (menit). Habit Dzikir Waktu bisa punya batas sendiri lewat field `windowMin`
// (diatur di form habit). Nilai tidak valid / kosong → pakai bawaan 240 menit.
function _wsWinMin(m) {
  const v = Number(m);
  return (isFinite(v) && v >= 15 && v <= 1440) ? Math.round(v) : WS_HABIT_WINDOW_MIN;
}

function _wsTodayStr() {
  const n = new Date();
  return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
}

function _wsToast(msg) {
  try {
    const old = document.getElementById('_ws_gate_toast');
    if (old) old.remove();
    const t = document.createElement('div');
    t.id = '_ws_gate_toast';
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483000;' +
      'max-width:min(92vw,420px);background:#3B2F2A;color:#fff;padding:11px 16px;border-radius:12px;' +
      'font:600 12.5px/1.45 sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.28);text-align:center;';
    document.body.appendChild(t);
    setTimeout(() => { try { t.remove(); } catch (e) {} }, 3600);
  } catch (e) {}
}

// Apakah habit ini kategori "Dzikir Waktu"? (jendela 4 jam HANYA berlaku untuk kategori ini)
function _wsIsDzikirHabitId(notifId) {
  try {
    const id = String(notifId).startsWith('habit_') ? String(notifId) : 'habit_' + notifId;
    const raw = WorkspaceStorage.getItem('ws_habit_notifs');
    const h = raw ? JSON.parse(raw).find(x => x.id === id) : null;
    if (h) return !!h.isDzikirWaktu || h.category === 'Dzikir Waktu';
    const rawH = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
    const hh = rawH ? JSON.parse(rawH).find(x => x.id === id.replace(/^habit_/, '')) : null;
    return !!(hh && hh.category === 'Dzikir Waktu');
  } catch (e) { return false; }
}

function _wsHabitTimeState(notifId, dateStr) {
  try {
    if (!_wsIsDzikirHabitId(notifId)) return { state: 'na' };
    // Hari lampau → jendelanya sudah tutup, terkunci di hari tsb. Hari depan → belum waktunya.
    if (dateStr && dateStr < _wsTodayStr()) return { state: 'closed', startLabel: '', endLabel: '', pastDay: true };
    if (dateStr && dateStr > _wsTodayStr()) return { state: 'before', startLabel: '', endLabel: '', futureDay: true };
    const raw = WorkspaceStorage.getItem('ws_habit_notifs');
    if (!raw) return { state: 'na' };
    const id = String(notifId).startsWith('habit_') ? String(notifId) : 'habit_' + notifId;
    const h = JSON.parse(raw).find(x => x.id === id);
    if (!h || typeof h.timeVal !== 'number' || isNaN(h.timeVal)) return { state: 'na' };
    const start = h.timeVal;
    const end = Math.min(start + _wsWinMin(h.windowMin), 1440);
    const n = new Date();
    const nowMin = n.getHours() * 60 + n.getMinutes();
    const fmt = (m) => {
      const mm = Math.min(m, 1439);
      return String(Math.floor(mm / 60)).padStart(2, '0') + ':' + String(mm % 60).padStart(2, '0');
    };
    const state = nowMin < start ? 'before' : (nowMin >= end ? 'closed' : 'open');
    return { state, startLabel: fmt(start), endLabel: end >= 1440 ? '23:59' : fmt(end) };
  } catch (e) { return { state: 'na' }; }
}

// Return { blocked, reason: 'time' | 'dzikir' | null, label, message }
function _wsHabitGate(notifId, dateStr) {
  try {
    const t = _wsHabitTimeState(notifId, dateStr);
    if (t.pastDay) {
      return { blocked: true, reason: 'time', label: 'Terkunci',
        message: 'Dzikir di hari ini sudah lewat batas waktunya — habit ini terkunci untuk tanggal tersebut.' };
    }
    if (t.futureDay) {
      return { blocked: true, reason: 'time', label: 'Belum waktunya',
        message: 'Belum waktunya — habit dzikir ini belum bisa dicentang untuk tanggal yang akan datang.' };
    }
    if (t.state === 'before') {
      return { blocked: true, reason: 'time',
        label: 'Belum waktunya · buka ' + t.startLabel,
        message: 'Belum waktunya — habit ini baru bisa dicentang mulai ' + t.startLabel + ' (jendela ' + t.startLabel + '–' + t.endLabel + ').' };
    }
    if (t.state === 'closed') {
      return { blocked: true, reason: 'time',
        label: 'Terkunci hari ini',
        message: 'Waktu habis — jendela ' + t.startLabel + '–' + t.endLabel + ' sudah lewat, habit ini terkunci untuk hari ini.' };
    }
    if (typeof globalThis.wsIsDzikirLocked === 'function' && globalThis.wsIsDzikirLocked(notifId)) {
      return { blocked: true, reason: 'dzikir', label: 'Tuntaskan dzikir dulu', message: 'Tuntaskan dzikir dulu.' };
    }
    return { blocked: false, reason: null };
  } catch (e) { return { blocked: false, reason: null }; }
}

// Jalankan gerbang + beri feedback. Return false (lolos) atau 'time' / 'dzikir' (diblokir).
//   'time'   → toast pesan, aksi dibatalkan
//   'dzikir' → buka panel Dzikir, aksi dibatalkan
function _habitGateBlocksId(notifId, dateStr) {
  try {
    if (!notifId || !String(notifId).startsWith('habit_')) return false;
    const g = _wsHabitGate(notifId, dateStr);
    if (!g.blocked) return false;
    if (g.reason === 'dzikir') globalThis.dispatchEvent(new CustomEvent('ws-open-dzikir'));
    else _wsToast(g.message);
    return g.reason;
  } catch (e) { return false; }
}

// ── Gerbang GESER jadwal habit Dzikir Waktu (drag di Daily N & tombol "Jadwal Ulang") ──
// HANYA MEMBACA data — tidak pernah menulis apa pun. Return { blocked, message }.
// Aturan: jadwal habit dzikir hanya boleh diubah SELAMA jendela 4 jam HARI INI belum mulai
// dan belum dicentang/ditandai. Kalau jendela sedang berjalan / sudah tutup / sudah dicentang
// → ditolak, supaya jendela tidak bisa "dibuka lagi" dengan menggeser jam.
//   occurDate : tanggal kemunculan yang digeser (drag) — tanggal lampau ditolak
//   scope     : 'this' (override 1 tanggal) | 'following' (ubah jadwal default → ikut geser hari ini)
// Override untuk tanggal MENDATANG ('this') tetap bebas karena tidak menyentuh jendela hari ini.
function _wsHabitRescheduleGate(notifId, occurDate, scope) {
  try {
    if (!_wsIsDzikirHabitId(notifId)) return { blocked: false };
    const id = String(notifId).startsWith('habit_') ? String(notifId) : 'habit_' + notifId;
    const today = _wsTodayStr();
    if (occurDate && occurDate < today) {
      return { blocked: true, message: 'Habit dzikir di tanggal yang sudah lewat tidak bisa digeser.' };
    }
    const affectsToday = (occurDate === today) || scope === 'following';
    if (!affectsToday) return { blocked: false };

    // Sudah dicentang / ditandai hari ini → jadwal dikunci
    try {
      const raw = WorkspaceStorage.getItem('ws_notif_action_status');
      const st = raw ? JSON.parse(raw) : {};
      if (st[today] && st[today][id]) {
        return { blocked: true, message: 'Habit dzikir ini sudah dicentang/ditandai hari ini — jadwalnya tidak bisa digeser lagi.' };
      }
    } catch (e) {}

    const t = _wsHabitTimeState(id); // keadaan HARI INI
    if (t.state === 'open') {
      return { blocked: true, message: 'Jendela dzikir ini sedang berjalan (' + t.startLabel + '–' + t.endLabel + ') — jadwalnya tidak bisa digeser.' };
    }
    if (t.state === 'closed') {
      return { blocked: true, message: 'Jendela dzikir ini sudah tutup (' + t.startLabel + '–' + t.endLabel + ') — terkunci untuk hari ini, jadwalnya tidak bisa digeser.' };
    }
    return { blocked: false };
  } catch (e) { return { blocked: false }; }
}
globalThis.wsHabitRescheduleGate = _wsHabitRescheduleGate;

globalThis.wsHabitGate = _wsHabitGate;
globalThis.wsHabitTimeState = _wsHabitTimeState;
globalThis.wsHabitGateAct = _habitGateBlocksId;
globalThis.wsToast = _wsToast;

// ── Helper: kumpulkan semua reminder (habit + manual + task plan) yang aktif pada tanggal tertentu ──
function _collectReminderBaseForDate(dateStr) {
  const base = [];
  // Kumpulkan habit yang diliburkan (skipDays) pada tanggal ini lebih dulu, supaya
  // habit yang sengaja di-Libur-kan (dari popup, panel notif, atau Habit Tracker)
  // TIDAK ikut dianggap "kelewat" untuk tanggal tsb — konsisten dengan Daily N yang
  // sudah menyembunyikan block-nya via skipDays juga. Tanpa filter ini, snapshot
  // "Terlewat" & streak counter tetap menganggap habit itu missed walau sudah libur.
  let skippedHabitIds = new Set();
  try {
    const rawHabits = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
    if (rawHabits) {
      JSON.parse(rawHabits).forEach(h => {
        if (Array.isArray(h.skipDays) && h.skipDays.includes(dateStr)) skippedHabitIds.add(h.id);
      });
    }
  } catch(e) {}
  try {
    const raw = WorkspaceStorage.getItem('ws_habit_notifs');
    if (raw) JSON.parse(raw).forEach(h => {
      const habitId = h.habitId || String(h.id).replace(/^habit_/, '');
      if (skippedHabitIds.has(habitId)) return; // sedang libur pada tanggal ini, jangan hitung kelewat
      if (!base.find(b => b.id === h.id))
        base.push({ id: h.id, title: h.title, subtitle: h.subtitle || 'Habit harian', time: h.time, type: 'habit', color: h.color });
    });
  } catch(e) {}
  try {
    const raw = WorkspaceStorage.getItem('ws_manual_notifs');
    if (raw) JSON.parse(raw).filter(m => reminderOccursOnDate(m, dateStr) && !isDailyBlockReminder(m)).forEach(m => {
      if (!base.find(b => b.id === m.id))
        base.push({ id: m.id, title: m.title, subtitle: m.subtitle || 'Pengingat manual', time: m.time, endTime: m.endTime || null, type: 'manual' });
    });
  } catch(e) {}
  // Task Plan hari itu yang punya waktu -> ikut dihitung
  try {
    const raw = WorkspaceStorage.getItem('personal_workspace_job_plans');
    if (raw) JSON.parse(raw).filter(p => p.date === dateStr && p.time).forEach(p => {
      const id = 'taskplan-' + p.id;
      if (base.find(b => b.id === id)) return;
      const timeLabel = p.timeEnd ? p.time + ' – ' + p.timeEnd : p.time;
      base.push({ id, title: p.tasks, subtitle: 'Task Plan · ' + (p.category || 'Umum'), time: timeLabel, type: 'taskplan' });
    });
  } catch(e) {}
  return base;
}

// ── Helper: ambil notif belum dikerjakan dari hari tertentu ──
function _snapshotMissedForDate(dateStr) {
  try {
    const statusRaw = WorkspaceStorage.getItem('ws_notif_action_status');
    const actionStatus = statusRaw ? JSON.parse(statusRaw) : {};
    const status = actionStatus[dateStr] || {};
    const base = _collectReminderBaseForDate(dateStr);
    return base.filter(n => !status[n.id]);
  } catch(e) { return []; }
}

// ══════════════════════════════════════════════════════════════════════════
// ── Rentetan hari berturut-turut satu pengingat kelewat (didiemin ATAU
//    ditandai missed sama-sama dihitung) — kalau sampai 3 hari (lalu kelipatan
//    3 berikutnya) → antre popup "perlu dijadwal ulang".
// ══════════════════════════════════════════════════════════════════════════
function _getMissStreakStore() {
  try {
    const raw = WorkspaceStorage.getItem('ws_reminder_miss_streak');
    return raw ? JSON.parse(raw) : {};
  } catch(e) { return {}; }
}
function _saveMissStreakStore(store) {
  try { WorkspaceStorage.setItem('ws_reminder_miss_streak', JSON.stringify(store)); } catch(e) {}
}
function _prevDateStr(dateStr) {
  try {
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() - 1);
    return d.toISOString().slice(0, 10);
  } catch(e) { return dateStr; }
}
function _getRescheduleAlertQueue() {
  try {
    const raw = WorkspaceStorage.getItem('ws_reminder_reschedule_alerts');
    return raw ? JSON.parse(raw) : [];
  } catch(e) { return []; }
}
function _saveRescheduleAlertQueue(q) {
  try { WorkspaceStorage.setItem('ws_reminder_reschedule_alerts', JSON.stringify(q)); } catch(e) {}
}
function _queueRescheduleAlert(id, entry) {
  const q = _getRescheduleAlertQueue();
  const idx = q.findIndex(a => a.id === id);
  const item = { id, title: entry.title, subtitle: entry.subtitle, streakCount: entry.count };
  if (idx !== -1) q[idx] = item; else q.push(item);
  _saveRescheduleAlertQueue(q);
}
function _dequeueRescheduleAlert(id) {
  const q = _getRescheduleAlertQueue().filter(a => a.id !== id);
  _saveRescheduleAlertQueue(q);
}

// ══════════════════════════════════════════════════════════════════════════
// ── Jadwal Ulang (missed panel / popup / halaman Tugas Terlewat) — DISATUKAN
//    supaya perilakunya sama persis dengan penjadwalan manual di halaman
//    masing-masing (Daily N / Habit Tracker / Job Logbook), bukan cuma bikin
//    entri "Pengingat manual" generik yang lepas dari sumber aslinya.
// ══════════════════════════════════════════════════════════════════════════

// Habit → update jadwal default di Habit Tracker (aesthetic_habit_tracker_habits),
// sama seperti "Pindah jam habit" / drag-reschedule scope "seterusnya" di Daily N.
function _rescheduleHabitById(rawId, newTime) {
  try {
    const habitId = String(rawId).replace(/^habit_/, '');
    const raw = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
    const habits = raw ? JSON.parse(raw) : [];
    const idx = habits.findIndex(h => String(h.id) === String(habitId));
    if (idx === -1) return false;
    habits[idx] = { ...habits[idx], timeSchedule: newTime };
    WorkspaceStorage.setItem('aesthetic_habit_tracker_habits', JSON.stringify(habits));
    // Sinkronkan juga ws_habit_notifs supaya panel notif hari ini langsung ikut waktu baru
    try {
      const notifRaw = WorkspaceStorage.getItem('ws_habit_notifs');
      const notifs = notifRaw ? JSON.parse(notifRaw) : [];
      const nIdx = notifs.findIndex(n => String(n.id) === String(rawId) || String(n.habitId) === String(habitId));
      if (nIdx !== -1) {
        const [hh, mm] = newTime.split(':').map(Number);
        notifs[nIdx] = { ...notifs[nIdx], time: newTime, timeVal: hh * 60 + (mm || 0) };
        WorkspaceStorage.setItem('ws_habit_notifs', JSON.stringify(notifs));
      }
    } catch(e) {}
    window.dispatchEvent(new CustomEvent('ws-habit-time-updated'));
    return true;
  } catch(e) { return false; }
}

// Task Plan → update tanggal & jam langsung di personal_workspace_job_plans,
// sama seperti drag-reschedule Task Plan di Daily N (localApplyTaskDragReschedule).
function _rescheduleTaskPlanById(rawId, newDate, newTime) {
  try {
    const planId = String(rawId).replace(/^taskplan-/, '');
    const raw = WorkspaceStorage.getItem('personal_workspace_job_plans');
    const plans = raw ? JSON.parse(raw) : [];
    const idx = plans.findIndex(p => String(p.id) === String(planId));
    if (idx === -1) return false;
    // Pertahankan durasi lama (kalau ada jam selesai) supaya rentang jamnya ikut geser
    let newTimeEnd = plans[idx].timeEnd || null;
    if (plans[idx].time && plans[idx].timeEnd) {
      const [sh, sm] = plans[idx].time.split(':').map(Number);
      const [eh, em] = plans[idx].timeEnd.split(':').map(Number);
      const durMin = Math.max(0, (eh * 60 + em) - (sh * 60 + sm));
      const [nh, nm] = newTime.split(':').map(Number);
      const endMin = Math.min(1439, nh * 60 + nm + durMin);
      newTimeEnd = String(Math.floor(endMin / 60)).padStart(2, '0') + ':' + String(endMin % 60).padStart(2, '0');
    }
    plans[idx] = { ...plans[idx], date: newDate, time: newTime, timeEnd: newTimeEnd };
    WorkspaceStorage.setItem('personal_workspace_job_plans', JSON.stringify(plans));
    window.dispatchEvent(new CustomEvent('ws-plans-updated'));
    window.dispatchEvent(new CustomEvent('ws-job-plans-updated'));
    return true;
  } catch(e) { return false; }
}

// Pengingat manual → tetap tulis ke ws_manual_notifs, TAPI kalau seri-nya berulang
// jangan hapus total serinya (bug lama) — cukup kecualikan tanggal asal & tambah
// entri baru khusus tanggal target, sama seperti drag-reschedule scope "hari ini
// saja" di Daily N. Kalau non-berulang (atau tidak ketemu di ws_manual_notifs sama
// sekali), perilakunya seperti sebelumnya: ganti total entrinya.
function _rescheduleManualById(rawId, newDate, newTime, extra) {
  extra = extra || {};
  try {
    const raw = WorkspaceStorage.getItem('ws_manual_notifs');
    let manuals = raw ? JSON.parse(raw) : [];
    const oldEntry = manuals.find(m => m.id === rawId);
    const [hh, mm] = newTime.split(':').map(Number);
    const timeVal = hh * 60 + (mm || 0);
    const newId = 'manual_' + Date.now();
    const isRecurring = !!(oldEntry && oldEntry.recurrence && oldEntry.recurrence !== 'none');

    if (isRecurring) {
      const idx = manuals.findIndex(m => m.id === rawId);
      if (extra.sourceDate && idx !== -1) {
        const excluded = Array.isArray(manuals[idx].excludedDates) ? [...manuals[idx].excludedDates] : [];
        if (!excluded.includes(extra.sourceDate)) excluded.push(extra.sourceDate);
        manuals[idx] = { ...manuals[idx], excludedDates: excluded };
      }
      manuals.push({
        ...oldEntry,
        id: newId,
        title: extra.title || oldEntry.title,
        subtitle: extra.subtitle || oldEntry.subtitle || 'Pengingat manual',
        time: newTime,
        timeVal,
        date: newDate,
        endDate: newDate,
        recurrence: 'none',
        customRecurrence: null,
        excludedDates: [],
        isManual: true,
        isHabit: false,
      });
    } else {
      manuals = manuals.filter(m => m.id !== rawId);
      manuals.push({
        ...(oldEntry || {}),
        id: newId,
        title: extra.title || (oldEntry && oldEntry.title),
        subtitle: extra.subtitle || (oldEntry && oldEntry.subtitle) || 'Pengingat manual',
        time: newTime,
        timeVal,
        date: newDate,
        endDate: null,
        recurrence: 'none',
        excludedDates: [],
        isManual: true,
        isHabit: false,
      });
    }
    WorkspaceStorage.setItem('ws_manual_notifs', JSON.stringify(manuals));
    window.dispatchEvent(new CustomEvent('ws-manual-notif-updated'));
    return true;
  } catch(e) { return false; }
}

// Router utama — dipanggil dari ketiga tempat "Jadwal Ulang" (popup, panel Terlewat,
// halaman Tugas Terlewat) supaya hasilnya identik dengan penjadwalan manual langsung
// di halaman masing-masing.
function _routeReschedule(item, newDate, newTime, extra) {
  if (item && (item.isHabit || item.type === 'habit')) {
    // Habit Dzikir Waktu: ubah jadwal default ikut menggeser jendela hari ini → cek gerbang dulu.
    // Kalau ditolak: tidak ada yang ditulis ke storage, hanya toast.
    const _g = _wsHabitRescheduleGate(item.id, _wsTodayStr(), 'following');
    if (_g.blocked) { _wsToast(_g.message); return { ok: false, kind: 'habit', blocked: true }; }
    return { ok: _rescheduleHabitById(item.id, newTime), kind: 'habit' };
  }
  if (item && (item.isTaskPlan || item.type === 'taskplan')) return { ok: _rescheduleTaskPlanById(item.id, newDate, newTime), kind: 'taskplan' };
  return { ok: _rescheduleManualById(item.id, newDate, newTime, extra), kind: 'manual' };
}
// Tambah 1 hari "kelewat" (dipanggil dari tombol Missed / snapshot rollover harian).
// Konsisten dipanggil berkali-kali untuk tanggal yang sama tanpa dobel hitung.
function _bumpReminderMissStreak(id, dateStr, meta) {
  const store = _getMissStreakStore();
  const prevEntry = store[id];
  let count;
  if (prevEntry && prevEntry.lastMissDate === dateStr) {
    count = prevEntry.count; // sudah dihitung buat tanggal ini, jangan dobel
  } else if (prevEntry && prevEntry.lastMissDate === _prevDateStr(dateStr)) {
    count = prevEntry.count + 1; // masih berturut-turut dari hari sebelumnya
  } else {
    count = 1; // rentetan baru mulai
  }
  const justHitMultipleOf3 = count >= 3 && count % 3 === 0 &&
    !(prevEntry && prevEntry.lastAlertedCount === count);
  const nextEntry = {
    count,
    lastMissDate: dateStr,
    title: (meta && meta.title) || (prevEntry && prevEntry.title) || '',
    subtitle: (meta && meta.subtitle) || (prevEntry && prevEntry.subtitle) || '',
    lastAlertedCount: justHitMultipleOf3 ? count : (prevEntry ? prevEntry.lastAlertedCount : undefined)
  };
  store[id] = nextEntry;
  _saveMissStreakStore(store);
  if (justHitMultipleOf3) _queueRescheduleAlert(id, nextEntry);
  return nextEntry;
}
// Putus rentetan (dipanggil saat reminder akhirnya dikerjakan / dijadwal ulang)
function _resetReminderMissStreak(id) {
  const store = _getMissStreakStore();
  if (store[id]) {
    delete store[id];
    _saveMissStreakStore(store);
  }
  _dequeueRescheduleAlert(id);
}
// Update rentetan buat semua reminder yang aktif di tanggal tertentu (dipanggil saat rollover hari)
function _updateMissStreaksForDate(dateStr) {
  try {
    const statusRaw = WorkspaceStorage.getItem('ws_notif_action_status');
    const actionStatus = statusRaw ? JSON.parse(statusRaw) : {};
    const status = actionStatus[dateStr] || {};
    // Habit yang libur (skipDays) pada tanggal ini sudah dikeluarkan dari `base` oleh
    // _collectReminderBaseForDate, jadi tidak ikut dihitung kelewat di bawah. Tapi
    // rentetannya juga perlu diputus di sini (bukan cuma dibiarkan/frozen), supaya
    // konsisten dengan tombol Libur manual yang selalu me-reset streak.
    try {
      const rawHabits = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
      const habits = rawHabits ? JSON.parse(rawHabits) : [];
      habits.forEach(h => {
        if (Array.isArray(h.skipDays) && h.skipDays.includes(dateStr)) {
          _resetReminderMissStreak('habit_' + h.id);
        }
      });
    } catch(e) {}
    const base = _collectReminderBaseForDate(dateStr);
    base.forEach(n => {
      if (status[n.id] === true) {
        // Sudah dikerjakan hari itu → putus rentetan
        _resetReminderMissStreak(n.id);
      } else {
        // Tidak dikerjakan sama sekali (didiemin) ATAU ditandai missed → tetap dihitung kelewat
        _bumpReminderMissStreak(n.id, dateStr, { title: n.title, subtitle: n.subtitle });
      }
    });
  } catch(e) {}
}

// ── Sinkronkan log "Terlewat" dengan Task Plan / Pengingat Manual / Habit yang mungkin
//    sudah diubah tanggal/jam/judulnya (termasuk lewat drag-reschedule di Daily N).
//    Snapshot "Terlewat" itu statis (diambil sekali saat rollover hari), jadi kalau
//    setelahnya item-nya dipindah ke tanggal/jam lain (atau dihapus), entry lama di sini
//    perlu ikut disesuaikan — bukan nyangkut nampilin data basi seolah masih kelewat.
//    - Item sudah dihapus                                    → buang dari log
//    - Sudah dipindah ke tanggal lain (taskplan.date berubah / manual tidak lagi occur
//      di entry.date)                                        → buang dari entry tanggal
//      LAMA ini (item-nya jadi urusan tanggal barunya, bukan tanggal ini lagi)
//    - Judul / jam berubah tapi tanggalnya masih sama         → update di log biar tidak basi
function _reconcileMissedTaskPlans(log) {
  if (!Array.isArray(log) || log.length === 0) return log;

  let plans = [];
  try {
    const raw = WorkspaceStorage.getItem('personal_workspace_job_plans');
    plans = raw ? JSON.parse(raw) : [];
  } catch(e) { plans = []; }
  const planById = {};
  plans.forEach(p => { planById[p.id] = p; });

  let manuals = [];
  try {
    const raw = WorkspaceStorage.getItem('ws_manual_notifs');
    manuals = raw ? JSON.parse(raw) : [];
  } catch(e) { manuals = []; }
  const manualById = {};
  manuals.forEach(m => { manualById[m.id] = m; });

  let habits = [];
  try {
    const raw = WorkspaceStorage.getItem('ws_habit_notifs');
    habits = raw ? JSON.parse(raw) : [];
  } catch(e) { habits = []; }
  const habitById = {};
  habits.forEach(h => { habitById[h.id] = h; });

  let changed = false;
  const next = log.map(entry => {
    const tasks = entry.tasks.map(t => {
      if (t.type === 'taskplan') {
        const planId = String(t.id).replace(/^taskplan-/, '');
        const plan = planById[planId];
        if (!plan) return null; // sudah dihapus dari Logbook
        if (plan.date !== entry.date) return null; // sudah dipindah ke tanggal lain
        const currentTitle = plan.tasks;
        const currentSubtitle = 'Task Plan · ' + (plan.category || 'Umum');
        if ((currentTitle && currentTitle !== t.title) || currentSubtitle !== t.subtitle) {
          changed = true;
          return { ...t, title: currentTitle || t.title, subtitle: currentSubtitle };
        }
        return t;
      }

      if (t.type === 'manual') {
        const m = manualById[t.id];
        if (!m) return null; // sudah dihapus
        // Sudah dijadwal ulang (drag di Daily N / modal) sehingga tidak lagi jatuh
        // di tanggal entry ini → bukan lagi kelewat untuk tanggal lama.
        if (isDailyBlockReminder(m)) return null; // Daily Block bukan aksi → buang dari log terlewat lama
        if (!reminderOccursOnDate(m, entry.date)) return null;
        const currentTitle = m.title;
        const currentSubtitle = m.subtitle || 'Pengingat manual';
        const currentTime = m.endTime ? m.time + ' – ' + m.endTime : m.time;
        if ((currentTitle && currentTitle !== t.title) || currentSubtitle !== t.subtitle || currentTime !== t.time) {
          changed = true;
          return { ...t, title: currentTitle || t.title, subtitle: currentSubtitle, time: currentTime };
        }
        return t;
      }

      if (t.type === 'habit') {
        const h = habitById[t.id];
        if (!h) return null; // habit sudah dihapus / dinonaktifkan
        const currentTitle = h.title;
        const currentSubtitle = h.subtitle || 'Habit harian';
        if ((currentTitle && currentTitle !== t.title) || currentSubtitle !== t.subtitle || h.time !== t.time) {
          changed = true;
          return { ...t, title: currentTitle || t.title, subtitle: currentSubtitle, time: h.time };
        }
        return t;
      }

      return t;
    });
    const filteredTasks = tasks.filter(Boolean);
    if (filteredTasks.length !== entry.tasks.length) changed = true;
    return { ...entry, tasks: filteredTasks };
  }).filter(entry => entry.tasks.length > 0);

  if (changed || next.length !== log.length) {
    try { WorkspaceStorage.setItem('ws_missed_tasks', JSON.stringify(next)); } catch(e) {}
  }
  return next;
}

// ── Bersihkan log "Terlewat" dari task habit yang sebenarnya sedang libur (skipDays)
//    pada tanggal entry tsb. Dipakai saat memuat ws_missed_tasks supaya entry LAMA yang
//    kebetulan disimpan sebelum di-Libur-kan (atau snapshot rollover yang belum sempat
//    difilter) tetap ikut sinkron dan hilang dari daftar Terlewat, konsisten dengan
//    block-nya yang sudah hilang di Daily N & Habit Tracker.
function _filterSkippedFromMissedLog(log) {
  if (!Array.isArray(log) || log.length === 0) return log;
  let habits = [];
  try {
    const rawHabits = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
    habits = rawHabits ? JSON.parse(rawHabits) : [];
  } catch(e) { habits = []; }
  const isSkippedOn = (taskId, dateStr) => {
    const habitId = String(taskId).replace(/^habit_/, '');
    const h = habits.find(x => x.id === habitId);
    return !!(h && Array.isArray(h.skipDays) && h.skipDays.includes(dateStr));
  };
  return log
    .map(entry => ({
      ...entry,
      tasks: entry.tasks.filter(t => !(t.type === 'habit' && isSkippedOn(t.id, entry.date)))
    }))
    .filter(entry => entry.tasks.length > 0);
}

// ── Simpan snapshot missed tasks untuk satu hari tertentu ──
function saveMissedTasksSnapshot(yesterdayStr) {
  // Update rentetan kelewat berturut-turut lebih dulu, sebelum snapshot log missed biasa
  _updateMissStreaksForDate(yesterdayStr);
  const missed = _snapshotMissedForDate(yesterdayStr);
  if (missed.length === 0) return;
  try {
    const raw = WorkspaceStorage.getItem('ws_missed_tasks');
    let log = raw ? JSON.parse(raw) : [];
    const idx = log.findIndex(e => e.date === yesterdayStr);
    if (idx !== -1) { log[idx].tasks = missed; }
    else { log.unshift({ date: yesterdayStr, tasks: missed }); }
    if (log.length > 60) log = log.slice(0, 60);
    WorkspaceStorage.setItem('ws_missed_tasks', JSON.stringify(log));
  } catch(e) {}
}

const NotificationPanel = {
  template: `
    <transition name="notif-panel-slide">
      <div v-if="show" class="notif-panel-overlay" @click.self="$emit('close')">
        <div class="notif-panel">

          <!-- Header -->
          <div class="notif-panel-header">
            <div style="display:flex; align-items:center; gap:10px;">
              <div class="notif-header-icon">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
              </div>
              <div>
                <div class="notif-panel-title">Notifikasi</div>
                <div class="notif-panel-date">{{ todayLabel }}</div>
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              <!-- See All → buka Google Calendar -->
              <button class="notif-see-all-btn" @click="goToCalendar" title="Lihat di Google Calendar">
                See All
              </button>
              <button class="notif-close-btn" @click="$emit('close')" aria-label="Tutup notifikasi">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
          </div>

          <!-- Toggle Notifikasi Background (Web Push) -->
          <div style="border-bottom: 1px solid var(--color-sand, #D6CEC5);">
            <!-- Toggle Header -->
            <button
              @click="showPushSettings = !showPushSettings"
              style="width:100%; display:flex; align-items:center; justify-content:space-between; padding:10px 16px; background:none; border:none; cursor:pointer; font-family:inherit;">
              <div style="display:flex; align-items:center; gap:8px;">
                <div style="width:26px; height:26px; background:var(--color-terracotta,#D67B52); border-radius:8px; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
                </div>
                <span style="font-size:12px; font-weight:700; color:var(--text-dark); letter-spacing:0.3px;">Pengaturan Notifikasi</span>
              </div>
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="var(--text-muted)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"
                :style="{ transform: showPushSettings ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.25s' }">
                <polyline points="6 9 12 15 18 9"/>
              </svg>
            </button>
            <!-- Collapsible Content -->
            <transition name="notif-settings-slide">
              <div v-if="showPushSettings" style="padding: 0 16px 14px;">
                <push-notif-toggle></push-notif-toggle>
              </div>
            </transition>
          </div>

          <!-- Tabs -->
          <div class="notif-tabs">
            <button class="notif-tab" :class="{ active: activeTab === 'today' }" @click="activeTab = 'today'">
              Hari Ini
              <span v-if="totalUnread > 0" class="notif-tab-badge">{{ totalUnread }}</span>
            </button>
            <button class="notif-tab" :class="{ active: activeTab === 'missed' }" @click="activeTab = 'missed'; loadMissedLog()">
              Terlewat
              <span v-if="totalMissedCount > 0" class="notif-tab-badge notif-tab-badge-red">{{ totalMissedCount }}</span>
            </button>
          </div>

          <!-- Body -->
          <div class="notif-panel-body">

            <!-- ══════════════════════════════
                 TAB: HARI INI
            ══════════════════════════════ -->
            <template v-if="activeTab === 'today'">

            <!-- ══ SECTION 3 SLOT WAKTU: PAGI / SIANG / MALAM ══ -->
            <div v-if="mergedTodayPanelItems.length === 0" class="notif-empty">
              <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="color:var(--color-sand); margin-bottom:6px;"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
              <span>Tidak ada agenda hari ini</span>
            </div>

            <!-- ══ SECTION: INGAT HARI INI (item tanpa jam spesifik) ══ -->
            <div v-if="noTimeItems.length > 0" style="margin-bottom:6px; border-radius:10px; overflow:visible; border:1px solid var(--color-sand);">
              <button @click="openSlotNoTime = !openSlotNoTime"
                style="width:100%; display:flex; align-items:center; justify-content:space-between; padding:9px 12px; background:rgba(163,177,138,0.12); border:none; cursor:pointer; font-family:inherit; border-radius:10px;">
                <div style="display:flex; align-items:center; gap:9px;">
                  <div style="width:28px; height:28px; background:var(--color-sage, #A3B18A); border-radius:8px; display:flex; align-items:center; justify-content:center; flex-shrink:0; color:#fff;">
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>
                  </div>
                  <div style="text-align:left;">
                    <div style="font-size:11.5px; font-weight:700; color:var(--text-dark); letter-spacing:0.2px;">Ingat Hari Ini</div>
                    <div style="font-size:10px; color:var(--text-muted); margin-top:1px;">Tanpa jam tertentu</div>
                  </div>
                </div>
                <div style="display:flex; align-items:center; gap:6px;">
                  <span v-if="noTimeUndoneCount > 0"
                    style="font-size:10px; font-weight:700; padding:1px 7px; border-radius:10px; background:var(--color-sand); color:var(--text-dark);">
                    {{ noTimeUndoneCount }}
                  </span>
                  <span v-else-if="noTimeItems.length > 0" style="font-size:10px; color:var(--text-muted); opacity:0.55;">✓ semua selesai</span>
                  <span style="color:var(--text-muted);" :style="{ transform: openSlotNoTime ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.22s', display:'inline-flex' }">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                  </span>
                </div>
              </button>
              <transition name="notif-slot-slide">
                <div v-if="openSlotNoTime">
                  <template v-for="slot in [noTimeItems]" :key="'slotNoTime'">
              <template v-for="entry in slot" :key="entry.key">
                <!-- ═ INFO ITEM ═ -->
                <template v-if="entry.kind === 'info'">
                  <div v-if="entry.item.hasTime"
                       class="notif-item notif-item-info notif-item-clickable"
                       style="border-left: 2.5px solid var(--color-terracotta, #D67B52);"
                       @click="handleInfoClick(entry.item)">
                    <div class="notif-item-icon notif-icon-task">
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                    </div>
                    <div class="notif-item-content">
                      <div class="notif-item-title" :style="entry.item.done ? 'text-decoration: line-through; opacity: 0.55;' : ''">{{ entry.item.title }}</div>
                      <div class="notif-item-sub">{{ entry.item.subtitle }}</div>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; flex-shrink:0;">
                      <span class="notif-time-badge"><span v-for="(ln, li) in timeLines(entry.item.time)" :key="li" class="ws-time-line">{{ ln }}</span></span>
                      <span v-if="entry.item.badge" class="notif-badge" :class="'notif-badge-' + entry.item.badgeColor" style="margin-top:2px;">{{ entry.item.badge }}</span>
                    </div>
                  </div>
                  <div v-else
                       class="notif-item notif-item-info notif-item-clickable"
                       @click="handleInfoClick(entry.item)">
                    <div class="notif-item-icon" :class="'notif-icon-' + entry.item.type">
                      <svg v-if="entry.item.type === 'task'" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                      <svg v-else-if="entry.item.type === 'content-today'" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
                      <svg v-else viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                    </div>
                    <div class="notif-item-content">
                      <div class="notif-item-title" :style="entry.item.done ? 'text-decoration: line-through; opacity: 0.55;' : ''">{{ entry.item.title }}</div>
                      <div class="notif-item-sub">{{ entry.item.subtitle }}</div>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; flex-shrink:0;">
                      <span v-if="entry.item.badge" class="notif-badge" :class="'notif-badge-' + entry.item.badgeColor">{{ entry.item.badge }}</span>
                      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-muted); margin-top: 2px;"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                    </div>
                  </div>
                </template>
                <!-- ═ PENGINGAT ITEM ═ -->
                <div v-else
                     class="notif-item notif-item-action"
                     :class="{ 'notif-item-done': entry.item.done, 'notif-item-missed': entry.item.missed, 'notif-item-locked': !entry.item.done && !entry.item.missed && entry.item.lockedAny }"
                     :title="entry.item.missed ? 'Ditandai missed — klik untuk batalkan' : (entry.item.done ? 'Klik untuk batalkan (tandai belum selesai)' : (entry.item.timeLocked ? entry.item.timeLockMessage : (entry.item.isDzikirWaktu && entry.item.dzikirLocked ? 'Dzikir untuk waktu ini belum tuntas — klik untuk buka Dzikir Counter' : 'Klik untuk tandai selesai')))"
                     @click="handleActionClick(entry.item)">
                  <div class="notif-item-icon" :class="entry.item.missed ? 'notif-icon-missed' : (entry.item.done ? 'notif-icon-done' : 'notif-icon-action')" :style="entry.item.isHabit && !entry.item.done && !entry.item.missed ? { backgroundColor: entry.item.color + '22', border: '1.5px solid ' + entry.item.color + '55' } : {}">
                    <svg v-if="entry.item.missed" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#EF4444" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    <svg v-else-if="entry.item.done" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                    <svg v-else-if="entry.item.lockedAny" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#B91C1C" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                    <svg v-else-if="entry.item.isHabit" viewBox="0 0 24 24" width="14" height="14" fill="none" :stroke="entry.item.color" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 6.07V6a3 3 0 0 1 6 0v.07a3.5 3.5 0 0 1 3.24 5.61A4 4 0 0 1 16 19Z"/><path d="M12 19v3"/></svg>
                    <svg v-else viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                  </div>
                  <div class="notif-item-content">
                    <div class="notif-item-title" :style="entry.item.missed ? 'text-decoration: line-through; text-decoration-color: #EF4444; text-decoration-thickness: 2px; color: #B91C1C; opacity: 0.8;' : (entry.item.done ? 'text-decoration: line-through; opacity: 0.55;' : (entry.item.lockedAny ? 'opacity: 0.65;' : ''))">{{ entry.item.title }}</div>
                    <div class="notif-item-sub" style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                      <span v-if="!entry.item.done && entry.item.lockedAny" style="display: inline-flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 10px; background: #fef2f2; color: #b91c1c; border: 1px solid #fca5a5;">
                        <svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                        {{ entry.item.timeLocked ? entry.item.timeLockLabel : 'Tuntaskan dzikir dulu' }}
                      </span>
                      <span v-else-if="entry.item.isHabit && !entry.item.done" style="display: inline-flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 10px; background: #f0fdf4; color: #16a34a; border: 1px solid #86efac;">
                        <svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 6.07V6a3 3 0 0 1 6 0v.07a3.5 3.5 0 0 1 3.24 5.61A4 4 0 0 1 16 19Z"/><path d="M12 19v3"/></svg>
                        Habit
                      </span>
                      <span v-if="entry.item.isManual && !entry.item.done" style="display: inline-flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 10px; background: #fefce8; color: #a16207; border: 1px solid #fde68a;">
                        <svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        {{ manualCategoryLabel(entry.item) }}
                      </span>
                      <span v-if="entry.item.missed" style="color:#B91C1C; font-weight:700;">Ditandai missed <span style="opacity:0.65; font-weight:600;">· klik untuk batalkan</span></span>
                      <span v-else-if="entry.item.done">Sudah dikerjakan ✓ <span style="opacity:0.6;">· klik untuk batalkan</span></span>
                      <span v-else-if="!(entry.item.lockedAny)" style="white-space:pre-wrap;">{{ entry.item.subtitle }}</span>
                    </div>
                    <reminder-checklist-view :item-id="entry.item.id" :date="todayStr"></reminder-checklist-view>
                  </div>
                  <div class="notif-item-right">
                    <span class="notif-time-badge"><span v-for="(ln, li) in timeLines(entry.item.endTime ? entry.item.time + ' – ' + entry.item.endTime : entry.item.time)" :key="li" class="ws-time-line">{{ ln }}</span></span>
                    <svg v-if="!entry.item.done && entry.item.lockedAny" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#B91C1C" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" :title="entry.item.timeLocked ? entry.item.timeLockMessage : 'Terkunci — selesaikan dzikir dulu'"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                    <svg v-else-if="!entry.item.done" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-muted);"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                    <svg v-else viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-muted);" title="Klik untuk batalkan"><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5"/></svg>
                  </div>
                </div>
              </template>
                  </template>
                </div>
              </transition>
            </div>

            <!-- ══ SLOT: PAGI ══ -->
            <div style="margin-bottom:6px; border-radius:10px; overflow:visible; border:1px solid var(--color-sand);">
              <button @click="openSlotPagi = !openSlotPagi"
                style="width:100%; display:flex; align-items:center; justify-content:space-between; padding:9px 12px; background:rgba(221,161,94,0.08); border:none; cursor:pointer; font-family:inherit; border-radius:10px;">
                <div style="display:flex; align-items:center; gap:9px;">
                  <div style="width:28px; height:28px; background:var(--color-gold, #DDA15E); border-radius:8px; display:flex; align-items:center; justify-content:center; flex-shrink:0; color:#fff;">
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v8"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m8 6 4-4 4 4"/><path d="M16 18a4 4 0 0 0-8 0"/></svg>
                  </div>
                  <div style="text-align:left;">
                    <div style="font-size:11.5px; font-weight:700; color:var(--text-dark); letter-spacing:0.2px;">Pagi</div>
                    <div style="font-size:10px; color:var(--text-muted); margin-top:1px;">00:00 – 11:59</div>
                  </div>
                </div>
                <div style="display:flex; align-items:center; gap:6px;">
                  <span v-if="slotPagiUndoneCount > 0"
                    style="font-size:10px; font-weight:700; padding:1px 7px; border-radius:10px; background:var(--color-sand); color:var(--text-dark);">
                    {{ slotPagiUndoneCount }}
                  </span>
                  <span v-else style="font-size:10px; color:var(--text-muted); opacity:0.55;">{{ slotPagi.length > 0 ? '✓ semua selesai' : 'kosong' }}</span>
                  <span style="color:var(--text-muted);" :style="{ transform: openSlotPagi ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.22s', display:'inline-flex' }">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                  </span>
                </div>
              </button>
              <transition name="notif-slot-slide">
                <div v-if="openSlotPagi">
                  <div v-if="slotPagi.length === 0" class="notif-empty" style="padding:12px 0 10px;">
                    <span style="font-size:11.5px; color:var(--text-muted);">Tidak ada agenda</span>
                  </div>
                  <template v-for="slot in [slotPagi]" :key="'slotPagi'">
              <template v-for="entry in slot" :key="entry.key">
                <!-- ═ INFO ITEM ═ -->
                <template v-if="entry.kind === 'info'">
                  <div v-if="entry.item.hasTime"
                       class="notif-item notif-item-info notif-item-clickable"
                       style="border-left: 2.5px solid var(--color-terracotta, #D67B52);"
                       @click="handleInfoClick(entry.item)">
                    <div class="notif-item-icon notif-icon-task">
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                    </div>
                    <div class="notif-item-content">
                      <div class="notif-item-title" :style="entry.item.done ? 'text-decoration: line-through; opacity: 0.55;' : ''">{{ entry.item.title }}</div>
                      <div class="notif-item-sub">{{ entry.item.subtitle }}</div>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; flex-shrink:0;">
                      <span class="notif-time-badge"><span v-for="(ln, li) in timeLines(entry.item.time)" :key="li" class="ws-time-line">{{ ln }}</span></span>
                      <span v-if="entry.item.badge" class="notif-badge" :class="'notif-badge-' + entry.item.badgeColor" style="margin-top:2px;">{{ entry.item.badge }}</span>
                    </div>
                  </div>
                  <div v-else
                       class="notif-item notif-item-info notif-item-clickable"
                       @click="handleInfoClick(entry.item)">
                    <div class="notif-item-icon" :class="'notif-icon-' + entry.item.type">
                      <svg v-if="entry.item.type === 'task'" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                      <svg v-else-if="entry.item.type === 'content-today'" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
                      <svg v-else viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                    </div>
                    <div class="notif-item-content">
                      <div class="notif-item-title" :style="entry.item.done ? 'text-decoration: line-through; opacity: 0.55;' : ''">{{ entry.item.title }}</div>
                      <div class="notif-item-sub">{{ entry.item.subtitle }}</div>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; flex-shrink:0;">
                      <span v-if="entry.item.badge" class="notif-badge" :class="'notif-badge-' + entry.item.badgeColor">{{ entry.item.badge }}</span>
                      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-muted); margin-top: 2px;"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                    </div>
                  </div>
                </template>
                <!-- ═ PENGINGAT ITEM ═ -->
                <div v-else
                     class="notif-item notif-item-action"
                     :class="{ 'notif-item-done': entry.item.done, 'notif-item-missed': entry.item.missed, 'notif-item-locked': !entry.item.done && !entry.item.missed && entry.item.lockedAny }"
                     :title="entry.item.missed ? 'Ditandai missed — klik untuk batalkan' : (entry.item.done ? 'Klik untuk batalkan (tandai belum selesai)' : (entry.item.timeLocked ? entry.item.timeLockMessage : (entry.item.isDzikirWaktu && entry.item.dzikirLocked ? 'Dzikir untuk waktu ini belum tuntas — klik untuk buka Dzikir Counter' : 'Klik untuk tandai selesai')))"
                     @click="handleActionClick(entry.item)">
                  <div class="notif-item-icon" :class="entry.item.missed ? 'notif-icon-missed' : (entry.item.done ? 'notif-icon-done' : 'notif-icon-action')" :style="entry.item.isHabit && !entry.item.done && !entry.item.missed ? { backgroundColor: entry.item.color + '22', border: '1.5px solid ' + entry.item.color + '55' } : {}">
                    <svg v-if="entry.item.missed" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#EF4444" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    <svg v-else-if="entry.item.done" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                    <svg v-else-if="entry.item.lockedAny" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#B91C1C" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                    <svg v-else-if="entry.item.isHabit" viewBox="0 0 24 24" width="14" height="14" fill="none" :stroke="entry.item.color" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 6.07V6a3 3 0 0 1 6 0v.07a3.5 3.5 0 0 1 3.24 5.61A4 4 0 0 1 16 19Z"/><path d="M12 19v3"/></svg>
                    <svg v-else viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                  </div>
                  <div class="notif-item-content">
                    <div class="notif-item-title" :style="entry.item.missed ? 'text-decoration: line-through; text-decoration-color: #EF4444; text-decoration-thickness: 2px; color: #B91C1C; opacity: 0.8;' : (entry.item.done ? 'text-decoration: line-through; opacity: 0.55;' : (entry.item.lockedAny ? 'opacity: 0.65;' : ''))">{{ entry.item.title }}</div>
                    <div class="notif-item-sub" style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                      <span v-if="!entry.item.done && entry.item.lockedAny" style="display: inline-flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 10px; background: #fef2f2; color: #b91c1c; border: 1px solid #fca5a5;">
                        <svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                        {{ entry.item.timeLocked ? entry.item.timeLockLabel : 'Tuntaskan dzikir dulu' }}
                      </span>
                      <span v-else-if="entry.item.isHabit && !entry.item.done" style="display: inline-flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 10px; background: #f0fdf4; color: #16a34a; border: 1px solid #86efac;">
                        <svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 6.07V6a3 3 0 0 1 6 0v.07a3.5 3.5 0 0 1 3.24 5.61A4 4 0 0 1 16 19Z"/><path d="M12 19v3"/></svg>
                        Habit
                      </span>
                      <span v-if="entry.item.isManual && !entry.item.done" style="display: inline-flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 10px; background: #fefce8; color: #a16207; border: 1px solid #fde68a;">
                        <svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        {{ manualCategoryLabel(entry.item) }}
                      </span>
                      <span v-if="entry.item.missed" style="color:#B91C1C; font-weight:700;">Ditandai missed <span style="opacity:0.65; font-weight:600;">· klik untuk batalkan</span></span>
                      <span v-else-if="entry.item.done">Sudah dikerjakan ✓ <span style="opacity:0.6;">· klik untuk batalkan</span></span>
                      <span v-else-if="!(entry.item.lockedAny)" style="white-space:pre-wrap;">{{ entry.item.subtitle }}</span>
                    </div>
                    <reminder-checklist-view :item-id="entry.item.id" :date="todayStr"></reminder-checklist-view>
                  </div>
                  <div class="notif-item-right">
                    <span class="notif-time-badge"><span v-for="(ln, li) in timeLines(entry.item.endTime ? entry.item.time + ' – ' + entry.item.endTime : entry.item.time)" :key="li" class="ws-time-line">{{ ln }}</span></span>
                    <svg v-if="!entry.item.done && entry.item.lockedAny" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#B91C1C" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" :title="entry.item.timeLocked ? entry.item.timeLockMessage : 'Terkunci — selesaikan dzikir dulu'"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                    <svg v-else-if="!entry.item.done" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-muted);"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                    <svg v-else viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-muted);" title="Klik untuk batalkan"><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5"/></svg>
                  </div>
                </div>
              </template>
                  </template>
                </div>
              </transition>
            </div>
            <!-- ══ SLOT: SIANG ══ -->
            <div style="margin-bottom:6px; border-radius:10px; overflow:visible; border:1px solid var(--color-sand);">
              <button @click="openSlotSiang = !openSlotSiang"
                style="width:100%; display:flex; align-items:center; justify-content:space-between; padding:9px 12px; background:rgba(214,123,82,0.07); border:none; cursor:pointer; font-family:inherit; border-radius:10px;">
                <div style="display:flex; align-items:center; gap:9px;">
                  <div style="width:28px; height:28px; background:var(--color-terracotta, #D67B52); border-radius:8px; display:flex; align-items:center; justify-content:center; flex-shrink:0; color:#fff;">
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>
                  </div>
                  <div style="text-align:left;">
                    <div style="font-size:11.5px; font-weight:700; color:var(--text-dark); letter-spacing:0.2px;">Siang</div>
                    <div style="font-size:10px; color:var(--text-muted); margin-top:1px;">12:00 – 17:59</div>
                  </div>
                </div>
                <div style="display:flex; align-items:center; gap:6px;">
                  <span v-if="slotSiangUndoneCount > 0"
                    style="font-size:10px; font-weight:700; padding:1px 7px; border-radius:10px; background:var(--color-sand); color:var(--text-dark);">
                    {{ slotSiangUndoneCount }}
                  </span>
                  <span v-else style="font-size:10px; color:var(--text-muted); opacity:0.55;">{{ slotSiang.length > 0 ? '✓ semua selesai' : 'kosong' }}</span>
                  <span style="color:var(--text-muted);" :style="{ transform: openSlotSiang ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.22s', display:'inline-flex' }">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                  </span>
                </div>
              </button>
              <transition name="notif-slot-slide">
                <div v-if="openSlotSiang">
                  <div v-if="slotSiang.length === 0" class="notif-empty" style="padding:12px 0 10px;">
                    <span style="font-size:11.5px; color:var(--text-muted);">Tidak ada agenda</span>
                  </div>
                  <template v-for="slot in [slotSiang]" :key="'slotSiang'">
              <template v-for="entry in slot" :key="entry.key">
                <!-- ═ INFO ITEM ═ -->
                <template v-if="entry.kind === 'info'">
                  <div v-if="entry.item.hasTime"
                       class="notif-item notif-item-info notif-item-clickable"
                       style="border-left: 2.5px solid var(--color-terracotta, #D67B52);"
                       @click="handleInfoClick(entry.item)">
                    <div class="notif-item-icon notif-icon-task">
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                    </div>
                    <div class="notif-item-content">
                      <div class="notif-item-title" :style="entry.item.done ? 'text-decoration: line-through; opacity: 0.55;' : ''">{{ entry.item.title }}</div>
                      <div class="notif-item-sub">{{ entry.item.subtitle }}</div>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; flex-shrink:0;">
                      <span class="notif-time-badge"><span v-for="(ln, li) in timeLines(entry.item.time)" :key="li" class="ws-time-line">{{ ln }}</span></span>
                      <span v-if="entry.item.badge" class="notif-badge" :class="'notif-badge-' + entry.item.badgeColor" style="margin-top:2px;">{{ entry.item.badge }}</span>
                    </div>
                  </div>
                  <div v-else
                       class="notif-item notif-item-info notif-item-clickable"
                       @click="handleInfoClick(entry.item)">
                    <div class="notif-item-icon" :class="'notif-icon-' + entry.item.type">
                      <svg v-if="entry.item.type === 'task'" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                      <svg v-else-if="entry.item.type === 'content-today'" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
                      <svg v-else viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                    </div>
                    <div class="notif-item-content">
                      <div class="notif-item-title" :style="entry.item.done ? 'text-decoration: line-through; opacity: 0.55;' : ''">{{ entry.item.title }}</div>
                      <div class="notif-item-sub">{{ entry.item.subtitle }}</div>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; flex-shrink:0;">
                      <span v-if="entry.item.badge" class="notif-badge" :class="'notif-badge-' + entry.item.badgeColor">{{ entry.item.badge }}</span>
                      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-muted); margin-top: 2px;"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                    </div>
                  </div>
                </template>
                <!-- ═ PENGINGAT ITEM ═ -->
                <div v-else
                     class="notif-item notif-item-action"
                     :class="{ 'notif-item-done': entry.item.done, 'notif-item-missed': entry.item.missed, 'notif-item-locked': !entry.item.done && !entry.item.missed && entry.item.lockedAny }"
                     :title="entry.item.missed ? 'Ditandai missed — klik untuk batalkan' : (entry.item.done ? 'Klik untuk batalkan (tandai belum selesai)' : (entry.item.timeLocked ? entry.item.timeLockMessage : (entry.item.isDzikirWaktu && entry.item.dzikirLocked ? 'Dzikir untuk waktu ini belum tuntas — klik untuk buka Dzikir Counter' : 'Klik untuk tandai selesai')))"
                     @click="handleActionClick(entry.item)">
                  <div class="notif-item-icon" :class="entry.item.missed ? 'notif-icon-missed' : (entry.item.done ? 'notif-icon-done' : 'notif-icon-action')" :style="entry.item.isHabit && !entry.item.done && !entry.item.missed ? { backgroundColor: entry.item.color + '22', border: '1.5px solid ' + entry.item.color + '55' } : {}">
                    <svg v-if="entry.item.missed" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#EF4444" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    <svg v-else-if="entry.item.done" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                    <svg v-else-if="entry.item.lockedAny" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#B91C1C" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                    <svg v-else-if="entry.item.isHabit" viewBox="0 0 24 24" width="14" height="14" fill="none" :stroke="entry.item.color" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 6.07V6a3 3 0 0 1 6 0v.07a3.5 3.5 0 0 1 3.24 5.61A4 4 0 0 1 16 19Z"/><path d="M12 19v3"/></svg>
                    <svg v-else viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                  </div>
                  <div class="notif-item-content">
                    <div class="notif-item-title" :style="entry.item.missed ? 'text-decoration: line-through; text-decoration-color: #EF4444; text-decoration-thickness: 2px; color: #B91C1C; opacity: 0.8;' : (entry.item.done ? 'text-decoration: line-through; opacity: 0.55;' : (entry.item.lockedAny ? 'opacity: 0.65;' : ''))">{{ entry.item.title }}</div>
                    <div class="notif-item-sub" style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                      <span v-if="!entry.item.done && entry.item.lockedAny" style="display: inline-flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 10px; background: #fef2f2; color: #b91c1c; border: 1px solid #fca5a5;">
                        <svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                        {{ entry.item.timeLocked ? entry.item.timeLockLabel : 'Tuntaskan dzikir dulu' }}
                      </span>
                      <span v-else-if="entry.item.isHabit && !entry.item.done" style="display: inline-flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 10px; background: #f0fdf4; color: #16a34a; border: 1px solid #86efac;">
                        <svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 6.07V6a3 3 0 0 1 6 0v.07a3.5 3.5 0 0 1 3.24 5.61A4 4 0 0 1 16 19Z"/><path d="M12 19v3"/></svg>
                        Habit
                      </span>
                      <span v-if="entry.item.isManual && !entry.item.done" style="display: inline-flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 10px; background: #fefce8; color: #a16207; border: 1px solid #fde68a;">
                        <svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        {{ manualCategoryLabel(entry.item) }}
                      </span>
                      <span v-if="entry.item.missed" style="color:#B91C1C; font-weight:700;">Ditandai missed <span style="opacity:0.65; font-weight:600;">· klik untuk batalkan</span></span>
                      <span v-else-if="entry.item.done">Sudah dikerjakan ✓ <span style="opacity:0.6;">· klik untuk batalkan</span></span>
                      <span v-else-if="!(entry.item.lockedAny)" style="white-space:pre-wrap;">{{ entry.item.subtitle }}</span>
                    </div>
                    <reminder-checklist-view :item-id="entry.item.id" :date="todayStr"></reminder-checklist-view>
                  </div>
                  <div class="notif-item-right">
                    <span class="notif-time-badge"><span v-for="(ln, li) in timeLines(entry.item.endTime ? entry.item.time + ' – ' + entry.item.endTime : entry.item.time)" :key="li" class="ws-time-line">{{ ln }}</span></span>
                    <svg v-if="!entry.item.done && entry.item.lockedAny" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#B91C1C" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" :title="entry.item.timeLocked ? entry.item.timeLockMessage : 'Terkunci — selesaikan dzikir dulu'"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                    <svg v-else-if="!entry.item.done" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-muted);"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                    <svg v-else viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-muted);" title="Klik untuk batalkan"><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5"/></svg>
                  </div>
                </div>
              </template>
                  </template>
                </div>
              </transition>
            </div>
            <!-- ══ SLOT: MALAM ══ -->
            <div style="margin-bottom:6px; border-radius:10px; overflow:visible; border:1px solid var(--color-sand);">
              <button @click="openSlotMalam = !openSlotMalam"
                style="width:100%; display:flex; align-items:center; justify-content:space-between; padding:9px 12px; background:rgba(40,54,24,0.05); border:none; cursor:pointer; font-family:inherit; border-radius:10px;">
                <div style="display:flex; align-items:center; gap:9px;">
                  <div style="width:28px; height:28px; background:var(--color-forest, #283618); border-radius:8px; display:flex; align-items:center; justify-content:center; flex-shrink:0; color:#fff;">
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>
                  </div>
                  <div style="text-align:left;">
                    <div style="font-size:11.5px; font-weight:700; color:var(--text-dark); letter-spacing:0.2px;">Malam</div>
                    <div style="font-size:10px; color:var(--text-muted); margin-top:1px;">18:00 – 23:59</div>
                  </div>
                </div>
                <div style="display:flex; align-items:center; gap:6px;">
                  <span v-if="slotMalamUndoneCount > 0"
                    style="font-size:10px; font-weight:700; padding:1px 7px; border-radius:10px; background:var(--color-sand); color:var(--text-dark);">
                    {{ slotMalamUndoneCount }}
                  </span>
                  <span v-else style="font-size:10px; color:var(--text-muted); opacity:0.55;">{{ slotMalam.length > 0 ? '✓ semua selesai' : 'kosong' }}</span>
                  <span style="color:var(--text-muted);" :style="{ transform: openSlotMalam ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.22s', display:'inline-flex' }">
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
                  </span>
                </div>
              </button>
              <transition name="notif-slot-slide">
                <div v-if="openSlotMalam">
                  <div v-if="slotMalam.length === 0" class="notif-empty" style="padding:12px 0 10px;">
                    <span style="font-size:11.5px; color:var(--text-muted);">Tidak ada agenda</span>
                  </div>
                  <template v-for="slot in [slotMalam]" :key="'slotMalam'">
              <template v-for="entry in slot" :key="entry.key">
                <!-- ═ INFO ITEM ═ -->
                <template v-if="entry.kind === 'info'">
                  <div v-if="entry.item.hasTime"
                       class="notif-item notif-item-info notif-item-clickable"
                       style="border-left: 2.5px solid var(--color-terracotta, #D67B52);"
                       @click="handleInfoClick(entry.item)">
                    <div class="notif-item-icon notif-icon-task">
                      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                    </div>
                    <div class="notif-item-content">
                      <div class="notif-item-title" :style="entry.item.done ? 'text-decoration: line-through; opacity: 0.55;' : ''">{{ entry.item.title }}</div>
                      <div class="notif-item-sub">{{ entry.item.subtitle }}</div>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; flex-shrink:0;">
                      <span class="notif-time-badge"><span v-for="(ln, li) in timeLines(entry.item.time)" :key="li" class="ws-time-line">{{ ln }}</span></span>
                      <span v-if="entry.item.badge" class="notif-badge" :class="'notif-badge-' + entry.item.badgeColor" style="margin-top:2px;">{{ entry.item.badge }}</span>
                    </div>
                  </div>
                  <div v-else
                       class="notif-item notif-item-info notif-item-clickable"
                       @click="handleInfoClick(entry.item)">
                    <div class="notif-item-icon" :class="'notif-icon-' + entry.item.type">
                      <svg v-if="entry.item.type === 'task'" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
                      <svg v-else-if="entry.item.type === 'content-today'" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
                      <svg v-else viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                    </div>
                    <div class="notif-item-content">
                      <div class="notif-item-title" :style="entry.item.done ? 'text-decoration: line-through; opacity: 0.55;' : ''">{{ entry.item.title }}</div>
                      <div class="notif-item-sub">{{ entry.item.subtitle }}</div>
                    </div>
                    <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; flex-shrink:0;">
                      <span v-if="entry.item.badge" class="notif-badge" :class="'notif-badge-' + entry.item.badgeColor">{{ entry.item.badge }}</span>
                      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-muted); margin-top: 2px;"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                    </div>
                  </div>
                </template>
                <!-- ═ PENGINGAT ITEM ═ -->
                <div v-else
                     class="notif-item notif-item-action"
                     :class="{ 'notif-item-done': entry.item.done, 'notif-item-missed': entry.item.missed, 'notif-item-locked': !entry.item.done && !entry.item.missed && entry.item.lockedAny }"
                     :title="entry.item.missed ? 'Ditandai missed — klik untuk batalkan' : (entry.item.done ? 'Klik untuk batalkan (tandai belum selesai)' : (entry.item.timeLocked ? entry.item.timeLockMessage : (entry.item.isDzikirWaktu && entry.item.dzikirLocked ? 'Dzikir untuk waktu ini belum tuntas — klik untuk buka Dzikir Counter' : 'Klik untuk tandai selesai')))"
                     @click="handleActionClick(entry.item)">
                  <div class="notif-item-icon" :class="entry.item.missed ? 'notif-icon-missed' : (entry.item.done ? 'notif-icon-done' : 'notif-icon-action')" :style="entry.item.isHabit && !entry.item.done && !entry.item.missed ? { backgroundColor: entry.item.color + '22', border: '1.5px solid ' + entry.item.color + '55' } : {}">
                    <svg v-if="entry.item.missed" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#EF4444" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    <svg v-else-if="entry.item.done" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                    <svg v-else-if="entry.item.lockedAny" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#B91C1C" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                    <svg v-else-if="entry.item.isHabit" viewBox="0 0 24 24" width="14" height="14" fill="none" :stroke="entry.item.color" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 6.07V6a3 3 0 0 1 6 0v.07a3.5 3.5 0 0 1 3.24 5.61A4 4 0 0 1 16 19Z"/><path d="M12 19v3"/></svg>
                    <svg v-else viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                  </div>
                  <div class="notif-item-content">
                    <div class="notif-item-title" :style="entry.item.missed ? 'text-decoration: line-through; text-decoration-color: #EF4444; text-decoration-thickness: 2px; color: #B91C1C; opacity: 0.8;' : (entry.item.done ? 'text-decoration: line-through; opacity: 0.55;' : (entry.item.lockedAny ? 'opacity: 0.65;' : ''))">{{ entry.item.title }}</div>
                    <div class="notif-item-sub" style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                      <span v-if="!entry.item.done && entry.item.lockedAny" style="display: inline-flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 10px; background: #fef2f2; color: #b91c1c; border: 1px solid #fca5a5;">
                        <svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                        {{ entry.item.timeLocked ? entry.item.timeLockLabel : 'Tuntaskan dzikir dulu' }}
                      </span>
                      <span v-else-if="entry.item.isHabit && !entry.item.done" style="display: inline-flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 10px; background: #f0fdf4; color: #16a34a; border: 1px solid #86efac;">
                        <svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 6.07V6a3 3 0 0 1 6 0v.07a3.5 3.5 0 0 1 3.24 5.61A4 4 0 0 1 16 19Z"/><path d="M12 19v3"/></svg>
                        Habit
                      </span>
                      <span v-if="entry.item.isManual && !entry.item.done" style="display: inline-flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 10px; background: #fefce8; color: #a16207; border: 1px solid #fde68a;">
                        <svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
                        {{ manualCategoryLabel(entry.item) }}
                      </span>
                      <span v-if="entry.item.missed" style="color:#B91C1C; font-weight:700;">Ditandai missed <span style="opacity:0.65; font-weight:600;">· klik untuk batalkan</span></span>
                      <span v-else-if="entry.item.done">Sudah dikerjakan ✓ <span style="opacity:0.6;">· klik untuk batalkan</span></span>
                      <span v-else-if="!(entry.item.lockedAny)" style="white-space:pre-wrap;">{{ entry.item.subtitle }}</span>
                    </div>
                    <reminder-checklist-view :item-id="entry.item.id" :date="todayStr"></reminder-checklist-view>
                  </div>
                  <div class="notif-item-right">
                    <span class="notif-time-badge"><span v-for="(ln, li) in timeLines(entry.item.endTime ? entry.item.time + ' – ' + entry.item.endTime : entry.item.time)" :key="li" class="ws-time-line">{{ ln }}</span></span>
                    <svg v-if="!entry.item.done && entry.item.lockedAny" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#B91C1C" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" :title="entry.item.timeLocked ? entry.item.timeLockMessage : 'Terkunci — selesaikan dzikir dulu'"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                    <svg v-else-if="!entry.item.done" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-muted);"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                    <svg v-else viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--text-muted);" title="Klik untuk batalkan"><path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5"/></svg>
                  </div>
                </div>
              </template>
                  </template>
                </div>
              </transition>
            </div>
            <!-- Reset completed untuk hari ini -->
            <div v-if="anyDone" style="margin-top: 12px; text-align: center;">
              <button class="notif-reset-btn" @click="resetDoneToday">
                Tandai ulang semua belum selesai
              </button>
            </div>

            <!-- ══ TAMBAH PENGINGAT MANUAL ══ -->
            <div style="margin-top: 18px; border-top: 1.5px dashed var(--color-sand); padding-top: 14px;">
              <button v-if="!showManualForm"
                      @click="showManualForm = true; manualForm.date = manualForm.date || todayStr"
                      class="notif-add-manual-btn">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
                Set Pengingat Manual Hari Ini
              </button>

              <!-- Form tambah manual -->
              <transition name="notif-manual-expand">
                <div v-if="showManualForm" class="notif-manual-form">
                  <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">
                    <span style="font-size:12px; font-weight:700; color:var(--text-dark); display:flex; align-items:center; gap:6px;">
                      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color:var(--color-terracotta);"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                      Pengingat Manual
                    </span>
                    <button @click="cancelManualForm" style="background:none; border:none; cursor:pointer; color:var(--text-muted); font-size:18px; line-height:1; padding:0;">✕</button>
                  </div>

                  <div style="margin-bottom:8px;">
                    <label style="font-size:11px; font-weight:600; color:var(--text-muted); display:block; margin-bottom:4px;">Judul Pengingat *</label>
                    <input v-model="manualForm.title"
                           type="text"
                           placeholder="cth., Minum obat, Hubungi klien..."
                           maxlength="60"
                           style="width:100%; padding:7px 10px; border:1.5px solid var(--color-sand); border-radius:7px; font-size:12.5px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box;"
                           @keyup.enter="saveManualReminder" />
                  </div>
                  <div style="margin-bottom:8px;">
                    <label style="font-size:11px; font-weight:600; color:var(--text-muted); display:block; margin-bottom:4px;">Keterangan (opsional)</label>
                    <textarea v-model="manualForm.subtitle"
                           placeholder="Catatan singkat..."
                           maxlength="200"
                           rows="2"
                           style="width:100%; padding:7px 10px; border:1.5px solid var(--color-sand); border-radius:7px; font-size:12px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box; resize:vertical; font-family:inherit; line-height:1.5;"></textarea>
                  </div>
                  <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:8px;">
                    <div>
                      <label style="font-size:11px; font-weight:600; color:var(--text-muted); display:block; margin-bottom:4px;">Jam Mulai *</label>
                      <input v-model="manualForm.time"
                             type="time"
                             style="width:100%; padding:7px 10px; border:1.5px solid var(--color-sand); border-radius:7px; font-size:12.5px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box;" />
                    </div>
                    <div>
                      <label style="font-size:11px; font-weight:600; color:var(--text-muted); display:block; margin-bottom:4px;">Jam Selesai</label>
                      <input v-model="manualForm.endTime"
                             type="time"
                             style="width:100%; padding:7px 10px; border:1.5px solid var(--color-sand); border-radius:7px; font-size:12.5px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box;" />
                    </div>
                  </div>
                  <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:4px;">
                    <div>
                      <label style="font-size:11px; font-weight:600; color:var(--text-muted); display:block; margin-bottom:4px;">Tanggal Mulai *</label>
                      <input v-model="manualForm.date"
                             type="date"
                             style="width:100%; padding:7px 10px; border:1.5px solid var(--color-sand); border-radius:7px; font-size:12.5px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box;" />
                    </div>
                    <div>
                      <label style="font-size:11px; font-weight:600; color:var(--text-muted); display:block; margin-bottom:4px;">Tanggal Selesai</label>
                      <input v-model="manualForm.endDate"
                             type="date" :min="manualForm.date"
                             style="width:100%; padding:7px 10px; border:1.5px solid var(--color-sand); border-radius:7px; font-size:12.5px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box;" />
                    </div>
                  </div>
                  <p style="font-size:10.5px; color:var(--text-muted); margin:0 0 12px; line-height:1.5;">
                    Jam Selesai & Tanggal Selesai opsional — kosongkan jika tidak perlu rentang.
                  </p>

                  <!-- ========== ULANGI / RECURRENCE (ala Google Calendar) ========== -->
                  <div style="margin-bottom:12px; position:relative;">
                    <label style="font-size:11px; font-weight:600; color:var(--text-muted); display:block; margin-bottom:4px;">Ulangi</label>
                    <button type="button" @click="showManualRecurrence = !showManualRecurrence"
                            style="width:100%; text-align:left; cursor:pointer; display:flex; align-items:center; justify-content:space-between; padding:7px 10px; border:1.5px solid var(--color-sand); border-radius:7px; font-size:12.5px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box;">
                      <span>{{ manualRecurrenceLabel(manualForm.recurrence, manualForm.date) }}</span>
                      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" :style="{ transform: showManualRecurrence ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s', flexShrink: 0 }"><polyline points="6 9 12 15 18 9"/></svg>
                    </button>
                    <div v-if="showManualRecurrence" @click.stop
                      style="position:absolute; top:calc(100% + 4px); left:0; right:0; z-index:50; background:#fff; border:1px solid #dadce0; border-radius:8px; box-shadow:0 2px 10px rgba(0,0,0,0.15); overflow:hidden;">
                      <div v-for="opt in ['none','daily','weekly','monthly','yearly','weekday']" :key="opt"
                        @click="manualForm.recurrence = opt; showManualRecurrence = false"
                        :class="{ 'gcal-recurrence-opt-active': manualForm.recurrence === opt }"
                        class="gcal-recurrence-opt">
                        {{ manualRecurrenceLabel(opt, manualForm.date) }}
                      </div>
                    </div>
                  </div>
                  <div style="margin-bottom:12px;">
                    <label style="font-size:11px; font-weight:600; color:var(--text-muted); display:block; margin-bottom:4px;">Arahkan ke Halaman (opsional)</label>
                    <select v-model="manualForm.page"
                            style="width:100%; padding:7px 10px; border:1.5px solid var(--color-sand); border-radius:7px; font-size:12.5px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box; cursor:pointer;">
                      <option value="">— Tidak ada tujuan —</option>
                      <option value="jobLogbook">Job Logbook</option>
                      <option value="calendarMoment">Calendar Moment</option>
                      <option value="contentTracker">Content Tracker</option>
                      <option value="interviewPractice">Interview Practice</option>
                      <option value="dailyNutrition">Daily Nutrition</option>
                      <option value="habitTracker">Habit Tracker</option>
                      <option value="pomodoroTimer">Pomodoro Timer</option>
                      <option value="googleCalendar">Google Calendar</option>
                      <option value="financialTracker">Financial Tracker</option>
                    </select>
                  </div>

                  <div style="margin-bottom:12px;">
                    <label style="font-size:11px; font-weight:600; color:var(--text-muted); display:block; margin-bottom:4px;">Kategori Pengingat</label>
                    <select v-model="manualForm.category"
                            style="width:100%; padding:7px 10px; border:1.5px solid var(--color-sand); border-radius:7px; font-size:12.5px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box; cursor:pointer;">
                      <option value="manual">Pengingat (Default)</option>
                      <option v-for="cat in customReminderCategories" :key="cat.key" :value="cat.key">
                        {{ cat.label }}
                      </option>
                    </select>
                  </div>

                  <div style="display:flex; gap:8px;">
                    <button @click="cancelManualForm"
                            style="flex:1; padding:7px; background:var(--bg-cream); border:1.5px solid var(--color-sand); border-radius:7px; font-size:12px; font-weight:600; color:var(--text-dark); cursor:pointer;">
                      Batal
                    </button>
                    <button @click="saveManualReminder"
                            :disabled="!manualForm.title.trim() || !manualForm.time"
                            style="flex:2; padding:7px; background:var(--color-terracotta,#D67B52); border:none; border-radius:7px; font-size:12px; font-weight:700; color:#fff; cursor:pointer; opacity: (!manualForm.title.trim() || !manualForm.time) ? 0.5 : 1; transition:opacity 0.15s;">
                      Simpan Pengingat
                    </button>
                  </div>
                </div>
              </transition>
            </div>

            </template>

            <!-- ══════════════════════════════
                 TAB: TERLEWAT
            ══════════════════════════════ -->
            <template v-if="activeTab === 'missed'">

              <!-- Empty state -->
              <div v-if="missedLog.length === 0" class="notif-empty" style="padding: 32px 0; flex-direction: column;">
                <svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="color:var(--color-sand); margin-bottom:8px;"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                <span style="font-size:12.5px; font-weight:700; color:var(--text-dark); margin-bottom:3px;">Semua pengingat sudah dikerjakan! 🎉</span>
                <span style="font-size:11px; color:var(--text-muted);">Tidak ada tugas yang terlewat</span>
              </div>

              <!-- Summary chips -->
              <div v-else style="display:flex; gap:7px; margin-bottom:14px; flex-wrap:wrap;">
                <div class="notif-missed-chip notif-missed-chip-total">
                  <span style="font-size:15px; font-weight:800; line-height:1;">{{ missedLog.length }}</span>
                  <span style="font-size:10px; color:var(--text-muted);">hari terlewat</span>
                </div>
                <div class="notif-missed-chip notif-missed-chip-total">
                  <span style="font-size:15px; font-weight:800; line-height:1;">{{ totalMissedCount }}</span>
                  <span style="font-size:10px; color:var(--text-muted);">total item</span>
                </div>
              </div>

              <!-- Log entries per day -->
              <div v-for="entry in missedLog" :key="entry.date" class="notif-missed-day">
                <div class="notif-missed-day-header" @click="toggleMissedDay(entry.date)">
                  <div style="display:flex; align-items:center; gap:8px;">
                    <div class="notif-missed-dot" :style="{ background: missedSeverityColor(entry.tasks.length) }"></div>
                    <div>
                      <div style="font-size:12.5px; font-weight:700; color:var(--text-dark);">{{ formatMissedDate(entry.date) }}</div>
                      <div style="font-size:11px; color:var(--text-muted);">{{ daysAgo(entry.date) }}</div>
                    </div>
                  </div>
                  <div style="display:flex; align-items:center; gap:7px;">
                    <span class="notif-missed-count" :style="{ background: missedSeverityColor(entry.tasks.length) + '22', color: missedSeverityColor(entry.tasks.length), border: '1.5px solid ' + missedSeverityColor(entry.tasks.length) + '44' }">
                      {{ entry.tasks.length }} item
                    </span>
                    <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"
                         :style="{ transition:'transform 0.2s', transform: expandedMissedDays.includes(entry.date) ? 'rotate(180deg)' : 'rotate(0deg)', color:'var(--text-muted)' }">
                      <polyline points="6 9 12 15 18 9"/>
                    </svg>
                  </div>
                </div>

                <transition name="notif-missed-expand">
                  <div v-if="expandedMissedDays.includes(entry.date)" class="notif-missed-tasks">
                    <div v-for="task in entry.tasks" :key="task.id" class="notif-missed-task-row-wrap">
                      <div class="notif-missed-task-row"
                           :class="{ 'notif-missed-task-clickable': taskHasPage(task) }"
                           :title="taskHasPage(task) ? 'Klik untuk buka halaman' : ''"
                           @click="handleMissedTaskClick(task)">
                        <div class="notif-missed-task-icon" :class="'notif-missed-icon-' + (task.type || 'reminder')">
                          <svg v-if="task.type === 'habit'" viewBox="0 0 24 24" width="11" height="11" fill="none" :stroke="task.color || 'var(--color-terracotta)'" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 6.07V6a3 3 0 0 1 6 0v.07a3.5 3.5 0 0 1 3.24 5.61A4 4 0 0 1 16 19Z"/><path d="M12 19v3"/></svg>
                          <svg v-else-if="task.type === 'manual'" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
                          <svg v-else viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                        </div>
                        <div style="flex:1; min-width:0;">
                          <div style="font-size:12px; font-weight:700; color:var(--text-dark); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">{{ task.title }}</div>
                          <div style="font-size:10.5px; color:var(--text-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">{{ task.subtitle }}</div>
                          <reminder-checklist-view :item-id="task.id" :date="entry.date"></reminder-checklist-view>
                        </div>
                        <div style="display:flex; align-items:center; gap:5px; flex-shrink:0;">
                          <span style="font-size:10px; font-weight:700; padding:2px 7px; border-radius:7px; background:var(--bg-cream); border:1px solid var(--color-sand); color:var(--text-dark); white-space:nowrap;">{{ task.time }}</span>
                          <svg v-if="taskHasPage(task)" viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="var(--color-terracotta)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                        </div>
                      </div>

                      <!-- Per-task actions: Selesai + Jadwal Ulang + Libur (habit saja) + Missed -->
                      <div class="notif-missed-task-actions">
                        <button class="notif-missed-action-btn notif-missed-action-done notif-missed-action-btn-icon" title="Selesai" @click.stop="markMissedTaskAsDone(entry, task)">
                          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                        </button>
                        <button class="notif-missed-action-btn notif-missed-action-reschedule notif-missed-action-btn-icon" title="Jadwal Ulang" @click.stop="openMissedReschedule(task, entry.date)">
                          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>
                        </button>
                        <button v-if="task.type === 'habit'" class="notif-missed-action-btn notif-missed-action-libur notif-missed-action-btn-icon" title="Libur" @click.stop="markMissedTaskAsLibur(entry, task)">
                          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m14.5 14-5 4"/><path d="m9.5 14 5 4"/></svg>
                        </button>
                        <button class="notif-missed-action-btn notif-missed-action-missed notif-missed-action-btn-icon" title="Missed" @click.stop="markMissedTaskAsMissed(entry, task)">
                          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                        </button>
                      </div>
                    </div>
                    <!-- Delete day -->
                    <div style="padding: 8px 0 2px; text-align:right;">
                      <button @click.stop="deleteMissedEntry(entry.date)"
                              style="display:inline-flex; align-items:center; gap:4px; padding:3px 9px; border-radius:7px; border:1px solid #fecaca; background:#fef2f2; color:#ef4444; font-size:10.5px; font-weight:600; cursor:pointer;">
                        <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
                        Hapus
                      </button>
                    </div>
                  </div>
                </transition>
              </div>

              <!-- Clear all -->
              <div v-if="missedLog.length > 0" style="margin-top:12px; text-align:center;">
                <button class="notif-reset-btn" @click="clearAllMissed">Hapus semua riwayat</button>
              </div>

            </template>

          </div>
        </div>

        <!-- RESCHEDULE MODAL (tab Terlewat) -->
        <transition name="insight-modal-fade">
          <div v-if="showMissedReschedule"
               style="position:fixed; inset:0; z-index:100001; display:flex; align-items:center; justify-content:center; background:rgba(30,22,16,0.45); backdrop-filter:blur(4px); padding:16px;"
               @click.self="showMissedReschedule = false">
            <div style="background:var(--color-paper,#FAF7F2); width:min(380px,95vw); border-radius:16px; box-shadow:0 24px 64px rgba(0,0,0,0.28); overflow:hidden;">
              <div style="display:flex; align-items:center; gap:10px; padding:14px 18px 12px; background:var(--color-terracotta,#D67B52); color:#fff;">
                <div style="width:32px; height:32px; background:rgba(255,255,255,0.2); border-radius:9px; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                </div>
                <div style="flex:1; min-width:0;">
                  <div style="font-size:13px; font-weight:800;">Jadwal Ulang Pengingat</div>
                  <div style="font-size:10.5px; opacity:0.82; margin-top:1px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">{{ missedRescheduleTask ? missedRescheduleTask.title : '' }}</div>
                </div>
                <button @click="showMissedReschedule = false"
                  style="background:rgba(255,255,255,0.18); border:none; border-radius:7px; width:28px; height:28px; display:flex; align-items:center; justify-content:center; cursor:pointer; color:#fff; font-size:14px; flex-shrink:0;">✕</button>
              </div>
              <div style="padding:16px 18px 18px;">
                <div style="margin-bottom:10px;">
                  <label style="font-size:11px; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.04em; display:block; margin-bottom:5px;">Tanggal Baru</label>
                  <input v-model="missedRescheduleDate" type="date"
                         style="width:100%; padding:8px 12px; border:1.5px solid var(--color-sand); border-radius:8px; font-size:13px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box;" />
                </div>
                <div style="margin-bottom:14px;">
                  <label style="font-size:11px; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.04em; display:block; margin-bottom:5px;">Jam Baru</label>
                  <input v-model="missedRescheduleTime" type="time"
                         style="width:100%; padding:8px 12px; border:1.5px solid var(--color-sand); border-radius:8px; font-size:13px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box;" />
                </div>
                <div style="display:flex; gap:8px;">
                  <button @click="showMissedReschedule = false"
                          style="flex:1; padding:9px; background:transparent; border:1.5px solid var(--color-sand); border-radius:8px; font-size:13px; font-weight:600; color:var(--text-muted); cursor:pointer;">
                    Batal
                  </button>
                  <button @click="confirmMissedReschedule"
                          :disabled="!missedRescheduleDate || !missedRescheduleTime"
                          style="flex:2; padding:9px; background:var(--color-terracotta,#D67B52); border:none; border-radius:8px; font-size:13px; font-weight:700; color:#fff; cursor:pointer;"
                          :style="{ opacity: (!missedRescheduleDate || !missedRescheduleTime) ? 0.5 : 1 }">
                    Simpan Jadwal Baru
                  </button>
                </div>
              </div>
            </div>
          </div>
        </transition>

        <!-- Toast confirmation -->
        <transition name="notif-missed-toast-fade">
          <div v-if="missedToastMsg" class="notif-missed-toast">{{ missedToastMsg }}</div>
        </transition>
      </div>
    </transition>
  `,

  components: { 'reminder-checklist-view': ReminderChecklistView },
  props: {
    show: { type: Boolean, default: false }
  },
  emits: ['close', 'navigate', 'unread-count-changed', 'trigger-habit', 'open-dzikir'],

  data() {
    return {
      todayStr: '',
      plans: [],
      contentItems: [],
      actionStatus: {},
      showManualForm: false,
      showManualRecurrence: false,
      manualForm: { title: '', subtitle: '', date: '', endDate: '', time: '', endTime: '', page: '', category: 'manual', recurrence: 'none' },
      customReminderCategories: (() => {
        try {
          const raw = WorkspaceStorage.getItem('gcal_custom_reminder_categories');
          return raw ? JSON.parse(raw) : [];
        } catch(_e) { return []; }
      })(),
      activeTab: 'today',
      missedLog: [],
      expandedMissedDays: [],
      showPushSettings: false,
      openSlotNoTime: false,
      openSlotPagi: false,
      openSlotSiang: false,
      openSlotMalam: false,
      // Reschedule modal (tab Terlewat)
      showMissedReschedule: false,
      missedRescheduleTask: null,
      missedRescheduleSourceDate: null,
      missedRescheduleDate: '',
      missedRescheduleTime: '',
      missedToastMsg: '',
      _missedToastTimer: null
    };
  },

  computed: {
    todayLabel() {
      const now = new Date();
      const days = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
      const months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
      return `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`;
    },

    // Section 1: Informational
    infoNotifs() {
      const list = [];

      // Task Plan hari ini — yang sudah Completed tetap ditampilkan (dicoret), tidak dibuang
      const todayPlans = this.plans.filter(p => p.date === this.todayStr);
      todayPlans.forEach(p => {
        const done = p.phase === 'Completed';
        const priorityMap = { High: { badge: 'High', color: 'red' }, Medium: { badge: 'Med', color: 'amber' }, Low: { badge: 'Low', color: 'sage' } };
        const pm = done ? { badge: 'Selesai', color: 'sage' } : (priorityMap[p.priority] || { badge: p.priority, color: 'amber' });
        // Konversi time string "HH:MM" ke menit untuk sorting
        let timeVal = 9999; // task tanpa waktu diletakkan di bawah
        if (p.time) {
          const [hh, mm] = p.time.split(':').map(Number);
          timeVal = hh * 60 + mm;
        }
        list.push({
          id: 'task-' + p.id,
          type: 'task',
          title: p.tasks,
          subtitle: `Task Plan · ${p.category || 'Umum'}${p.requester ? ' · dari ' + p.requester : ''}`,
          badge: pm.badge,
          badgeColor: pm.color,
          page: 'jobLogbook',
          time: p.time ? (p.timeEnd ? p.time + ' – ' + p.timeEnd : p.time) : null,
          timeVal,
          hasTime: !!p.time,
          done
        });
      });

      // Content Plan — dueDate hari ini atau H-1 / H-2
      const today = new Date(this.todayStr);
      this.contentItems.forEach(item => {
        if (!item.dueDate) return;
        if (item.status === 'Published') return; // sudah rilis, jangan ingatkan lagi
        const due = new Date(item.dueDate);
        const diff = Math.round((due - today) / (1000 * 60 * 60 * 24));
        let badge = null, badgeColor = 'sage', subtitle = '';

        if (diff < 0) {
          badge = 'Terlambat';
          badgeColor = 'red';
          subtitle = `Content · ${item.platform || ''} · Lewat ${Math.abs(diff)} hari`;
        } else if (diff === 0) {
          badge = 'Rilis Hari Ini';
          badgeColor = 'red';
          subtitle = `Content · ${item.platform || ''} · Rilis hari ini!`;
        } else if (diff === 1) {
          badge = 'H-1';
          badgeColor = 'amber';
          subtitle = `Content · ${item.platform || ''} · Besok rilis`;
        } else if (diff === 2) {
          badge = 'H-2';
          badgeColor = 'gold';
          subtitle = `Content · ${item.platform || ''} · 2 hari lagi`;
        } else {
          return; // tidak urgen, skip
        }

        // Konversi Target Jam Rilis "HH:MM" ke menit untuk sorting (kalau diisi)
        let timeVal = 9998;
        if (item.dueTime) {
          const [hh, mm] = item.dueTime.split(':').map(Number);
          timeVal = hh * 60 + mm;
        }

        list.push({
          id: 'content-' + item.id,
          type: 'content-today',
          title: '[Target Publish] ' + item.title,
          subtitle,
          badge,
          badgeColor,
          page: 'contentTracker',
          time: item.dueTime || null,
          timeVal,
          hasTime: !!item.dueTime
        });
      });

      // Urutkan: yang ada waktu paling pagi dulu, lalu yang tidak ada waktu
      return list.sort((a, b) => a.timeVal - b.timeVal);
    },

    // Section 2: Actionable
    actionNotifs() {
      const status = this.actionStatus[this.todayStr] || {};
      const todayStr = this.todayStr;
      // Kumpulkan habit yang sedang libur hari ini
      let skippedHabitNotifIds = new Set();
      try {
        const raw = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
        if (raw) {
          JSON.parse(raw).forEach(h => {
            if (Array.isArray(h.skipDays) && h.skipDays.includes(todayStr)) {
              skippedHabitNotifIds.add('habit_' + h.id);
            }
          });
        }
      } catch(e) {}
      const base = [];
      try {
        const raw = WorkspaceStorage.getItem('ws_habit_notifs');
        if (raw) {
          const habits = JSON.parse(raw);
          // Hitung urutan (0-based) tiap habit Dzikir Waktu berdasarkan timeVal ascending
          const dzikirHabits = habits
            .filter(h => !!h.isDzikirWaktu || h.category === 'Dzikir Waktu')
            .sort((a, b) => (a.timeVal || 0) - (b.timeVal || 0));
          const dzikirIndexMap = {};
          dzikirHabits.forEach((h, i) => { dzikirIndexMap[h.id] = i; });

          habits.forEach(h => {
            // Skip habit yang sedang libur hari ini
            if (skippedHabitNotifIds.has(h.id)) return;
            if (!base.find(b => b.id === h.id)) {
              const isDzikirWaktu = !!h.isDzikirWaktu || h.category === 'Dzikir Waktu';
              const habitIndex = isDzikirWaktu ? (dzikirIndexMap[h.id] ?? 0) : 0;
              // Gerbang jendela 4 jam (hanya untuk item yang belum selesai/missed)
              const _tg = status[h.id] ? { blocked: false } : _wsHabitGate(h.id);
              const _timeLocked = !!(_tg.blocked && _tg.reason === 'time');
              const _dzLocked = isDzikirWaktu ? !isDzikirReadyForHabit(h.timeVal, habitIndex, h.windowMin) : false;
              base.push({
                id: h.id,
                title: h.title,
                subtitle: h.subtitle || 'Habit harian',
                time: h.time,
                timeVal: h.timeVal,
                page: 'habitTracker',
                done: status[h.id] === true,
                missed: status[h.id] === 'missed',
                isHabit: true,
                color: h.color || 'var(--color-terracotta)',
                isDzikirWaktu,
                habitIndex,
                dzikirLocked: _dzLocked,
                timeLocked: _timeLocked,
                timeLockLabel: _timeLocked ? _tg.label : '',
                timeLockMessage: _timeLocked ? _tg.message : '',
                lockedAny: _timeLocked || _dzLocked,
              });
            }
          });
        }
      } catch(e) {}
      // Tambahkan manual reminders hari ini
      try {
        const raw = WorkspaceStorage.getItem('ws_manual_notifs');
        if (raw) {
          const manuals = JSON.parse(raw);
          manuals.filter(m => reminderOccursOnDate(m, this.todayStr) && !isDailyBlockReminder(m)).forEach(m => {
            if (!base.find(b => b.id === m.id)) {
              base.push({
                id: m.id,
                title: m.title,
                subtitle: m.subtitle || 'Pengingat manual',
                time: m.time,
                timeVal: m.timeVal,
                page: m.page || null,
                done: status[m.id] === true,
                missed: status[m.id] === 'missed',
                isHabit: false,
                isManual: true
              });
            }
          });
        }
      } catch(e) {}
      return base.sort((a, b) => a.timeVal - b.timeVal);
    },

    anyDone() {
      return this.actionNotifs.some(n => n.done || n.missed);
    },

    // Total badge buat bell icon di navbar — hanya hitung yang belum selesai
    totalUnread() {
      const infoCount = this.infoNotifs.filter(n => !n.done).length;
      const undoneCount = this.actionNotifs.filter(n => !n.done && !n.missed).length;
      return infoCount + undoneCount;
    },

    totalMissedCount() {
      return this.missedLog.reduce((s, e) => s + e.tasks.length, 0);
    },

    // ── Gabungan Section Hari Ini: infoNotifs + actionNotifs, urut waktu ──
    // Item tanpa waktu diletakkan paling atas.
    mergedTodayPanelItems() {
      const result = [];

      this.infoNotifs.forEach(notif => {
        const hasTime = notif.hasTime && typeof notif.timeVal === 'number' && notif.timeVal < 9998;
        const timeVal = hasTime ? notif.timeVal : -1;
        result.push({ kind: 'info', key: 'info-' + notif.id, timeVal, item: notif });
      });

      this.actionNotifs.forEach(notif => {
        const timeVal = (typeof notif.timeVal === 'number') ? notif.timeVal : -1;
        result.push({ kind: 'action', key: 'action-' + notif.id, timeVal, item: notif });
      });

      return result.sort((a, b) => a.timeVal - b.timeVal);
    },

    // Item tanpa jam spesifik (timeVal -1) — section "Ingat Hari Ini", dipisah dari slot Pagi
    noTimeItems() {
      return this.mergedTodayPanelItems.filter(e => e.timeVal === -1);
    },
    // Slot Pagi: 00:00-11:59 (timeVal 0-719), item tanpa waktu sudah dipisah ke noTimeItems
    slotPagi() {
      return this.mergedTodayPanelItems.filter(e => e.timeVal >= 0 && e.timeVal < 720);
    },
    // Slot Siang: 12:00-17:59 (timeVal 720-1079)
    slotSiang() {
      return this.mergedTodayPanelItems.filter(e => e.timeVal >= 720 && e.timeVal < 1080);
    },
    // Slot Malam: 18:00-23:59 (timeVal 1080-1439)
    slotMalam() {
      return this.mergedTodayPanelItems.filter(e => e.timeVal >= 1080);
    },

    // Undone counts per slot: hanya item yang belum selesai (done !== true)
    // Angka badge di header section mengikuti ini - berkurang saat item di-checklist
    noTimeUndoneCount() {
      return this.noTimeItems.filter(e => !e.item.done).length;
    },
    slotPagiUndoneCount() {
      return this.slotPagi.filter(e => !e.item.done).length;
    },
    slotSiangUndoneCount() {
      return this.slotSiang.filter(e => !e.item.done).length;
    },
    slotMalamUndoneCount() {
      return this.slotMalam.filter(e => !e.item.done).length;
    },
  },

  watch: {
    show(val) {
      if (val) {
        this.loadData();
        this.activeTab = 'today'; // reset ke hari ini tiap kali panel dibuka
      }
    },
    // Emit ke parent setiap kali totalUnread berubah, supaya badge di bell ikut update
    totalUnread(val) {
      this.$emit('unread-count-changed', val);
    }
  },

  mounted() {
    const today = this.getTodayStr();

    // ── Deteksi hari baru: kalau lastSeenDate != hari ini, snapshot missed kemarin ──
    try {
      const lastSeen = WorkspaceStorage.getItem('ws_last_seen_date');
      if (lastSeen && lastSeen !== today) {
        // Snapshot setiap hari yang terlewat sejak lastSeen sampai kemarin
        let cursor = new Date(lastSeen);
        const todayDate = new Date(today);
        while (cursor < todayDate) {
          const ds = cursor.toISOString().slice(0, 10);
          saveMissedTasksSnapshot(ds);
          cursor.setDate(cursor.getDate() + 1);
        }
        window.dispatchEvent(new CustomEvent('snapshot-missed-tasks'));
        this.loadMissedLog();
      }
    } catch(e) {}
    // Selalu update lastSeenDate ke hari ini
    WorkspaceStorage.setItem('ws_last_seen_date', today);

    this.todayStr = today;
    this.loadData();
    this.loadMissedLog();

    // Emit count awal supaya badge langsung benar saat mount
    this.$nextTick(() => {
      this.$emit('unread-count-changed', this.totalUnread);
    });

    // Refresh data setiap menit — deteksi jika tengah malam lewat saat web masih buka
    this._interval = setInterval(() => {
      const newDay = this.getTodayStr();
      if (newDay !== this.todayStr) {
        saveMissedTasksSnapshot(this.todayStr);
        window.dispatchEvent(new CustomEvent('snapshot-missed-tasks'));
        WorkspaceStorage.setItem('ws_last_seen_date', newDay);
      }
      this.todayStr = newDay;
      this.loadData();
    }, 60000);

    // Refresh panel kalau status selesai (ws_notif_action_status) berubah dari
    // luar (Agenda View / Tabel Habit), supaya badge & checklist di panel ikut update.
    this._onNotifStatusUpdated = (e) => {
      if (e && e.detail && e.detail.source === 'notifPanel') return; // hindari refresh diri sendiri
      this.loadData();
      // Refresh juga tab Terlewat, siapa tahu item barusan ditandai selesai dari
      // Habit Tracker / Agenda View untuk tanggal lampau → harus langsung hilang di sini.
      this.loadMissedLog();
    };
    window.addEventListener('ws-notif-status-updated', this._onNotifStatusUpdated);

    // Refresh panel kalau task plan dihapus dari Agenda View (tombol "Hapus" di detail popup)
    // atau pengingat manual diubah, supaya item langsung hilang dari panel tanpa perlu reload.
    // Juga refresh tab Terlewat (loadMissedLog) — dulu cuma loadData() sehingga item yang
    // di-drag-reschedule ke tanggal/jam lain di Daily N tetap nyangkut sebagai "kelewat" basi.
    this._onJobPlansUpdated = () => { this.loadData(); this.loadMissedLog(); };
    window.addEventListener('ws-job-plans-updated', this._onJobPlansUpdated);
    window.addEventListener('ws-manual-notif-updated', this._onJobPlansUpdated);
    // Drag-reschedule jam habit di Daily N (localApplyHabitDragReschedule) cuma dispatch
    // event ini — sebelumnya tidak di-listen sama sekali sehingga panel & tab Terlewat
    // tidak pernah tahu jam habit-nya sudah berubah.
    window.addEventListener('ws-habit-time-updated', this._onJobPlansUpdated);

    // Refresh tab Terlewat kalau task plan diubah tanggal/judulnya dari halaman Job Logbook
    // (savePlansToStorage men-dispatch 'ws-plans-updated'), supaya entry lama yang sudah
    // dipindah tanggalnya (atau judulnya diganti) langsung ikut disesuaikan/hilang di sini.
    this._onPlansUpdated = () => { this.loadMissedLog(); };
    window.addEventListener('ws-plans-updated', this._onPlansUpdated);

    // Refresh panel begitu sesi Dzikir Counter dituntaskan, supaya gating
    // habit "Dzikir Waktu" langsung terbuka tanpa nunggu polling 60 detik.
    this._onDzikirCompleted = () => { this.loadData(); };
    window.addEventListener('ws-dzikir-completed', this._onDzikirCompleted);

    // Refresh panel saat habit di-liburkan/dibatalkan liburnya hari ini
    this._onHabitSkipChanged = () => { this.loadData(); };
    window.addEventListener('ws-habit-skip-changed', this._onHabitSkipChanged);
  },

  beforeUnmount() {
    clearInterval(this._interval);
    window.removeEventListener('ws-notif-status-updated', this._onNotifStatusUpdated);
    window.removeEventListener('ws-job-plans-updated', this._onJobPlansUpdated);
    window.removeEventListener('ws-manual-notif-updated', this._onJobPlansUpdated);
    window.removeEventListener('ws-habit-time-updated', this._onJobPlansUpdated);
    window.removeEventListener('ws-plans-updated', this._onPlansUpdated);
    window.removeEventListener('ws-dzikir-completed', this._onDzikirCompleted);
    window.removeEventListener('ws-habit-skip-changed', this._onHabitSkipChanged);
    if (this._missedToastTimer) clearTimeout(this._missedToastTimer);
  },

  methods: {
    timeLines(t) { return globalThis.wsTimeLines(t); },
    getTodayStr() {
      const d = new Date();
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    },

    loadData() {
      // Task Plans
      try {
        const raw = WorkspaceStorage.getItem('personal_workspace_job_plans');
        this.plans = raw ? JSON.parse(raw) : [];
      } catch(e) { this.plans = []; }

      // Content Items
      try {
        const raw = WorkspaceStorage.getItem('personal_workspace_content_items');
        this.contentItems = raw ? JSON.parse(raw) : [];
      } catch(e) { this.contentItems = []; }

      // Action Status — pakai WorkspaceStorage biar cross-device
      try {
        const raw = WorkspaceStorage.getItem('ws_notif_action_status');
        this.actionStatus = raw ? JSON.parse(raw) : {};
      } catch(e) { this.actionStatus = {}; }

      // Force re-compute actionNotifs (habits from ws_habit_notifs dibaca langsung di computed)
      this.actionStatus = { ...this.actionStatus };

      // Emit count terbaru setelah load
      this.$nextTick(() => {
        this.$emit('unread-count-changed', this.totalUnread);
      });
    },

    handleInfoClick(notif) {
      if (notif.page) {
        this.$emit('navigate', notif.page);
        this.$emit('close');
      }
    },

    handleActionClick(notif) {
      if (notif.done || notif.missed) {
        this.undoActionClick(notif);
        return;
      }
      // Gerbang jendela 4 jam: di luar jendela → terkunci (toast), tidak bisa dicentang
      if (notif.isHabit) {
        const _g = _wsHabitGate(notif.id);
        if (_g.blocked && _g.reason === 'time') { _wsToast(_g.message); return; }
      }
      // Gerbang khusus habit "Dzikir Waktu": kalau dzikir sesi ini belum tuntas,
      // jangan biarkan ditandai selesai — total locked, sesuai instruksi.
      if (notif.isHabit && notif.isDzikirWaktu && notif.dzikirLocked) {
        this.openDzikirCounter();
        return;
      }
      // Play suara checklist dulu
      NotifSound.playCheck();
      // Tandai selesai di notif status
      if (!this.actionStatus[this.todayStr]) {
        this.actionStatus[this.todayStr] = {};
      }
      this.actionStatus[this.todayStr][notif.id] = true;
      WorkspaceStorage.setItem('ws_notif_action_status', JSON.stringify(this.actionStatus));
      // Akhirnya dikerjakan → putus rentetan kelewat berturut-turut (kalau ada)
      try { _resetReminderMissStreak(notif.id); } catch(e) {}

      // Kalau ini adalah habit → centang juga di habit tracker
      if (notif.isHabit) {
        try {
          const habitId = notif.id.replace(/^habit_/, '');
          const raw = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
          if (raw) {
            const habits = JSON.parse(raw);
            const today = new Date();
            const ym = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}`;
            const day = today.getDate();
            const updated = habits.map(h => {
              if (h.id !== habitId) return h;
              const hist = { ...h.history };
              const arr = hist[ym] ? [...hist[ym]] : [];
              if (!arr.includes(day)) arr.push(day);
              hist[ym] = arr.sort((a, b) => a - b);
              return { ...h, history: hist };
            });
            WorkspaceStorage.setItem('aesthetic_habit_tracker_habits', JSON.stringify(updated));
            // Beri tahu Tabel Habit (kalau sedang aktif) untuk reload data
            window.dispatchEvent(new CustomEvent('ws-plans-updated'));
          }
        } catch(e) {}
      }

      // Beri tahu Agenda View (Google Calendar) bahwa status selesai berubah,
      // supaya block di agenda view ikut update tanpa perlu reload halaman.
      window.dispatchEvent(new CustomEvent('ws-notif-status-updated', {
        detail: { date: this.todayStr, id: notif.id, done: true, source: 'notifPanel' }
      }));

      // Emit count terbaru supaya badge langsung berkurang
      this.$nextTick(() => {
        this.$emit('unread-count-changed', this.totalUnread);
      });

      // Kalau habit → navigate ke habitTracker + trigger animasi otomatis di tabel
      if (notif.isHabit) {
        const habitId = notif.id.replace(/^habit_/, '');
        this.$emit('navigate', 'habitTracker');
        this.$emit('trigger-habit', habitId);
        this.$emit('close');
        return;
      }

      // Navigasi ke halaman (skip kalau null, misal tahajud)
      if (notif.page) this.$emit('navigate', notif.page);
      this.$emit('close');
    },

    // ── Buka Dzikir Counter — dipanggil saat item "Dzikir Waktu" masih terkunci ──
    // Tidak menandai selesai apa pun, cuma mengarahkan user untuk menuntaskan dzikirnya dulu.
    openDzikirCounter() {
      this.$emit('open-dzikir');
      this.$emit('close');
    },

    // ── Batalkan tandai selesai (misal salah klik notifikasi) ──
    // Tidak navigate / tidak close panel, supaya user bisa langsung klik item yang benar.
    undoActionClick(notif) {
      NotifSound.playCheck();
      if (this.actionStatus[this.todayStr]) {
        delete this.actionStatus[this.todayStr][notif.id];
        WorkspaceStorage.setItem('ws_notif_action_status', JSON.stringify(this.actionStatus));
      }

      // Kalau ini habit → hapus juga centangan hari ini di histori habit tracker
      if (notif.isHabit) {
        try {
          const habitId = notif.id.replace(/^habit_/, '');
          const raw = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
          if (raw) {
            const habits = JSON.parse(raw);
            const today = new Date();
            const ym = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}`;
            const day = today.getDate();
            const updated = habits.map(h => {
              if (h.id !== habitId) return h;
              const hist = { ...h.history };
              hist[ym] = (hist[ym] || []).filter(d => d !== day);
              return { ...h, history: hist };
            });
            WorkspaceStorage.setItem('aesthetic_habit_tracker_habits', JSON.stringify(updated));
            window.dispatchEvent(new CustomEvent('ws-plans-updated'));
          }
        } catch(e) {}
      }

      // Beri tahu Agenda View (Google Calendar) bahwa status berubah lagi
      window.dispatchEvent(new CustomEvent('ws-notif-status-updated', {
        detail: { date: this.todayStr, id: notif.id, done: false, source: 'notifPanel' }
      }));

      // Emit count terbaru supaya badge bertambah lagi
      this.$nextTick(() => {
        this.$emit('unread-count-changed', this.totalUnread);
      });
    },

    resetDoneToday() {
      if (this.actionStatus[this.todayStr]) {
        this.actionStatus[this.todayStr] = {};
        WorkspaceStorage.setItem('ws_notif_action_status', JSON.stringify(this.actionStatus));
        // Emit count setelah reset
        this.$nextTick(() => {
          this.$emit('unread-count-changed', this.totalUnread);
        });
      }
    },

    cancelManualForm() {
      this.showManualForm = false;
      this.showManualRecurrence = false;
      this.manualForm = { title: '', subtitle: '', date: '', endDate: '', time: '', endTime: '', page: '', category: 'manual', recurrence: 'none' };
    },

    manualRecurrenceLabel(rec, dateStr) {
      const dayNames = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
      let dayName = '', dateNum = '', monthName = '';
      try {
        const d = new Date((dateStr || this.todayStr) + 'T00:00:00');
        dayName = dayNames[d.getDay()];
        dateNum = d.getDate();
        const monthNames = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
        monthName = monthNames[d.getMonth()];
      } catch(_e) {}
      const map = {
        none:    'Tidak berulang',
        daily:   'Setiap hari',
        weekly:  'Setiap ' + dayName,
        monthly: 'Setiap tanggal ' + dateNum,
        yearly:  'Setiap tahun, ' + dateNum + ' ' + monthName,
        weekday: 'Setiap hari kerja (Senin–Jumat)',
        custom:  'Sesuaikan...',
      };
      return map[rec] || map.none;
    },

    manualCategoryLabel(item) {
      const cat = item.category || 'manual';
      if (cat === 'manual') return 'edit by n';
      const found = this.customReminderCategories.find(c => c.key === cat);
      return found ? found.label : 'edit by n';
    },

    deleteManualReminder(id) {
      try {
        const raw = WorkspaceStorage.getItem('ws_manual_notifs');
        let manuals = raw ? JSON.parse(raw) : [];
        manuals = manuals.filter(m => m.id !== id);
        WorkspaceStorage.setItem('ws_manual_notifs', JSON.stringify(manuals));
        this.loadData();
        this.$nextTick(() => {
          this.$emit('unread-count-changed', this.totalUnread);
        });
      } catch(e) {}
    },

    goToCalendar() {
      this.$emit('navigate', 'googleCalendar');
      this.$emit('close');
    },

    loadMissedLog() {
      try {
        const raw = WorkspaceStorage.getItem('ws_missed_tasks');
        const log = _reconcileMissedTaskPlans(raw ? JSON.parse(raw) : []);
        this.missedLog = _filterSkippedFromMissedLog(log);
      } catch(e) { this.missedLog = []; }
    },

    toggleMissedDay(date) {
      const i = this.expandedMissedDays.indexOf(date);
      if (i === -1) this.expandedMissedDays.push(date);
      else this.expandedMissedDays.splice(i, 1);
    },

    deleteMissedEntry(date) {
      this.missedLog = this.missedLog.filter(e => e.date !== date);
      WorkspaceStorage.setItem('ws_missed_tasks', JSON.stringify(this.missedLog));
      this.expandedMissedDays = this.expandedMissedDays.filter(d => d !== date);
    },

    clearAllMissed() {
      this.missedLog = [];
      WorkspaceStorage.setItem('ws_missed_tasks', JSON.stringify([]));
      this.expandedMissedDays = [];
    },

    taskHasPage(task) {
      if (task.type === 'habit') return true;
      return !!task.page;
    },

    handleMissedTaskClick(task) {
      if (task.type === 'habit') {
        const habitId = task.id.replace(/^habit_/, '');
        this.$emit('navigate', 'habitTracker');
        this.$emit('trigger-habit', habitId);
        this.$emit('close');
        return;
      }
      // reminder
      const page = task.page;
      if (page) {
        this.$emit('navigate', page);
        this.$emit('close');
      }
    },

    // Buka modal jadwal ulang (custom tanggal & jam) untuk task terlewat apapun jenisnya
    openMissedReschedule(task, sourceDate) {
      this.missedRescheduleTask = task;
      this.missedRescheduleSourceDate = sourceDate;
      // Default: besok, jam yang sama seperti sebelumnya
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      this.missedRescheduleDate = tomorrow.toISOString().split('T')[0];
      const timeMatch = (task.time || '').match(/(\d{1,2}:\d{2})/);
      this.missedRescheduleTime = timeMatch ? timeMatch[1] : '';
      this.showMissedReschedule = true;
    },

    // Hapus 1 task dari log kelewat (dipakai reschedule & tombol Missed) supaya tidak numpuk
    removeTaskFromMissedLog(date, taskId) {
      const idx = this.missedLog.findIndex(e => e.date === date);
      if (idx === -1) return;
      this.missedLog[idx] = {
        ...this.missedLog[idx],
        tasks: this.missedLog[idx].tasks.filter(t => t.id !== taskId)
      };
      if (this.missedLog[idx].tasks.length === 0) {
        this.missedLog.splice(idx, 1);
        this.expandedMissedDays = this.expandedMissedDays.filter(d => d !== date);
      }
      WorkspaceStorage.setItem('ws_missed_tasks', JSON.stringify(this.missedLog));
    },

    // Tombol "Missed": fungsinya disamakan dengan tombol "Missed" di popup (markPopupItemMissed) —
    // ditandai 'missed' (bukan done) di ws_notif_action_status supaya konsisten di tab "Hari Ini"
    // (tampil coret merah, bukan hilang begitu saja), dan tetap dihitung buat rentetan kelewat
    // berturut-turut (supaya alert "perlu dijadwal ulang" tetap jalan walau ditandai dari sini).
    markMissedTaskAsMissed(entry, task) {
      try {
        const raw = WorkspaceStorage.getItem('ws_notif_action_status');
        const status = raw ? JSON.parse(raw) : {};
        if (!status[entry.date]) status[entry.date] = {};
        status[entry.date][task.id] = 'missed';
        WorkspaceStorage.setItem('ws_notif_action_status', JSON.stringify(status));
        this.actionStatus = { ...status };
        window.dispatchEvent(new CustomEvent('ws-notif-status-updated', {
          detail: { date: entry.date, id: task.id, missed: true, source: 'notifPanelMissed' }
        }));
      } catch(e) {}

      // Ditandai missed = tetap dihitung kelewat buat rentetan berturut-turut
      try { _bumpReminderMissStreak(task.id, entry.date, { title: task.title, subtitle: task.subtitle }); } catch(e) {}

      this.removeTaskFromMissedLog(entry.date, task.id);
      this.showMissedToast(`"${task.title}" ditandai missed`);
    },

    // Tombol "Libur": fungsinya sama seperti tombol "Libur Hari Ini" di Habit Tracker,
    // bedanya ini dipakai untuk tanggal yang sudah terlewat (entry.date), bukan cuma hari ini.
    // Menandai habit tsb libur pada tanggal itu (masuk ke skipDays), lalu hilang dari daftar
    // Terlewat karena bukan lagi dianggap "kelewat" — memang sengaja diliburkan.
    markMissedTaskAsLibur(entry, task) {
      if (task.type !== 'habit') return;
      try { NotifSound.playCheck(); } catch(e) {}

      try {
        const habitId = task.id.replace(/^habit_/, '');
        const raw = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
        if (raw) {
          const habits = JSON.parse(raw);
          const updated = habits.map(h => {
            if (h.id !== habitId) return h;
            const skipDays = Array.isArray(h.skipDays) ? [...h.skipDays] : [];
            if (!skipDays.includes(entry.date)) skipDays.push(entry.date);
            return { ...h, skipDays };
          });
          WorkspaceStorage.setItem('aesthetic_habit_tracker_habits', JSON.stringify(updated));
          // Sinkronisasi ke Habit Tracker & panel lain supaya langsung update
          window.dispatchEvent(new CustomEvent('ws-habit-skip-changed', {
            detail: { habitId, notifId: task.id, skipped: true, date: entry.date }
          }));
          window.dispatchEvent(new CustomEvent('ws-plans-updated'));
        }
      } catch(e) {}

      // Putus rentetan kelewat berturut-turut karena sudah "resolved" (diliburkan, bukan lupa)
      try { _resetReminderMissStreak(task.id); } catch(e) {}

      // Hilangkan dari daftar terlewat
      this.removeTaskFromMissedLog(entry.date, task.id);
      this.showMissedToast(`"${task.title}" ditandai libur 🏖️`);

      this.$nextTick(() => {
        this.$emit('unread-count-changed', this.totalUnread);
      });
    },

    // Tombol "Selesai": akui task yang kelewat itu sebenarnya sudah dikerjakan.
    // Sync penuh ke: actionStatus (biar tidak muncul lagi di snapshot missed),
    // histori Habit Tracker (kalau type habit, dicentang di tanggal aslinya —
    // bukan hari ini), Agenda/Google Calendar view (event ws-notif-status-updated),
    // dan rentetan kelewat berturut-turut (direset karena akhirnya dikerjakan).
    markMissedTaskAsDone(entry, task) {
      // Dzikir Waktu hari ini belum tuntas → arahkan ke panel Dzikir (tidak ditandai selesai)
      if (task.type === 'habit' && _habitGateBlocksId(task.id, entry.date)) return;
      try { NotifSound.playCheck(); } catch(e) {}

      // 1) Tandai selesai di actionStatus untuk TANGGAL asli task tsb (entry.date)
      try {
        const raw = WorkspaceStorage.getItem('ws_notif_action_status');
        const status = raw ? JSON.parse(raw) : {};
        if (!status[entry.date]) status[entry.date] = {};
        status[entry.date][task.id] = true;
        WorkspaceStorage.setItem('ws_notif_action_status', JSON.stringify(status));
        this.actionStatus = { ...status };
      } catch(e) {}

      // 2) Putus rentetan kelewat berturut-turut karena akhirnya dikerjakan
      try { _resetReminderMissStreak(task.id); } catch(e) {}

      // 3) Kalau habit → centang juga di Habit Tracker, pada tanggal task itu terlewat
      if (task.type === 'habit') {
        try {
          const habitId = task.id.replace(/^habit_/, '');
          const raw = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
          if (raw) {
            const habits = JSON.parse(raw);
            const d = new Date(entry.date + 'T00:00:00');
            const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            const day = d.getDate();
            const updated = habits.map(h => {
              if (h.id !== habitId) return h;
              const hist = { ...h.history };
              const arr = hist[ym] ? [...hist[ym]] : [];
              if (!arr.includes(day)) arr.push(day);
              hist[ym] = arr.sort((a, b) => a - b);
              return { ...h, history: hist };
            });
            WorkspaceStorage.setItem('aesthetic_habit_tracker_habits', JSON.stringify(updated));
            window.dispatchEvent(new CustomEvent('ws-plans-updated'));
          }
        } catch(e) {}
      }

      // 4) Beri tahu Agenda View / Google Calendar supaya blok event ikut terupdate
      window.dispatchEvent(new CustomEvent('ws-notif-status-updated', {
        detail: { date: entry.date, id: task.id, done: true, source: 'notifPanelMissed' }
      }));

      // 5) Hilangkan dari daftar terlewat (sudah beres, tidak perlu nongkrong di sini lagi)
      this.removeTaskFromMissedLog(entry.date, task.id);
      this.showMissedToast(`"${task.title}" ditandai selesai ✓`);

      // Emit count terbaru supaya badge unread ikut update
      this.$nextTick(() => {
        this.$emit('unread-count-changed', this.totalUnread);
      });
    },

    showMissedToast(msg) {
      this.missedToastMsg = msg;
      if (this._missedToastTimer) clearTimeout(this._missedToastTimer);
      this._missedToastTimer = setTimeout(() => { this.missedToastMsg = ''; }, 2200);
    },

    confirmMissedReschedule() {
      if (!this.missedRescheduleTask || !this.missedRescheduleDate || !this.missedRescheduleTime) return;
      try {
        const task = this.missedRescheduleTask;
        // Sama seperti penjadwalan manual di halaman masing-masing: habit → Habit Tracker,
        // task plan → Job Logbook/Daily N, sisanya → Pengingat manual.
        const result = _routeReschedule(task, this.missedRescheduleDate, this.missedRescheduleTime, {
          title: task.title,
          subtitle: task.subtitle,
          sourceDate: this.missedRescheduleSourceDate
        });

        if (result.ok) {
          // Reminder sudah dijadwal ulang → putus rentetan kelewatnya, sama seperti di popup
          // (confirmPopupReschedule) supaya alert "perlu dijadwal ulang" tidak nyangkut.
          try { _resetReminderMissStreak(task.id); } catch(e) {}

          if (this.missedRescheduleSourceDate) {
            this.removeTaskFromMissedLog(this.missedRescheduleSourceDate, task.id);
          }
          const msg = result.kind === 'habit'
            ? `Jadwal harian "${task.title}" diubah ke pukul ${this.missedRescheduleTime}`
            : `Dijadwalkan ulang ke ${this.formatMissedDate(this.missedRescheduleDate)} pukul ${this.missedRescheduleTime}`;
          this.showMissedToast(msg);
        }
      } catch(e) {}
      this.showMissedReschedule = false;
      this.missedRescheduleTask = null;
      this.missedRescheduleSourceDate = null;
    },

    formatMissedDate(dateStr) {
      try {
        const d = new Date(dateStr);
        const days = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
        const months = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
        return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
      } catch(e) { return dateStr; }
    },

    daysAgo(dateStr) {
      try {
        const today = new Date(); today.setHours(0,0,0,0);
        const d = new Date(dateStr); d.setHours(0,0,0,0);
        const diff = Math.round((today - d) / (1000 * 60 * 60 * 24));
        if (diff === 0) return 'Hari ini';
        if (diff === 1) return 'Kemarin';
        return `${diff} hari lalu`;
      } catch(e) { return ''; }
    },

    missedSeverityColor(count) {
      if (count >= 4) return '#ef4444';
      if (count >= 2) return '#f59e0b';
      return '#10b981';
    },

    saveManualReminder() {
      if (!this.manualForm.title.trim() || !this.manualForm.time) return;
      const [hh, mm] = this.manualForm.time.split(':').map(Number);
      let endTimeVal = null;
      if (this.manualForm.endTime) {
        const [eh, em] = this.manualForm.endTime.split(':').map(Number);
        endTimeVal = eh * 60 + (em || 0);
      }
      const id = 'manual_' + Date.now();
      // Baca existing manual reminders dari storage
      let manuals = [];
      try {
        const raw = WorkspaceStorage.getItem('ws_manual_notifs');
        manuals = raw ? JSON.parse(raw) : [];
      } catch(e) { manuals = []; }
      // Pengingat berlaku mulai tanggal yang dipilih (default hari ini)
      const startDate = this.manualForm.date || this.todayStr;
      manuals.push({
        id,
        date: startDate,
        endDate: this.manualForm.endDate || null,
        title: this.manualForm.title.trim(),
        subtitle: this.manualForm.subtitle.trim() || 'Pengingat manual',
        time: this.manualForm.time,
        timeVal: hh * 60 + (mm || 0),
        endTime: this.manualForm.endTime || null,
        endTimeVal,
        page: this.manualForm.page || null,
        category: this.manualForm.category || 'manual',
        recurrence: this.manualForm.recurrence || 'none',
        isHabit: false,
        isManual: true
      });
      WorkspaceStorage.setItem('ws_manual_notifs', JSON.stringify(manuals));
      // Reload data supaya item baru langsung muncul
      this.loadData();
      this.cancelManualForm();
      NotifSound.playCheck();
      this.$nextTick(() => {
        this.$emit('unread-count-changed', this.totalUnread);
      });
    }
  }
};


// ============================================================================
// MISSED TASKS PAGE — Full page view untuk riwayat pengingat terlewat
// ============================================================================
const MissedTasksPage = {
  components: { 'reminder-checklist-view': ReminderChecklistView },
  template: `
    <div class="page-module" style="max-width: 680px; margin: 0 auto; padding: 0 16px 48px;">

      <!-- Page Header -->
      <div style="margin-bottom: 28px; padding-top: 8px;">
        <h2 style="margin: 0 0 4px;">Tugas Terlewat</h2>
        <p style="font-size: 13px; color: var(--text-muted); margin: 0;">
          Riwayat pengingat yang belum sempat dikerjakan
        </p>
      </div>

      <!-- Summary chips -->
      <div v-if="missedLog.length > 0" style="display:flex; gap:10px; margin-bottom:20px; flex-wrap:wrap;">
        <div class="notif-missed-chip notif-missed-chip-total">
          <span style="font-size:18px; font-weight:800; line-height:1; color:var(--text-dark);">{{ missedLog.length }}</span>
          <span style="font-size:11px; color:var(--text-muted);">hari terlewat</span>
        </div>
        <div class="notif-missed-chip notif-missed-chip-total">
          <span style="font-size:18px; font-weight:800; line-height:1; color:var(--text-dark);">{{ totalMissedCount }}</span>
          <span style="font-size:11px; color:var(--text-muted);">total item</span>
        </div>
      </div>

      <!-- Empty state -->
      <div v-if="missedLog.length === 0"
           style="display:flex; flex-direction:column; align-items:center; justify-content:center;
                  padding: 64px 24px; background:#fff; border:1.5px solid var(--color-sand);
                  border-radius:16px; text-align:center;">
        <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor"
             stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"
             style="color:var(--color-sand); margin-bottom:12px;">
          <polyline points="9 11 12 14 22 4"/>
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
        </svg>
        <div style="font-size:15px; font-weight:700; color:var(--text-dark); margin-bottom:6px;">
          Semua bersih! 🎉
        </div>
        <div style="font-size:13px; color:var(--text-muted);">
          Tidak ada tugas yang terlewat. Keren banget!
        </div>
      </div>

      <!-- Log entries per day -->
      <div v-for="entry in missedLog" :key="entry.date" class="notif-missed-day" style="margin-bottom:10px;">
        <div class="notif-missed-day-header" @click="toggleDay(entry.date)">
          <div style="display:flex; align-items:center; gap:10px;">
            <div class="notif-missed-dot" :style="{ background: severityColor(entry.tasks.length) }"></div>
            <div>
              <div style="font-size:13px; font-weight:700; color:var(--text-dark);">{{ formatDate(entry.date) }}</div>
              <div style="font-size:11.5px; color:var(--text-muted);">{{ daysAgo(entry.date) }}</div>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:8px;">
            <span class="notif-missed-count"
                  :style="{ background: severityColor(entry.tasks.length) + '22',
                             color: severityColor(entry.tasks.length),
                             border: '1.5px solid ' + severityColor(entry.tasks.length) + '44' }">
              {{ entry.tasks.length }} item
            </span>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
                 stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"
                 :style="{ transition:'transform 0.2s', transform: expandedDays.includes(entry.date) ? 'rotate(180deg)' : 'rotate(0deg)', color:'var(--text-muted)' }">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </div>
        </div>

        <transition name="notif-missed-expand">
          <div v-if="expandedDays.includes(entry.date)" class="notif-missed-tasks">
            <div v-for="task in entry.tasks" :key="task.id" class="notif-missed-task-row-wrap">
              <div class="notif-missed-task-row"
                   :class="{ 'notif-missed-task-clickable': taskHasAction(task) }"
                   :title="taskActionLabel(task)"
                   @click="handleTaskClick(task)">
                <div class="notif-missed-task-icon" :class="'notif-missed-icon-' + (task.type || 'reminder')">
                  <svg v-if="task.type === 'habit'" viewBox="0 0 24 24" width="12" height="12" fill="none"
                       :stroke="task.color || 'var(--color-terracotta)'" stroke-width="2.5"
                       stroke-linecap="round" stroke-linejoin="round">
                    <path d="M8 19a4 4 0 0 1-2.24-7.32A3.5 3.5 0 0 1 9 6.07V6a3 3 0 0 1 6 0v.07a3.5 3.5 0 0 1 3.24 5.61A4 4 0 0 1 16 19Z"/>
                    <path d="M12 19v3"/>
                  </svg>
                  <svg v-else-if="task.type === 'manual'" viewBox="0 0 24 24" width="12" height="12" fill="none"
                       stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/>
                    <line x1="8" y1="12" x2="16" y2="12"/>
                  </svg>
                  <svg v-else viewBox="0 0 24 24" width="12" height="12" fill="none"
                       stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
                  </svg>
                </div>
                <div style="flex:1; min-width:0;">
                  <div style="font-size:13px; font-weight:700; color:var(--text-dark); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                    {{ task.title }}
                  </div>
                  <div style="font-size:11px; color:var(--text-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                    {{ task.subtitle }}
                  </div>
                  <reminder-checklist-view :item-id="task.id" :date="entry.date"></reminder-checklist-view>
                </div>
                <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
                  <span style="font-size:11px; font-weight:700; padding:2px 8px; border-radius:8px;
                               background:var(--bg-cream); border:1px solid var(--color-sand);
                               color:var(--text-dark); white-space:nowrap;">
                    <span v-for="(ln, li) in timeLines(task.endTime ? task.time + ' – ' + task.endTime : task.time)" :key="li" class="ws-time-line">{{ ln }}</span>
                  </span>
                  <svg v-if="taskHasAction(task)" viewBox="0 0 24 24" width="12" height="12" fill="none"
                       stroke="var(--color-terracotta)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
                  </svg>
                </div>
              </div>

              <!-- Per-task actions: Selesai + Jadwal Ulang + Libur (habit saja) + Missed -->
              <div class="notif-missed-task-actions">
                <button class="notif-missed-action-btn notif-missed-action-done notif-missed-action-btn-icon" title="Selesai" @click.stop="markAsDone(entry, task)">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="20 6 9 17 4 12"/>
                  </svg>
                </button>
                <button class="notif-missed-action-btn notif-missed-action-reschedule notif-missed-action-btn-icon" title="Jadwal Ulang" @click.stop="openReschedule(task, entry.date)">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/>
                  </svg>
                </button>
                <button v-if="task.type === 'habit'" class="notif-missed-action-btn notif-missed-action-libur notif-missed-action-btn-icon" title="Libur" @click.stop="markAsLibur(entry, task)">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m14.5 14-5 4"/><path d="m9.5 14 5 4"/>
                  </svg>
                </button>
                <button class="notif-missed-action-btn notif-missed-action-missed notif-missed-action-btn-icon" title="Missed" @click.stop="markAsMissed(entry, task)">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M18 6 6 18"/><path d="m6 6 12 12"/>
                  </svg>
                </button>
              </div>
            </div>

            <!-- Delete button -->
            <div style="padding:8px 0 2px; text-align:right;">
              <button @click.stop="deleteEntry(entry.date)"
                      style="display:inline-flex; align-items:center; gap:4px; padding:4px 10px;
                             border-radius:8px; border:1px solid #fecaca; background:#fef2f2;
                             color:#ef4444; font-size:11px; font-weight:600; cursor:pointer;">
                <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor"
                     stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
                  <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
                </svg>
                Hapus hari ini
              </button>
            </div>
          </div>
        </transition>
      </div>

      <!-- Toast confirmation -->
      <transition name="notif-missed-toast-fade">
        <div v-if="toastMsg" class="notif-missed-toast">{{ toastMsg }}</div>
      </transition>

      <!-- Clear all -->
      <div v-if="missedLog.length > 0" style="margin-top:16px; text-align:center;">
        <button @click="clearAll"
                style="display:inline-flex; align-items:center; gap:6px; padding:9px 20px;
                       border-radius:10px; border:1.5px solid #fecaca; background:#fff;
                       color:#ef4444; font-size:13px; font-weight:600; cursor:pointer;
                       transition: background 0.15s;"
                onmouseover="this.style.background='#fef2f2'"
                onmouseout="this.style.background='#fff'">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
               stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
          </svg>
          Hapus semua riwayat
        </button>
      </div>

      <!-- RESCHEDULE MODAL (untuk task manual) -->
      <transition name="insight-modal-fade">
        <div v-if="showReschedule"
             style="position:fixed; inset:0; z-index:99999; display:flex; align-items:center; justify-content:center; background:rgba(30,22,16,0.45); backdrop-filter:blur(4px); padding:16px;"
             @click.self="showReschedule = false">
          <div style="background:var(--color-paper,#FAF7F2); width:min(400px,95vw); border-radius:18px; box-shadow:0 24px 64px rgba(0,0,0,0.28); overflow:hidden; animation: insightPopIn 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275);">
            <!-- Modal header -->
            <div style="display:flex; align-items:center; gap:12px; padding:16px 20px 13px; background:var(--color-terracotta,#D67B52); color:#fff;">
              <div style="width:36px; height:36px; background:rgba(255,255,255,0.2); border-radius:10px; display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              </div>
              <div style="flex:1; min-width:0;">
                <div style="font-size:14px; font-weight:800;">Jadwal Ulang Pengingat</div>
                <div style="font-size:11px; opacity:0.82; margin-top:1px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">{{ rescheduleTask ? rescheduleTask.title : '' }}</div>
              </div>
              <button @click="showReschedule = false"
                style="background:rgba(255,255,255,0.18); border:none; border-radius:8px; width:32px; height:32px; display:flex; align-items:center; justify-content:center; cursor:pointer; color:#fff; font-size:16px; flex-shrink:0;"
                onmouseover="this.style.background='rgba(255,255,255,0.32)'" onmouseout="this.style.background='rgba(255,255,255,0.18)'">✕</button>
            </div>
            <!-- Modal body -->
            <div style="padding:18px 20px 20px;">
              <p style="font-size:12px; color:var(--text-muted); margin:0 0 14px;">
                Pengingat <strong style="color:var(--text-dark);">{{ rescheduleTask ? rescheduleTask.title : '' }}</strong> akan dijadwalkan ulang ke hari & waktu baru.
              </p>
              <div style="margin-bottom:10px;">
                <label style="font-size:11.5px; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.04em; display:block; margin-bottom:5px;">Tanggal Baru</label>
                <input v-model="rescheduleDate" type="date"
                       style="width:100%; padding:8px 12px; border:1.5px solid var(--color-sand); border-radius:8px; font-size:13px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box;" />
              </div>
              <div style="margin-bottom:16px;">
                <label style="font-size:11.5px; font-weight:700; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.04em; display:block; margin-bottom:5px;">Jam Baru</label>
                <input v-model="rescheduleTime" type="time"
                       style="width:100%; padding:8px 12px; border:1.5px solid var(--color-sand); border-radius:8px; font-size:13px; color:var(--text-dark); background:#fff; outline:none; box-sizing:border-box;" />
              </div>
              <div style="display:flex; gap:8px;">
                <button @click="showReschedule = false"
                        style="flex:1; padding:9px; background:transparent; border:1.5px solid var(--color-sand); border-radius:8px; font-size:13px; font-weight:600; color:var(--text-muted); cursor:pointer;">
                  Batal
                </button>
                <button @click="confirmReschedule"
                        :disabled="!rescheduleDate || !rescheduleTime"
                        style="flex:2; padding:9px; background:var(--color-terracotta,#D67B52); border:none; border-radius:8px; font-size:13px; font-weight:700; color:#fff; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:6px;"
                        :style="{ opacity: (!rescheduleDate || !rescheduleTime) ? 0.5 : 1 }">
                  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                  Simpan Jadwal Baru
                </button>
              </div>
            </div>
          </div>
        </div>
      </transition>
    </div>
  `,

  data() {
    return {
      missedLog: [],
      expandedDays: [],
      showReschedule: false,
      rescheduleTask: null,
      rescheduleSourceDate: null,
      rescheduleDate: '',
      rescheduleTime: '',
      toastMsg: '',
      _toastTimer: null
    };
  },

  computed: {
    totalMissedCount() {
      return this.missedLog.reduce((s, e) => s + e.tasks.length, 0);
    }
  },

  mounted() {
    this.loadData();
    // Refresh saat ada snapshot baru dari NotificationPanel
    window.addEventListener('snapshot-missed-tasks', this.loadData);
    // Refresh kalau ada item yang ditandai selesai dari tempat lain
    // (Habit Tracker / Agenda View), supaya langsung hilang dari sini juga.
    this._onNotifStatusUpdated = (e) => {
      if (e && e.detail && e.detail.source === 'missedTasksPage') return;
      this.loadData();
    };
    window.addEventListener('ws-notif-status-updated', this._onNotifStatusUpdated);
    // Refresh kalau ada item yang diliburkan dari tempat lain (panel notifikasi/popup),
    // supaya langsung hilang dari sini juga — konsisten dengan panel & popup.
    this._onHabitSkipChanged = () => { this.loadData(); };
    window.addEventListener('ws-habit-skip-changed', this._onHabitSkipChanged);
    // Refresh kalau task plan diubah tanggal/judulnya dari halaman Job Logbook, supaya
    // entry lama yang sudah dipindah tanggalnya (atau judulnya diganti) langsung ikut
    // disesuaikan/hilang di sini juga.
    this._onPlansUpdated = () => { this.loadData(); };
    window.addEventListener('ws-plans-updated', this._onPlansUpdated);
    // Refresh kalau pengingat manual atau jam habit diubah/di-drag-reschedule dari Daily N.
    // Sebelumnya kedua event ini tidak di-listen sama sekali di halaman ini, jadi item yang
    // sudah dipindah tanggal/jamnya tetap nyangkut basi di daftar "Terlewat".
    this._onManualOrHabitUpdated = () => { this.loadData(); };
    window.addEventListener('ws-manual-notif-updated', this._onManualOrHabitUpdated);
    window.addEventListener('ws-job-plans-updated', this._onManualOrHabitUpdated);
    window.addEventListener('ws-habit-time-updated', this._onManualOrHabitUpdated);
  },

  beforeUnmount() {
    window.removeEventListener('snapshot-missed-tasks', this.loadData);
    window.removeEventListener('ws-notif-status-updated', this._onNotifStatusUpdated);
    window.removeEventListener('ws-habit-skip-changed', this._onHabitSkipChanged);
    window.removeEventListener('ws-plans-updated', this._onPlansUpdated);
    window.removeEventListener('ws-manual-notif-updated', this._onManualOrHabitUpdated);
    window.removeEventListener('ws-job-plans-updated', this._onManualOrHabitUpdated);
    window.removeEventListener('ws-habit-time-updated', this._onManualOrHabitUpdated);
    if (this._toastTimer) clearTimeout(this._toastTimer);
  },

  methods: {
    timeLines(t) { return globalThis.wsTimeLines(t); },
    loadData() {
      try {
        const raw = WorkspaceStorage.getItem('ws_missed_tasks');
        const log = _reconcileMissedTaskPlans(raw ? JSON.parse(raw) : []);
        this.missedLog = _filterSkippedFromMissedLog(log);
      } catch(e) { this.missedLog = []; }
    },

    toggleDay(date) {
      const i = this.expandedDays.indexOf(date);
      if (i === -1) this.expandedDays.push(date);
      else this.expandedDays.splice(i, 1);
    },

    deleteEntry(date) {
      this.missedLog = this.missedLog.filter(e => e.date !== date);
      WorkspaceStorage.setItem('ws_missed_tasks', JSON.stringify(this.missedLog));
      this.expandedDays = this.expandedDays.filter(d => d !== date);
    },

    clearAll() {
      this.missedLog = [];
      WorkspaceStorage.setItem('ws_missed_tasks', JSON.stringify([]));
      this.expandedDays = [];
    },

    taskHasAction(task) {
      if (task.type === 'habit') return true;
      return !!task.page;
    },

    taskActionLabel(task) {
      if (task.type === 'habit') return 'Klik untuk buka Habit Tracker';
      return task.page ? 'Klik untuk buka halaman' : '';
    },

    handleTaskClick(task) {
      if (task.type === 'habit') {
        // Navigasi ke halaman habitTracker via event global
        window.dispatchEvent(new CustomEvent('ws-navigate', { detail: { page: 'habitTracker' } }));
        return;
      }
      // reminder → navigate
      const page = task.page;
      if (page) {
        window.dispatchEvent(new CustomEvent('ws-navigate', { detail: { page } }));
      }
    },

    // Buka modal jadwal ulang untuk task apapun (habit/manual/taskplan) — user pilih tanggal & jam bebas
    openReschedule(task, sourceDate) {
      this.rescheduleTask = task;
      this.rescheduleSourceDate = sourceDate;
      // Default: besok, jam yang sama seperti sebelumnya (biar tidak langsung kelewat lagi)
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      this.rescheduleDate = tomorrow.toISOString().split('T')[0];
      const timeMatch = (task.time || '').match(/(\d{1,2}:\d{2})/);
      this.rescheduleTime = timeMatch ? timeMatch[1] : '';
      this.showReschedule = true;
    },

    // Hapus 1 task dari log kelewat (dipakai oleh reschedule & tombol Missed) supaya tidak numpuk
    removeTaskFromLog(date, taskId) {
      const idx = this.missedLog.findIndex(e => e.date === date);
      if (idx === -1) return;
      this.missedLog[idx] = {
        ...this.missedLog[idx],
        tasks: this.missedLog[idx].tasks.filter(t => t.id !== taskId)
      };
      if (this.missedLog[idx].tasks.length === 0) {
        this.missedLog.splice(idx, 1);
        this.expandedDays = this.expandedDays.filter(d => d !== date);
      }
      WorkspaceStorage.setItem('ws_missed_tasks', JSON.stringify(this.missedLog));
    },

    // Tombol "Missed": fungsinya disamakan dengan popup & panel notifikasi (markPopupItemMissed /
    // markMissedTaskAsMissed) — ditandai 'missed' di ws_notif_action_status supaya konsisten
    // tampil coret merah di tempat lain, dan tetap dihitung buat rentetan kelewat berturut-turut.
    markAsMissed(entry, task) {
      try {
        const raw = WorkspaceStorage.getItem('ws_notif_action_status');
        const status = raw ? JSON.parse(raw) : {};
        if (!status[entry.date]) status[entry.date] = {};
        status[entry.date][task.id] = 'missed';
        WorkspaceStorage.setItem('ws_notif_action_status', JSON.stringify(status));
        window.dispatchEvent(new CustomEvent('ws-notif-status-updated', {
          detail: { date: entry.date, id: task.id, missed: true, source: 'missedTasksPage' }
        }));
      } catch(e) {}

      try { _bumpReminderMissStreak(task.id, entry.date, { title: task.title, subtitle: task.subtitle }); } catch(e) {}

      this.removeTaskFromLog(entry.date, task.id);
      this.showToast(`"${task.title}" ditandai missed`);
    },

    // Tombol "Libur": fungsinya sama seperti tombol "Libur Hari Ini" di Habit Tracker,
    // bedanya ini dipakai untuk tanggal yang sudah terlewat (entry.date), bukan cuma hari ini.
    // Menandai habit tsb libur pada tanggal itu (masuk ke skipDays), lalu hilang dari daftar
    // Terlewat karena bukan lagi dianggap "kelewat" — memang sengaja diliburkan.
    markAsLibur(entry, task) {
      if (task.type !== 'habit') return;
      try { NotifSound.playCheck(); } catch(e) {}

      try {
        const habitId = task.id.replace(/^habit_/, '');
        const raw = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
        if (raw) {
          const habits = JSON.parse(raw);
          const updated = habits.map(h => {
            if (h.id !== habitId) return h;
            const skipDays = Array.isArray(h.skipDays) ? [...h.skipDays] : [];
            if (!skipDays.includes(entry.date)) skipDays.push(entry.date);
            return { ...h, skipDays };
          });
          WorkspaceStorage.setItem('aesthetic_habit_tracker_habits', JSON.stringify(updated));
          // Sinkronisasi ke Habit Tracker & panel lain supaya langsung update
          window.dispatchEvent(new CustomEvent('ws-habit-skip-changed', {
            detail: { habitId, notifId: task.id, skipped: true, date: entry.date }
          }));
          window.dispatchEvent(new CustomEvent('ws-plans-updated'));
        }
      } catch(e) {}

      // Putus rentetan kelewat berturut-turut karena sudah "resolved" (diliburkan, bukan lupa)
      try { _resetReminderMissStreak(task.id); } catch(e) {}

      this.removeTaskFromLog(entry.date, task.id);
      this.showToast(`"${task.title}" ditandai libur 🏖️`);
    },

    // Tombol "Selesai": akui task yang kelewat itu sebenarnya sudah dikerjakan.
    // Sync ke actionStatus (tanggal asli task), histori Habit Tracker (kalau habit),
    // Agenda/Google Calendar view, dan putus rentetan kelewat berturut-turut.
    // Sama persis mekanismenya dengan panel notifikasi, supaya kedua tempat konsisten.
    markAsDone(entry, task) {
      // Dzikir Waktu hari ini belum tuntas → arahkan ke panel Dzikir (tidak ditandai selesai)
      if (task.type === 'habit' && _habitGateBlocksId(task.id, entry.date)) return;
      try { NotifSound.playCheck(); } catch(e) {}

      try {
        const raw = WorkspaceStorage.getItem('ws_notif_action_status');
        const status = raw ? JSON.parse(raw) : {};
        if (!status[entry.date]) status[entry.date] = {};
        status[entry.date][task.id] = true;
        WorkspaceStorage.setItem('ws_notif_action_status', JSON.stringify(status));
      } catch(e) {}

      try { _resetReminderMissStreak(task.id); } catch(e) {}

      if (task.type === 'habit') {
        try {
          const habitId = task.id.replace(/^habit_/, '');
          const raw = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
          if (raw) {
            const habits = JSON.parse(raw);
            const d = new Date(entry.date + 'T00:00:00');
            const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            const day = d.getDate();
            const updated = habits.map(h => {
              if (h.id !== habitId) return h;
              const hist = { ...h.history };
              const arr = hist[ym] ? [...hist[ym]] : [];
              if (!arr.includes(day)) arr.push(day);
              hist[ym] = arr.sort((a, b) => a - b);
              return { ...h, history: hist };
            });
            WorkspaceStorage.setItem('aesthetic_habit_tracker_habits', JSON.stringify(updated));
            window.dispatchEvent(new CustomEvent('ws-plans-updated'));
          }
        } catch(e) {}
      }

      window.dispatchEvent(new CustomEvent('ws-notif-status-updated', {
        detail: { date: entry.date, id: task.id, done: true, source: 'missedTasksPage' }
      }));

      this.removeTaskFromLog(entry.date, task.id);
      this.showToast(`"${task.title}" ditandai selesai ✓`);
    },

    showToast(msg) {
      this.toastMsg = msg;
      if (this._toastTimer) clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => { this.toastMsg = ''; }, 2200);
    },

    confirmReschedule() {
      if (!this.rescheduleTask || !this.rescheduleDate || !this.rescheduleTime) return;
      try {
        const task = this.rescheduleTask;
        // Sama seperti penjadwalan manual di halaman masing-masing: habit → Habit Tracker,
        // task plan → Job Logbook/Daily N, sisanya → Pengingat manual (dengan seri berulang
        // tetap dipertahankan, bukan dihapus total).
        const result = _routeReschedule(task, this.rescheduleDate, this.rescheduleTime, {
          title: task.title,
          subtitle: task.subtitle,
          sourceDate: this.rescheduleSourceDate
        });

        if (result.ok) {
          // Reminder sudah dijadwal ulang → putus rentetan kelewatnya, sama seperti di popup & panel
          try { _resetReminderMissStreak(task.id); } catch(e) {}

          // Hapus dari log kelewat supaya tidak numpuk lagi di daftar terlewat
          if (this.rescheduleSourceDate) {
            this.removeTaskFromLog(this.rescheduleSourceDate, task.id);
          }
          const msg = result.kind === 'habit'
            ? `Jadwal harian "${task.title}" diubah ke pukul ${this.rescheduleTime}`
            : `Dijadwalkan ulang ke ${this.formatDate(this.rescheduleDate)} pukul ${this.rescheduleTime}`;
          this.showToast(msg);
        }
      } catch(e) {}
      this.showReschedule = false;
      this.rescheduleTask = null;
      this.rescheduleSourceDate = null;
    },

    formatDate(dateStr) {
      try {
        const d = new Date(dateStr);
        const days = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
        const months = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
        return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
      } catch(e) { return dateStr; }
    },

    daysAgo(dateStr) {
      try {
        const today = new Date(); today.setHours(0,0,0,0);
        const d = new Date(dateStr); d.setHours(0,0,0,0);
        const diff = Math.round((today - d) / (1000 * 60 * 60 * 24));
        if (diff === 0) return 'Hari ini';
        if (diff === 1) return 'Kemarin';
        return `${diff} hari lalu`;
      } catch(e) { return ''; }
    },

    severityColor(count) {
      if (count >= 4) return '#ef4444';
      if (count >= 2) return '#f59e0b';
      return '#10b981';
    }
  }
};


// ============================================================================
// QuranNoonPopup — Pop up otomatis jam 12 siang, 1 ayat Al-Qur'an acak setiap hari
// ============================================================================
//   • Muncul tepat jam 12:00 (atau saat web dibuka setelah jam 12 & belum tampil hari itu)
//   • Ayat acak (1 dari 6236 ayat), tampil: Arab + terjemahan Inggris + Indonesia
//   • Tombol "Sudah Saya Ingat" → tutup popup, tidak muncul lagi hari itu
//   • Tombol "Baca Surah Ini" → buka Quran Reader langsung ke surah terkait
//   Storage: WorkspaceStorage
//     ws_quran_noon_shown → { "YYYY-MM-DD": true }
// ============================================================================
const QuranNoonPopup = {
  template: `
    <transition name="quran-noon-fade">
      <div v-if="visible" class="quran-noon-overlay" @click.self="dismissSoft">
        <div class="quran-noon-card">

          <!-- ── Header ── -->
          <div class="quran-noon-header">
            <div class="quran-noon-header-icon">☽</div>
            <div style="flex:1; min-width:0;">
              <div class="quran-noon-title">Tadabbur Siang</div>
              <div class="quran-noon-date">{{ todayLabel }}</div>
            </div>
          </div>

          <!-- ── Body ── -->
          <div class="quran-noon-body">

            <div v-if="loading" class="quran-noon-loading">
              <div class="quran-noon-spinner"></div>
              <span>Memuat ayat...</span>
            </div>

            <div v-else-if="error" class="quran-noon-error">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
              <span>Gagal memuat ayat. Periksa koneksi internet.</span>
              <button class="quran-noon-retry-btn" @click="_fetchRandomAyah">Coba lagi</button>
            </div>

            <template v-else-if="ayah">
              <div class="quran-noon-surah-label">
                QS. {{ ayah.surahNameLatin }} ({{ ayah.surahNameAr }}) : {{ ayah.ayahNoInSurah }}
              </div>
              <div class="quran-noon-arabic" dir="rtl">{{ ayah.arabic }}</div>

              <div class="quran-noon-trans-block">
                <div class="quran-noon-trans-label">🇬🇧 English</div>
                <div class="quran-noon-trans-text">{{ ayah.english }}</div>
              </div>
              <div class="quran-noon-trans-block">
                <div class="quran-noon-trans-label">🇮🇩 Indonesia</div>
                <div class="quran-noon-trans-text">{{ ayah.indo }}</div>
              </div>
            </template>

          </div>

          <!-- ── Footer ── -->
          <div class="quran-noon-footer" v-if="!loading">
            <button v-if="ayah && !error" class="quran-noon-btn-secondary" @click="openInReader">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
              Baca Surah Ini
            </button>
            <button class="quran-noon-btn-primary" @click="markRemembered">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              Sudah Saya Ingat
            </button>
          </div>

        </div>
      </div>
    </transition>
  `,

  emits: ['open-quran'],

  data() {
    return {
      visible: false,
      loading: false,
      error: false,
      ayah: null,
      todayStr: '',
      _interval: null
    };
  },

  computed: {
    todayLabel() {
      const now = new Date();
      const days   = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
      const months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
      return `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`;
    }
  },

  mounted() {
    this.todayStr = this._getTodayStr();
    // Cek saat web dibuka (delay 1.2s biar WorkspaceStorage selesai init) — catch-up kalau sudah lewat jam 12
    setTimeout(() => this._checkTime(), 1200);
    // Polling setiap 30 detik untuk menangkap tepat jam 12:00 saat web sedang terbuka
    this._interval = setInterval(() => this._checkTime(), 30000);
  },

  beforeUnmount() {
    clearInterval(this._interval);
  },

  methods: {
    _getTodayStr() {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    },

    _getShownLog() {
      try { return JSON.parse(WorkspaceStorage.getItem('ws_quran_noon_shown') || '{}'); }
      catch(e) { return {}; }
    },

    _isShownToday() {
      return !!this._getShownLog()[this.todayStr];
    },

    _markShownToday() {
      const log = this._getShownLog();
      log[this.todayStr] = true;
      WorkspaceStorage.setItem('ws_quran_noon_shown', JSON.stringify(log));
    },

    // ── Cek apakah sudah jam 12 siang & belum tampil hari ini ──
    _checkTime() {
      if (this.visible) return;
      this.todayStr = this._getTodayStr();
      if (this._isShownToday()) return;

      const now    = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      if (nowMin >= 12 * 60) {  // jam 12:00 siang sudah tercapai (atau terlewat saat web baru dibuka)
        this._markShownToday();
        this.visible = true;
        this._fetchRandomAyah();
        this._triggerBellShake();
        NotifSound.playNotifSafe();
      }
    },

    _triggerBellShake() {
      const bells = document.querySelectorAll('.desk-notif-float-btn, .ws-notif-btn');
      bells.forEach(btn => {
        btn.classList.remove('bell-has-notif');
        void btn.offsetWidth;
        btn.classList.add('bell-has-notif');
        setTimeout(() => btn.classList.remove('bell-has-notif'), 4000);
      });
    },

    // ── Ambil 1 ayat acak (dari total 6236 ayat dalam Al-Qur'an) ──
    async _fetchRandomAyah() {
      this.loading = true;
      this.error   = false;
      this.ayah    = null;
      try {
        const num  = Math.floor(Math.random() * 6236) + 1;
        const res  = await fetch(`https://api.alquran.cloud/v1/ayah/${num}/editions/quran-uthmani,en.asad,id.indonesian`);
        const json = await res.json();
        if (json.code !== 200 || !json.data || json.data.length < 3) throw new Error('bad response');

        const [arab, eng, indo] = json.data;
        this.ayah = {
          arabic:         arab.text,
          english:        eng.text,
          indo:           indo.text,
          surahNameAr:    arab.surah.name,
          surahNameLatin: arab.surah.englishName,
          surahNo:        arab.surah.number,
          ayahNoInSurah:  arab.numberInSurah
        };
      } catch(e) {
        this.error = true;
      } finally {
        this.loading = false;
      }
    },

    // ── Tombol "Sudah Saya Ingat" — tutup popup, tidak muncul lagi hari ini ──
    markRemembered() {
      NotifSound.flushPendingSound();
      NotifSound.playCheck();
      this.visible = false;
    },

    // ── Tombol "Baca Surah Ini" — set surah aktif lalu buka Quran Reader ──
    openInReader() {
      NotifSound.flushPendingSound();
      if (this.ayah) {
        try {
          const prefs = JSON.parse(WorkspaceStorage.getItem('ws_quran_prefs') || '{}');
          prefs.surahNo = this.ayah.surahNo;
          WorkspaceStorage.setItem('ws_quran_prefs', JSON.stringify(prefs));
        } catch(e) {}
      }
      this.visible = false;
      this.$emit('open-quran');
    },

    // ── Klik di luar card — tutup sementara (sudah ditandai shown saat trigger) ──
    dismissSoft() {
      NotifSound.flushPendingSound();
      this.visible = false;
    }
  }
};


// ============================================================================
// DailyQuotePopup — Pop up otomatis setiap pertama kali app dibuka di hari itu
// ============================================================================
//   • Ambil 1 kalimat acak dari Koleksi Inspirasi (inspiration_quotes) → dipakai
//     sebagai AFIRMASI HARIAN
//   • User mengucapkan afirmasi itu berulang kali, lalu tap tombol bulat besar
//     tiap kali selesai satu pengulangan (counter + ring progress)
//   • Target pengulangan default 5x, bisa diubah dengan tombol − / + (1–20),
//     pilihan target diingat untuk hari-hari berikutnya
//   • Tombol "Selesai" baru aktif kalau target sudah tercapai → simpan log, tutup
//   • WAJIB diselesaikan — tidak ada tombol lewati, klik di luar card tidak menutup
//   • Kalau Koleksi Inspirasi masih kosong → popup tidak muncul (skip diam-diam)
//   Storage: WorkspaceStorage
//     ws_daily_quote_shown  → { "YYYY-MM-DD": true }
//     ws_daily_quote_target → "5"  (target pengulangan terakhir yang dipilih)
//     ws_quote_writing_log  → { "YYYY-MM-DD": { quoteId, source, original, mode:'repeat',
//                                                 count, target, matched, time } }
// ============================================================================
const DailyQuotePopup = {
  template: `
    <transition name="daily-quote-fade">
      <div v-if="visible" class="daily-quote-overlay">
        <div class="daily-quote-card">

          <!-- ── Header ── -->
          <div class="daily-quote-header">
            <div class="daily-quote-header-icon">✨</div>
            <div style="flex:1; min-width:0;">
              <div class="daily-quote-title">Afirmasi Hari Ini</div>
              <div class="daily-quote-date">{{ todayLabel }}</div>
            </div>
          </div>

          <!-- ── Body ── -->
          <div class="daily-quote-body" v-if="quote">

            <template v-if="!submitted">
              <div class="daily-quote-text">&ldquo;{{ quote.quote }}&rdquo;</div>
              <div v-if="quote.source" class="daily-quote-source">— {{ quote.source }}</div>

              <div class="daily-quote-repeat-area">
                <div class="daily-quote-write-label" style="width:100%; justify-content:center;">
                  Ucapkan afirmasi di atas, lalu tap tombol tiap selesai 1x
                </div>

                <!-- Tombol pengulangan (ring progress + counter) -->
                <button type="button"
                  class="daily-quote-repeat-btn"
                  :class="{ done: isDone, bump: bump }"
                  :aria-label="'Pengulangan ' + count + ' dari ' + target + '. Tap untuk menambah.'"
                  @click.stop="tapRepeat">
                  <svg class="daily-quote-ring" viewBox="0 0 120 120" aria-hidden="true">
                    <circle class="daily-quote-ring-bg" cx="60" cy="60" r="54"/>
                    <circle class="daily-quote-ring-fg" cx="60" cy="60" r="54"
                      :stroke-dasharray="ringCirc" :stroke-dashoffset="ringOffset"/>
                  </svg>
                  <span class="daily-quote-repeat-inner">
                    <span class="daily-quote-repeat-count">{{ count }}<small>/{{ target }}</small></span>
                    <span class="daily-quote-repeat-hint">{{ isDone ? 'Target tercapai ✓' : 'Tap setelah mengucapkan' }}</span>
                  </span>
                </button>

                <!-- Titik progress -->
                <div class="daily-quote-dots" aria-hidden="true">
                  <span v-for="n in target" :key="n" class="daily-quote-dot" :class="{ on: n <= count }"></span>
                </div>

                <!-- Kontrol: kurangi 1 & atur target -->
                <div class="daily-quote-repeat-controls">
                  <button type="button" class="daily-quote-reset-voice" :disabled="count === 0" @click.stop="undoRepeat">
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 .49-3.51"/></svg>
                    Kurangi 1
                  </button>
                  <div class="daily-quote-target">
                    <span class="daily-quote-target-label">Target</span>
                    <button type="button" class="daily-quote-target-btn" :disabled="target <= 1" @click.stop="changeTarget(-1)" aria-label="Kurangi target">−</button>
                    <span class="daily-quote-target-val">{{ target }}x</span>
                    <button type="button" class="daily-quote-target-btn" :disabled="target >= 20" @click.stop="changeTarget(1)" aria-label="Tambah target">+</button>
                  </div>
                </div>
              </div>
            </template>

            <div v-else class="daily-quote-success">
              <div class="daily-quote-success-icon">🎉</div>
              <div class="daily-quote-success-text">Mantap! Afirmasi diulang {{ count }}x hari ini.</div>
            </div>

          </div>

          <!-- ── Footer ── -->
          <div class="daily-quote-footer" v-if="quote && !submitted">
            <button type="button" class="daily-quote-btn-submit" :disabled="!isDone" @click.stop="submitRepeat">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              {{ isDone ? 'Selesai' : 'Selesai (' + count + '/' + target + ')' }}
            </button>
          </div>

        </div>
      </div>
    </transition>
  `,

  data() {
    return {
      visible: false,
      quote: null,
      submitted: false,
      count: 0,       // jumlah pengulangan yang sudah dilakukan
      target: 5,      // target pengulangan (default 5x)
      bump: false     // animasi kecil tiap tap
    };
  },

  computed: {
    // todayStr selalu live — tidak stale walaupun app dibuka lintas tengah malam
    todayStr() {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    },
    todayLabel() {
      const now = new Date();
      const days   = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
      const months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
      return `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`;
    },
    isDone() {
      return this.count >= this.target;
    },
    ringCirc() {
      return 2 * Math.PI * 54;
    },
    ringOffset() {
      const pct = this.target > 0 ? Math.min(this.count / this.target, 1) : 0;
      return this.ringCirc * (1 - pct);
    }
  },

  mounted() {
    // Cek sekali saat app pertama kali dibuka (delay 1s biar WorkspaceStorage selesai init)
    setTimeout(() => this._checkOnOpen(), 1000);
  },

  methods: {
    // ── Public: bisa dipanggil manual setelah reset ws_daily_quote_shown
    //    lewat DevTools tanpa perlu refresh halaman
    checkAndShow() {
      this._checkOnOpen();
    },

    // ══════════════════════════════════════════════
    // TAP: tambah 1 pengulangan
    // ══════════════════════════════════════════════
    tapRepeat() {
      if (this.submitted) return;
      // Boleh lanjut tap melewati target? Tidak — berhenti di target.
      if (this.count >= this.target) return;
      this.count++;

      // Animasi + getar halus di HP
      this.bump = false;
      void this.$el && this.$el.offsetWidth;
      this.bump = true;
      setTimeout(() => { this.bump = false; }, 220);
      try { if (navigator.vibrate) navigator.vibrate(this.count >= this.target ? [20, 40, 20] : 15); } catch(e) {}

      if (this.count >= this.target) {
        try { NotifSound.playCheck(); } catch(e) {}
      }
    },

    // ── Kurangi 1 kalau salah tap ──
    undoRepeat() {
      if (this.count > 0 && !this.submitted) this.count--;
    },

    // ── Ubah target pengulangan (1–20), simpan sebagai preferensi ──
    changeTarget(delta) {
      const next = Math.max(1, Math.min(20, this.target + delta));
      if (next === this.target) return;
      this.target = next;
      if (this.count > this.target) this.count = this.target;
      try { WorkspaceStorage.setItem('ws_daily_quote_target', String(this.target)); } catch(e) {}
    },

    _loadTarget() {
      try {
        const n = parseInt(WorkspaceStorage.getItem('ws_daily_quote_target'), 10);
        return (n >= 1 && n <= 20) ? n : 5;
      } catch(e) { return 5; }
    },

    _loadQuotes() {
      try {
        const raw = WorkspaceStorage.getItem('inspiration_quotes');
        return raw ? JSON.parse(raw) : [];
      } catch(e) { return []; }
    },

    _triggerBellShake() {
      const bells = document.querySelectorAll('.desk-notif-float-btn, .ws-notif-btn');
      bells.forEach(btn => {
        btn.classList.remove('bell-has-notif');
        void btn.offsetWidth;
        btn.classList.add('bell-has-notif');
        setTimeout(() => btn.classList.remove('bell-has-notif'), 4000);
      });
    },

    // ── Tampilkan popup setiap kali web dibuka. Aman dipanggil berulang. ──
    _checkOnOpen() {
      const quotes = this._loadQuotes();
      if (!quotes.length) return; // Koleksi Inspirasi masih kosong → skip diam-diam

      // Sudah selesai hari ini? → skip
      try {
        const raw  = WorkspaceStorage.getItem('ws_daily_quote_shown');
        const seen = raw ? JSON.parse(raw) : {};
        if (seen[this.todayStr]) return;
      } catch(e) {}

      const random = quotes[Math.floor(Math.random() * quotes.length)];
      this.quote     = random;
      this.target    = this._loadTarget();
      this.count     = 0;
      this.submitted = false;

      this.visible = true;
      this._triggerBellShake();
      NotifSound.playNotifSafe();
    },

    // ── Tandai sudah ditampilkan hari ini ──
    _markShownToday() {
      try {
        const raw  = WorkspaceStorage.getItem('ws_daily_quote_shown');
        const seen = raw ? JSON.parse(raw) : {};
        seen[this.todayStr] = true;
        WorkspaceStorage.setItem('ws_daily_quote_shown', JSON.stringify(seen));
      } catch(e) {}
    },

    // ══════════════════════════════════════════════
    // SUBMIT: target pengulangan tercapai
    // ══════════════════════════════════════════════
    submitRepeat() {
      if (!this.isDone || !this.quote || this.submitted) return;

      try {
        NotifSound.flushPendingSound();
        this._saveLog();
        this._markShownToday();
        this.submitted = true;

        // Auto tutup setelah feedback singkat ditampilkan
        setTimeout(() => { this.visible = false; }, 1400);
      } catch(err) {
        console.error('[DailyQuotePopup] submitRepeat error:', err);
      }
    },

    // ── Simpan log harian ──
    _saveLog() {
      try {
        const raw = WorkspaceStorage.getItem('ws_quote_writing_log');
        const log = raw ? JSON.parse(raw) : {};
        log[this.todayStr] = {
          quoteId:  this.quote.id,
          source:   this.quote.source || '',
          original: this.quote.quote,
          mode:     'repeat',
          count:    this.count,
          target:   this.target,
          matched:  true,
          time: new Date().toISOString()
        };
        WorkspaceStorage.setItem('ws_quote_writing_log', JSON.stringify(log));
      } catch(e) {}
    }
  }
};


// ============================================================================
// MomentEveningPopup — Pop up otomatis jam 20:00 malam kalau momen "365 Hari"
// hari ini BELUM diisi manual sama sekali
// ============================================================================
//   • Muncul tepat jam 20:00 (atau saat web dibuka setelah jam 20:00 & belum
//     tampil hari itu), TAPI hanya kalau hari ini belum ada momen tersimpan
//     di data "365 Hari" (gcal_year_dots_entries).
//   • Kalau hari ini sudah ada momen (judul/cerita/foto) → popup tidak muncul.
//   • Modal input langsung di popup ini (judul + cerita singkat), simpan
//     langsung ke storage yang sama dipakai fitur "365 Hari" di Daily N,
//     supaya datanya otomatis konsisten & sinkron ke tab "Moment" juga.
//   • Tombol "Buka Editor Lengkap" → pindah ke Daily N, tab 365 Hari, hari ini
//     (bisa tambah foto / lebih dari satu momen di sana).
//   Storage: WorkspaceStorage
//     ws_moment_evening_shown → { "YYYY-MM-DD": true }
//     gcal_year_dots_entries  → { "YYYY-MM-DD": { moments: [...], coverId } }  (dipakai bareng "365 Hari")
// ============================================================================
const MomentEveningPopup = {
  template: `
    <transition name="moment-eve-fade">
      <div v-if="visible" class="moment-eve-overlay" @click.self="dismiss">
        <div class="moment-eve-card">

          <!-- ── Header ── -->
          <div class="moment-eve-header">
            <div class="moment-eve-header-icon">
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"></path></svg>
            </div>
            <div style="flex:1; min-width:0;">
              <div class="moment-eve-title">Momen Hari Ini Belum Diisi</div>
              <div class="moment-eve-date">{{ todayLabel }}</div>
            </div>
          </div>

          <!-- ── Body ── -->
          <div class="moment-eve-body">
            <p class="moment-eve-intro">Udah jam 8 malam, tapi momen hari ini belum dicatat. Yuk isi sebentar sebelum lupa ✦</p>

            <div style="margin-bottom: 12px;">
              <label style="font-size: 11.5px; font-weight: 600; color: var(--text-muted); display:block; margin-bottom: 5px;">Judul singkat <span style="font-weight:400; opacity:0.75;">(opsional)</span></label>
              <input type="text" class="gcal-input" v-model="momentTitle" maxlength="80" placeholder="Contoh: Ngobrol seru sama Ayah" />
            </div>

            <div style="margin-bottom: 4px;">
              <label style="font-size: 11.5px; font-weight: 600; color: var(--text-muted); display:block; margin-bottom: 5px;">Ceritanya apa hari ini?</label>
              <textarea class="gcal-input" v-model="momentText" rows="3" maxlength="500"
                        style="resize: vertical; min-height: 64px;"
                        placeholder="Tulis momen singkat hari ini..."
                        @keydown.enter.meta="saveMoment" @keydown.enter.ctrl="saveMoment"></textarea>
              <span style="font-size: 11px; color: var(--text-muted); display:block; text-align:right; margin-top: 3px;">{{ momentText.length }}/500</span>
            </div>

            <div v-if="saved" class="moment-eve-saved">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
              Momen tersimpan ✦
            </div>
          </div>

          <!-- ── Footer ── -->
          <div class="moment-eve-footer">
            <button class="moment-eve-btn-secondary" @click="openFullEditor">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"></path></svg>
              Editor Lengkap
            </button>
            <button class="moment-eve-btn-ghost" @click="dismiss">Nanti Saja</button>
            <button class="moment-eve-btn-primary" @click="saveMoment" :disabled="!canSave" :style="!canSave ? {opacity:0.5, cursor:'not-allowed'} : {}">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>
              Simpan Momen
            </button>
          </div>

        </div>
      </div>
    </transition>
  `,

  data() {
    return {
      visible: false,
      todayStr: '',
      momentTitle: '',
      momentText: '',
      saved: false,
      _interval: null
    };
  },

  computed: {
    todayLabel() {
      const now = new Date();
      const days   = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
      const months = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
      return `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`;
    },
    canSave() {
      return !!(this.momentTitle.trim() || this.momentText.trim());
    }
  },

  mounted() {
    this.todayStr = this._getTodayStr();
    // Cek saat web dibuka (delay 1.2s biar WorkspaceStorage selesai init) — catch-up kalau sudah lewat jam 20:00
    setTimeout(() => this._checkTime(), 1200);
    // Polling setiap 30 detik untuk menangkap tepat jam 20:00 saat web sedang terbuka
    this._interval = setInterval(() => this._checkTime(), 30000);
  },

  beforeUnmount() {
    clearInterval(this._interval);
  },

  methods: {
    _getTodayStr() {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    },

    _getShownLog() {
      try { return JSON.parse(WorkspaceStorage.getItem('ws_moment_evening_shown') || '{}'); }
      catch(e) { return {}; }
    },

    _isShownToday() {
      return !!this._getShownLog()[this.todayStr];
    },

    _markShownToday() {
      const log = this._getShownLog();
      log[this.todayStr] = true;
      WorkspaceStorage.setItem('ws_moment_evening_shown', JSON.stringify(log));
    },

    // ── Ambil semua entri "365 Hari" dari storage ──
    _getYearDotsEntries() {
      try { return JSON.parse(WorkspaceStorage.getItem('gcal_year_dots_entries') || '{}'); }
      catch(e) { return {}; }
    },

    // ── Cek apakah hari ini sudah ada momen manual yang keisi (judul/cerita/foto) ──
    _isTodayFilled() {
      const entries = this._getYearDotsEntries();
      const entry = entries[this.todayStr];
      if (!entry) return false;
      const moments = Array.isArray(entry.moments) ? entry.moments : (entry.text !== undefined || entry.photo !== undefined ? [entry] : []);
      return moments.some(m => m && ((m.title && m.title.trim()) || (m.text && m.text.trim()) || m.photo));
    },

    // ── Cek apakah sudah jam 20:00 malam & momen hari ini belum diisi ──
    _checkTime() {
      if (this.visible) return;
      this.todayStr = this._getTodayStr();
      if (this._isShownToday()) return;

      const now    = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      if (nowMin >= 20 * 60) {  // jam 20:00 malam sudah tercapai (atau terlewat saat web baru dibuka)
        if (this._isTodayFilled()) {
          // Sudah ada momen manual hari ini — nggak perlu diingatkan lagi
          this._markShownToday();
          return;
        }
        this._markShownToday();
        this.visible = true;
        this.momentTitle = '';
        this.momentText = '';
        this.saved = false;
        this._triggerBellShake();
        NotifSound.playNotifSafe();
      }
    },

    _triggerBellShake() {
      const bells = document.querySelectorAll('.desk-notif-float-btn, .ws-notif-btn');
      bells.forEach(btn => {
        btn.classList.remove('bell-has-notif');
        void btn.offsetWidth;
        btn.classList.add('bell-has-notif');
        setTimeout(() => btn.classList.remove('bell-has-notif'), 4000);
      });
    },

    // ── Simpan momen langsung dari popup ke storage "365 Hari" ──
    saveMoment() {
      if (!this.canSave) return;
      NotifSound.flushPendingSound();
      try {
        const entries = this._getYearDotsEntries();
        const existing = entries[this.todayStr];
        const prevMoments = existing && Array.isArray(existing.moments) ? existing.moments : [];
        const id = 'm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
        const newMoment = { id, title: this.momentTitle.trim(), text: this.momentText.trim(), photo: '', updatedAt: Date.now() };
        const moments = [...prevMoments, newMoment];
        entries[this.todayStr] = { moments, coverId: (existing && existing.coverId) || id };
        WorkspaceStorage.setItem('gcal_year_dots_entries', JSON.stringify(entries));
      } catch(e) { /* ignore */ }

      NotifSound.playCheck();
      this.saved = true;
      setTimeout(() => { this.visible = false; }, 900);
    },

    // ── Tombol "Editor Lengkap" — pindah ke Daily N tab 365 Hari hari ini ──
    openFullEditor() {
      NotifSound.flushPendingSound();
      globalThis.__wsPendingQuickAction = 'openYear365Today';
      globalThis.dispatchEvent(new CustomEvent('navigate-to-page', { detail: 'googleCalendar' }));
      this.visible = false;
    },

    // ── Tutup popup tanpa menyimpan (sudah ditandai shown saat trigger) ──
    dismiss() {
      NotifSound.flushPendingSound();
      this.visible = false;
    }
  }
};
