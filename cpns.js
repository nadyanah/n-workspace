// Halaman "Persiapan CPNS 2026-2027". Semua data di satu key: career_cpns
const CPNS_KEY = 'career_cpns';

// Surat Kepala BKN 7758/2026, pendaftaran disesuaikan lewat surat 9002/2026
const CPNS_DEFAULT = () => ({
  archived: false, instansi: '', formasi: '',
  jadwal: [
    ['Pendaftaran di SSCASN', '2026-11-27', '2026-12-27'],
    ['Seleksi administrasi', '2026-11-27', '2027-01-04'],
    ['Pengumuman hasil administrasi', '2027-01-05', '2027-01-08'],
    ['Masa sanggah', '2027-01-09', '2027-01-11'],
    ['Pengumuman jadwal & lokasi SKD', '2027-01-27', '2027-02-01'],
    ['SKD', '2027-02-02', '2027-02-21'],
    ['Pengumuman hasil SKD', '2027-03-01', '2027-03-07'],
    ['SKB CAT', '2027-03-30', '2027-04-06'],
    ['Pengumuman hasil akhir', '2027-04-15', '2027-04-20'],
    ['Usul penetapan NIP', '2027-05-08', '2027-05-22'],
  ].map(([nama, mulai, akhir]) => ({ nama, mulai, akhir })),
  tugas: ['Submit pendaftaran di SSCASN & simpan kartunya', 'Baca kisi-kisi SKD (TWK, TIU, TKP)',
    'Tryout awal untuk tahu titik lemah', 'Susun jadwal belajar mingguan', 'Pelajari materi SKB sesuai formasi']
    .map((teks, i) => ({ id: i + 1, teks, done: false })),
  skor: [], salah: [], latihan: [], belajar: [],
  log: {}, materi: {}, lencana: [], targetMenit: 60, tglUjian: '', sejak: '', jalur: 'umum', timer: null,
  hasil: { adm: '', skd: '', skb: '' }, lokasiSkd: '', pakaianSkd: '', bawaan: {}, daftarBawaan: null, jamSkd: '', tglSkb: '', jamSkb: '',
});

function loadCpns() {
  try {
    const raw = WorkspaceStorage.getItem(CPNS_KEY);
    return { ...CPNS_DEFAULT(), ...(raw ? JSON.parse(raw) : {}) };
  } catch (_e) { return null; } // gagal baca: jangan timpa data lama
}

const isoLokal = (t) => new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const NAMA_HARI = [[1, 'Sen'], [2, 'Sel'], [3, 'Rab'], [4, 'Kam'], [5, 'Jum'], [6, 'Sab'], [0, 'Min']];
const menit = (jam) => { const [h, m] = jam.split(':').map(Number); return h * 60 + m; };
const kodeUnik = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);

function pengingat(id, date, title, subtitle, extra) {
  return {
    id, date, title, subtitle, time: null, timeVal: -1, endDate: null, endTime: null, endTimeVal: null, allDay: true,
    page: 'cpnsPrep', category: 'manual', recurrence: 'none', customRecurrence: null,
    excludedDates: [], isHabit: false, isManual: true, ...extra,
  };
}

// Tanggal sesi belajar pertama mulai hari ini. null kalau sudah tidak ada sesi lagi.
function sesiPertama(b, today) {
  const t = new Date((b.mulai > today ? b.mulai : today) + 'T00:00');
  if (b.hari.length) while (!b.hari.includes(t.getDay())) t.setDate(t.getDate() + 1);
  else if (b.mulai < today) return null;
  const iso = isoLokal(t);
  return b.akhir && b.hari.length && iso > b.akhir ? null : iso;
}

// Tiga penentuan lulus dan dua tes yang tanggalnya beda tiap peserta. Dikenali dari nama jadwal.
const GERBANG = { adm: [/hasil administrasi/i, 'administrasi'], skd: [/hasil SKD/i, 'SKD'], skb: [/hasil akhir/i, 'SKB'] };
const gerbangDari = (j) => Object.keys(GERBANG).find(k => GERBANG[k][0].test(j.nama));
const tesDari = (j) => (/^(pelaksanaan |tes )?SKD$/i.test(j.nama.trim()) ? 'skd' : /^SKB( CAT)?$/i.test(j.nama.trim()) ? 'skb' : null);
// Hanya tryout SKD lengkap yang punya nilai TWK, TIU, dan TKP sekaligus
const tanyaNilai = (b) => (/^(Tryout SKD(:|$)|(Tryout )?SKD (TWK|TIU|TKP)(:|$))/i.test(b.materi) ? { tanya: true } : {});
// Daftar awal: ketentuan umum CAT BKN. Peserta bisa mengubahnya mengikuti pengumuman instansi.
const BAWAAN = [
  ['kartu', 'Kartu peserta ujian dari SSCASN (sudah dicetak)'],
  ['ktp', 'KTP asli atau dokumen kependudukan sah lain yang diterima'],
  ['baju', 'Pakaian rapi sesuai instansi (bukan kaos, jeans, atau sandal)'],
  ['pensil', 'Pensil kayu'],
  ['tiba', 'Rencana tiba paling lambat 60 menit sebelum sesi'],
  ['rute', 'Rute dan waktu tempuh ke lokasi sudah dicek'],
  ['aturan', 'Pengumuman instansi tentang tata tertib sudah dibaca'],
].map(([id, teks]) => ({ id, teks }));
// [pola nama tersimpan, nama tampilan, yang perlu dilakukan peserta]. Urutan penting: yang lebih spesifik dulu
const INFO_TAHAP = [
  [/^pendaftaran/i, 'Pendaftaran', 'Kirim pendaftaran di SSCASN sebelum batas waktu, lalu simpan kartu pendaftaran.'],
  [/hasil administrasi/i, 'Pengumuman Administrasi', 'Cek status kelulusan administrasi di akun SSCASN.'],
  [/^seleksi administrasi/i, 'Seleksi Administrasi', 'Berkas sedang diverifikasi instansi. Sambil menunggu, mulai latihan SKD.'],
  [/sanggah/i, 'Masa Sanggah', 'Jika tidak lulus dan punya dasar yang kuat, ajukan sanggahan lewat SSCASN.'],
  [/jadwal.*SKD/i, 'Jadwal & Lokasi SKD', 'Catat tanggal, sesi, dan lokasi tes, lalu cetak kartu ujian.'],
  [/hasil SKD/i, 'Pengumuman SKD', 'Cek apakah nama masuk daftar peserta SKB.'],
  [/^(pelaksanaan |tes )?SKD$/i, 'Tes SKD', 'Siapkan KTP dan kartu ujian, dan datang sesuai waktu yang ditentukan.'],
  [/^SKB( CAT)?$/i, 'Tes SKB', 'Pelajari materi sesuai formasi dan cek ketentuan tes dari instansi.'],
  [/hasil akhir/i, 'Pengumuman Akhir', 'Cek hasil akhir seleksi di akun SSCASN.'],
  [/penetapan NIP/i, 'Penetapan NIP', 'Lengkapi Daftar Riwayat Hidup dan dokumen pemberkasan.'],
];
const infoTahap = (j) => (!j.sendiri && INFO_TAHAP.find(x => x[0].test(j.nama.trim()))) || null;
// Tahap yang kamu kerjakan sendiri, jadi bisa ditandai sudah
const bisaDitandai = (j) => !!j.sendiri || !!tesDari(j) || /^pendaftaran|penetapan NIP|jadwal.*SKD/i.test(j.nama);
// Tanggal tesmu, hanya kalau masih di dalam rentang jadwalnya
function tesKu(d, j) {
  const k = tesDari(j);
  const tgl = k === 'skd' ? d.tglUjian : k === 'skb' ? d.tglSkb : '';
  return tgl && tgl >= j.mulai && tgl <= j.akhir ? { nama: k.toUpperCase(), tgl, jam: (k === 'skd' ? d.jamSkd : d.jamSkb) || '' } : null;
}
// Tahap yang tidak kamu ikuti karena belum lulus di tahap sebelumnya (jadwal buatan sendiri tidak ikut)
function gugur(d, j) {
  if (j.sendiri) return false;
  return Object.keys(GERBANG).some(k => {
    if ((d.hasil || {})[k] !== 'gagal') return false;
    const umum = d.jadwal.find(x => GERBANG[k][0].test(x.nama));
    return !!umum && j.mulai > umum.mulai && !(k === 'adm' && /sanggah/i.test(j.nama));
  });
}

// Salin jadwal ke pengingat Daily N (ws_manual_notifs).
// d.terkirim mencegah pengingat yang sudah kamu hapus di Daily N muncul lagi.
// Kategori Daily N untuk semua pengingat dari halaman ini. Memakai kategori milikmu kalau sudah ada, kalau belum dibuatkan.
function kategoriKarier() {
  try {
    const list = JSON.parse(WorkspaceStorage.getItem('gcal_custom_reminder_categories') || '[]');
    const ada = list.find(c => /^career(and)?growth(and|dan)?skills?$/.test(String(c.label).toLowerCase().replace(/[^a-z]/g, '')));
    if (ada) return ada.key;
    const baru = { key: 'custom_career_growth_skill', label: 'Career Growth & Skill', color: '#039BE5' };
    WorkspaceStorage.setItem('gcal_custom_reminder_categories', JSON.stringify([...list, baru]));
    return baru.key;
  } catch (_e) { return null; } // daftar kategori tidak terbaca: jangan ditimpa
}

function syncDailyN(d) {
  let list;
  try { list = JSON.parse(WorkspaceStorage.getItem('ws_manual_notifs') || '[]'); } catch (_e) { return; }
  const now = new Date();
  const today = isoLokal(now);
  const kemarin = isoLokal(new Date(now - 864e5));
  const mau = new Map();
  if (!d.archived) {
    d.jadwal.forEach(j => {
      if (gugur(d, j) || j.beres) return;
      const tes = tesKu(d, j);
      if (tes) {
        if (tes.tgl < today) return;
        const id = `manual_cpns_tes_${tes.nama}_${tes.tgl}_${tes.jam}`;
        const extra = tes.jam ? { time: tes.jam, timeVal: menit(tes.jam), allDay: false } : {};
        mau.set(id, pengingat(id, tes.tgl, `[CPNS] Tes ${tes.nama}`, 'Persiapan CPNS', extra));
        return;
      }
      const titik = j.mulai === j.akhir ? [[j.mulai, '']] : [[j.mulai, 'Mulai: '], [j.akhir, 'Hari terakhir: ']];
      titik.forEach(([date, awalan]) => {
        if (!date || date < today) return;
        const id = `manual_cpns_${date}_${awalan.charAt(0)}_${j.nama}`;
        mau.set(id, pengingat(id, date, `[CPNS] ${awalan}${j.nama}`, 'Persiapan CPNS'));
      });
    });
    d.belajar.forEach(b => {
      const date = sesiPertama(b, today);
      if (!date) return;
      // Isi jadwal ikut di id: kalau diubah, pengingat lama diganti yang baru
      const id = `manual_cpns_belajar_${b.id}_${kodeUnik(JSON.stringify([b.materi, b.hari, b.jam, b.jamAkhir, b.mulai, b.akhir]))}`;
      const extra = {};
      if (b.jam) Object.assign(extra, { time: b.jam, timeVal: menit(b.jam), allDay: false });
      if (b.jam && b.jamAkhir) Object.assign(extra, { endTime: b.jamAkhir, endTimeVal: menit(b.jamAkhir) });
      if (b.hari.length) Object.assign(extra, {
        recurrence: 'custom', endDate: b.akhir || null,
        customRecurrence: { unit: 'week', interval: 1, days: [...b.hari], endType: b.akhir ? 'date' : 'never', endDate: b.akhir || '' },
      });
      mau.set(id, pengingat(id, date, `[Belajar] ${b.materi}`, b.ket || 'Belajar mandiri CPNS', extra));
    });
  }
  const hasil = [];
  list.forEach(m => {
    // keterangan diperbarui tanpa mengganti id, supaya centangnya tidak hilang
    if (mau.has(m.id) && String(m.id).startsWith('manual_cpns_belajar_')) return hasil.push({ ...m, subtitle: mau.get(m.id).subtitle });
    if (mau.has(m.id) && String(m.id).startsWith('manual_cpns_tes_')) return hasil.push({ ...m, title: mau.get(m.id).title });
    if (!String(m.id).startsWith('manual_cpns_') || mau.has(m.id)) return hasil.push(m);
    if (!(m.date < today)) return; // jadwalnya diubah/dihapus: buang
    // Yang sudah lewat tetap jadi riwayat; seri berulang dihentikan per kemarin
    const masihJalan = m.recurrence && m.recurrence !== 'none' && !(m.endDate && m.endDate < today);
    hasil.push(masihJalan ? { ...m, id: `${m.id}_s${today}`, endDate: kemarin } : m);
  });
  const lama = d.terkirim || [];
  mau.forEach((m, id) => {
    if (!lama.includes(id) && !hasil.some(x => x.id === id)) hasil.push(m);
  });
  // termasuk pengingat CPNS yang sudah ada sebelumnya
  const kategori = hasil.some(m => String(m.id).startsWith('manual_cpns_')) && kategoriKarier();
  if (kategori) hasil.forEach((m, i) => {
    if (String(m.id).startsWith('manual_cpns_')) hasil[i] = { ...m, category: kategori };
  });
  const ids = [...mau.keys()];
  if (ids.join('|') !== lama.join('|')) d.terkirim = ids;
  if (JSON.stringify(hasil) === JSON.stringify(list)) return;
  WorkspaceStorage.setItem('ws_manual_notifs', JSON.stringify(hasil));
  globalThis.dispatchEvent(new CustomEvent('ws-manual-notif-updated'));
}

const SUBTES = ['TWK', 'TIU', 'TKP', 'Tryout', 'Lainnya'];
// SKD 2026: 110 soal dalam 100 menit, satu sesi tanpa batas waktu per subtes
const MENIT_SKD = 100;
const subtesDari = (teks) => SUBTES.filter(x => x !== 'Tryout').find(x => new RegExp('\\b' + x + '\\b', 'i').test(teks)) || 'Lainnya';

// Kisi-kisi SKD
// Materi TIU sesuai urutan belajar: topik → yang dilatih
const FOKUS_TIU = {
  'Silogisme': 'Verbal: menarik kesimpulan dari premis',
  'Penalaran induktif': 'Verbal: menemukan pola atau generalisasi dari informasi',
  'Analitis': 'Verbal: memutuskan berdasarkan hubungan dan sejumlah syarat',
  'Berhitung': 'Numerik: operasi hitung sederhana',
  'Deret angka': 'Numerik: menemukan pola urutan angka',
  'Perbandingan kuantitatif': 'Numerik: membandingkan dua atau tiga data',
  'Soal cerita': 'Numerik: menyelesaikan masalah berbasis angka',
  'Figural serial': 'Figural: menemukan pola gambar',
  'Analogi figural': 'Figural: memahami hubungan dua gambar',
  'Penalaran matriks': 'Figural: melengkapi pola matriks gambar',
};
const CAKUPAN = {
  'Nasionalisme': 'Cinta tanah air, persatuan, identitas nasional, keberagaman, cita-cita bangsa',
  'Integritas': 'Kejujuran, tanggung jawab, konsistensi, keteguhan moral, kepentingan bangsa',
  'Bela negara': 'Nilai dasar bela negara, Pancasila, kesadaran berbangsa, pengorbanan',
  'Empat konsensus kebangsaan': 'Pancasila, UUD 1945, NKRI, Bhinneka Tunggal Ika',
  'Bahasa Indonesia': 'Kebahasaan dan penggunaan bahasa yang baik dan benar',
  'Pelayanan publik': 'Melayani dengan ramah, cepat, dan berkualitas',
  'Jejaring kerja': 'Kolaborasi dan membangun hubungan kerja',
  'Sosial budaya': 'Menghargai keberagaman dan menjaga hubungan harmonis',
  'Adaptasi terhadap perkembangan TIK': 'Mengikuti perubahan teknologi dan memakainya dengan bijak',
  'Profesionalisme': 'Keahlian, tanggung jawab, integritas, komitmen kerja',
  'Anti radikalisme': 'Menolak kekerasan dan pemaksaan keyakinan, menghargai perbedaan',
};
// nama lama -> nama resmi, supaya status, jadwal, dan nilai lama ikut pindah
const GANTI_TOPIK = [['TWK', 'Pancasila, UUD 1945, Bhinneka, NKRI', 'Empat konsensus kebangsaan'], ['TKP', 'Teknologi informasi', 'Adaptasi terhadap perkembangan TIK']];

const KISI = [
  { s: 'TWK', nama: 'Wawasan kebangsaan', soal: 30, topik: ['Nasionalisme', 'Integritas', 'Bela negara', 'Empat konsensus kebangsaan', 'Bahasa Indonesia'] },
  { s: 'TIU', nama: 'Intelegensia umum', soal: 35, topik: Object.keys(FOKUS_TIU) },
  { s: 'TKP', nama: 'Karakteristik pribadi', soal: 45, topik: ['Pelayanan publik', 'Jejaring kerja', 'Sosial budaya', 'Adaptasi terhadap perkembangan TIK', 'Profesionalisme', 'Anti radikalisme'] },
];
const STATUS = ['Belum mulai', 'Latihan', 'Dikuasai'];
const MAKS = { twk: 150, tiu: 175, tkp: 225 };
// Nilai ambang batas SKD 2026, KepmenPANRB 674/2026
const AMBANG = {
  umum: { label: 'Formasi umum', twk: 65, tiu: 80, tkp: 166, total: 0 },
  cumlaude: { label: 'Cumlaude / diaspora', twk: 0, tiu: 85, tkp: 0, total: 311 },
  afirmasi: { label: 'Disabilitas / Papua', twk: 0, tiu: 60, tkp: 0, total: 286 },
};
const SEMANGAT = [
  'Satu sesi hari ini lebih berguna daripada rencana besar untuk besok.',
  'Targetnya bukan sempurna, tapi naik sedikit dari tryout kemarin.',
  'Capek boleh. Kurangi durasinya, jangan hilangkan sesinya.',
  'Soal yang salah hari ini adalah soal yang bisa dijawab saat SKD.',
  'Mulai 15 menit saja. Biasanya akan berlanjut.',
  'Kursi itu diisi orang yang tetap datang belajar di hari biasa.',
  'Kerjakan yang paling lemah saat pikiran masih segar.',
];

const svg = (isi) => `<svg class="cpx-svg" viewBox="0 0 24 24" aria-hidden="true">${isi}</svg>`;
const IKON = {
  hari: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5 19 19M19 5l-1.5 1.5M6.5 17.5 5 19"/>'),
  jadwal: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
  materi: svg('<path d="M2 4h7a3 3 0 0 1 3 3v13a3 3 0 0 0-3-3H2zM22 4h-7a3 3 0 0 0-3 3v13a3 3 0 0 1 3-3h7z"/>'),
  tryout: svg('<path d="M12 20V10M18 20V4M6 20v-4"/>'),
  seleksi: svg('<path d="M4 22V4s1-1 4-1 5 2 8 2 4-1 4-1v11s-1 1-4 1-5-2-8-2-4 1-4 1"/>'),
  timer: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>'),
  target: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
  cek: svg('<path d="m9 11 3 3 9-9"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>'),
  kuis: svg('<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>'),
  lencana: svg('<circle cx="12" cy="8" r="6"/><path d="M8.2 13 7 22l5-3 5 3-1.2-9"/>'),
  ubah: svg('<path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>'),
  salin: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>'),
  panah: svg('<path d="m6 9 6 6 6-6"/>'),
  hapus: svg('<path d="M3 6h18M19 6l-1 14H6L5 6M8 6V4h8v2"/>'),
};
const geser = (iso, n) => { const t = new Date(iso + 'T12:00'); t.setDate(t.getDate() + n); return isoLokal(t); };
const selisih = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
const acak = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

// Letak kesalahan untuk catatan salah, plus saran singkat tiap jenis
const SEBAB = [
  ['Belum memahami konsep', 'Baca ulang konsepnya, baru kerjakan soal lagi.'],
  ['Salah menggunakan rumus atau metode', 'Tulis rumus atau langkahnya, lalu latih soal sejenis.'],
  ['Kurang teliti', 'Baca ulang soal dan cek jawaban sebelum lanjut.'],
  ['Terjebak pilihan jawaban', 'Coret pilihan yang jelas salah, perhatikan kata pengecoh.'],
  ['Kehabisan waktu', 'Latihan pakai timer, lewati dulu soal yang lama.'],
];

// Satu evaluasi boleh punya beberapa penyebab. Data lama menyimpan satu teks saja.
const sebabDari = (x) => [].concat(x.jenis || []);
// Isian form dari data tersimpan: pilihan baku dicentang, teks lain masuk ke "Lainnya"
function isianSebab(x) {
  const baku = SEBAB.map(s => s[0]), semua = sebabDari(x), lain = semua.filter(n => !baku.includes(n));
  return { pilih: semua.filter(n => baku.includes(n)).concat(lain.length ? ['lain'] : []), lain: lain.join(', ') };
}

// Soal hitung cepat TIU, dibuat acak
function soalTiu() {
  const jenis = acak(0, 3);
  let q, benar;
  if (jenis === 0) { const a = acak(2, 20), d = acak(2, 9); q = `${a}, ${a + d}, ${a + 2 * d}, ${a + 3 * d}, …`; benar = a + 4 * d; }
  else if (jenis === 1) { const a = acak(2, 6), r = acak(2, 3); q = `${a}, ${a * r}, ${a * r * r}, ${a * r ** 3}, …`; benar = a * r ** 4; }
  else if (jenis === 2) { const p = [10, 20, 25, 50, 75][acak(0, 4)], n = acak(2, 24) * 20; q = `${p}% dari ${n} = …`; benar = n * p / 100; }
  else { const a = acak(12, 49), b = acak(3, 9), c = acak(10, 60); q = `${a} × ${b} − ${c} = …`; benar = a * b - c; }
  const set = new Set([benar]);
  while (set.size < 4) set.add(benar + acak(1, 12) * (Math.random() < 0.5 ? -1 : 1));
  return { q, benar, opsi: [...set].sort(() => Math.random() - 0.5) };
}

const CpnsPrep = {
  template: `
  <div class="cpx">
    <p v-if="!d">Memuat data… kalau tidak muncul, refresh halaman.</p>
    <template v-else>
      <header class="cpx-kepala">
        <div>
          <h2>{{ d.instansi || 'CPNS 2026–2027' }}</h2>
          <p>{{ d.formasi || 'Persiapan CPNS' }}</p>
        </div>
        <button type="button" class="cpx-pil" :disabled="d.archived" @click="buka('target')">Ubah formasi</button>
      </header>
      <div class="cpx-umum" v-if="pengumuman.length" role="region" aria-label="Pengumuman hari ini">
        <strong><span aria-hidden="true">📢</span> Hari ini <em>{{ pengumuman.length }}</em></strong>
        <div>
          <button type="button" v-for="p in pengumuman" :key="p.key" :class="{ penting: p.penting }" :title="p.teks" @click="bukaPengumuman(p)"><b>{{ p.tag }}</b><span>{{ p.teks }}</span></button>
        </div>
      </div>
      <ul class="cpx-info">
        <li v-for="k in kartuInfo" :key="k.label" :class="{ utama: k.utama }">
          <small>{{ k.label }}</small><b>{{ k.nilai }}</b><small>{{ k.ket }}</small>
        </li>
      </ul>

      <p v-if="d.archived" class="cpx-kartu">Halaman ini diarsipkan (hanya bisa dibaca). <button type="button" class="cf-btn-primary" @click="d.archived = false">Aktifkan lagi</button></p>

      <nav class="cpx-tab" role="tablist" aria-label="Bagian halaman">
        <button type="button" role="tab" v-for="[k, nama] in daftarTab" :key="k" :aria-selected="tab === k" @click="tab = k">{{ nama }}</button>
      </nav>

      <fieldset :disabled="d.archived">
          <section class="cpx-kartu" v-show="tab === 'jadwal'">
            <div class="cpx-judulbar">
              <h3>Jadwal CPNS</h3>
              <div><button type="button" class="cf-btn-ghost" @click="buka('kelolaJadwal')">Kelola</button><button type="button" class="cf-btn-primary" @click="bukaJadwal">+ Tambah</button></div>
            </div>
            <p v-if="!urut.length">Belum ada jadwal.</p>
            <div class="cpx-lintasan">
            <ol class="cpx-alur" ref="alur">
              <li v-for="(j, i) in urut" :key="kunci(j)" :class="[tahap(j), { pilih: dipilih && kunci(j) === kunci(dipilih) }]" :aria-current="j === next ? 'step' : null">
                <button type="button" class="cpx-titik" @click="pilihTahap = kunci(j)" :title="j.nama" :aria-pressed="!!dipilih && kunci(j) === kunci(dipilih)">
                  <span class="cpx-posisi"><em v-if="j === next">Posisi saat ini</em></span>
                  <i>{{ tandaBulat(j, i) }}</i>
                  <b>{{ namaPendek(j) }}</b>
                  <small>{{ tesKu(d, j) ? 'Tes ' + tglPendek(tesKu(d, j).tgl) : rentangPendek(j) }}</small>
                </button>
              </li>
            </ol>
            <div class="cpx-detail" v-if="dipilih">
              <span>
                <small>Tahap {{ urut.findIndex(j => kunci(j) === kunci(dipilih)) + 1 }} dari {{ urut.length }} · {{ rentang(dipilih.mulai, dipilih.akhir) }}</small>
                <b>{{ namaPendek(dipilih) }} <em>{{ ketTahap(dipilih) }}</em></b>
                <small v-if="panduan(dipilih) && !gugur(d, dipilih)">{{ panduan(dipilih) }}</small>
              </span>
              <span class="cpx-aksi-tahap" v-if="!gugur(d, dipilih)">
                <button type="button" class="cpx-pil" v-if="bisaDitandai(dipilih) && (dipilih.beres || hari(dipilih.mulai) <= 0)" :aria-pressed="!!dipilih.beres" @click="dipilih.beres = !dipilih.beres">{{ dipilih.beres ? '✓ Sudah' : 'Tandai sudah' }}</button>
                <button type="button" class="cpx-pil" v-if="tesDari(dipilih)" @click="aturTes(dipilih)">{{ tesKu(d, dipilih) ? 'Ubah tanggal tes' : 'Isi tanggal tes' }}</button>
                <span class="cpx-lulus" v-if="gerbangDari(dipilih) && (hari(dipilih.mulai) <= 0 || d.hasil[gerbangDari(dipilih)])" role="group" :aria-label="'Hasil ' + dipilih.nama">
                  <button type="button" class="cpx-pil" :aria-pressed="d.hasil[gerbangDari(dipilih)] === 'lulus'" @click="isiHasil(dipilih, 'lulus')">Lulus</button>
                  <button type="button" class="cpx-pil" :aria-pressed="d.hasil[gerbangDari(dipilih)] === 'gagal'" @click="isiHasil(dipilih, 'gagal')">Belum lulus</button>
                </span>
              </span>
            </div>
            </div>
            <p class="cpx-kata" v-if="infoSanggah">{{ infoSanggah }}</p>
            <small class="cpx-kaki">Acuan: Surat Kepala BKN 9002/2026. Cek perubahan di <a href="https://sscasn.bkn.go.id" target="_blank" rel="noopener noreferrer">sscasn.bkn.go.id</a>.</small>
          </section>

          <section class="cpx-kartu" v-show="tab === 'belajar'">
            <div class="cpx-judulbar">
              <h3>Jadwal belajar <em v-if="agenda.lewat.length" class="cpx-merah">{{ agenda.lewat.length }} terlewat</em></h3>
              <div><button type="button" class="cf-btn-ghost" @click="buka('timer')">{{ d.timer ? tampilTimer : 'Timer fokus' }}</button><button type="button" class="cf-btn-primary" @click="bukaBelajar">+ Tambah</button></div>
            </div>
            <div class="cpx-susun">
            <div class="cpx-seg cpx-rentang" role="group" aria-label="Rentang jadwal">
              <button type="button" v-for="[n, nama] in [[7, '7 hari'], [30, '30 hari'], [0, 'Semua'], [-1, 'Arsip']]" :key="n" :aria-pressed="rentangHari === n" @click="rentangHari = n">{{ nama }}</button>
            </div>
            <p v-if="!daftarAjar.length" class="cpx-kosong">{{ rentangHari < 0 ? 'Belum ada arsip. Sesi yang sudah dicentang pindah ke sini mulai besoknya.' : d.belajar.length ? 'Tidak ada jadwal di rentang ini.' : 'Belum ada jadwal belajar.' }}</p>
            <div v-for="g in daftarAjar" :key="g.key" class="cpx-grup" :class="g.kelas">
              <h4 v-if="g.kelas === 'tanpa'">Belum terjadwal <small>{{ g.isi.length }}</small></h4>
              <div class="cpx-tgl" v-if="g.atas"><small>{{ g.atas }}</small><b>{{ g.angka }}</b><small>{{ g.bawah }}</small></div>
              <div class="cpx-items">
                <article v-for="e in g.isi" :key="e.key" class="cpx-item" :class="{ selesai: e.done, buka: itemBuka === e.key }">
                  <div class="cpx-item-atas">
                    <button v-if="e.agenda" type="button" class="cpx-centang" @click="toggleAgenda(e.agenda)" :aria-pressed="e.done" :aria-label="'Tandai selesai: ' + e.judul">✓</button>
                    <button type="button" class="cpx-item-isi" @click="itemBuka = itemBuka === e.key ? '' : e.key" :aria-expanded="itemBuka === e.key">
                      <span><b>{{ e.judul }}</b><small>{{ e.waktu }}<template v-if="e.ket && itemBuka !== e.key"> · {{ e.ket.split('\\n')[0] }}</template></small></span>
                    </button>
                    <span class="cpx-item-aksi" v-if="e.b && itemBuka === e.key">
                      <button type="button" class="cpx-ikon" @click="ubahSesi(e)" aria-label="Ubah" title="Ubah" v-html="ikon.ubah"></button>
                      <button type="button" class="cpx-ikon" @click="duplikatBelajar(e.b)" aria-label="Duplikat" title="Duplikat" v-html="ikon.salin"></button>
                      <button type="button" class="cpx-ikon hapus" @click="hapusBelajar(e.b.id)" aria-label="Hapus" title="Hapus" v-html="ikon.hapus"></button>
                    </span>
                    <button type="button" class="cpx-lipat" @click="itemBuka = itemBuka === e.key ? '' : e.key" tabindex="-1" aria-hidden="true"><i></i></button>
                  </div>
                  <div class="cpx-item-detail" v-if="itemBuka === e.key && (e.ket || (e.b && e.b.sumber))">
                    <p v-if="e.ket">{{ e.ket.replace(/^\\s*-{3,}\\s*$/gm, '').replace(/\\n{3,}/g, '\\n\\n').trim() }}</p>
                    <template v-if="e.b && e.b.sumber"><a v-if="tautan(e.b.sumber)" class="cpx-sumber" :href="tautan(e.b.sumber)" target="_blank" rel="noopener noreferrer">Buka sumber</a><small v-else class="cpx-sumber">Sumber: {{ e.b.sumber }}</small></template>
                  </div>
                </article>
              </div>
            </div>
            </div>
            <button type="button" class="cpx-link" @click="bukaDailyN">Buka di Daily N</button>
          </section>

          <section class="cpx-kartu" v-show="tab === 'tryout'">
            <div class="cpx-judulbar">
              <div><h3>Tryout & latihan</h3></div>
              <div><button type="button" class="cf-btn-primary" @click="jadwalkanTO">Jadwalkan TO</button></div>
            </div>
            <small class="cpx-petunjuk">Nilai diisi setelah jadwalnya dicentang selesai.</small>
            <div class="cpx-seg cpx-rentang" role="group" aria-label="Jenis nilai">
              <button type="button" v-for="[k, n] in [['to', 'TO lengkap'], ['subtes', 'Per subtes'], ['materi', 'Per materi']]" :key="k" :aria-pressed="jenisNilai === k" @click="jenisNilai = k">{{ n }}</button>
            </div>

            <template v-if="jenisNilai === 'to'">
              <p v-if="!terakhir" class="cpx-panel cpx-kosong">Belum ada nilai TO.</p>
              <div v-else class="cpx-dua cpx-panelgrid">
                <div class="cpx-panel">
                  <div class="cpx-panel-judul">
                    <h4>Hasil terakhir</h4>
                    <small>TO ke-{{ terakhir.ke }} · {{ tgl(terakhir.tgl) }}</small>
                  </div>
                  <p class="cpx-total"><b>{{ total(terakhir) }}</b><span class="cpx-cap" :class="lolos(terakhir) ? 'ya' : 'tidak'">{{ lolos(terakhir) ? 'Lolos ambang' : 'Belum lolos' }}</span></p>
                  <p class="cpx-tempo" v-if="terakhir.waktu">⏱ {{ infoWaktu(terakhir.waktu, 110) }}</p>
                  <div class="cpx-subtes">
                    <div v-for="x in ['twk', 'tiu', 'tkp']" :key="x" class="cpx-ukur" :data-s="x.toUpperCase()">
                      <small>{{ x.toUpperCase() }}</small>
                      <b>{{ terakhir[x] }}</b>
                      <div><i :style="{ width: Math.min(100, terakhir[x] / maks[x] * 100) + '%' }"></i><em v-if="syarat[x]" :style="{ left: syarat[x] / maks[x] * 100 + '%' }"></em></div>
                      <small v-if="syarat[x]" :class="terakhir[x] >= syarat[x] ? 'ya' : 'tidak'">{{ terakhir[x] >= syarat[x] ? '✓ min ' + syarat[x] : 'kurang ' + (syarat[x] - terakhir[x]) }}</small>
                    </div>
                  </div>
                  <p class="cpx-saran">{{ saran }}</p>
                  <small>Ambang {{ syarat.label.toLowerCase() }}: <template v-for="x in ['twk', 'tiu', 'tkp', 'total']" :key="x"><template v-if="syarat[x]">{{ x === 'total' ? 'total' : x.toUpperCase() }} {{ syarat[x] }} &nbsp;</template></template></small>
                  <template v-if="daftarTO.length > 1">
                    <small class="cpx-label-grafik">Grafik total skor</small>
                    <svg viewBox="0 0 300 90" class="cpx-grafik" preserveAspectRatio="none" role="img" aria-label="Grafik total skor tryout"><polyline :points="garis"/></svg>
                  </template>
                  <button type="button" class="cpx-pil cpx-rayakan" v-if="pencapaianTerakhir()" @click="rayakan = pencapaianTerakhir()">Lihat perayaan</button>
                </div>
                <div class="cpx-panel">
                  <div class="cpx-panel-judul">
                    <h4>Riwayat</h4>
                    <div class="cpx-seg" role="group" aria-label="Urutkan">
                      <button type="button" :aria-pressed="urutNilai" @click="urutNilai = true">Peringkat</button>
                      <button type="button" :aria-pressed="!urutNilai" @click="urutNilai = false">Terbaru</button>
                    </div>
                  </div>
                  <article v-for="x in tabelTO.slice(0, semua ? 999 : 10)" :key="x.id" class="cpx-rank" :class="{ juara: x.rank === 1 }">
                    <i>{{ x.rank }}</i>
                    <span><b>{{ x.nama || 'TO ke-' + x.ke }}</b><small>{{ tgl(x.tgl) }}</small></span>
                    <span class="cpx-skor"><b>{{ total(x) }}</b><small :class="lolos(x) ? 'ya' : 'tidak'">{{ lolos(x) ? 'Lolos' : 'Belum' }}</small></span>
                    <div class="cpx-rank-kaki">
                      <span v-for="k in ['twk', 'tiu', 'tkp']" :key="k" :class="{ kurang: x[k] < syarat[k] }">{{ k.toUpperCase() }} {{ x[k] }}</span>
                      <span v-if="x.waktu">⏱ {{ infoWaktu(x.waktu, 110) }}</span>
                      <span class="cpx-aksi"><button type="button" class="cpx-ikon" @click="ubahSkor(x)" aria-label="Ubah nilai" v-html="ikon.ubah"></button><button type="button" class="cpx-ikon" @click="hapusSkor(x)" aria-label="Hapus nilai" v-html="ikon.hapus"></button></span>
                    </div>
                  </article>
                  <button type="button" class="cpx-link" v-if="tabelTO.length > 10" @click="semua = !semua">{{ semua ? 'Ringkas' : 'Tampilkan semua (' + tabelTO.length + ')' }}</button>
                </div>
              </div>
            </template>

            <template v-else>
              <p v-if="!daftarLatihan.length" class="cpx-panel cpx-kosong">Belum ada nilai latihan di bagian ini.</p>
              <div v-else :class="{ 'cpx-dua cpx-panelgrid': jenisNilai === 'materi' && rekapMateri.length }">
                <div class="cpx-panel" v-if="jenisNilai === 'materi' && rekapMateri.length">
                  <div class="cpx-panel-judul"><h4>Perlu dikejar lebih dulu</h4></div>
                  <article v-for="m in rekapMateri" :key="m.kunci" class="cpx-rank">
                    <span><b>{{ m.topik }}</b><small>{{ m.subtes }} · {{ m.n }} kali latihan{{ m.tempo ? ' · rata-rata ' + m.tempo + ' dtk/soal' : '' }}</small></span>
                    <span class="cpx-skor"><b>{{ m.rata }}%</b><small>terbaik {{ m.top }}%</small></span>
                  </article>
                </div>
                <div class="cpx-panel">
                  <div class="cpx-panel-judul"><h4>Peringkat latihan</h4></div>
                  <article v-for="(x, i) in daftarLatihan" :key="x.id" class="cpx-rank" :class="{ juara: i === 0 }">
                    <i>{{ i + 1 }}</i>
                    <span><b>{{ x.nama || x.topik || 'Latihan ' + x.subtes }}</b><small>{{ x.subtes }}{{ x.topik ? ' · ' + x.topik : '' }}</small></span>
                    <span class="cpx-skor"><b>{{ x.persen }}%</b><small>{{ x.nilai }} dari {{ x.maks }}</small></span>
                    <div class="cpx-rank-kaki">
                      <span>{{ tgl(x.tgl) }}</span>
                      <span v-if="x.waktu">⏱ {{ infoWaktu(x.waktu, x.soal || x.maks) }}</span>
                      <span class="cpx-aksi"><button type="button" class="cpx-ikon" @click="ubahLatihan(x)" aria-label="Ubah latihan" v-html="ikon.ubah"></button><button type="button" class="cpx-ikon" @click="hapusLatihan(x.id)" aria-label="Hapus latihan" v-html="ikon.hapus"></button></span>
                    </div>
                  </article>
                </div>
              </div>
            </template>
          </section>

          <section class="cpx-kartu" v-show="tab === 'hari'">
            <div class="cpx-judulbar">
              <h3>Hari tes SKD</h3>
              <small>{{ siapBawaan }} dari {{ bawaan.length }} siap</small>
            </div>
            <div class="cpx-dua">
            <div>
            <div class="cpx-baris">
              <span><b>{{ d.tglUjian ? tgl(d.tglUjian) + (d.jamSkd ? ', pukul ' + d.jamSkd : '') : 'Tanggal dan sesi belum diisi' }}</b><small>{{ d.tglUjian ? (hari(d.tglUjian) > 0 ? hari(d.tglUjian) + ' hari lagi' : hari(d.tglUjian) === 0 ? 'Hari ini. Semoga lancar!' : 'Sudah lewat') : 'Isi setelah jadwal dari instansi keluar.' }}</small></span>
              <button type="button" class="cpx-pil" v-if="jadwalSkd" @click="aturTes(jadwalSkd)">{{ d.tglUjian ? 'Ubah' : 'Isi tanggal' }}</button>
            </div>
            <p class="cpx-kata" v-if="jamTiba">Tiba paling lambat pukul {{ jamTiba }} <small>60 menit sebelum sesi, kecuali instansi menentukan lain.</small></p>
            <label class="cpx-label">Lokasi tes<input class="form-input" v-model.trim="d.lokasiSkd" maxlength="120" placeholder="Nama gedung dan kota"></label>
            <a v-if="d.lokasiSkd" class="cpx-sumber" :href="'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(d.lokasiSkd)" target="_blank" rel="noopener noreferrer">Buka di Google Maps</a>
            <label class="cpx-label">Ketentuan pakaian dari instansi<input class="form-input" v-model.trim="d.pakaianSkd" maxlength="160" placeholder="Contoh: kemeja putih polos, bawahan hitam, sepatu hitam tertutup"></label>
            </div>
            <div>
            <template v-if="!editBawaan">
              <label v-for="x in bawaan" :key="x.id" class="cpx-cek"><input type="checkbox" v-model="d.bawaan[x.id]"> <span>{{ x.teks }}</span></label>
              <button type="button" class="cpx-pil" @click="ubahDaftar">Ubah daftar</button>
            </template>
            <template v-else>
              <div v-for="x in d.daftarBawaan" :key="x.id" class="cpx-isian"><input class="form-input" v-model="x.teks" maxlength="100" aria-label="Isi daftar"><button type="button" class="cpx-ikon" @click="hapusBawaan(x.id)" :aria-label="'Hapus ' + x.teks" v-html="ikon.hapus"></button></div>
              <div class="cpx-isian"><input class="form-input" v-model="baruBawaan" maxlength="100" placeholder="Tambah persiapan lain" @keyup.enter="tambahBawaan"><button type="button" class="cpx-pil" @click="tambahBawaan">Tambah</button></div>
              <button type="button" class="cpx-pil" @click="selesaiUbah">Selesai</button>
              <button type="button" class="cpx-link" @click="resetBawaan">Kembalikan daftar awal</button>
            </template>
            </div>
            </div>
            <small class="cpx-kaki">Daftar awal mengikuti ketentuan umum CAT BKN. Utamakan pengumuman instansi.</small>
          </section>

          <section class="cpx-kartu" v-show="tab === 'salah'">
            <div class="cpx-judulbar">
              <h3>Evaluasi soal</h3>
              <div><button type="button" class="cf-btn-primary" @click="catatSalah()">+ Tambah</button></div>
            </div>
            <p v-if="!(d.salah || []).length" class="cpx-panel cpx-kosong">Belum ada evaluasi. Isi setelah belajar atau tryout, supaya ketahuan apa yang perlu diperbaiki.</p>
            <template v-else>
              <div class="cpx-seg cpx-rentang" role="group" aria-label="Saring subtes">
                <button type="button" v-for="x in ['', 'TWK', 'TIU', 'TKP', 'SKB']" :key="x" :aria-pressed="saringSubtes === x" @click="saringSubtes = x; saringSebab = ''">{{ x || 'Semua' }}</button>
              </div>
              <p v-if="!salahSaring.length" class="cpx-panel cpx-kosong">Belum ada evaluasi di bagian ini.</p>
              <div v-else class="cpx-dua cpx-panelgrid">
                <div class="cpx-panel">
                  <div class="cpx-panel-judul"><h4>Penyebab utama</h4><small>{{ salahSaring.length }} evaluasi</small></div>
                  <button type="button" v-for="(r, i) in rekapSebab" :key="r.nama" class="cpx-sebab" :class="{ utama: i === 0 }" :aria-pressed="saringSebab === r.nama" @click="saringSebab = saringSebab === r.nama ? '' : r.nama">
                    <span>{{ r.nama }}</span><b>{{ r.n }}</b><i><em :style="{ width: r.lebar + '%' }"></em></i>
                  </button>
                  <p class="cpx-saran" v-if="saranSalah">{{ saranSalah }}</p>
                  <template v-if="rekapLetak.length">
                    <small class="cpx-label-grafik">Materi yang perlu diulang</small>
                    <div class="cpx-letak"><span v-for="m in rekapLetak" :key="m.nama">{{ m.nama }} <b>{{ m.n }}</b></span></div>
                  </template>
                </div>
                <div class="cpx-panel">
                  <div class="cpx-panel-judul">
                    <h4>Riwayat evaluasi</h4>
                    <div class="cpx-seg" role="group" aria-label="Saring status">
                      <button type="button" v-for="[k, n] in [['', 'Semua'], ['belum', 'Belum beres'], ['beres', 'Beres']]" :key="k" :aria-pressed="saringStatus === k" @click="saringStatus = k">{{ n }}</button>
                    </div>
                  </div>
                  <button type="button" class="cpx-link" v-if="saringSebab" @click="saringSebab = ''">Tampilkan semua penyebab</button>
                  <p v-if="!daftarSalah.length" class="cpx-kosong">Tidak ada evaluasi di saringan ini.</p>
                  <article v-for="x in daftarSalah.slice(0, semuaSalah ? 999 : 10)" :key="x.id" class="cpx-rank" :class="{ beres: statusEval(x).kunci === 'beres' }">
                    <span><b>{{ x.topik || x.subtes || 'Umum' }}</b><small>{{ tgl(x.tgl) }}{{ x.subtes && x.topik ? ' · ' + x.subtes : '' }}{{ x.asal ? ' · ' + x.asal : '' }}</small></span>
                    <span class="cpx-aksi"><button type="button" class="cpx-ikon" @click="ubahSalah(x)" aria-label="Ubah evaluasi" v-html="ikon.ubah"></button><button type="button" class="cpx-ikon" @click="hapusSalah(x.id)" aria-label="Hapus evaluasi" v-html="ikon.hapus"></button></span>
                    <div class="cpx-rank-kaki"><span class="cpx-jenis" v-for="n in sebabDari(x)" :key="n">{{ n }}</span></div>
                    <p class="cpx-uraian" v-if="x.ket">{{ x.ket }}</p>
                    <div class="cpx-tindak">
                      <span class="cpx-status-eval" :class="statusEval(x).kunci">{{ statusEval(x).teks }}</span>
                      <button type="button" class="cf-btn-ghost" v-if="statusEval(x).kunci === 'belum'" @click="jadwalkanEval(x)">+ Jadwalkan</button>
                      <button type="button" class="cf-btn-ghost" v-if="statusEval(x).kunci === 'jadwal'" @click="lihatJadwalEval(x)">Buka jadwal</button>
                      <button type="button" class="cpx-link" @click="tandaiEval(x)">{{ statusEval(x).kunci === 'beres' ? 'Belum beres' : 'Tandai beres' }}</button>
                    </div>
                  </article>
                  <button type="button" class="cpx-link" v-if="daftarSalah.length > 10" @click="semuaSalah = !semuaSalah">{{ semuaSalah ? 'Ringkas' : 'Tampilkan semua (' + daftarSalah.length + ')' }}</button>
                </div>
              </div>
            </template>
          </section>

          <section class="cpx-kartu" v-show="tab === 'materi'">
            <div class="cpx-judulbar"><h3>Materi SKD</h3><small>Klik topik untuk ganti status</small></div>
            <div class="cpx-tiga">
              <div v-for="k in kisi" :key="k.s" class="cpx-materi" :data-s="k.s">
                <h4>{{ k.s }} <small>{{ k.soal }} soal · maks {{ maks[k.s.toLowerCase()] }}{{ syarat[k.s.toLowerCase()] ? ' · min ' + syarat[k.s.toLowerCase()] : '' }}</small></h4>
                <progress :value="nilaiMateri(k)" :max="k.topik.length * 2"></progress>
                <button type="button" v-for="t in k.topik" :key="t" :class="'st' + status(k.s, t)" @click="putar(k.s, t)">
                  <span>{{ t }}<small>{{ fokusTiu[t] || cakupan[t] }}</small></span><em>{{ statusNama[status(k.s, t)] }}</em>
                </button>
              </div>
            </div>
          </section>
      </fieldset>
      <button v-if="!d.archived" type="button" class="cpx-link" @click="d.archived = true">Arsipkan halaman ini</button>

      <teleport to="body">
        <div class="cpx cpx-lapis">
          <button type="button" class="cpx-quest" v-if="!d.archived && !modal" @click="buka('kuis')" aria-label="Sidequest: hitung cepat TIU">
            <span class="cpx-quest-teks"><b>Sidequest!</b><small>Hitung cepat TIU</small></span>
            <span class="cpx-quest-bola"><span v-html="ikon.kuis"></span><em>!</em></span>
          </button>
          <p v-if="pesan" class="cpx-pesan" role="status">{{ pesan }} <button type="button" class="cpx-ikon" @click="pesan = ''" aria-label="Tutup pesan">✕</button></p>
          <div v-if="modal" class="cpx-latar" @mousedown.self="tutup">
            <div class="cpx-popup" :class="{ 'cpx-popup-quest': modal === 'kuis' }" role="dialog" aria-modal="true" :aria-label="judulModal">
              <h3>{{ judulModal }} <button type="button" class="cpx-ikon cpx-aksi" v-if="!tagihan" @click="tutup" aria-label="Tutup">✕</button></h3>

              <template v-if="paket">
                <div class="cpx-seg cpx-bagian" role="tablist" aria-label="Bagian data">
                  <button type="button" role="tab" v-for="[k, n] in [['jadwal', 'Jadwal'], ['nilai', 'Nilai'], ['salah', 'Evaluasi']]" :key="k" :aria-selected="paket.bagian === k" :aria-pressed="paket.bagian === k" @click="pindah(k)">{{ n }}<i v-if="belumDisimpan(k)" title="Belum disimpan">•</i></button>
                </div>
                <div class="cpx-chip cpx-pilihcatatan" v-if="paket.bagian === 'salah' && catatanPaket.length">
                  <button type="button" v-for="(c, i) in catatanPaket" :key="c.id" :aria-pressed="fs.id === c.id" @click="pilihCatatan(c)">{{ i + 1 }}. {{ sebabDari(c).join(', ') }}</button>
                  <button type="button" :aria-pressed="!fs.id" @click="pilihCatatan(null)">+ Baru</button>
                </div>
                <p class="cpx-panel cpx-kosong" v-if="modal === 'kosong'">{{ paket.alasan }}</p>
              </template>

              <form v-if="modal === 'belajar'" @submit.prevent="simpanBelajar">
                <div class="cpx-atas">
                <div class="cpx-seg" role="group" aria-label="Jenis kegiatan">
                  <button type="button" v-for="[k, nama] in [['Mandiri', 'Belajar mandiri'], ['Tryout', 'Tryout']]" :key="k" :aria-pressed="fb.jenis === k" @click="pilihJenis(k)">{{ nama }}</button>
                </div>
                <div class="cpx-seg" role="group" aria-label="Jenis ujian">
                  <button type="button" v-for="k in ['SKD', 'SKB']" :key="k" :aria-pressed="fb.ujian === k" @click="fb.ujian = k">{{ k }}</button>
                </div>
                </div>
                <div class="cpx-sebaris">
                <label class="cpx-label" v-if="fb.ujian === 'SKD'">Subtes<select class="form-input" v-model="fb.subtes" @change="fb.topik = ''">
                  <option v-if="fb.jenis === 'Tryout'" value="">Semua subtes</option>
                  <option>TIU</option><option>TKP</option><option>TWK</option>
                </select></label>
                <div class="cpx-combo" v-if="fb.ujian === 'SKB' || fb.subtes">
                  <label class="cpx-label" v-if="fb.ujian === 'SKD' && fb.subtes">Materi<select class="form-input" v-model="fb.topik">
                    <option value="">Semua materi {{ fb.subtes }} (campuran)</option>
                    <option v-for="t in topikJadwal" :key="t">{{ t }}</option>
                  </select></label>
                  <label class="cpx-label" v-else-if="fb.ujian === 'SKB'">Materi<input class="form-input" v-model="fb.topik" placeholder="Mis. peraturan sesuai formasi"></label>
                </div>
                </div>
                <div class="cpx-waktu">
                  <label>Tanggal<input class="form-input" type="date" v-model="fb.mulai"></label>
                  <label>Jam mulai<input class="form-input" type="time" v-model="fb.jam"></label>
                  <label>Jam selesai<input class="form-input" type="time" v-model="fb.jamAkhir"></label>
                </div>
                <small class="cpx-kosongkan">Tanggal & jam boleh dikosongkan.<button type="button" class="cpx-link" v-if="fb.mulai || fb.jam || fb.jamAkhir" @click="kosongkanWaktu">Kosongkan</button></small>
                <label class="cpx-label cpx-ket">Keterangan<textarea class="form-input" rows="4" v-model="fb.ket" placeholder="Mis. buku hal. 20–35, ulangi soal yang salah"></textarea></label>
                <label class="cpx-label">Sumber / link<input class="form-input" v-model="fb.sumber" maxlength="500" placeholder="Mis. https://youtube.com/… atau nama buku"></label>
                <small v-if="fb.hari.length">Jadwal ini berulang tiap minggu. Pengulangannya tetap.</small>
                <p class="cpx-err" v-if="errB">{{ errB }}</p>
                <button class="cf-btn-primary cpx-besar" type="submit">{{ paket ? 'Simpan jadwal' : fb.id ? 'Simpan perubahan' : 'Tambah jadwal' }}</button>
              </form>

              <template v-else-if="modal === 'kelolaJadwal'">
                <p v-if="!urut.length">Belum ada jadwal.</p>
                <div v-for="j in urut" :key="j.nama + j.mulai + j.akhir" class="cpx-baris">
                  <span><b>{{ j.nama }}</b><small>{{ rentang(j.mulai, j.akhir) }}</small></span>
                  <span><button type="button" class="cpx-ikon" @click="ubahJadwal(j)" :aria-label="'Ubah ' + j.nama" v-html="ikon.ubah"></button><button type="button" class="cpx-ikon" @click="hapusJadwal(j)" :aria-label="'Hapus ' + j.nama" v-html="ikon.hapus"></button></span>
                </div>
                <button type="button" class="cpx-link" @click="resetResmi">Kembalikan jadwal resmi</button>
              </template>

              <form v-else-if="modal === 'tes'" @submit.prevent="simpanTes">
                <p>Rentang {{ ftes.nama }}: {{ rentang(ftes.mulai, ftes.akhir) }}</p>
                <div class="cpx-duo"><label>Tanggal tes<input class="form-input" type="date" v-model="ftes.tgl" :min="ftes.mulai" :max="ftes.akhir"></label><label>Jam (boleh kosong)<input class="form-input" type="time" v-model="ftes.jam"></label></div>
                <small>Kosongkan tanggal untuk kembali ke jadwal umum.</small>
                <p class="cpx-err" v-if="errT">{{ errT }}</p>
                <button class="cf-btn-primary cpx-besar" type="submit">Simpan tanggal</button>
              </form>

              <form v-else-if="modal === 'cpns'" @submit.prevent="simpanJadwal">
                <label class="cpx-label">Nama jadwal<input class="form-input" v-model="fj.nama" placeholder="Mis. Tryout akbar"></label>
                <div class="cpx-duo"><label>Mulai<input class="form-input" type="date" v-model="fj.mulai"></label><label>Sampai<input class="form-input" type="date" v-model="fj.akhir" :min="fj.mulai"></label></div>
                <p class="cpx-err" v-if="errJ">{{ errJ }}</p>
                <button class="cf-btn-primary cpx-besar" type="submit">{{ editJ ? 'Simpan perubahan' : 'Tambah jadwal' }}</button>
              </form>

              <div v-else-if="modal === 'timer'" class="cpx-fokus">
            <div class="cpx-chip">
              <button type="button" v-for="x in subtesList" :key="x" :aria-pressed="(d.timer ? d.timer.s : subtes) === x" :disabled="!!d.timer" @click="pilihSubtes(x)">{{ x }}</button>
            </div>
            <div class="cpx-jam">{{ tampilTimer }}</div>
            <div class="cpx-chip" v-if="!d.timer">
              <button type="button" v-for="m in pilihanMenit" :key="m" :aria-pressed="durasi === m" @click="durasi = m">{{ m }} mnt</button>
            </div>
            <small v-if="(d.timer ? d.timer.s : subtes) === 'Tryout'">Simulasi SKD 2026: 110 soal (TWK 30, TIU 35, TKP 45) dalam 100 menit.</small>
            <button type="button" class="cf-btn-primary cpx-besar" v-if="!d.timer" @click="mulaiTimer">Mulai fokus</button>
            <template v-else>
              <button type="button" class="cf-btn-primary" @click="jedaTimer">{{ d.timer.akhir ? 'Jeda' : 'Lanjutkan' }}</button>
              <button type="button" class="cf-btn-ghost" @click="selesaiTimer">Selesai & simpan</button>
              <button type="button" class="cf-btn-ghost" @click="d.timer = null">Batal</button>
            </template>
              </div>

              <form v-else-if="modal === 'skor'" @submit.prevent="tambahSkor">
                <p class="cpx-to"><b>{{ editS ? 'Ubah nilai' : 'Tryout selesai' }}</b> {{ f.tgl ? tgl(f.tgl) : '' }}<small>{{ f.nama || 'Tryout SKD' }}</small></p>
                <div class="cpx-duo cpx-trio">
                  <label v-for="x in ['twk', 'tiu', 'tkp']" :key="x">{{ x.toUpperCase() }}<input class="form-input" type="number" min="0" :step="x === 'tkp' ? 1 : 5" :max="maks[x]" v-model.number="f[x]" :placeholder="'0–' + maks[x]"></label>
                </div>
                <label class="cpx-label">Waktu pengerjaan (menit)<input class="form-input" type="number" min="1" step="any" v-model.number="f.waktu" placeholder="Mis. 90 (untuk 110 soal)"></label>
                <p class="cpx-kata" v-if="f.waktu > 0">{{ infoWaktu(f.waktu, 110) }}</p>
                <p class="cpx-soal">Total {{ totalIsian }} <small>dari 550</small></p>
                <p class="cpx-status" v-if="isianLengkap" :class="{ ya: lolos(f) }">{{ lolos(f) ? '✓ Lolos ambang batas' : '✕ Belum lolos ambang batas' }}</p>
                <p class="cpx-err" v-if="errS">{{ errS }}</p>
                <button class="cf-btn-primary cpx-besar" type="submit">Simpan nilai</button>
                <button type="button" class="cpx-link" v-if="tagihan" @click="batalCentang">Ternyata belum selesai, batalkan centang</button>
              </form>

              <form v-else-if="modal === 'latihan'" @submit.prevent="simpanLatihan">
                <p class="cpx-to"><b>{{ fl.subtes }}{{ fl.topik ? ', ' + fl.topik : '' }}</b><small>{{ tgl(fl.tgl) }}</small></p>
                <div class="cpx-duo">
                  <label>Nilai<input class="form-input" type="number" min="0" v-model.number="fl.nilai"></label>
                  <label>Nilai maksimal<input class="form-input" type="number" min="1" v-model.number="fl.maks" placeholder="Mis. jumlah soal"></label>
                </div>
                <div class="cpx-duo">
                  <label>Jumlah soal<input class="form-input" type="number" min="1" step="1" v-model.number="fl.soal" :placeholder="fl.maks ? 'Kosong = ' + fl.maks : 'Mis. 30'"></label>
                  <label>Waktu (menit)<input class="form-input" type="number" min="1" step="any" v-model.number="fl.waktu" placeholder="Mis. 20"></label>
                </div>
                <p class="cpx-kata" v-if="fl.waktu > 0 && (fl.soal || fl.maks) > 0">{{ infoWaktu(fl.waktu, fl.soal || fl.maks) }}</p>
                <p class="cpx-err" v-if="errL">{{ errL }}</p>
                <button class="cf-btn-primary cpx-besar" type="submit">Simpan nilai</button>
                <button type="button" class="cpx-link" v-if="tagihan" @click="lewatiNilai">Tidak ada nilai, lewati</button>
                <button type="button" class="cpx-link" v-if="tagihan" @click="batalCentang">Belum selesai, batalkan centang</button>
              </form>

              <form v-else-if="modal === 'salah'" @submit.prevent="simpanSalah(false)">
                <p class="cpx-to" v-if="fs.asal"><b>{{ fs.asal }}</b><small>{{ tgl(fs.tgl) }}</small></p>
                <div class="cpx-sebaris">
                  <label class="cpx-label">Subtes<select class="form-input" v-model="fs.subtes" @change="fs.topik = ''">
                    <option value="">Pilih subtes</option><option>TWK</option><option>TIU</option><option>TKP</option><option>SKB</option>
                  </select></label>
                  <div class="cpx-combo">
                    <label class="cpx-label" v-if="topikSalah.length">Materi<select class="form-input" v-model="fs.topik">
                      <option value="">Tidak tentu / campuran</option>
                      <option v-for="t in topikSalah" :key="t">{{ t }}</option>
                    </select></label>
                    <label class="cpx-label" v-else>Materi<input class="form-input" v-model="fs.topik" maxlength="80" placeholder="Boleh kosong"></label>
                  </div>
                </div>
                <span class="cpx-label">Penyebab (boleh lebih dari satu)</span>
                <div class="cpx-chip cpx-pilihsebab" role="group" aria-label="Penyebab">
                  <button type="button" v-for="[n] in sebab" :key="n" :aria-pressed="fs.pilih.includes(n)" @click="pilihSebab(n)">{{ n }}</button>
                  <button type="button" :aria-pressed="fs.pilih.includes('lain')" @click="pilihSebab('lain')">Lainnya</button>
                </div>
                <label class="cpx-label" v-if="fs.pilih && fs.pilih.includes('lain')">Penyebab lainnya<input class="form-input" v-model="fs.lain" maxlength="60" placeholder="Mis. salah hitung"></label>
                <label class="cpx-label cpx-ket">Keterangan<textarea class="form-input" rows="6" v-model="fs.ket" placeholder="Mis. nomor soal, bagian yang keliru, cara yang benar"></textarea></label>
                <p class="cpx-err" v-if="errC">{{ errC }}</p>
                <button class="cf-btn-primary cpx-besar" type="submit">{{ fs.id && !paket ? 'Simpan perubahan' : 'Simpan evaluasi' }}</button>
                <button type="button" class="cpx-link" v-if="!fs.id && !paket" @click="simpanSalah(true)">Simpan & tambah lagi</button>
                <button type="button" class="cpx-link" v-if="fs.otomatis" @click="tutup">Semua benar, lewati</button>
              </form>

              <template v-else-if="modal === 'riwayat'">
                <svg v-if="d.skor.length > 1" viewBox="0 0 300 90" class="cpx-grafik" role="img" aria-label="Grafik total skor tryout"><polyline :points="garis"/></svg>
                <p v-if="!d.skor.length">Belum ada skor.</p>
                <div v-for="x in daftarTO" :key="x.id" class="cpx-baris">
                  <span><b>TO ke-{{ x.ke }}: {{ total(x) }}</b><small>{{ x.nama || 'Tryout SKD' }}</small><small>{{ tgl(x.tgl) }}: TWK {{ x.twk }}, TIU {{ x.tiu }}, TKP {{ x.tkp }}</small></span>
                  <span><button type="button" class="cpx-ikon" @click="ubahSkor(x)" aria-label="Ubah nilai" v-html="ikon.ubah"></button><button type="button" class="cpx-ikon" @click="hapusSkor(x)" aria-label="Hapus skor" v-html="ikon.hapus"></button></span>
                </div>
                <small>Lolos ambang batas belum menjamin ikut SKB, karena tetap diperingkat.</small>
              </template>

              <form v-else-if="modal === 'target'" @submit.prevent="simpanTarget">
                <label class="cpx-label">Instansi tujuan<input class="form-input" v-model="ft.instansi"></label>
                <label class="cpx-label">Formasi / jabatan<input class="form-input" v-model="ft.formasi"></label>
                <label class="cpx-label">Jenis formasi<select class="form-input" v-model="ft.jalur"><option v-for="(a, k) in ambang" :key="k" :value="k">{{ a.label }}</option></select></label>
                <div class="cpx-duo">
                </div>
                <button class="cf-btn-primary cpx-besar" type="submit">Simpan</button>
              </form>

              <template v-else-if="modal === 'kuis' && kuis">
                <template v-if="kuis.no <= 10">
                  <small>Soal {{ kuis.no }} dari 10, benar {{ kuis.benar }}</small>
                  <div class="cpx-langkah" aria-hidden="true"><i v-for="n in 10" :key="n" :class="{ isi: n < kuis.no || (n === kuis.no && kuis.pilih !== null), kini: n === kuis.no }"></i></div>
                  <p class="cpx-soal" :key="kuis.no">{{ kuis.soal.q }}</p>
                  <div class="cpx-opsi">
                    <button type="button" v-for="o in kuis.soal.opsi" :key="o" :disabled="kuis.pilih !== null" :class="kuis.pilih === null ? '' : o === kuis.soal.benar ? 'ya' : o === kuis.pilih ? 'salah' : ''" @click="jawab(o)">{{ o }}</button>
                  </div>
                  <button type="button" class="cf-btn-primary cpx-besar" v-if="kuis.pilih !== null" @click="lanjutKuis">{{ kuis.no === 10 ? 'Lihat hasil' : 'Soal berikutnya' }}</button>
                </template>
                <template v-else>
                  <div class="cpx-piala" aria-hidden="true">🏆</div>
                  <p class="cpx-soal">Quest selesai! {{ kuis.benar }}/10 benar dalam {{ kuis.detik }} detik</p>
                  <button type="button" class="cf-btn-primary cpx-besar" @click="mulaiKuis">Main lagi</button>
                </template>
              </template>
            </div>
          </div>
        </div>
      </teleport>
    </template>
    <teleport to="body">
      <div v-if="rayakan" class="cpr" @click.self="rayakan = null">
        <div class="cpr-konfeti" aria-hidden="true">
          <i v-for="n in (rayakan.besar ? 80 : 36)" :key="n" :style="{ left: (n * 37 % 100) + '%', animationDelay: (n % 12) * 0.12 + 's', animationDuration: 2.4 + (n % 5) * 0.35 + 's', background: ['#C84664', '#E0A93B', '#7C9A72', '#5B8DEF', '#F28CA6'][n % 5] }"></i>
        </div>
        <div class="cpr-kartu" role="dialog" aria-modal="true" :aria-label="rayakan.judul">
          <div class="cpr-emoji" aria-hidden="true">{{ rayakan.emoji }}</div>
          <h3>{{ rayakan.judul }}</h3>
          <p class="cpr-total">{{ rayakan.total }} <small>dari 550</small></p>
          <ul><li v-for="p in rayakan.poin" :key="p">{{ p }}</li></ul>
          <button type="button" class="cf-btn-primary" @click="rayakan = null">Lanjut semangat!</button>
        </div>
      </div>
    </teleport>
    <career-nav-fab current="cpnsPrep"></career-nav-fab>
  </div>`,
  data() {
    return {
      d: null, bukaTopik: false, aktif: -1, modal: null, errS: '', ft: {}, namaHari: NAMA_HARI, ikon: IKON, kisi: KISI, tab: 'jadwal', pilihTahap: '', agendaOpen: false, itemBuka: '', rentangHari: 7, tick: 0, statusNama: STATUS, ambang: AMBANG, maks: MAKS,
      sebab: SEBAB, paket: null, fs: {}, errC: '', saringSubtes: '', saringSebab: '', saringStatus: '', semuaSalah: false,
      ftes: {}, errT: '', rayakan: null, tagihan: null, editS: null,
      jenisNilai: 'to', urutNilai: true, semua: false, errL: '', fl: { id: null, subtes: 'TWK', topik: '', nama: '', tgl: isoLokal(new Date()), nilai: '', maks: '' }, editBawaan: false, baruBawaan: '', fokusTiu: FOKUS_TIU, cakupan: CAKUPAN, subtesList: SUBTES, subtes: 'TIU', durasi: 25, sekarang: Date.now(), pesan: '', kuis: null,
      f: { twk: '', tiu: '', tkp: '' },
      fj: { nama: '', mulai: '', akhir: '' }, editJ: null, errJ: '',
      fb: { id: null, jenis: 'Mandiri', ujian: 'SKD', subtes: 'TIU', topik: '', ket: '', sumber: '', materi: '', hari: [], jam: '19:00', jamAkhir: '20:00', mulai: isoLokal(new Date()), akhir: '' }, errB: '',
    };
  },
  computed: {
    hariIni() { return isoLokal(new Date(this.sekarang)); },
    urut() { return [...this.d.jadwal].sort((a, b) => a.mulai.localeCompare(b.mulai)); },
    next() { return this.d.jadwal.filter(j => this.hari(j.akhir) >= 0 && !j.beres && !gugur(this.d, j)).sort((a, b) => a.akhir.localeCompare(b.akhir))[0]; },
    tglUjian() { return this.d.tglUjian || (this.d.jadwal.find(j => tesDari(j) === 'skd') || {}).mulai || '2027-02-02'; },
    belumLolos() { const k = Object.keys(GERBANG).find(x => this.d.hasil[x] === 'gagal'); return k ? GERBANG[k][1] : ''; },
    judulHero() {
      if (this.belumLolos) return `Belum lolos ${this.belumLolos} kali ini`;
      if (this.d.hasil.skb === 'lulus') return 'Selamat, lulus CPNS!';
      if (this.d.hasil.skd === 'lulus') {
        const n = this.d.tglSkb ? selisih(this.hariIni, this.d.tglSkb) : -1;
        return n > 0 ? n + ' hari lagi SKB' : n === 0 ? 'Hari ini SKB, semangat!' : 'Lolos SKD, lanjut SKB';
      }
      const n = this.sisaHari;
      return n > 0 ? n + ' hari lagi SKD' : n === 0 ? 'Hari ini SKD, semangat!' : 'Tanggal SKD sudah lewat';
    },
    infoSanggah() {
      const j = this.d.jadwal.find(x => /sanggah/i.test(x.nama));
      if (this.d.hasil.adm !== 'gagal' || !j || this.hari(j.akhir) < 0) return '';
      return `Masih bisa mengajukan sanggah: ${this.rentang(j.mulai, j.akhir)}. Kalau sanggah diterima, ganti jadi Lulus.`;
    },
    dipilih() { return this.urut.find(j => this.kunci(j) === this.pilihTahap) || this.next || this.urut[this.urut.length - 1]; },
    kartuInfo() {
      const j = this.next, lulus = this.d.hasil.skb === 'lulus';
      const tahap = this.belumLolos ? { nilai: 'Belum lolos ' + this.belumLolos, ket: 'Catatan belajar tetap tersimpan' }
        : lulus ? { nilai: 'Lulus CPNS', ket: 'Selamat!' }
        : j ? { nilai: this.namaPendek(j), ket: this.sisa(j) + ', sampai ' + this.tglPendek(j.akhir) }
        : { nilai: 'Selesai', ket: 'Tidak ada jadwal berikutnya' };
      const kode = this.d.hasil.skd === 'lulus' ? 'skb' : 'skd', nama = kode.toUpperCase();
      const jadwal = this.d.jadwal.find(x => tesDari(x) === kode), tes = jadwal && tesKu(this.d, jadwal);
      let ujian = { nilai: 'Belum ada', ket: 'Jadwalnya belum ada' };
      if (jadwal) {
        const n = this.hari(tes ? tes.tgl : jadwal.mulai);
        ujian = {
          nilai: n > 0 ? n + ' hari lagi' : n === 0 ? 'Hari ini' : this.hari(jadwal.akhir) >= 0 && !tes ? 'Berlangsung' : 'Sudah lewat',
          ket: tes ? 'Tes ' + this.tgl(tes.tgl) : `Mulai ${this.tglPendek(jadwal.mulai)}`,
        };
      }
      const t = this.terakhir;
      return [
        { label: 'Tahap sekarang', ikon: 'seleksi', utama: true, ...tahap },
        ...(this.belumLolos || lulus ? [] : [{ label: nama + (tes ? '' : ' dimulai'), ikon: 'jadwal', ...ujian }]),
        { label: 'Total belajar', ikon: 'timer', nilai: this.jam(this.totalMenit), ket: this.streak + ' hari beruntun' },
        { label: 'Materi dikuasai', ikon: 'materi', nilai: this.persenMateri + '%', ket: 'dari kisi-kisi SKD' },
        { label: 'Tryout terakhir', ikon: 'tryout', nilai: t ? String(this.total(t)) : 'Belum ada', ket: t ? `TO ke-${t.ke}` + (t.beda ? `, ${this.plus(t.beda.total)} poin` : '') : 'Belum pernah TO' },
      ];
    },
    // Hari Tes SKD terbuka setelah lulus administrasi dan tahap "Jadwal & Lokasi SKD" dilalui
    bukaHariTes() {
      if (!this.d) return false;
      const j = this.d.jadwal.find(x => /jadwal.*SKD/i.test(x.nama));
      return this.d.hasil.adm === 'lulus' && (!j || !!j.beres || this.hari(j.akhir) < 0);
    },
    daftarTab() {
      return [['jadwal', 'Jadwal'], ['belajar', 'Belajar'], ['tryout', 'Tryout'], ['materi', 'Materi'], ['salah', 'Evaluasi'], ...(this.bukaHariTes ? [['hari', 'Hari Tes SKD']] : [])];
    },
    tampilBulatan() { return this.bulatan.length > 0 && !this.belumLolos && this.d.hasil.skd !== 'lulus'; },
    infoSkd() {
      const j = this.d.jadwal.find(x => tesDari(x) === 'skd');
      return (j && tesKu(this.d, j) ? 'Tes SKD ' : 'SKD mulai ') + this.tgl(this.tglUjian);
    },
    sisaHari() { return selisih(this.hariIni, this.tglUjian); },
    bulatan() {
      const awal = this.d.sejak || this.hariIni;
      const n = Math.min(selisih(awal, this.tglUjian) + 1, 200);
      return Array.from({ length: Math.max(0, n) }, (_, i) => {
        const iso = geser(awal, i), m = this.menitHari(iso);
        return { iso, m, kelas: { isi: m > 0, kini: iso === this.hariIni, bolong: !m && iso < this.hariIni } };
      });
    },
    totalMenit() { return Object.keys(this.d.log).reduce((n, iso) => n + this.menitHari(iso), 0); },
    streak() {
      let iso = this.menitHari(this.hariIni) ? this.hariIni : geser(this.hariIni, -1), n = 0;
      while (this.menitHari(iso)) { n++; iso = geser(iso, -1); }
      return n;
    },
    persenMateri() {
      const maks = KISI.reduce((n, k) => n + k.topik.length * 2, 0);
      return Math.round(KISI.reduce((n, k) => n + this.nilaiMateri(k), 0) / maks * 100);
    },
    // urut dari TO pertama, lengkap dengan selisih ke TO sebelumnya
    urutTO() {
      const urut = [...this.d.skor].sort((a, b) => a.tgl.localeCompare(b.tgl) || a.id - b.id);
      return urut.map((x, i) => {
        const p = urut[i - 1];
        return { ...x, ke: i + 1, beda: p ? { twk: x.twk - p.twk, tiu: x.tiu - p.tiu, tkp: x.tkp - p.tkp, total: this.total(x) - this.total(p) } : null };
      });
    },
    daftarTO() { return [...this.urutTO].reverse(); },
    terakhir() { return this.daftarTO[0]; },
    perkembangan() {
      const x = this.terakhir, b = x.beda, arah = (n) => (n > 0 ? `naik ${n} poin` : n < 0 ? `turun ${-n} poin` : 'sama');
      let teks = `TO ke-${x.ke} ${arah(b.total)} dari TO ke-${x.ke - 1} (TWK ${this.plus(b.twk)}, TIU ${this.plus(b.tiu)}, TKP ${this.plus(b.tkp)}).`;
      if (x.ke > 2) teks += ` Dibanding TO ke-1: ${arah(this.total(x) - this.total(this.urutTO[0]))}.`;
      return teks;
    },
    totalIsian() { return ['twk', 'tiu', 'tkp'].reduce((n, x) => n + (Number(this.f[x]) || 0), 0); },
    isianLengkap() { return ['twk', 'tiu', 'tkp'].every(x => typeof this.f[x] === 'number'); },
    // Tryout SKD (semua subtes) yang sudah dicentang tapi nilainya belum ditanyakan
    antreSkor() {
      if (!this.d || this.d.archived || this.modal) return '';
      for (const [date, l] of Object.entries(this.d.log)) {
        const id = Object.keys(l.sesi).find(k => l.sesi[k].tanya);
        if (id) return date + '|' + id;
      }
      return '';
    },
    syarat() { return AMBANG[this.d.jalur] || AMBANG.umum; },
    saran() {
      const s = this.terakhir, a = this.syarat;
      const kurang = ['twk', 'tiu', 'tkp'].filter(x => s[x] < a[x]).map(x => `${x.toUpperCase()} kurang ${a[x] - s[x]}`);
      if (this.total(s) < a.total) kurang.push(`total kurang ${a.total - this.total(s)}`);
      return kurang.length ? `Fokus berikutnya: ${kurang.join(', ')}.` : 'Semua ambang batas terlewati. Sekarang kejar peringkat!';
    },
    // Agenda dibaca dari pengingat Daily N, jadi selalu sama dengan yang tampil di sana
    agenda() {
      void this.tick; void this.d.belajar.length; void this.d.terkirim;
      let manuals = [];
      try { manuals = JSON.parse(WorkspaceStorage.getItem('ws_manual_notifs') || '[]'); } catch (_e) { /* biarkan kosong */ }
      manuals = manuals.filter(m => String(m.id).startsWith('manual_cpns_belajar_'));
      const status = this.statusNotif(), today = this.hariIni, entri = [];
      const buat = (m, date, lewat) => ({
        key: m.id + date, id: m.id, date, lewat, title: m.title.replace('[Belajar] ', ''),
        ket: m.subtitle !== 'Belajar mandiri CPNS' ? m.subtitle : '', time: m.time || '', endTime: m.endTime || '', ulang: m.recurrence === 'custom',
        done: !!(status[date] && status[date][m.id] === true),
        lbl: date === today ? 'Hari ini' : date === geser(today, 1) ? 'Besok' : this.tgl(date).replace(/ \d{4}$/, ''),
      });
      manuals.forEach(m => {
        for (let i = 0; i < Math.max(this.rentangHari, 1); i++) {
          const ds = geser(today, i);
          if (reminderOccursOnDate(m, ds)) entri.push(buat(m, ds, false));
        }
        if ((!m.recurrence || m.recurrence === 'none') && m.date < today && m.date >= geser(today, -14) && !(status[m.date] && status[m.date][m.id] === true)) entri.push(buat(m, m.date, true));
      });
      entri.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
      const lewat = entri.filter(e => e.lewat), depan = entri.filter(e => !e.lewat);
      const grup = [...new Set(depan.map(e => e.date))].map(date => ({
        key: date, date, kelas: date === today ? 'kini' : '',
        label: date === today ? 'Hari ini' : new Date(date + 'T12:00').toLocaleDateString('id-ID', { weekday: 'long' }),
        isi: depan.filter(e => e.date === date),
      }));
      if (lewat.length) grup.unshift({ key: 'lewat', date: '', kelas: 'merah', label: '⚠ Terlewat', isi: lewat });
      return {
        grup, lewat, pratinjau: entri.filter(e => !e.done).slice(0, 4),
        hariIni: depan.filter(e => e.date === today && !e.done).length, sisa: depan.filter(e => !e.done).length,
      };
    },
    // Sesi yang sudah dicentang dan harinya sudah lewat, terbaru di atas. Hanya membaca, tidak mengubah data.
    arsipAjar() {
      void this.tick;
      let manuals = [];
      try { manuals = JSON.parse(WorkspaceStorage.getItem('ws_manual_notifs') || '[]'); } catch (_e) { /* biarkan kosong */ }
      // seri berulang yang dihentikan diberi akhiran _sTANGGAL, centangnya memakai id lama
      const pengingatnya = new Map(manuals.map(m => [String(m.id).replace(/_s\d{4}-\d{2}-\d{2}$/, ''), m]));
      const cari = (id) => this.d.belajar.find(x => String(x.id) === String(id));
      const hasil = new Map();
      const tambah = (date, idBelajar, m) => {
        if (date >= this.hariIni || hasil.has(date + '|' + idBelajar)) return;
        const b = cari(idBelajar);
        const jam = m && m.time ? m.time + (m.endTime ? '–' + m.endTime : '') : '';
        const ket = m ? (m.subtitle !== 'Belajar mandiri CPNS' ? m.subtitle : '') : (b && b.ket) || '';
        hasil.set(date + '|' + idBelajar, {
          date, key: 'arsip' + date + idBelajar, done: true, ket: ket || '',
          judul: m ? m.title.replace('[Belajar] ', '') : b ? b.materi : 'Sesi belajar (jadwalnya sudah dihapus)',
          waktu: '✓ Selesai' + (jam ? ' · ' + jam : ''),
        });
      };
      Object.entries(this.statusNotif()).forEach(([date, st]) => Object.keys(st).forEach(id => {
        if (st[id] === true && id.startsWith('manual_cpns_belajar_')) tambah(date, id.split('_')[3], pengingatnya.get(id));
      }));
      Object.entries(this.d.log).forEach(([date, l]) => Object.keys(l.sesi || {}).forEach(id => tambah(date, id)));
      return [...hasil.values()].sort((a, b) => b.date.localeCompare(a.date));
    },
    daftarAjar() {
      if (this.rentangHari < 0) {
        return [...new Set(this.arsipAjar.map(e => e.date))].map(date => {
          const t = new Date(date + 'T12:00');
          return {
            key: 'arsip' + date, kelas: '', atas: t.toLocaleDateString('id-ID', { weekday: 'short' }), angka: t.getDate(),
            bawah: t.toLocaleDateString('id-ID', { month: 'short' }), isi: this.arsipAjar.filter(e => e.date === date),
          };
        });
      }
      const cari = (id) => this.d.belajar.find(x => String(x.id) === String(id));
      const tanpa = this.d.belajar.filter(b => !b.mulai)
        .map(b => ({ key: 'b' + b.id, b, judul: b.materi, waktu: 'Belum ada tanggal', ket: b.ket || '' }));
      const atas = tanpa.length ? [{ key: 'tanpa', kelas: 'tanpa', isi: tanpa }] : [];
      if (!this.rentangHari) {
        const isi = this.d.belajar.filter(b => b.mulai).sort((a, b) => String(a.mulai).localeCompare(String(b.mulai)))
          .map(b => ({ key: 'b' + b.id, b, judul: b.materi, waktu: this.ringkas(b), ket: b.ket || '' }));
        return atas.concat(isi.length ? [{ key: 'semua', isi }] : []);
      }
      return atas.concat(this.agenda.grup.map(g => {
        const t = g.date ? new Date(g.date + 'T12:00') : null;
        return {
          key: g.key, kelas: g.kelas,
          atas: t ? g.label : 'Lewat', angka: t ? t.getDate() : '!', bawah: t ? t.toLocaleDateString('id-ID', { month: 'short' }) : '',
          isi: g.isi.map(e => ({
            key: e.key, agenda: e, b: cari(e.id.split('_')[3]), judul: e.title, ket: e.ket || '', done: e.done,
            waktu: (e.lewat ? this.tglPendek(e.date) + ', ' : '') + (e.time ? e.time + (e.endTime ? '–' + e.endTime : '') : 'Seharian') + (e.ulang ? ' ↻' : ''),
          })),
        };
      }));
    },
    // Panel hari H: tes, batas/awal tahap, dan sesi belajar yang jatuh hari ini
    pengumuman() {
      const t = this.hariIni, hasil = [];
      this.urut.forEach(j => {
        if (j.beres || gugur(this.d, j)) return;
        const tes = tesKu(this.d, j), nama = this.namaPendek(j), key = j.nama + j.mulai;
        if (tes && tes.tgl === t) hasil.push({ key: 'tes' + key, penting: true, tag: 'Hari H', tab: this.bukaHariTes ? 'hari' : 'jadwal', tahap: j,
          teks: ['Tes ' + tes.nama, tes.jam, tes.nama === 'SKD' ? this.d.lokasiSkd : ''].filter(Boolean).join(' · ') });
        else if (j.akhir === t) hasil.push({ key, penting: true, tag: j.mulai === t ? 'Hanya hari ini' : 'Terakhir', teks: nama, tab: 'jadwal', tahap: j });
        else if (j.mulai === t) hasil.push({ key, tag: 'Mulai', teks: nama, tab: 'jadwal', tahap: j });
      });
      this.agenda.grup.forEach(g => g.isi.forEach(e => {
        if (e.date === t && !e.done) hasil.push({ key: e.key, tag: e.time || 'Belajar', teks: e.title, tab: 'belajar' });
      }));
      return hasil;
    },
    jadwalSkd() { return this.d.jadwal.find(j => tesDari(j) === 'skd'); },
    bawaan() { return this.d.daftarBawaan || BAWAAN; },
    tabelTO() {
      const rank = [...this.d.skor].sort((a, b) => this.total(b) - this.total(a)).map(x => x.id);
      const list = this.daftarTO.map(x => ({ ...x, rank: rank.indexOf(x.id) + 1 }));
      return this.urutNilai ? list.sort((a, b) => a.rank - b.rank) : list;
    },
    daftarLatihan() {
      const materi = this.jenisNilai === 'materi';
      return this.d.latihan.filter(x => !!x.topik === materi).map(x => ({ ...x, persen: Math.round(x.nilai / x.maks * 100) }))
        .sort((a, b) => b.persen - a.persen || b.tgl.localeCompare(a.tgl));
    },
    rekapMateri() {
      const g = {};
      this.daftarLatihan.filter(x => x.topik).forEach(x => (g[x.subtes + x.topik] = g[x.subtes + x.topik] || []).push(x));
      return Object.entries(g).map(([kunci, l]) => ({ kunci, subtes: l[0].subtes, topik: l[0].topik, n: l.length,
        rata: Math.round(l.reduce((n, x) => n + x.persen, 0) / l.length), top: Math.max(...l.map(x => x.persen)), tempo: this.tempo(l) }))
        .sort((a, b) => a.rata - b.rata);
    },
    salahSaring() {
      return (this.d.salah || []).filter(x => !this.saringSubtes || x.subtes === this.saringSubtes);
    },
    daftarSalah() {
      return this.salahSaring.filter(x => !this.saringSebab || sebabDari(x).includes(this.saringSebab))
        .filter(x => !this.saringStatus || (this.statusEval(x).kunci === 'beres') === (this.saringStatus === 'beres'))
        .sort((a, b) => b.tgl.localeCompare(a.tgl) || b.id - a.id);
    },
    rekapSebab() {
      const g = {};
      this.salahSaring.forEach(x => sebabDari(x).forEach(n => { g[n] = (g[n] || 0) + 1; }));
      const maks = Math.max(1, ...Object.values(g));
      return Object.entries(g).map(([nama, n]) => ({ nama, n, lebar: n / maks * 100 })).sort((a, b) => b.n - a.n);
    },
    rekapLetak() {
      const g = {};
      this.salahSaring.forEach(x => { const k = x.topik; if (k) g[k] = (g[k] || 0) + 1; });
      return Object.entries(g).map(([nama, n]) => ({ nama, n })).sort((a, b) => b.n - a.n).slice(0, 5);
    },
    saranSalah() {
      const atas = this.rekapSebab[0];
      const s = atas && SEBAB.find(x => x[0] === atas.nama);
      return s ? s[1] : '';
    },
    topikSalah() {
      const daftar = (KISI.find(k => k.s === this.fs.subtes) || { topik: [] }).topik;
      return daftar.length && this.fs.topik && !daftar.includes(this.fs.topik) ? [...daftar, this.fs.topik] : daftar;
    },
    jamTiba() {
      if (!this.d.tglUjian || !this.d.jamSkd) return '';
      const m = (menit(this.d.jamSkd) + 1380) % 1440;
      return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    },
    siapBawaan() { return this.bawaan.filter(x => this.d.bawaan[x.id]).length; },
    topikJadwal() {
      const daftar = (KISI.find(k => k.s === this.fb.subtes) || { topik: [] }).topik;
      // topik lama yang diketik sendiri tetap muncul supaya tidak hilang saat jadwal diubah
      return this.fb.topik && !daftar.includes(this.fb.topik) ? [...daftar, this.fb.topik] : daftar;
    },
    catatanPaket() {
      const k = this.paket;
      return k ? (this.d.salah || []).filter(x => this.milik(x, k)) : [];
    },
    judulModal() {
      if (this.paket) return 'Ubah data';
      return { belajar: this.fb.id ? 'Ubah jadwal' : this.fb.salin ? 'Duplikat jadwal' : 'Tambah jadwal', cpns: this.editJ ? 'Ubah jadwal CPNS' : 'Tambah jadwal CPNS',
        salah: this.fs.id ? 'Ubah evaluasi' : 'Tambah evaluasi', timer: 'Timer fokus', kelolaJadwal: 'Kelola jadwal CPNS', tes: 'Tanggal tes ' + (this.ftes.nama || ''), latihan: 'Nilai latihan', skor: this.editS ? 'Ubah nilai tryout' : 'Isi nilai tryout', riwayat: 'Riwayat skor', target: 'Ubah formasi', kuis: 'Sidequest: Hitung cepat TIU' }[this.modal] || '';
    },
    garis() {
      const t = this.urutTO.slice(-12).map(this.total);
      return t.map((v, i) => `${5 + i * 290 / (t.length - 1)},${85 - v / 550 * 80}`).join(' ');
    },
    kata() { return SEMANGAT[Math.abs(selisih('2026-01-01', this.hariIni)) % SEMANGAT.length]; },
    pilihanMenit() { return this.subtes === 'Tryout' ? [MENIT_SKD] : [15, 25, 45]; },
    tampilTimer() {
      const t = this.d.timer;
      const det = !t ? this.durasi * 60 : t.akhir ? Math.max(0, Math.ceil((t.akhir - this.sekarang) / 1000)) : t.sisa;
      return String(Math.floor(det / 60)).padStart(2, '0') + ':' + String(det % 60).padStart(2, '0');
    },
  },
  watch: {
    bukaHariTes(v) { if (!v && this.tab === 'hari') this.tab = 'jadwal'; },
    antreSkor(v) {
      if (v && this.modal !== 'salah') this.tagih(v); // kalau popup catatan terbuka, ditagih setelah ditutup
    },
    d: { deep: true, handler(v) { if (!v) return; syncDailyN(v); WorkspaceStorage.setItem(CPNS_KEY, JSON.stringify(v)); } },
  },
  async mounted() {
    await globalThis._workspaceStorageReady;
    const d = loadCpns();
    // nama topik figural berubah: status yang sudah ditandai ikut dipindah
    if (d) [['Figural: serial', 'Figural serial'], ['Figural: analogi', 'Analogi figural']].forEach(([lama, baru]) => {
      if (!d.materi['TIU:' + lama]) return;
      d.materi['TIU:' + baru] = d.materi['TIU:' + lama];
      delete d.materi['TIU:' + lama];
    });
    if (d) GANTI_TOPIK.forEach(([sub, lama, baru]) => {
      if (d.materi[sub + ':' + lama]) { d.materi[sub + ':' + baru] = d.materi[sub + ':' + lama]; delete d.materi[sub + ':' + lama]; }
      (d.belajar || []).forEach(b => {
        if (b.topik !== lama) return;
        b.topik = baru;
        b.materi = b.materi.replace(': ' + lama, ': ' + baru);
      });
      (d.latihan || []).forEach(x => { if (x.topik === lama) x.topik = baru; });
    });
    if (d && d.rencana) {
      d.rencana.forEach(r => {
        const sub = subtesDari(r.teks), ada = sub !== 'Lainnya';
        d.belajar.push({ id: r.id, jenis: 'Mandiri', ujian: 'SKD', subtes: ada ? sub : 'TIU', topik: '', materi: 'SKD ' + (ada ? sub : 'TIU'), ket: r.teks, sumber: '', hari: [], jam: '', jamAkhir: '', mulai: '', akhir: '' });
      });
      delete d.rencana;
    }
    if (d && !d.sejak) d.sejak = isoLokal(new Date());
    this.d = d;
    this.detak = setInterval(() => this.cekTimer(), 500);
    this.segarkan = () => {
      this.tick++; this.cocokkanStatus();
      const t = this.tagihan;
      if (t && !(this.d.log[t.date] && this.d.log[t.date].sesi[t.id])) this.lepasTagihan();
    };
    this.tutupAgenda = () => { this.agendaOpen = false; };
    this.tombolEsc = (e) => { if (e.key === 'Escape') this.tutup(); };
    document.addEventListener('keydown', this.tombolEsc);
    addEventListener('ws-notif-status-updated', this.segarkan);
    addEventListener('ws-manual-notif-updated', this.segarkan);
    document.addEventListener('click', this.tutupAgenda);
    this.$nextTick(this.segarkan);
    // geser garis alur ke tahap sekarang (berguna di layar sempit)
    this.$nextTick(() => {
      const alur = this.$refs.alur, kini = alur && alur.querySelector('.kini');
      if (kini) alur.scrollLeft = kini.offsetLeft - (alur.clientWidth - kini.clientWidth) / 2;
    });
  },
  beforeUnmount() {
    clearInterval(this.detak);
    removeEventListener('ws-notif-status-updated', this.segarkan);
    removeEventListener('ws-manual-notif-updated', this.segarkan);
    document.removeEventListener('click', this.tutupAgenda);
    document.removeEventListener('keydown', this.tombolEsc);
  },
  methods: {
    subtesDari, bisaDitandai, gerbangDari, tesDari, tesKu, gugur,
    isiHasil(j, nilai) {
      const k = gerbangDari(j);
      this.d.hasil = { ...this.d.hasil, [k]: this.d.hasil[k] === nilai ? '' : nilai };
    },
    aturTes(j) {
      const t = tesKu(this.d, j), nama = tesDari(j).toUpperCase();
      this.errT = '';
      this.ftes = { nama, mulai: j.mulai, akhir: j.akhir, tgl: t ? t.tgl : '', jam: t ? t.jam : '' };
      this.buka('tes');
    },
    simpanTes() {
      const f = this.ftes;
      if (f.tgl && (f.tgl < f.mulai || f.tgl > f.akhir)) { this.errT = 'Tanggalnya di luar rentang jadwal.'; return; }
      const jam = f.tgl ? f.jam : '';
      Object.assign(this.d, f.nama === 'SKD' ? { tglUjian: f.tgl, jamSkd: jam } : { tglSkb: f.tgl, jamSkb: jam });
      this.tutup();
    },
    tahap(j) {
      const lewat = this.hari(j.akhir) < 0;
      const batal = gugur(this.d, j);
      const beres = !batal && !!j.beres;
      return { batal, lewat: (lewat && !batal) || beres, jalan: !batal && !beres && !lewat && this.hari(j.mulai) <= 0, kini: j === this.next };
    },
    kunci(j) { return j.nama + j.mulai + j.akhir; },
    namaPendek(j) { const x = infoTahap(j); return x ? x[1] : j.nama; },
    panduan(j) { const x = infoTahap(j); return x ? x[2] : ''; },
    tglPendek(t) { return this.tgl(t).replace(/ \d{4}$/, ''); },
    rentangPendek(j) {
      const a = this.tglPendek(j.mulai), b = this.tglPendek(j.akhir);
      if (j.mulai === j.akhir) return a;
      return (j.mulai.slice(0, 7) === j.akhir.slice(0, 7) ? a.split(' ')[0] : a) + '–' + b;
    },
    tandaBulat(j, i) {
      const k = gerbangDari(j), hasil = k && this.d.hasil[k];
      return hasil === 'gagal' ? '✕' : hasil === 'lulus' || this.tahap(j).lewat ? '✓' : i + 1;
    },
    ketTahap(j) {
      const t = this.tahap(j), k = gerbangDari(j), tes = tesKu(this.d, j);
      if (t.batal) return 'tidak diikuti';
      if (tes) return `tes ${this.tgl(tes.tgl)} ${tes.jam}`.trim();
      if (k && this.hari(j.mulai) > 0 && !this.d.hasil[k]) return `hasil bisa diisi mulai ${this.tglPendek(j.mulai)}`;
      if (j.beres) return 'sudah dilakukan';
      if (t.lewat) return 'sudah lewat';
      return this.sisa(j);
    },
    tandaTahap(j) {
      const t = this.tahap(j);
      if (t.kini) return t.jalan ? 'Tahap saat ini' : 'Berikutnya';
      if (t.batal) return 'Tidak diikuti';
      return t.jalan ? 'Berjalan' : '';
    },
    hari(iso) { return selisih(isoLokal(new Date()), iso); },
    sisa(j) {
      if (this.hari(j.mulai) > 0) return 'mulai ' + this.hari(j.mulai) + ' hari lagi';
      const n = this.hari(j.akhir);
      return n === 0 ? 'berakhir hari ini' : 'sisa ' + n + ' hari';
    },
    tgl(iso) { return new Date(iso + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); },
    jam(m) { return m < 60 ? m + ' mnt' : Math.floor(m / 60) + ' j' + (m % 60 ? ' ' + m % 60 + ' m' : 'am'); },
    menitSubtes(iso, s) {
      const l = this.d.log[iso];
      if (!l) return 0;
      return (l.fokus[s] || 0) + Object.values(l.sesi).reduce((n, x) => n + (x.s === s ? x.m : 0), 0);
    },
    tagih(v) {
      const [date, id] = v.split('|');
      const b = this.d.belajar.find(x => String(x.id) === id);
      const m = b && b.materi.match(/SKD (TWK|TIU|TKP)(?:: (.*))?$/i);
      if (m) {
        this.errL = '';
        this.fl = { id: null, subtes: m[1].toUpperCase(), topik: m[2] || '', nama: b.ket || '', tgl: date, nilai: '', maks: '' };
        this.buka('latihan');
        this.tagihan = { date, id };
        return;
      }
      this.buka('skor');
      this.tagihan = { date, id };
      Object.assign(this.f, { tgl: date, nama: b ? [b.topik || b.materi, b.ket].filter(Boolean).join(', ') : '' });
    },
    // Satu jendela untuk jadwal, nilai, dan catatan salah. Isian ketiga bagian disiapkan sekali,
    // jadi pindah bagian tidak menghapus yang sedang diketik.
    jenisNilaiSesi(b) {
      if (!b || !tanyaNilai(b).tanya) return null;
      return /SKD (TWK|TIU|TKP)/i.test(b.materi) ? 'latihan' : 'skor';
    },
    cocok(x, b) {
      const m = (b.materi || '').match(/SKD (TWK|TIU|TKP)(?:: (.*))?$/i);
      return !m || (x.subtes === m[1].toUpperCase() && (x.topik || '') === (m[2] || ''));
    },
    sudahCentang(b, tgl) { return !!(this.d.log[tgl] && this.d.log[tgl].sesi[b.id]); },
    cariNilai(b, tgl, tetap) {
      const jenis = this.jenisNilaiSesi(b);
      if (!jenis) return null;
      const l = this.d[jenis], milik = l.filter(x => x.sesi && x.sesi.endsWith('|' + b.id));
      return milik.find(x => x.sesi === tgl + '|' + b.id)
        || (!tetap && milik.sort((a, c) => c.tgl.localeCompare(a.tgl))[0])
        || l.find(x => !x.sesi && x.tgl === tgl && this.sudahCentang(b, tgl) && (jenis === 'skor' || this.cocok(x, b))) || null;
    },
    cariSesi(x, jenis) {
      const cari = (id) => this.d.belajar.find(b => String(b.id) === String(id));
      if (x.sesi) return cari(x.sesi.split('|')[1]) || null;
      return this.d.belajar.find(b => this.sudahCentang(b, x.tgl) && this.jenisNilaiSesi(b) === jenis && (jenis === 'skor' || this.cocok(x, b))) || null;
    },
    milik(x, k) {
      if (k.nilaiId && x.nilaiId === k.nilaiId) return true;
      if (x.sesi) return !!k.kunci && x.sesi === k.kunci;
      if (x.nilaiId) return false;
      if (k.salahId && x.id === k.salahId) return true;
      return !!(k.sesiId || k.nilaiId) && x.tgl === k.tgl && !!x.topik && x.subtes === k.subtes && x.topik === k.topik;
    },
    bukaPaket({ b, tgl, tetap, jenis, nilai, catatan, bagian }) {
      if (this.tagihan) return;
      this.pesan = ''; this.errB = ''; this.errS = ''; this.errL = ''; this.errC = '';
      if (catatan) {
        if (catatan.sesi) b = this.d.belajar.find(x => String(x.id) === catatan.sesi.split('|')[1]);
        if (catatan.nilaiId) {
          jenis = this.d.skor.some(x => x.id === catatan.nilaiId) ? 'skor' : 'latihan';
          nilai = this.d[jenis].find(x => x.id === catatan.nilaiId);
        }
      }
      if (nilai && !b) b = this.cariSesi(nilai, jenis);
      tgl = (catatan && catatan.sesi && catatan.sesi.split('|')[0]) || (nilai && nilai.sesi && nilai.sesi.split('|')[0]) || (nilai && nilai.tgl) || tgl || (catatan && catatan.tgl) || (b && b.mulai) || '';
      if (b && !nilai) { nilai = this.cariNilai(b, tgl, tetap); if (nilai && nilai.sesi) tgl = nilai.sesi.split('|')[0]; }
      jenis = nilai ? jenis || this.jenisNilaiSesi(b) : this.jenisNilaiSesi(b);
      const m = b && b.materi.match(/^(?:SKD (TWK|TIU|TKP)|(?:Tryout )?SKD (TWK|TIU|TKP)|(?:Tryout )?(SKB))(?:: (.*))?/i);
      const subtes = (nilai && nilai.subtes) || (m ? (m[1] || m[2] || m[3]).toUpperCase() : (catatan && catatan.subtes) || '');
      const topik = (nilai && nilai.topik) || (m && m[4]) || (catatan && catatan.topik) || '';
      const bisaNilai = !!nilai || (!!jenis && !!b && this.sudahCentang(b, tgl));
      const paket = {
        bagian, tgl, subtes, topik, sesiId: b ? b.id : null, kunci: b ? tgl + '|' + b.id : (nilai && nilai.sesi) || '',
        nilaiJenis: bisaNilai ? jenis : null, nilaiId: nilai ? nilai.id : null, salahId: catatan ? catatan.id : null, awal: {},
        alasan: '',
        alasanNilai: !b ? 'Evaluasi ini tidak terhubung ke nilai tryout atau latihan.' : !jenis ? 'Jadwal ini tidak punya isian nilai.' : 'Nilai diisi setelah jadwalnya dicentang selesai.',
      };
      if (b) this.isiJadwal(b);
      this.editS = null;
      if (bisaNilai && jenis === 'skor') {
        this.editS = nilai ? nilai.id : null;
        this.f = nilai ? { twk: nilai.twk, tiu: nilai.tiu, tkp: nilai.tkp, tgl: nilai.tgl, nama: nilai.nama || '', waktu: nilai.waktu || '' }
          : { twk: '', tiu: '', tkp: '', tgl, nama: [b.topik || b.materi, b.ket].filter(Boolean).join(', '), waktu: '' };
      } else if (bisaNilai) {
        const { persen, ...v } = nilai || { id: null, subtes, topik, nama: b.ket || '', tgl, nilai: '', maks: '' };
        this.fl = { soal: '', waktu: '', ...v };
      }
      this.paket = paket;
      const c = catatan || (this.d.salah || []).find(x => this.milik(x, paket));
      this.isiCatatan(c);
      ['jadwal', 'nilai', 'salah'].forEach(k => this.tandaiTersimpan(k));
      this.pindah(bagian);
    },
    pindah(bagian) {
      const k = this.paket;
      k.bagian = bagian;
      if (bagian === 'jadwal') { this.modal = k.sesiId ? 'belajar' : 'kosong'; k.alasan = 'Data ini tidak terhubung ke jadwal belajar.'; }
      else if (bagian === 'nilai') { this.modal = k.nilaiJenis || 'kosong'; k.alasan = k.alasanNilai; }
      else this.modal = 'salah';
    },
    isian(bagian) {
      const k = this.paket;
      if (bagian === 'jadwal') return k.sesiId ? JSON.stringify(this.fb) : '';
      if (bagian === 'nilai') return k.nilaiJenis ? JSON.stringify(k.nilaiJenis === 'skor' ? this.f : this.fl) : '';
      return JSON.stringify(this.fs);
    },
    tandaiTersimpan(bagian) { this.paket.awal[bagian] = this.isian(bagian); },
    belumDisimpan(bagian) { return !!this.paket && this.isian(bagian) !== this.paket.awal[bagian]; },
    isiCatatan(c) {
      const k = this.paket;
      this.errC = '';
      this.fs = c ? { ...c, ...isianSebab(c), otomatis: false }
        : { id: null, tgl: k.tgl || isoLokal(new Date()), asal: k.nilaiJenis === 'skor' ? 'Tryout' : k.nilaiJenis === 'latihan' ? 'Latihan' : 'Belajar', subtes: k.subtes, topik: k.topik, pilih: [], lain: '', ket: '', otomatis: false, sesi: k.kunci, nilaiId: k.nilaiId };
    },
    pilihCatatan(c) {
      if (this.belumDisimpan('salah') && !confirm('Evaluasi ini belum disimpan. Pindah ke yang lain?')) return;
      this.isiCatatan(c);
      this.tandaiTersimpan('salah');
    },
    ubahSesi(e) {
      this.bukaPaket({ b: e.b, tgl: e.agenda ? e.agenda.date : e.b.mulai, tetap: !!(e.agenda && e.b.hari.length), bagian: 'jadwal' });
    },
    catatSalah(isi) {
      this.paket = null;
      this.errC = ''; this.pesan = '';
      this.fs = { id: null, tgl: isoLokal(new Date()), asal: '', subtes: '', topik: '', pilih: [], lain: '', ket: '', otomatis: false, ...isi };
      this.buka('salah');
    },
    salahDariTO(x, otomatis) { this.catatSalah({ asal: x.nama || 'Tryout SKD', tgl: x.tgl, sesi: x.sesi || '', nilaiId: x.id, otomatis: !!otomatis }); },
    salahDariLatihan(x, otomatis) { this.catatSalah({ asal: 'Latihan', tgl: x.tgl, sesi: x.sesi || '', nilaiId: x.id, subtes: x.subtes, topik: x.topik || '', otomatis: !!otomatis }); },
    ubahSalah(x) { this.bukaPaket({ catatan: x, bagian: 'salah' }); },
    sebabDari,
    // Beres kalau jadwal tindak lanjutnya sudah dicentang, atau ditandai sendiri
    statusEval(x) {
      const selesai = x.tindak && Object.values(this.d.log).some(l => l.sesi && l.sesi[x.tindak]);
      if (x.beres === true || (x.beres !== false && selesai)) return { kunci: 'beres', teks: '✓ Beres' };
      const b = x.tindak && this.d.belajar.find(v => v.id === x.tindak);
      if (b && !selesai) return { kunci: 'jadwal', teks: (b.jenis === 'Tryout' ? 'TO' : 'Belajar') + (b.mulai ? ' ' + this.tglPendek(b.mulai) : ', belum ada tanggal') };
      return { kunci: 'belum', teks: 'Belum beres' };
    },
    jadwalkanEval(x) {
      this.bukaBelajar();
      const skb = x.subtes === 'SKB';
      Object.assign(this.fb, { evalId: x.id, ujian: skb ? 'SKB' : 'SKD', subtes: skb ? '' : x.subtes || 'TIU', topik: x.topik || '',
        ket: ['Evaluasi: ' + sebabDari(x).join(', '), x.ket].filter(Boolean).join('\n') });
    },
    lihatJadwalEval(x) {
      const b = this.d.belajar.find(v => v.id === x.tindak);
      if (b) this.bukaPaket({ b, tgl: b.mulai, bagian: 'jadwal' });
    },
    tandaiEval(x) { x.beres = this.statusEval(x).kunci !== 'beres'; },
    pilihSebab(n) {
      const p = this.fs.pilih;
      this.fs.pilih = p.includes(n) ? p.filter(x => x !== n) : [...p, n];
      this.errC = '';
    },
    simpanSalah(lagi) {
      const f = this.fs, lain = f.pilih.includes('lain') ? (f.lain || '').trim() : '';
      if (f.pilih.includes('lain') && !lain) { this.errC = 'Tulis penyebab lainnya.'; return; }
      // urutan mengikuti daftar, bukan urutan klik
      const jenis = SEBAB.map(s => s[0]).filter(n => f.pilih.includes(n)).concat(lain ? [lain] : []);
      if (!jenis.length) { this.errC = 'Pilih penyebabnya.'; return; }
      const baru = { id: f.id || Date.now(), tgl: f.tgl, asal: f.asal, subtes: f.subtes, topik: (f.topik || '').trim(), jenis, ket: (f.ket || '').trim(), sesi: f.sesi || (this.paket && this.paket.kunci) || '', nilaiId: f.nilaiId || (this.paket && this.paket.nilaiId) || null };
      if (!this.d.salah) this.d.salah = [];
      const i = this.d.salah.findIndex(v => v.id === baru.id);
      if (i >= 0) ['tindak', 'beres'].forEach(k => { if (k in this.d.salah[i]) baru[k] = this.d.salah[i][k]; });
      if (i >= 0) this.d.salah.splice(i, 1, baru); else this.d.salah.push(baru);
      if (lagi) {
        this.errC = '';
        this.fs = { ...f, id: null, pilih: [], lain: '', ket: '', otomatis: false };
        this.pesan = 'Tersimpan. Lanjut yang berikutnya.';
        return;
      }
      if (this.paket) { this.isiCatatan(baru); this.tandaiTersimpan('salah'); this.paket.salahId = baru.id; }
      else this.tutup();
      this.pesan = 'Evaluasi tersimpan.';
    },
    hapusSalah(id) { if (confirm('Hapus evaluasi ini?')) this.hapus('salah', id); },
    menitHari(iso) { return SUBTES.reduce((n, s) => n + this.menitSubtes(iso, s), 0); },
    catatan(iso) { if (!this.d.log[iso]) this.d.log[iso] = { fokus: {}, sesi: {} }; return this.d.log[iso]; },
    buka(nama) {
      this.paket = null;
      if (nama === 'skor') { this.errS = ''; this.f = { twk: '', tiu: '', tkp: '', nama: '', tgl: isoLokal(new Date()) }; }
      if (nama === 'target') this.ft = { instansi: this.d.instansi, formasi: this.d.formasi, jalur: this.d.jalur, tglUjian: this.tglUjian, targetMenit: this.d.targetMenit };
      if (nama === 'kuis') this.mulaiKuis();
      this.agendaOpen = false;
      this.modal = nama;
      this.$nextTick(() => { const el = document.querySelector('.cpx-popup input:not([type=checkbox]), .cpx-popup select'); if (el) el.focus(); });
    },
    // popup nilai dari jadwal wajib diisi: tidak bisa ditutup lewat Esc atau klik di luar
    tutup() {
      if (this.tagihan) return;
      if (['jadwal', 'nilai', 'salah'].some(k => this.belumDisimpan(k)) && !confirm('Ada perubahan yang belum disimpan. Tutup saja?')) return;
      this.paket = null;
      const dariCatatan = this.modal === 'salah';
      this.modal = null; this.editJ = null; this.editS = null;
      if (dariCatatan) this.$nextTick(() => { if (this.antreSkor && !this.modal) this.tagih(this.antreSkor); });
    },
    lepasTagihan() { this.tagihan = null; this.tutup(); },
    batalCentang() {
      const { date, id } = this.tagihan, idNotif = this.idPengingat(id, date);
      if (this.d.log[date]) delete this.d.log[date].sesi[id];
      this.lepasTagihan();
      this.tulisStatus(date, idNotif, false);
    },
    jadwalkanTO() { this.bukaBelajar(); this.pilihJenis('Tryout'); },
    ubahSkor(x) { this.bukaPaket({ nilai: x, jenis: 'skor', bagian: 'nilai' }); },
    hapusSkor(x) {
      if (confirm(`Hapus nilai TO ke-${x.ke}? Nilai yang dihapus tidak bisa diisi ulang, gunakan Ubah kalau hanya salah ketik.`)) this.hapus('skor', x.id);
    },
    bukaBelajar() { this.pesan = ''; this.batalBelajar(); this.buka('belajar'); },
    bukaJadwal() { this.batalJadwal(); this.buka('cpns'); },
    simpanTarget() {
      const t = this.ft;
      Object.assign(this.d, { instansi: t.instansi.trim(), formasi: t.formasi.trim(), jalur: t.jalur, targetMenit: t.targetMenit > 0 ? t.targetMenit : 60 });
      if (t.tglUjian !== this.tglUjian) this.d.tglUjian = t.tglUjian;
      this.tutup();
    },
    statusNotif() { try { return JSON.parse(WorkspaceStorage.getItem('ws_notif_action_status') || '{}'); } catch (_e) { return {}; } },
    idPengingat(idBelajar, date) {
      try {
        const m = JSON.parse(WorkspaceStorage.getItem('ws_manual_notifs') || '[]')
          .find(x => String(x.id).startsWith(`manual_cpns_belajar_${idBelajar}_`) && reminderOccursOnDate(x, date));
        return m && m.id;
      } catch (_e) { return null; }
    },
    tulisStatus(date, id, done) {
      if (!id) return;
      const st = this.statusNotif();
      if (!st[date]) st[date] = {};
      if (done) st[date][id] = true; else delete st[date][id];
      WorkspaceStorage.setItem('ws_notif_action_status', JSON.stringify(st));
      globalThis.dispatchEvent(new CustomEvent('ws-notif-status-updated', { detail: { date, id, done, source: 'cpnsPrep' } }));
      this.tick++;
    },
    // Centang dari Daily N ikut tercatat sebagai menit belajar (dn = asalnya dari Daily N)
    cocokkanStatus() {
      if (!this.d || this.d.archived) return;
      this.cocokkanTryoutLewat();
      const date = isoLokal(new Date()), st = this.statusNotif()[date] || {};
      this.d.belajar.forEach(b => {
        const id = this.idPengingat(b.id, date);
        if (!id) return;
        const ada = this.d.log[date] && this.d.log[date].sesi[b.id];
        if (st[id] === true && !ada) this.catatan(date).sesi[b.id] = { m: this.durasiSesi(b), s: subtesDari(b.materi), dn: true, ...tanyaNilai(b) };
        else if (st[id] !== true && ada && ada.dn) delete this.d.log[date].sesi[b.id];
      });
    },
    // tryout yang dicentang di Daily N pada hari sebelumnya tetap ditagih
    cocokkanTryoutLewat() {
      const semua = this.statusNotif(), today = isoLokal(new Date());
      for (let i = 1; i <= 14; i++) {
        const date = geser(today, -i), st = semua[date] || {};
        this.d.belajar.filter(b => tanyaNilai(b).tanya).forEach(b => {
          const id = this.idPengingat(b.id, date);
          if (id && st[id] === true && !(this.d.log[date] && this.d.log[date].sesi[b.id])) this.catatan(date).sesi[b.id] = { m: this.durasiSesi(b), s: subtesDari(b.materi), dn: true, tanya: true };
        });
      }
    },
    durasiSesi(b) { return b.jam && b.jamAkhir ? menit(b.jamAkhir) - menit(b.jam) : 30; },
    toggleAgenda(e) {
      if (e.date > this.hariIni) { this.pesan = 'Sesi ini belum waktunya. Centang di harinya, ya.'; return; }
      const done = !e.done;
      this.tulisStatus(e.date, e.id, done);
      const b = this.d.belajar.find(x => String(x.id) === e.id.split('_')[3]);
      if (!b) return;
      if (done) {
        this.catatan(e.date).sesi[b.id] = { m: this.durasiSesi(b), s: subtesDari(b.materi), dn: true, ...tanyaNilai(b) };
        this.pesan = `Sesi ${b.materi} selesai, +${this.durasiSesi(b)} menit.`;
      }
      else if (this.d.log[e.date]) delete this.d.log[e.date].sesi[b.id];
    },
    ubahDariAgenda(e) {
      const b = this.d.belajar.find(x => String(x.id) === e.id.split('_')[3]);
      if (b) { this.ubahBelajar(b); this.agendaOpen = false; }
    },
    bukaPengumuman(p) {
      if (p.tahap) this.pilihTahap = this.kunci(p.tahap);
      if (p.tab === 'belajar') { if (this.rentangHari < 1) this.rentangHari = 7; this.itemBuka = p.key; }
      this.tab = p.tab;
    },
    bukaDailyN() { globalThis.dispatchEvent(new CustomEvent('navigate-to-page', { detail: 'googleCalendar' })); },
    pilihSubtes(x) {
      this.subtes = x;
      if (!this.pilihanMenit.includes(this.durasi)) this.durasi = x === 'Tryout' ? MENIT_SKD : 25;
    },
    mulaiTimer() { this.sekarang = Date.now(); this.d.timer = { s: this.subtes, menit: this.durasi, akhir: this.sekarang + this.durasi * 6e4, sisa: 0 }; },
    jedaTimer() {
      const t = this.d.timer;
      this.sekarang = Date.now();
      if (t.akhir) { t.sisa = Math.ceil((t.akhir - this.sekarang) / 1000); t.akhir = 0; } else t.akhir = this.sekarang + t.sisa * 1000;
    },
    selesaiTimer() {
      const t = this.d.timer;
      const sisa = t.akhir ? Math.max(0, (t.akhir - Date.now()) / 1000) : t.sisa;
      const m = Math.round(t.menit - sisa / 60);
      if (m > 0) {
        const f = this.catatan(isoLokal(new Date(t.akhir ? Math.min(t.akhir, Date.now()) : Date.now()))).fokus;
        f[t.s] = (f[t.s] || 0) + m;
      }
      this.pesan = m > 0 ? `Tersimpan: ${m} menit ${t.s}. Kerja bagus!` : 'Belum genap 1 menit, tidak disimpan.';
      this.d.timer = null;
    },
    cekTimer() {
      this.sekarang = Date.now();
      const t = this.d && this.d.timer;
      if (t && t.akhir && this.sekarang >= t.akhir && !this.d.archived) this.selesaiTimer();
    },
    mulaiKuis() { this.kuis = { no: 1, benar: 0, pilih: null, soal: soalTiu(), awal: Date.now(), detik: 0 }; },
    jawab(o) { this.kuis.pilih = o; if (o === this.kuis.soal.benar) this.kuis.benar++; },
    lanjutKuis() {
      const k = this.kuis;
      k.no++;
      if (k.no > 10) {
        k.detik = Math.round((Date.now() - k.awal) / 1000);
        this.d.kuisTerbaik = Math.max(this.d.kuisTerbaik || 0, k.benar);
      }
      else Object.assign(k, { pilih: null, soal: soalTiu() });
    },
    status(s, t) { return this.d.materi[s + ':' + t] || 0; },
    putar(s, t) { this.d.materi[s + ':' + t] = (this.status(s, t) + 1) % 3; },
    nilaiMateri(k) { return k.topik.reduce((n, t) => n + this.status(k.s, t), 0); },
    rentang(a, b) { return a === b ? this.tgl(a) : `${this.tgl(a)} – ${this.tgl(b)}`; },
    ubahJadwal(j) { this.editJ = j; this.errJ = ''; this.fj = { nama: j.nama, mulai: j.mulai, akhir: j.akhir }; this.buka('cpns'); },
    batalJadwal() { this.modal = null; this.editJ = null; this.errJ = ''; this.fj = { nama: '', mulai: '', akhir: '' }; },
    simpanJadwal() {
      const nama = this.fj.nama.trim();
      const { mulai } = this.fj;
      const akhir = this.fj.akhir || mulai;
      if (!nama || !mulai) { this.errJ = 'Isi nama dan tanggal mulai.'; return; }
      if (akhir < mulai) { this.errJ = 'Tanggal sampai tidak boleh sebelum mulai.'; return; }
      if (this.editJ) Object.assign(this.editJ, { nama, mulai, akhir });
      else this.d.jadwal.push({ nama, mulai, akhir, sendiri: true });
      const ubah = !!this.editJ;
      this.batalJadwal();
      if (ubah) this.modal = 'kelolaJadwal';
    },
    hapusJadwal(j) {
      if (!confirm(`Hapus jadwal "${j.nama}"?`)) return;
      this.d.jadwal.splice(this.d.jadwal.indexOf(j), 1);
    },
    resetResmi() {
      if (!confirm('Kembalikan tanggal jadwal resmi? Perubahan di jadwal resmi hilang, jadwal buatan sendiri tetap ada.')) return;
      this.batalJadwal();
      const sudah = new Set(this.d.jadwal.filter(j => j.beres && !j.sendiri).map(j => j.nama));
      this.d.jadwal = [...CPNS_DEFAULT().jadwal.map(j => (sudah.has(j.nama) ? { ...j, beres: true } : j)), ...this.d.jadwal.filter(j => j.sendiri)];
    },
    ringkas(b) {
      if (!b.mulai) return 'Belum ada tanggal';
      const jam = b.jam ? b.jam + (b.jamAkhir ? '–' + b.jamAkhir : '') : 'seharian';
      if (!b.hari.length) return `${this.tgl(b.mulai)}, ${jam}`;
      const hari = NAMA_HARI.filter(([n]) => b.hari.includes(n)).map(([, nama]) => nama).join(', ');
      return `${hari}, ${jam}, mulai ${this.tgl(b.mulai)}${b.akhir ? ' sampai ' + this.tgl(b.akhir) : ''}`;
    },
    ubahBelajar(b) {
      this.pesan = '';
      this.isiJadwal(b);
      this.buka('belajar');
    },
    isiJadwal(b) {
      const sub = subtesDari(b.materi);
      this.errB = '';
      this.fb = {
        jenis: /tryout/i.test(b.materi) ? 'Tryout' : 'Mandiri', ujian: /SKB/i.test(b.materi) ? 'SKB' : 'SKD',
        subtes: sub === 'Lainnya' ? '' : sub, topik: b.materi.includes(':') ? b.materi.slice(b.materi.indexOf(':') + 1).trim() : '', ket: '', sumber: '', ...b, hari: [...b.hari],
      };
      if (this.fb.jenis === 'Mandiri' && !this.fb.subtes) this.fb.subtes = 'TIU';
    },
    kosongkanWaktu() { Object.assign(this.fb, { mulai: '', jam: '', jamAkhir: '', akhir: '', hari: [] }); this.errB = ''; },
    // form terisi sama dengan aslinya; baru tersimpan setelah tombol ditekan
    duplikatBelajar(b) {
      this.ubahBelajar(b);
      const hariIni = isoLokal(new Date());
      const mulai = b.mulai && b.mulai < hariIni ? hariIni : b.mulai;
      Object.assign(this.fb, { id: null, salin: true, mulai, akhir: b.akhir && b.akhir >= mulai ? b.akhir : '' });
    },
    // hanya alamat web yang dijadikan tautan
    tautan(t) { return /^(https?:\/\/|www\.)\S+$/i.test(t) ? (/^www\./i.test(t) ? 'https://' + t : t) : ''; },
    sumberDari(e) {
      const b = this.d.belajar.find(x => String(x.id) === String(e.id).split('_')[3]);
      return b ? b.sumber || '' : '';
    },
    pilihJenis(k) {
      this.fb.jenis = k;
      this.fb.subtes = k === 'Tryout' ? '' : this.fb.subtes || 'TIU';
      if (!this.fb.subtes) this.fb.topik = '';
    },
    batalBelajar() {
      this.modal = null;
      this.errB = '';
      this.fb = { ...this.fb, id: null, salin: false, evalId: null, jenis: 'Mandiri', ujian: 'SKD', subtes: 'TIU', topik: '', ket: '', sumber: '', materi: '', hari: [], mulai: '', jam: '', jamAkhir: '', akhir: '' };
    },
    simpanBelajar() {
      const b = { ...this.fb, hari: [...this.fb.hari].sort() };
      delete b.salin;
      const evalId = b.evalId;
      delete b.evalId;
      b.materi = [b.jenis === 'Tryout' ? 'Tryout' : '', b.ujian, b.ujian === 'SKD' ? b.subtes : ''].filter(Boolean).join(' ');
      b.topik = (b.topik || '').trim();
      b.ket = (b.ket || '').trim();
      b.sumber = (b.sumber || '').trim();
      if (b.topik) b.materi += ': ' + b.topik;
      if (!b.mulai) b.hari = [];
      if (!b.hari.length) b.akhir = '';
      if (!b.mulai && (b.jam || b.jamAkhir)) { this.errB = 'Isi tanggalnya, atau kosongkan jamnya.'; return; }
      if (b.jamAkhir && (!b.jam || b.jamAkhir <= b.jam)) { this.errB = 'Jam selesai harus setelah jam mulai.'; return; }
      if (b.akhir && b.akhir < b.mulai) { this.errB = 'Tanggal sampai tidak boleh sebelum mulai.'; return; }
      const lama = this.d.belajar.find(x => x.id === b.id);
      const tetap = lama && lama.mulai === b.mulai && (lama.akhir || '') === b.akhir && [...lama.hari].sort().join() === b.hari.join();
      if (b.mulai && !tetap && !sesiPertama(b, isoLokal(new Date()))) { this.errB = 'Tanggalnya sudah lewat. Pilih hari ini atau sesudahnya.'; return; }
      const i = this.d.belajar.findIndex(x => x.id === b.id);
      if (i >= 0) this.d.belajar.splice(i, 1, b);
      else {
        const id = Date.now();
        this.d.belajar.push({ ...b, id });
        const x = evalId && (this.d.salah || []).find(v => v.id === evalId);
        if (x) { x.tindak = id; delete x.beres; }
      }
      this.pesan = b.mulai ? 'Jadwal tersimpan dan masuk ke Daily N.' : 'Tersimpan tanpa tanggal. Isi tanggalnya supaya masuk ke Daily N.';
      if (this.paket) { this.tandaiTersimpan('jadwal'); return; }
      this.batalBelajar();
    },
    hapusBelajar(id) {
      if (!confirm('Hapus jadwal belajar ini?')) return;
      this.d.belajar = this.d.belajar.filter(x => x.id !== id);
      if (this.fb.id === id) this.batalBelajar();
    },
    tambahSkor() {
      const { twk, tiu, tkp } = this.f;
      if (['twk', 'tiu', 'tkp'].some(x => typeof this.f[x] !== 'number' || this.f[x] < 0 || this.f[x] > MAKS[x])) { this.errS = 'Isi ketiga skor sesuai batas maksimalnya.'; return; }
      // TWK & TIU: benar 5, salah/kosong 0, jadi nilainya selalu kelipatan 5
      if (twk % 5 || tiu % 5 || !Number.isInteger(tkp)) { this.errS = 'TWK dan TIU harus kelipatan 5, TKP harus angka bulat.'; return; }
      const waktu = this.f.waktu > 0 ? this.f.waktu : null;
      if (this.paket) {
        const lama = this.d.skor.find(x => x.id === this.editS);
        const berubah = !lama || lama.twk !== twk || lama.tiu !== tiu || lama.tkp !== tkp;
        const s = lama || { id: Date.now(), tgl: this.f.tgl, nama: this.f.nama };
        Object.assign(s, { twk, tiu, tkp, waktu }, this.paket.kunci ? { sesi: this.paket.kunci } : {});
        if (!lama) this.d.skor.unshift(s);
        this.editS = this.paket.nilaiId = s.id;
        if (!this.fs.id) this.fs.nilaiId = s.id;
        this.tandaiTersimpan('nilai');
        this.pesan = `Nilai tryout tersimpan, total ${twk + tiu + tkp}.`;
        if (berubah) this.rayakan = this.pencapaian(s, this.d.skor.filter(x => x.id !== s.id));
        return;
      }
      if (this.editS) {
        const s = this.d.skor.find(x => x.id === this.editS);
        const berubah = s.twk !== twk || s.tiu !== tiu || s.tkp !== tkp;
        Object.assign(s, { twk, tiu, tkp, waktu });
        this.tutup();
        if (berubah) this.rayakan = this.pencapaian(s, this.d.skor.filter(x => x.id !== s.id));
      } else if (this.tagihan) {
        const { date, id } = this.tagihan, sesi = this.d.log[date] && this.d.log[date].sesi[id];
        const s = { id: Date.now(), tgl: date, nama: this.f.nama, twk, tiu, tkp, waktu, sesi: date + '|' + id };
        this.rayakan = this.pencapaian(s, this.d.skor);
        this.d.skor.unshift(s);
        if (sesi) delete sesi.tanya;
        this.lepasTagihan();
        this.salahDariTO(s, true);
        this.pesan = `Nilai tryout tersimpan, total ${twk + tiu + tkp}.`;
      }
    },
    ubahLatihan(x) { this.bukaPaket({ nilai: x, jenis: 'latihan', bagian: 'nilai' }); },
    lewatiNilai() {
      const { date, id } = this.tagihan, sesi = this.d.log[date] && this.d.log[date].sesi[id];
      if (sesi) delete sesi.tanya;
      this.lepasTagihan();
    },
    simpanLatihan() {
      const f = this.fl;
      if (typeof f.nilai !== 'number' || !(f.maks > 0) || f.nilai < 0 || f.nilai > f.maks) { this.errL = 'Isi kedua nilai. Nilai tidak boleh melebihi nilai maksimal.'; return; }
      const baru = { ...f, id: f.id || Date.now(), soal: f.soal > 0 ? f.soal : null, waktu: f.waktu > 0 ? f.waktu : null };
      const sesi = this.tagihan ? this.tagihan.date + '|' + this.tagihan.id : this.paket && this.paket.kunci;
      if (sesi) baru.sesi = sesi;
      const i = this.d.latihan.findIndex(v => v.id === baru.id);
      if (i >= 0) this.d.latihan.splice(i, 1, baru); else this.d.latihan.push(baru);
      if (this.paket) {
        this.fl = { ...baru };
        this.paket.nilaiId = baru.id;
        if (!this.fs.id) this.fs.nilaiId = baru.id;
        this.tandaiTersimpan('nilai');
        this.pesan = 'Nilai latihan tersimpan.';
        return;
      }
      const baruDiisi = i < 0;
      if (this.tagihan) this.lewatiNilai(); else this.tutup();
      if (baruDiisi && baru.nilai < baru.maks) this.salahDariLatihan(baru, true);
    },
    hapusLatihan(id) { if (confirm('Hapus nilai latihan ini?')) this.hapus('latihan', id); },
    // Apa yang patut dirayakan dari nilai s, dibandingkan tryout lain (lain)
    pencapaian(s, lain) {
      const a = this.syarat, lulus = this.lolos(s), poin = [];
      const tembus = ['twk', 'tiu', 'tkp'].filter(x => a[x] && s[x] >= a[x]);
      tembus.forEach(x => poin.push(`✓ ${x.toUpperCase()} ${s[x]} tembus ambang ${a[x]}`));
      let rekor = false;
      if (lain.length) {
        [['twk', 'TWK'], ['tiu', 'TIU'], ['tkp', 'TKP'], ['total', 'Total']].forEach(([x, nama]) => {
          const nilai = (v) => x === 'total' ? this.total(v) : v[x];
          const lama = Math.max(...lain.map(nilai));
          if (nilai(s) > lama) { rekor = true; poin.push(`★ Rekor ${nama}: ${lama} → ${nilai(s)}`); }
        });
      }
      const target = [500, 450, 400, 350].find(t => this.total(s) >= t && lain.every(v => this.total(v) < t));
      if (target) poin.unshift(`🏆 Pertama kali total tembus ${target}`);
      if (!poin.length) return null;
      const judul = lulus ? 'Lolos ambang batas!' : target ? `Tembus ${target}!` : rekor ? 'Rekor baru!'
        : tembus.map(x => x.toUpperCase()).join(' & ') + ' tembus!';
      return { besar: lulus || !!target, emoji: lulus ? '🎉' : target ? '🏆' : rekor ? '🚀' : '👏', judul, poin, total: this.total(s) };
    },
    pencapaianTerakhir() {
      const t = this.terakhir, i = this.urutTO.findIndex(x => x.id === t.id);
      return this.pencapaian(t, this.urutTO.slice(0, i));
    },
    lolos(s) { return ['twk', 'tiu', 'tkp'].every(x => s[x] >= this.syarat[x]) && this.total(s) >= this.syarat.total; },
    ubahDaftar() {
      if (!this.d.daftarBawaan) this.d.daftarBawaan = BAWAAN.map(x => ({ ...x }));
      this.editBawaan = true;
    },
    tambahBawaan() {
      const teks = this.baruBawaan.trim();
      if (!teks) return;
      this.d.daftarBawaan.push({ id: 'u' + Date.now(), teks });
      this.baruBawaan = '';
    },
    hapusBawaan(id) {
      this.d.daftarBawaan = this.d.daftarBawaan.filter(x => x.id !== id);
      delete this.d.bawaan[id];
    },
    selesaiUbah() {
      this.tambahBawaan();
      this.d.daftarBawaan = this.d.daftarBawaan.filter(x => x.teks.trim());
      this.editBawaan = false;
    },
    resetBawaan() {
      if (!confirm('Kembalikan ke daftar awal? Item tambahan akan hilang.')) return;
      this.d.daftarBawaan = null;
      this.editBawaan = false;
    },
    plus(n) { return n > 0 ? '+' + n : String(n); },
    total(s) { return s.twk + s.tiu + s.tkp; },
    infoWaktu(menit, soal) { return `${soal} soal · ${String(menit).replace('.', ',')} mnt · ${Math.round(menit * 60 / soal)} dtk/soal`; },
    // rata-rata detik per soal, hanya dari latihan yang waktunya diisi
    tempo(l) {
      const ada = l.filter(x => x.waktu > 0);
      const soal = ada.reduce((n, x) => n + (x.soal || x.maks), 0);
      return soal ? Math.round(ada.reduce((n, x) => n + x.waktu, 0) * 60 / soal) : 0;
    },
    hapus(list, id) { this.d[list] = this.d[list].filter(x => x.id !== id); },
  },
};

document.head.insertAdjacentHTML('beforeend', `<style>
/* Satu font (Outfit) dan empat ukuran: 12 keterangan, 14 isi, 16 judul bagian, 22 angka & judul halaman.
   :not(#_) dipakai agar aturan HP global di style.css tidak mengubah ukuran di halaman ini. */
.cpx,.cpr{--a:var(--color-terracotta);--argb:var(--color-terracotta-rgb);--garis:var(--color-sand);--xs:12px;--s:14px;--m:16px;--l:22px;font-family:'Outfit',sans-serif;color:var(--text-dark);font-size:var(--s);line-height:1.5}
.cpx{width:100%}
.cpx *{box-sizing:border-box}
.cpx fieldset{border:0;padding:0;margin:0;min-width:0}
.cpx h2:not(#_),.cpx h3:not(#_),.cpx h4:not(#_),.cpr h3:not(#_){font-family:inherit;line-height:1.3;margin:0;letter-spacing:0}
.cpx h2:not(#_),.cpr h3:not(#_){font-size:var(--l)!important;font-weight:700}
.cpx h3:not(#_){font-size:var(--m)!important;font-weight:700}
.cpx h4:not(#_){font-size:var(--s);font-weight:700}
.cpx p{margin:8px 0}
.cpx small{display:block;font-size:var(--xs);font-weight:400;color:var(--text-muted)}
.cpx a{color:var(--a);font-weight:600}
.cpx:not(#_) button{font-family:inherit;font-size:var(--s)!important;font-weight:600;line-height:1.3;min-height:36px!important;padding:7px 14px!important;border-radius:8px!important;cursor:pointer}
.cpx:not(#_) button:disabled{cursor:default}
.cpx:not(#_) .cf-btn-primary,.cpx:not(#_) .cf-btn-ghost{justify-content:center}
.cpx:not(#_) .form-input{margin-top:4px;min-height:40px!important;font-size:var(--s)!important;font-family:inherit}
.cpx :focus-visible{outline:2px solid var(--a);outline-offset:2px}
.cpx-svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;display:block}
.cpx [data-s=TWK]{--c:var(--color-terracotta)}.cpx [data-s=TIU]{--c:var(--color-gold)}.cpx [data-s=TKP]{--c:var(--color-sage)}

/* Kepala halaman */
.cpx-kepala{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
.cpx-kepala>div{min-width:0}
.cpx-kepala p{margin:2px 0 0;color:var(--text-muted)}
.cpx-kepala button{flex-shrink:0}
.cpx-info{display:flex;flex-wrap:wrap;gap:1px;list-style:none;margin:0;padding:0;overflow:hidden;background:var(--garis);border:1px solid var(--garis);border-radius:12px}
.cpx-info li{flex:1 1 170px;padding:12px 16px;background:var(--bg-card)}
.cpx-info li b{display:block;font-size:var(--l);line-height:1.35}
.cpx-info li.utama{background:var(--a);color:#fff}
.cpx-info li.utama small{color:#fff}

/* Pengumuman hari ini */
.cpx-umum{display:flex;align-items:center;gap:12px;margin-bottom:12px;padding:7px 8px 7px 14px;border-radius:14px;border:1px solid rgba(var(--argb),.3);background:linear-gradient(135deg,rgba(var(--argb),.14),rgba(var(--argb),.04))}
.cpx-umum strong{flex-shrink:0;white-space:nowrap}
.cpx-umum strong em{display:inline-block;min-width:20px;margin-left:4px;padding:0 6px;border-radius:99px;background:var(--a);color:#fff;font-style:normal;font-size:var(--xs);text-align:center}
.cpx-umum>div{flex:1;min-width:0;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none}
.cpx:not(#_) .cpx-umum button{flex-shrink:0;display:flex;align-items:center;gap:6px;max-width:100%;min-height:32px!important;padding:4px 12px!important;border:1px solid var(--garis);border-radius:99px!important;background:var(--bg-card);color:var(--text-dark);font-size:var(--xs)!important;font-weight:400}
.cpx-umum button b{color:var(--a);white-space:nowrap}
.cpx-umum button span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cpx:not(#_) .cpx-umum button.penting{background:var(--a);border-color:var(--a);color:#fff;font-weight:600}
.cpx-umum button.penting b{color:#fff}
@media (max-width:560px){.cpx-umum{flex-direction:column;align-items:stretch;gap:6px;padding:10px}.cpx-umum>div{flex-direction:column}.cpx:not(#_) .cpx-umum button{border-radius:10px!important;text-align:left}.cpx-umum button span{white-space:normal}}

/* Tab */
.cpx-tab{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;margin:16px 0 12px;border-bottom:1px solid var(--garis);position:sticky;top:env(safe-area-inset-top,0px);z-index:20;background:var(--bg-cream)}
.cpx:not(#_) .cpx-tab button{min-height:44px!important;padding:10px 2px!important;border:0;border-bottom:3px solid transparent;border-radius:0!important;background:none;color:var(--text-muted)}
.cpx:not(#_) .cpx-tab button[aria-selected=true]{border-bottom-color:var(--a);color:var(--a);font-weight:700}

/* Kartu dan susunan */
.cpx-kartu{min-width:0;background:var(--bg-card);border:1px solid var(--garis);border-radius:12px;padding:20px;margin:0}
.cpx-judulbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 12px;margin-bottom:12px}
.cpx-judulbar>div{display:flex;gap:8px;margin:0}
.cpx-dua{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 24px;align-items:start}
fieldset>.cpx-dua{gap:12px}
.cpx-tiga{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px;align-items:start}
.cpx-kaki{margin-top:16px}
.cpx-petunjuk{margin:-6px 0 12px}
.cpx-kata{font-weight:600}
.cpx-err{color:#c23939;font-weight:600}
.cpx-label{display:block;font-size:var(--xs);color:var(--text-muted);margin-bottom:10px}
.cpx-duo{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 10px;margin-bottom:10px;font-size:var(--xs);color:var(--text-muted)}
.cpx-trio{grid-template-columns:repeat(3,minmax(0,1fr))}
.cpx .cpx-besar{width:100%;margin-top:12px}
.cpx-baris{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--garis)}
.cpx-baris:last-child{border-bottom:0}
.cpx-baris>span:first-child{flex:1;min-width:0;overflow-wrap:anywhere}
.cpx-baris>span:last-child{flex-shrink:0}
.cpx:not(#_) .cpx-ikon{display:inline-flex;align-items:center;justify-content:center;width:36px;padding:0!important;margin-left:6px;border:1px solid var(--garis);background:var(--bg-card);color:var(--text-muted)}
.cpx:not(#_) .cpx-ikon:hover{color:var(--a);border-color:var(--a)}
.cpx:not(#_) .cpx-link{border:0;background:none;color:var(--text-muted);text-decoration:underline;padding:6px 0!important;font-size:var(--xs)!important}
.cpx:not(#_) .cpx-pil{border:1px solid var(--a);background:var(--bg-card);color:var(--a)}
.cpx:not(#_) .cpx-pil[aria-pressed=true]{background:var(--a);color:#fff}
.cpx-pilih{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.cpx:not(#_) .cpx-pilih button{border:1px solid var(--garis);background:var(--bg-card);color:var(--text-muted)}
.cpx:not(#_) .cpx-pilih button[aria-pressed=true]{border-color:var(--a);background:rgba(var(--argb),.1);color:var(--a)}
.cpx-sumber{display:block;font-size:var(--xs);font-weight:600;color:var(--a);overflow-wrap:anywhere}
.cpx .cpx-catatan{white-space:pre-line}

/* Jadwal CPNS: garis alur mendatar, di HP menurun */
.cpx-lintasan{display:flex;flex-direction:column;gap:12px}
.cpx ol.cpx-alur{position:relative;display:flex;list-style:none;margin:0;padding:4px 0 8px;overflow-x:auto;scrollbar-width:thin}
.cpx-alur li{position:relative;flex:1 0 98px;display:flex}
.cpx-alur li::before,.cpx-alur li::after{content:'';position:absolute;top:45px;height:4px;width:50%;background:var(--garis)}
.cpx-alur li::before{left:0}
.cpx-alur li::after{right:0}
.cpx-alur li:first-child::before,.cpx-alur li:last-child::after{display:none}
.cpx-alur li.lewat::before,.cpx-alur li.lewat::after,.cpx-alur li.kini::before{background:var(--a)}
.cpx:not(#_) .cpx-titik{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:4px;width:100%;padding:0 4px 8px!important;border:0;background:none;color:var(--text-dark);text-align:center;border-radius:10px!important}
.cpx:not(#_) .cpx-titik:hover{background:rgba(var(--argb),.05)}
.cpx:not(#_) li.pilih .cpx-titik{background:rgba(var(--argb),.09)}
.cpx-posisi{display:flex;justify-content:center;align-items:flex-start;height:28px}
.cpx-posisi em{position:relative;font-style:normal;font-size:var(--xs);font-weight:600;white-space:nowrap;color:#fff;background:var(--text-dark);border-radius:6px;padding:1px 8px}
.cpx-posisi em::after{content:'';position:absolute;left:50%;top:100%;margin-left:-4px;border:4px solid transparent;border-top-color:var(--text-dark);border-bottom:0}
.cpx-titik i{display:flex;flex-shrink:0;align-items:center;justify-content:center;width:30px;height:30px;margin-bottom:4px;border-radius:50%;border:2px solid var(--garis);background:var(--bg-card);color:var(--text-muted);font-style:normal;font-size:var(--xs);font-weight:700}
.cpx-titik b{font-size:var(--xs);line-height:1.35}
.cpx-titik small{line-height:1.35}
.cpx-alur li.lewat i,.cpx-alur li.jalan i{border-color:var(--a);color:var(--a)}
.cpx-alur li.lewat i,.cpx-alur li.kini i{background:var(--a);border-color:var(--a);color:#fff}
.cpx-alur li.kini i{box-shadow:0 0 0 5px rgba(var(--argb),.22);animation:cpx-nadi 2s ease-out infinite}
.cpx-alur li.kini b,.cpx-alur li.kini small{color:var(--a);font-weight:700}
.cpx-alur li.batal{opacity:.5}
.cpx-detail{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;padding:14px 16px;border-radius:10px;background:rgba(var(--argb),.07)}
.cpx-detail>span:first-child{flex:1 1 280px}
.cpx-detail>span:first-child b{display:block;font-size:var(--m);margin:2px 0}
.cpx-detail b em{display:inline-block;font-style:normal;font-size:var(--xs);font-weight:600;color:var(--a);background:var(--bg-card);border-radius:99px;padding:0 10px;margin-left:6px;vertical-align:2px}
.cpx-aksi-tahap,.cpx-lulus{display:flex;flex-wrap:wrap;gap:6px}

/* Jadwal belajar */
.cpx h3 em.cpx-merah{font-style:normal;font-size:var(--xs);color:#c23939;margin-left:6px}
.cpx .cpx-rentang{width:fit-content;margin-bottom:16px}
@media (max-width:560px){.cpx .cpx-rentang{width:auto}}
.cpx-kosong{color:var(--text-muted)}
.cpx-tindak{flex-basis:100%;display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-top:10px;border-top:1px dashed var(--garis)}
.cpx-status-eval{font-size:var(--xs);font-weight:700;padding:3px 12px;border-radius:99px;background:#fbe9e7;color:#a12d2d}
.cpx-status-eval.jadwal{background:#fff3d6;color:#7a5200}
.cpx-status-eval.beres{background:#e8f3e6;color:#2f5f2d}
.cpx:not(#_) .cpx-tindak .cpx-link{margin-left:auto;min-height:32px!important;padding:0!important}
.cpx-rank.beres>span:first-child b{text-decoration:line-through;color:var(--text-muted)}
.cpx-popup:has(.cpx-bagian){width:min(520px,100%)}
.cpx .cpx-bagian{margin:0 0 14px}
.cpx .cpx-bagian button{flex:1}
.cpx-bagian i{font-style:normal;margin-left:4px}
.cpx:not(#_) .cpx-pilihcatatan{justify-content:flex-start;margin:0 0 12px}
.cpx:not(#_) .cpx-sebab{display:grid;grid-template-columns:1fr auto;gap:4px 10px;width:100%;padding:8px 10px!important;margin-bottom:4px;border:1px solid transparent;background:none;text-align:left;color:var(--text-dark)}
.cpx:not(#_) .cpx-sebab:hover,.cpx:not(#_) .cpx-sebab[aria-pressed=true]{background:var(--bg-card);border-color:var(--a)}
.cpx-sebab>i{grid-column:1/-1;height:6px;border-radius:99px;background:var(--bg-cream);overflow:hidden}
.cpx-sebab em{display:block;height:100%;border-radius:99px;background:rgba(var(--argb),.45)}
.cpx-sebab.utama em{background:var(--a)}
.cpx-letak{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
.cpx-letak span{font-size:var(--xs);padding:4px 10px;border-radius:99px;background:var(--bg-card);border:1px solid var(--garis)}
.cpx-rank-kaki>span.cpx-jenis{background:rgba(var(--argb),.12);color:var(--a);font-weight:700}
.cpx .cpx-uraian{flex-basis:100%;margin:0;white-space:pre-line;overflow-wrap:anywhere;color:var(--text-muted)}
.cpx:not(#_) .cpx-pilihsebab{justify-content:flex-start;margin:4px 0 10px}
@media (max-width:560px){.cpx:not(#_) .cpx-tab button{font-size:var(--xs)!important}}
.cpx-grup{display:flex;gap:14px;margin-bottom:14px}
.cpx-tgl{flex:0 0 56px;align-self:flex-start;text-align:center;padding-top:8px}
.cpx-tgl b{display:block;font-size:var(--l);line-height:1.25}
.cpx-grup.kini .cpx-tgl,.cpx-grup.kini .cpx-tgl small{color:var(--a);font-weight:700}
.cpx-grup.merah .cpx-tgl,.cpx-grup.merah .cpx-tgl small{color:#c23939}
.cpx-items{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}
.cpx-item{background:var(--bg-cream);border:1px solid transparent;border-radius:14px;transition:border-color .2s,background .2s}
.cpx-item:hover,.cpx-item.buka{border-color:var(--garis)}
.cpx-item.buka{background:var(--bg-card)}
.cpx-item-atas{display:flex;align-items:center;gap:12px;padding:0 14px}
.cpx:not(#_) .cpx-item-isi{flex:1;min-width:0;display:flex;align-items:center;gap:12px;padding:12px 0!important;border:0;background:none;text-align:left;color:var(--text-dark);border-radius:0!important}
.cpx-item-isi>span{flex:1;min-width:0}
.cpx-item-isi b{display:block;font-weight:600;overflow-wrap:anywhere}
.cpx-item-isi small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.6}
.cpx:not(#_) .cpx-lipat{flex-shrink:0;display:flex;align-items:center;justify-content:center;width:28px;padding:0!important;border:0;background:none}
.cpx-lipat>i{width:7px;height:7px;width:7px;height:7px;border:solid var(--text-muted);border-width:0 2px 2px 0;transform:rotate(45deg);transition:transform .2s}
.cpx-item.buka .cpx-lipat>i{transform:rotate(225deg)}
.cpx-item-aksi{display:flex;flex-shrink:0;gap:4px}
.cpx:not(#_) .cpx-item-aksi .cpx-ikon{width:32px;min-height:32px!important;margin:0;border-color:transparent;background:var(--bg-cream)}
.cpx:not(#_) .cpx-item-aksi .cpx-ikon:hover{border-color:var(--a)}
.cpx:not(#_) .cpx-item-aksi .cpx-ikon.hapus:hover{color:#c0392b;border-color:#c0392b}
.cpx-item-aksi .cpx-ikon svg{width:16px;height:16px}
.cpx-item.selesai .cpx-item-isi{opacity:.5}
.cpx-item.selesai b{text-decoration:line-through}
.cpx-item-detail{padding:0 14px 14px}
.cpx-item:has(.cpx-centang) .cpx-item-detail{padding-left:58px}
.cpx-item-detail p{margin:0 0 10px;white-space:pre-line;color:var(--text-muted);max-width:70ch}
.cpx:not(#_) .cpx-centang{flex:0 0 32px;width:32px;min-height:32px!important;height:32px;padding:0!important;border-radius:50%!important;border:1.5px solid var(--garis);background:var(--bg-card);color:transparent}
.cpx:not(#_) .cpx-centang:hover{border-color:var(--color-sage);color:var(--color-sage)}
.cpx:not(#_) .cpx-centang[aria-pressed=true]{background:var(--color-sage);border-color:var(--color-sage);color:#fff}
@media (max-width:560px){.cpx-grup{flex-direction:column;gap:6px}.cpx-tgl{flex:none;display:flex;gap:6px;align-items:baseline;text-align:left;padding:0}.cpx-tgl b{font-size:var(--s)}.cpx-item:has(.cpx-centang) .cpx-item-detail{padding-left:14px}}

/* Tryout: dua panel, hasil terakhir dan riwayat */
.cpx-panelgrid{align-items:stretch;gap:14px}
.cpx-panel{min-width:0;background:var(--bg-cream);border:1px solid var(--garis);border-radius:16px;padding:16px}
.cpx p.cpx-panel{margin:0}
.cpx-panel-judul{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 10px;min-height:38px;margin-bottom:10px}
.cpx .cpx-total{display:flex;align-items:center;gap:12px;margin:0 0 12px}
.cpx-total b{font-size:40px;line-height:1.1}
.cpx-cap{font-size:var(--xs);font-weight:700;border-radius:99px;padding:3px 12px}
.cpx-cap.ya{background:#e8f3e6;color:#2f5f2d}
.cpx-cap.tidak{background:#fbe9e7;color:#a12d2d}
.cpx-subtes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.cpx-ukur{background:var(--bg-card);border-radius:12px;padding:10px 12px}
.cpx-ukur b{display:block;font-size:var(--l);line-height:1.3}
.cpx-ukur>div{position:relative;height:6px;background:var(--garis);border-radius:9px;margin:6px 0 8px}
.cpx-ukur i{display:block;height:100%;background:var(--c);border-radius:9px}
.cpx-ukur em{position:absolute;top:-3px;width:2px;height:12px;background:var(--text-dark)}
.cpx .cpx-ukur small.ya,.cpx .cpx-skor small.ya{color:#2f5f2d;font-weight:700}
.cpx .cpx-ukur small.tidak,.cpx .cpx-skor small.tidak{color:#a12d2d;font-weight:700}
.cpx .cpx-saran{margin:12px 0 6px;padding:10px 12px;border-radius:12px;background:rgba(var(--argb),.1);font-weight:600}
.cpx .cpx-label-grafik{margin-top:14px}
.cpx-grafik{display:block;width:100%;height:72px;margin-top:4px}
.cpx-grafik polyline{fill:none;stroke:var(--a);stroke-width:2;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke}
.cpx .cpx-rayakan{margin-top:12px}
.cpx-rank{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:12px;margin-bottom:8px;border-radius:12px;background:var(--bg-card);border:1px solid var(--garis)}
.cpx-rank>i{flex:0 0 28px;height:28px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(var(--argb),.12);color:var(--a);font-style:normal;font-size:var(--xs);font-weight:700}
.cpx-rank.juara>i{background:var(--a);color:#fff}
.cpx-rank>i+span,.cpx-rank>span:first-child{flex:1;min-width:0;overflow-wrap:anywhere}
.cpx-rank>span b{display:block;line-height:1.35}
.cpx-skor{text-align:right}
.cpx .cpx-skor b{font-size:var(--m)}
.cpx-rank-kaki{flex-basis:100%;display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.cpx-rank-kaki>span:not(.cpx-aksi){font-size:var(--xs);padding:2px 10px;border-radius:99px;background:var(--bg-cream);color:var(--text-muted)}
.cpx-rank-kaki>span.kurang{background:#fbe9e7!important;color:#a12d2d!important;font-weight:700}
.cpx-aksi{display:flex;margin-left:auto}
.cpx:not(#_) .cpx-rank .cpx-ikon{width:32px;min-height:32px!important;border-color:transparent;background:none}
.cpx:not(#_) .cpx-rank .cpx-ikon:hover{border-color:var(--a)}

.cpx .cpx-tempo{margin:0 0 10px;font-size:var(--xs);color:var(--text-muted)}

.cpx .cpx-kosongkan{margin:-4px 0 10px}
.cpx:not(#_) .cpx-kosongkan .cpx-link{margin-left:8px;min-height:0!important;padding:0!important}

.cpx-susun{display:flex;flex-direction:column}
.cpx-grup.tanpa{order:-1;flex-direction:column;gap:8px;margin-bottom:16px;padding:14px;border:1.5px dashed var(--garis);border-radius:16px}
.cpx-grup.tanpa h4 small{display:inline;margin-left:4px}

/* Materi */
.cpx-materi h4:not(#_){border-bottom:3px solid var(--c);padding-bottom:6px;margin-bottom:8px}
.cpx progress{display:block;width:100%;height:6px;appearance:none;border:0;border-radius:9px;overflow:hidden;background:var(--garis);margin-bottom:4px}
.cpx progress::-webkit-progress-bar{background:var(--garis)}
.cpx progress::-webkit-progress-value{background:var(--c,var(--a))}
.cpx progress::-moz-progress-bar{background:var(--c,var(--a))}
.cpx:not(#_) .cpx-materi button{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;text-align:left;padding:9px 0!important;border:0;border-bottom:1px solid var(--garis);border-radius:0!important;background:none;color:var(--text-dark)}
.cpx-materi button small{line-height:1.45}
.cpx-materi button em{font-style:normal;font-size:var(--xs);color:var(--text-muted);white-space:nowrap;border-radius:99px;padding:1px 8px}
.cpx-materi button.st1 em{color:var(--a);background:rgba(var(--argb),.12)}
.cpx-materi button.st2 em{color:#fff;background:var(--a)}

/* Materi: garis pemisah antara isi dan status */
.cpx:not(#_) .cpx-materi button{align-items:stretch;gap:0}
.cpx-materi button>span{flex:1;min-width:0;padding-right:12px}
.cpx-materi button>span small{margin-top:3px}
.cpx-materi button>em{flex:0 0 92px;display:flex;align-items:center;justify-content:center;border-left:1px solid var(--garis);border-radius:0;padding:0}
.cpx:not(#_) .cpx-materi button.st1 em{background:none;color:var(--a);font-weight:700}
.cpx:not(#_) .cpx-materi button.st2 em{background:none;color:#2f5f2d;font-weight:700}

/* Popup: scrollbar tipis di dalam sudut, form tambah jadwal dibuat ringkas */
.cpx-popup{scrollbar-width:thin;scrollbar-color:var(--garis) transparent}
.cpx-popup:has(.cpx-atas){width:min(520px,100%)}
.cpx-atas{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;margin-bottom:14px}
.cpx-seg{display:flex;gap:2px;padding:3px;border-radius:10px;background:var(--bg-cream);border:1px solid var(--garis)}
.cpx:not(#_) .cpx-seg button{min-height:32px!important;padding:4px 14px!important;border:0;background:none;color:var(--text-muted)}
.cpx:not(#_) .cpx-seg button[aria-pressed=true]{background:var(--a);color:#fff}
.cpx-sebaris{display:flex;flex-wrap:wrap;gap:0 10px}
.cpx-sebaris>*{flex:1 1 180px;min-width:0}
.cpx-sebaris>.cpx-combo:empty{display:none}
.cpx-waktu{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:0 10px;margin-bottom:10px;font-size:var(--xs);color:var(--text-muted)}
.cpx .cpx-ket textarea{resize:none}
@media (max-width:480px){.cpx-waktu{grid-template-columns:1fr 1fr;gap:10px}.cpx-waktu label:first-child{grid-column:1/-1}.cpx-atas .cpx-seg{flex:1 1 100%}.cpx-seg button{flex:1}}

.cpx:not(#_) .cpx-popup .cpx-link{display:block;margin:4px auto 0}

/* Hari tes */
.cpx-dua .cpx-baris:first-child{padding-top:0;margin-bottom:12px}
.cpx .cpx-cek{display:flex;align-items:flex-start;gap:10px;padding:7px 0;cursor:pointer}
.cpx .cpx-cek input{margin:2px 0 0;accent-color:var(--a)}
.cpx-isian{display:flex;align-items:center;gap:8px;margin-bottom:6px}
.cpx-isian input{flex:1;min-width:0}

/* Popup */
.cpx-latar{position:fixed;inset:0;z-index:10000;background:rgba(44,38,33,.38);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px}
.cpx-popup{width:min(440px,100%);max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow-y:auto;background:var(--bg-card);border-radius:12px;padding:20px;box-shadow:var(--shadow-lg)}
.cpx-popup>h3{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:14px!important}
.cpx .cpx-ket textarea{min-height:64px}
.cpx-waktu .form-input{height:42px}
.cpx-lapis .cpx-pesan{position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:10001;width:min(440px,calc(100% - 32px));margin:0;background:var(--bg-card);border:1.5px solid var(--a);border-radius:10px;padding:8px 12px;box-shadow:var(--shadow-lg);font-weight:600;display:flex;justify-content:space-between;align-items:center;gap:8px}
.cpx-chip{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin:8px 0}
.cpx:not(#_) .cpx-chip button{border:1px solid var(--garis);background:var(--bg-card);color:var(--text-muted)}
.cpx:not(#_) .cpx-chip button[aria-pressed=true]{background:rgba(var(--argb),.12);border-color:var(--a);color:var(--a)}
.cpx-fokus{text-align:center}
.cpx-fokus>h3{text-align:left}
.cpx-jam{font-size:48px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.3}
.cpx-fokus>.cf-btn-primary,.cpx-fokus>.cf-btn-ghost{margin:8px 3px 0}
.cpx-status{display:inline-block;border-radius:99px;padding:3px 12px;font-weight:700;background:#fbe9e7;color:#a12d2d}
.cpx-status.ya{background:#e8f3e6;color:#2f5f2d}
.cpx-soal{font-size:var(--l);font-weight:700}
.cpx-soal small{display:inline}
.cpx-opsi{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.cpx:not(#_) .cpx-opsi button{min-height:44px!important;border:1px solid var(--garis);background:var(--bg-cream);color:var(--text-dark);font-size:var(--m)!important}
.cpx:not(#_) .cpx-opsi button.ya{background:#e8f3e6;border-color:#4d8a4a;color:#2f5f2d;animation:cpx-benar .4s ease}
.cpx:not(#_) .cpx-opsi button.salah{background:#fbe9e7;border-color:#c23939;color:#a12d2d;animation:cpx-getar .4s ease}
.cpx-langkah{display:grid;grid-template-columns:repeat(10,1fr);gap:4px;margin-top:8px}
.cpx-langkah i{height:6px;border-radius:9px;background:var(--garis);transition:background .3s}
.cpx-langkah i.isi{background:var(--a)}
.cpx-langkah i.kini{box-shadow:0 0 0 2px rgba(var(--argb),.35)}
.cpx-piala{font-size:48px;text-align:center;animation:cpx-piala .8s cubic-bezier(.2,1.6,.4,1) both}

/* Sidequest */
.cpx:not(#_) .cpx-quest{position:fixed;right:20px;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:80;display:flex;align-items:center;gap:8px;border:0;background:none;padding:0!important;animation:cpx-masuk .6s cubic-bezier(.2,1.6,.4,1) both}
.cpx-quest-bola{position:relative;display:flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:50%;background:var(--a);color:#fff;box-shadow:var(--shadow-lg)}
.cpx-quest-bola .cpx-svg{width:22px;height:22px}
.cpx-quest-bola em{position:absolute;top:-3px;right:-3px;width:18px;height:18px;border-radius:50%;background:#DC2626;border:2px solid #fff;font-style:normal;font-size:var(--xs);line-height:14px;text-align:center}
.cpx-quest-teks{background:var(--bg-card);border:1px solid var(--a);border-radius:10px;padding:6px 10px;text-align:right;color:var(--text-dark);opacity:0;pointer-events:none;transition:.2s}
.cpx-quest:hover .cpx-quest-teks,.cpx-quest:focus-visible .cpx-quest-teks{opacity:1}

/* Perayaan */
.cpr{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(40,25,20,.5)}
.cpr-konfeti{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1}
.cpr-konfeti i{position:absolute;top:-20px;width:8px;height:14px;border-radius:2px;animation:cpr-jatuh linear both}
.cpr-kartu{position:relative;width:360px;max-width:100%;max-height:90vh;overflow-y:auto;text-align:center;padding:24px 20px;border-radius:16px;background:var(--bg-card);border:2px solid var(--a);animation:cpr-muncul .45s cubic-bezier(.2,1.6,.4,1) both}
.cpr-emoji{font-size:48px;line-height:1.2}
.cpr-total{margin:4px 0;font-size:40px;font-weight:700;color:var(--a)}
.cpr-total small{font-size:var(--xs);font-weight:400;color:var(--text-muted)}
.cpr-kartu ul{list-style:none;margin:14px 0;padding:0;text-align:left}
.cpr-kartu li{padding:7px 11px;margin-bottom:5px;border-radius:8px;background:rgba(var(--argb),.1)}
.cpr-kartu button{justify-content:center;width:100%}

@keyframes cpr-jatuh{to{transform:translateY(105vh) rotate(720deg)}}
@keyframes cpr-muncul{from{transform:scale(.6);opacity:0}}
@keyframes cpx-nadi{0%{box-shadow:0 0 0 3px rgba(var(--argb),.45)}100%{box-shadow:0 0 0 10px rgba(var(--argb),0)}}
@keyframes cpx-masuk{from{opacity:0;transform:scale(.5) translateY(30px)}to{opacity:1;transform:none}}
@keyframes cpx-benar{50%{transform:scale(1.06)}}
@keyframes cpx-getar{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
@keyframes cpx-piala{from{transform:scale(0) rotate(-40deg)}to{transform:none}}

@media (max-width:760px){
  .cpx-dua,.cpx-tiga{grid-template-columns:minmax(0,1fr)}
  .cpx-kartu{padding:16px}
  .cpx-info li{flex:1 1 40%;padding:10px 12px}
  .cpx-info li.utama{flex-basis:100%}
  .cpx-quest-teks{display:none}
  .cpx-detail{order:-1}
  .cpx ol.cpx-alur{flex-direction:column;overflow:visible;padding:0}
  .cpx-alur li{flex:none}
  .cpx-alur li::before,.cpx-alur li::after{left:21px;right:auto;width:4px;height:50%}
  .cpx-alur li::before{top:0}
  .cpx-alur li::after{top:auto;bottom:0}
  .cpx:not(#_) .cpx-titik{display:grid;grid-template-columns:30px minmax(0,1fr) auto;column-gap:12px;row-gap:0;align-items:center;text-align:left;min-height:58px!important;padding:8px!important}
  .cpx-titik i{grid-area:1/1/3/2;margin:0}
  .cpx-titik b{grid-area:1/2/2/3;font-size:var(--s)}
  .cpx-titik small{grid-area:2/2/3/3}
  .cpx-posisi{grid-area:1/3/3/4;height:auto;align-items:center}
  .cpx-posisi em::after{display:none}
  .cpx-quest-bola{width:40px;height:40px}
  .cpx:not(#_) .cpx-quest{right:12px}
  .cpx{padding-bottom:64px}
  .cpx-lapis{padding-bottom:0}
}
@media (prefers-reduced-motion:reduce){.cpr-konfeti{display:none}.cpr-kartu,.cpx-lapis *,.cpx-alur i{animation:none!important}}
</style>`);

// Sinkron ke Daily N begitu web dibuka (jadwal dan kategori), tanpa harus membuka halaman CPNS dulu
try {
  if (WorkspaceStorage.getItem('career_cpns')) {
    const d = loadCpns();
    const sebelum = JSON.stringify(d.terkirim || []);
    syncDailyN(d);
    if (JSON.stringify(d.terkirim || []) !== sebelum) WorkspaceStorage.setItem('career_cpns', JSON.stringify(d));
  }
} catch (e) { console.error('[CPNS] Gagal sinkron ke Daily N:', e); }
