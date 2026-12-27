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
  skor: [], latihan: [], belajar: [],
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
  [/^pendaftaran/i, 'Pendaftaran', 'Kirim pendaftaran di SSCASN sebelum batas waktu, lalu simpan kartu pendaftaranmu.'],
  [/hasil administrasi/i, 'Pengumuman Administrasi', 'Cek status kelulusan administrasi di akun SSCASN.'],
  [/^seleksi administrasi/i, 'Seleksi Administrasi', 'Berkasmu diverifikasi instansi. Sambil menunggu, mulai latihan SKD.'],
  [/sanggah/i, 'Masa Sanggah', 'Jika tidak lulus dan punya dasar yang kuat, ajukan sanggahan lewat SSCASN.'],
  [/jadwal.*SKD/i, 'Jadwal & Lokasi SKD', 'Catat tanggal, sesi, dan lokasi tesmu, lalu cetak kartu ujian.'],
  [/hasil SKD/i, 'Pengumuman SKD', 'Cek apakah namamu masuk daftar peserta SKB.'],
  [/^(pelaksanaan |tes )?SKD$/i, 'Tes SKD', 'Siapkan KTP dan kartu ujian, dan datang sesuai waktu yang ditentukan.'],
  [/^SKB( CAT)?$/i, 'Tes SKB', 'Pelajari materi sesuai formasi dan cek ketentuan tes dari instansimu.'],
  [/hasil akhir/i, 'Pengumuman Akhir', 'Cek hasil akhir seleksi di akun SSCASN.'],
  [/penetapan NIP/i, 'Penetapan NIP', 'Lengkapi Daftar Riwayat Hidup dan dokumen pemberkasan.'],
];
const infoTahap = (j) => (!j.sendiri && INFO_TAHAP.find(x => x[0].test(j.nama.trim()))) || null;
// Tahap yang kamu kerjakan sendiri, jadi bisa ditandai sudah
const bisaDitandai = (j) => !!j.sendiri || !!tesDari(j) || /^pendaftaran|penetapan NIP/i.test(j.nama);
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
        mau.set(id, pengingat(id, tes.tgl, `[CPNS] Tes ${tes.nama}-ku`, 'Persiapan CPNS', extra));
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
const STATUS = ['Belum', 'Dipelajari', 'Paham'];
const MAKS = { twk: 150, tiu: 175, tkp: 225 };
// Nilai ambang batas SKD 2026, KepmenPANRB 674/2026
const AMBANG = {
  umum: { label: 'Formasi umum', twk: 65, tiu: 80, tkp: 166, total: 0 },
  cumlaude: { label: 'Cumlaude / diaspora', twk: 0, tiu: 85, tkp: 0, total: 311 },
  afirmasi: { label: 'Disabilitas / Papua', twk: 0, tiu: 60, tkp: 0, total: 286 },
};
const SEMANGAT = [
  'Satu sesi hari ini lebih berguna daripada rencana besar untuk besok.',
  'Yang kamu kejar bukan sempurna, tapi naik sedikit dari tryout kemarin.',
  'Capek boleh. Kurangi durasinya, jangan hilangkan sesinya.',
  'Soal yang salah hari ini adalah soal yang bisa kamu jawab saat SKD.',
  'Mulai 15 menit saja. Biasanya kamu akan lanjut.',
  'Kursi itu diisi orang yang tetap datang belajar di hari biasa.',
  'Kerjakan yang paling lemah saat kepalamu masih segar.',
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
  panah: svg('<path d="m6 9 6 6 6-6"/>'),
  hapus: svg('<path d="M3 6h18M19 6l-1 14H6L5 6M8 6V4h8v2"/>'),
};
const geser = (iso, n) => { const t = new Date(iso + 'T12:00'); t.setDate(t.getDate() + n); return isoLokal(t); };
const selisih = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
const acak = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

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
      <header class="cf-hero cf-hero--compact">
        <div class="cpx-kepala">
          <div>
            <div class="cf-hero-badge"><span class="cf-hero-badge-dot"></span> Persiapan CPNS 2026</div>
            <h2 class="cf-hero-title">{{ d.instansi || 'CPNS 2026–2027' }}</h2>
            <p class="cf-hero-sub" v-if="d.formasi">{{ d.formasi }}</p>
          </div>
          <button type="button" class="cpx-pil" :disabled="d.archived" @click="buka('target')">Ubah formasi</button>
        </div>
        <ul class="cpx-info">
          <li v-for="k in kartuInfo" :key="k.label" :class="{ utama: k.utama }">
            <span class="cpx-info-ikon" v-html="ikon[k.ikon]" aria-hidden="true"></span>
            <small>{{ k.label }}</small><b>{{ k.nilai }}</b><small>{{ k.ket }}</small>
          </li>
        </ul>
      </header>

      <p v-if="d.archived" class="cpx-kartu">Halaman ini diarsipkan (hanya bisa dibaca). <button type="button" class="cf-btn-primary" @click="d.archived = false">Aktifkan lagi</button></p>

      <nav class="cpx-tab" role="tablist" aria-label="Bagian halaman">
        <button type="button" role="tab" v-for="[k, nama] in daftarTab" :key="k" :aria-selected="tab === k" @click="tab = k">{{ nama }}</button>
      </nav>

      <fieldset :disabled="d.archived">
        <div class="cpx-grid">

          <section class="cpx-kartu cpx-lebar" v-show="tab === 'jadwal'">
            <h3><span v-html="ikon.seleksi"></span>Jadwal CPNS <button type="button" class="cf-btn-ghost cpx-aksi" @click="buka('kelolaJadwal')"><span v-html="ikon.ubah"></span> Kelola</button><button type="button" class="cf-btn-primary cpx-aksi" style="margin-left:8px" @click="bukaJadwal">+ Tambah</button></h3>
            <small class="cpx-sumber-jadwal cpx-acuan">Acuan: Surat Kepala BKN No. 9002/2026 (21 Desember 2026). Jadwal dapat berubah, pantau pengumuman resmi di <a href="https://sscasn.bkn.go.id" target="_blank" rel="noopener noreferrer">sscasn.bkn.go.id</a>.</small>
            <p v-if="!urut.length">Belum ada jadwal.</p>
            <ol class="cpx-alur" ref="alur">
              <li v-for="(j, i) in urut" :key="kunci(j)" :class="[tahap(j), { pilih: dipilih && kunci(j) === kunci(dipilih) }]" :aria-current="j === next ? 'step' : null">
                <button type="button" class="cpx-titik" @click="pilihTahap = kunci(j)" :title="j.nama" :aria-pressed="!!dipilih && kunci(j) === kunci(dipilih)">
                  <i>{{ tandaBulat(j, i) }}</i>
                  <b>{{ namaPendek(j) }}</b>
                  <small>{{ tesKu(d, j) ? 'Tesku ' + tglPendek(tesKu(d, j).tgl) : rentangPendek(j) }}</small>
                  <em v-if="j === next">{{ tandaTahap(j) }}</em>
                </button>
              </li>
            </ol>
            <div class="cpx-detail" v-if="dipilih">
              <span>
                <b>{{ namaPendek(dipilih) }}</b>
                <small>{{ rentang(dipilih.mulai, dipilih.akhir) }} · {{ ketTahap(dipilih) }}</small>
                <small class="cpx-panduan" v-if="panduan(dipilih) && !gugur(d, dipilih)">{{ panduan(dipilih) }}</small>
              </span>
              <span class="cpx-aksi-tahap" v-if="!gugur(d, dipilih)">
                <button type="button" class="cpx-pil" v-if="bisaDitandai(dipilih) && (dipilih.beres || hari(dipilih.mulai) <= 0)" :aria-pressed="!!dipilih.beres" @click="dipilih.beres = !dipilih.beres">{{ dipilih.beres ? '✓ Sudah' : 'Tandai sudah' }}</button>
                <button type="button" class="cpx-pil" v-if="tesDari(dipilih)" @click="aturTes(dipilih)">{{ tesKu(d, dipilih) ? 'Ubah tanggal tes' : 'Isi tanggal tesku' }}</button>
                <span class="cpx-lulus" v-if="gerbangDari(dipilih) && (hari(dipilih.mulai) <= 0 || d.hasil[gerbangDari(dipilih)])" role="group" :aria-label="'Hasil ' + dipilih.nama">
                  <button type="button" class="cpx-pil" :aria-pressed="d.hasil[gerbangDari(dipilih)] === 'lulus'" @click="isiHasil(dipilih, 'lulus')">Lulus</button>
                  <button type="button" class="cpx-pil" :aria-pressed="d.hasil[gerbangDari(dipilih)] === 'gagal'" @click="isiHasil(dipilih, 'gagal')">Belum lulus</button>
                </span>
              </span>
            </div>
            <p class="cpx-kata" v-if="infoSanggah">{{ infoSanggah }}</p>
          </section>


          <div class="cpx-agenda cpx-lebar" v-show="tab === 'belajar'" @click.stop>
            <div class="cpx-strip">
              <button type="button" class="cpx-strip-judul" @click="agendaOpen = !agendaOpen" :aria-expanded="agendaOpen">
                <span>📢</span> <b>Agenda belajar</b>
                <em v-if="agenda.hariIni">{{ agenda.hariIni }} hari ini</em>
                <em v-if="agenda.lewat.length" class="merah">{{ agenda.lewat.length }} lewat</em>
              </button>
              <span class="cpx-garis"></span>
              <div class="cpx-pratinjau">
                <span v-if="!agenda.pratinjau.length">Belum ada jadwal belajar.</span>
                <button type="button" v-for="e in agenda.pratinjau" :key="e.key" :class="{ merah: e.lewat }" @click="agendaOpen = true" :title="e.title">
                  <i></i><b>{{ e.lbl }} {{ e.time }}</b><span>{{ e.title }}</span>
                </button>
              </div>
              <button type="button" class="cpx-panah" :aria-expanded="agendaOpen" @click="agendaOpen = !agendaOpen" :aria-label="agendaOpen ? 'Tutup agenda' : 'Lihat semua agenda'" v-html="ikon.panah"></button>
            </div>
            <div class="cpx-pop" v-if="agendaOpen">
              <div class="cpx-pop-atas">
                <span>{{ agenda.sisa }} sesi belum selesai, {{ rentangHari }} hari ke depan</span>
                <div class="gcal-view-toggle">
                  <button type="button" class="gcal-view-btn" :class="{ active: rentangHari === 7 }" @click="rentangHari = 7">7 Hari</button>
                  <button type="button" class="gcal-view-btn" :class="{ active: rentangHari === 30 }" @click="rentangHari = 30">30 Hari</button>
                </div>
              </div>
              <p v-if="!agenda.grup.length">Tidak ada jadwal di rentang ini.</p>
              <div v-for="g in agenda.grup" :key="g.key">
                <div class="cpx-hari" :class="g.kelas"><b>{{ g.label }}</b><small>{{ g.date }}</small><span></span></div>
                <div v-for="e in g.isi" :key="e.key" class="cpx-entri" :class="{ selesai: e.done, kini: g.kelas === 'kini' }">
                  <i></i>
                  <time>{{ e.lewat ? e.date : e.time ? e.time + (e.endTime ? '–' + e.endTime : '') : 'Seharian' }}</time>
                  <span class="cpx-isi"><button type="button" class="cpx-judul" @click="ubahDariAgenda(e)" title="Ubah jadwal">{{ e.title }}<small v-if="e.ket">{{ e.ket }}</small></button><template v-if="sumberDari(e)"><a v-if="tautan(sumberDari(e))" class="cpx-sumber" :href="tautan(sumberDari(e))" target="_blank" rel="noopener noreferrer">🔗 Buka sumber</a><small v-else class="cpx-sumber">Sumber: {{ sumberDari(e) }}</small></template></span>
                  <em v-if="e.ulang">🔁</em>
                  <button type="button" class="cpx-centang" @click="toggleAgenda(e)" :aria-pressed="e.done" :aria-label="'Tandai selesai: ' + e.title">✓</button>
                </div>
              </div>
              <button type="button" class="cpx-link" @click="bukaDailyN">Buka di Daily N</button>
            </div>
          </div>

        </div>
      </fieldset>
      <fieldset :disabled="d.archived">
        <div class="cpx-grid">
          <section class="cpx-kartu cpx-lebar" v-show="tab === 'tryout'">
            <h3><span v-html="ikon.tryout"></span>Tryout & latihan <button type="button" class="cf-btn-ghost cpx-aksi" @click="jadwalkanTO">Jadwalkan TO</button></h3>
            <p class="cpx-catatan">Jadwalkan TO atau latihan di tab Belajar. Setelah dicentang selesai, kamu akan diminta mengisi nilainya.</p>
            <div class="cpx-pilih" role="group" aria-label="Jenis nilai">
              <button type="button" v-for="[k, n] in [['to', 'TO lengkap'], ['subtes', 'Latihan per subtes'], ['materi', 'Latihan per materi']]" :key="k" :aria-pressed="jenisNilai === k" @click="jenisNilai = k">{{ n }}</button>
            </div>

            <template v-if="jenisNilai === 'to'">
              <p class="cpx-ambang">Ambang batas {{ syarat.label.toLowerCase() }}: <span v-for="x in ['twk', 'tiu', 'tkp', 'total']" :key="x" v-show="syarat[x]"><b>{{ x === 'total' ? 'Total' : x.toUpperCase() }} {{ syarat[x] }}</b></span></p>
              <p v-if="!terakhir">Belum ada nilai TO.</p>
              <template v-else>
                <p class="cpx-to"><b>Terakhir: {{ total(terakhir) }}</b> <small>TO ke-{{ terakhir.ke }}, {{ tgl(terakhir.tgl) }}</small></p>
                <div v-for="x in ['twk', 'tiu', 'tkp']" :key="x" class="cpx-ukur" :data-s="x.toUpperCase()">
                  <span>{{ x.toUpperCase() }} <b>{{ terakhir[x] }}</b><small v-if="syarat[x]">minimal {{ syarat[x] }}</small><small v-if="syarat[x] && terakhir[x] >= syarat[x]" class="cpx-tembus">✓ tembus!</small></span>
                  <div><i :style="{ width: Math.min(100, terakhir[x] / maks[x] * 100) + '%' }"></i><em v-if="syarat[x]" :style="{ left: syarat[x] / maks[x] * 100 + '%' }"></em></div>
                </div>
                <p class="cpx-kata">{{ saran }}</p>
                <button type="button" class="cpx-pil" v-if="pencapaianTerakhir()" @click="rayakan = pencapaianTerakhir()">🎉 Lihat perayaan</button>
                <svg v-if="daftarTO.length > 1" viewBox="0 0 300 90" class="cpx-grafik" role="img" aria-label="Grafik total skor tryout"><polyline :points="garis"/></svg>
                <div class="cpx-pilih" role="group" aria-label="Urutkan">
                  <button type="button" :aria-pressed="urutNilai" @click="urutNilai = true">Peringkat</button>
                  <button type="button" :aria-pressed="!urutNilai" @click="urutNilai = false">Terbaru</button>
                </div>
                <div v-for="x in tabelTO.slice(0, semua ? 999 : 10)" :key="x.id" class="cpx-rank" :class="{ juara: x.rank === 1 }">
                  <i>{{ x.rank }}</i>
                  <span><b>{{ x.nama || 'TO ke-' + x.ke }}</b><small>{{ tgl(x.tgl) }}</small><small>TWK {{ x.twk }}, TIU {{ x.tiu }}, TKP {{ x.tkp }}</small></span>
                  <span class="cpx-skor"><b>{{ total(x) }}</b><small :class="lolos(x) ? 'ya' : 'tidak'">{{ lolos(x) ? 'Lolos' : 'Belum' }}</small></span>
                  <span><button type="button" class="cpx-ikon" @click="ubahSkor(x)" aria-label="Ubah nilai" v-html="ikon.ubah"></button><button type="button" class="cpx-ikon" @click="hapusSkor(x)" aria-label="Hapus nilai" v-html="ikon.hapus"></button></span>
                </div>
                <button type="button" class="cpx-link" v-if="tabelTO.length > 10" @click="semua = !semua">{{ semua ? 'Ringkas' : 'Tampilkan semua (' + tabelTO.length + ')' }}</button>
              </template>
            </template>

            <template v-else>
              <p v-if="!daftarLatihan.length">Belum ada nilai latihan di bagian ini.</p>
              <template v-if="jenisNilai === 'materi' && rekapMateri.length">
                <h4>Materi yang perlu dikejar lebih dulu</h4>
                <div v-for="m in rekapMateri" :key="m.kunci" class="cpx-rank">
                  <span><b>{{ m.topik }}</b><small>{{ m.subtes }}, {{ m.n }} kali latihan</small></span>
                  <span class="cpx-skor"><b>{{ m.rata }}%</b><small>rata-rata, terbaik {{ m.top }}%</small></span>
                </div>
              </template>
              <h4 v-if="daftarLatihan.length">Peringkat latihan</h4>
              <div v-for="(x, i) in daftarLatihan" :key="x.id" class="cpx-rank" :class="{ juara: i === 0 }">
                <i>{{ i + 1 }}</i>
                <span><b>{{ x.nama || x.topik || 'Latihan ' + x.subtes }}</b><small>{{ x.subtes }}{{ x.topik ? ', ' + x.topik : '' }}</small><small>{{ tgl(x.tgl) }}</small></span>
                <span class="cpx-skor"><b>{{ x.persen }}%</b><small>{{ x.nilai }} dari {{ x.maks }}</small></span>
                <span><button type="button" class="cpx-ikon" @click="ubahLatihan(x)" aria-label="Ubah latihan" v-html="ikon.ubah"></button><button type="button" class="cpx-ikon" @click="hapusLatihan(x.id)" aria-label="Hapus latihan" v-html="ikon.hapus"></button></span>
              </div>
            </template>
          </section>

          <section class="cpx-kartu cpx-lebar" v-show="tab === 'belajar'">
            <h3><span v-html="ikon.jadwal"></span>Jadwal belajar <button type="button" class="cf-btn-primary cpx-aksi" @click="buka('timer')"><span v-html="ikon.timer"></span> {{ d.timer ? tampilTimer : 'Timer fokus' }}</button><button type="button" class="cf-btn-primary cpx-aksi" style="margin-left:8px" @click="bukaBelajar">+ Tambah</button></h3>
            <p v-if="!d.belajar.length">Belum ada jadwal belajar.</p>
            <div class="cpx-gulung">
              <div v-for="b in d.belajar" :key="b.id" class="cpx-baris">
                <span><b>{{ b.materi }}</b><small>{{ ringkas(b) }}</small><small class="cpx-catatan" v-if="b.ket">{{ b.ket }}</small><template v-if="b.sumber"><a v-if="tautan(b.sumber)" class="cpx-sumber" :href="tautan(b.sumber)" target="_blank" rel="noopener noreferrer">🔗 Buka sumber</a><small v-else class="cpx-sumber">Sumber: {{ b.sumber }}</small></template></span>
                <span><button type="button" class="cpx-ikon" @click="ubahBelajar(b)" :aria-label="'Ubah ' + b.materi" v-html="ikon.ubah"></button><button type="button" class="cpx-ikon" @click="hapusBelajar(b.id)" :aria-label="'Hapus ' + b.materi" v-html="ikon.hapus"></button></span>
              </div>
            </div>
          </section>

          <section class="cpx-kartu cpx-lebar" v-show="tab === 'hari'">
            <h3><span v-html="ikon.jadwal"></span>Persiapan hari tes SKD <small>{{ siapBawaan }} dari {{ bawaan.length }} siap</small></h3>
            <div class="cpx-baris">
              <span><b>{{ d.tglUjian ? tgl(d.tglUjian) + (d.jamSkd ? ', pukul ' + d.jamSkd : '') : 'Tanggal dan sesi belum diisi' }}</b><small>{{ d.tglUjian ? (hari(d.tglUjian) > 0 ? hari(d.tglUjian) + ' hari lagi' : hari(d.tglUjian) === 0 ? 'Hari ini. Semoga lancar!' : 'Sudah lewat') : 'Isi setelah jadwal dari instansimu keluar.' }}</small></span>
              <button type="button" class="cpx-pil" v-if="jadwalSkd" @click="aturTes(jadwalSkd)">{{ d.tglUjian ? 'Ubah' : 'Isi tanggal' }}</button>
            </div>
            <p class="cpx-kata" v-if="jamTiba">Tiba paling lambat pukul {{ jamTiba }} <small>60 menit sebelum sesi, kecuali instansimu menentukan lain.</small></p>
            <label class="cpx-label">Lokasi tes<input class="form-input" v-model.trim="d.lokasiSkd" maxlength="120" placeholder="Nama gedung dan kota"></label>
            <a v-if="d.lokasiSkd" class="cpx-sumber" :href="'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(d.lokasiSkd)" target="_blank" rel="noopener noreferrer">Buka di Google Maps</a>
            <label class="cpx-label">Ketentuan pakaian dari instansimu<input class="form-input" v-model.trim="d.pakaianSkd" maxlength="160" placeholder="Contoh: kemeja putih polos, bawahan hitam, sepatu hitam tertutup"></label>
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
            <small class="cpx-sumber-jadwal">Daftar awal mengacu pada ketentuan umum CAT BKN. Aturan instansi bisa berbeda, jadi ikuti pengumuman SKD instansimu.</small>
          </section>

          <section class="cpx-kartu cpx-lebar" v-show="tab === 'materi'">
            <h3><span v-html="ikon.materi"></span>Materi SKD <small>klik topik untuk ganti status</small></h3>
            <div class="cpx-grid cpx-tiga">
              <div v-for="k in kisi" :key="k.s" class="cpx-materi" :data-s="k.s">
                <h4>{{ k.s }} <small>{{ k.soal }} soal, skor maksimal {{ maks[k.s.toLowerCase()] }}{{ syarat[k.s.toLowerCase()] ? ', ambang ' + syarat[k.s.toLowerCase()] : '' }}</small></h4>
                <progress :value="nilaiMateri(k)" :max="k.topik.length * 2"></progress>
                <button type="button" v-for="t in k.topik" :key="t" :class="'st' + status(k.s, t)" @click="putar(k.s, t)">
                  <span>{{ t }}<small>{{ fokusTiu[t] || cakupan[t] }}</small></span><em>{{ statusNama[status(k.s, t)] }}</em>
                </button>
              </div>
            </div>
          </section>
        </div>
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

              <form v-if="modal === 'belajar'" @submit.prevent="simpanBelajar">
                <div class="cpx-pilih" role="group" aria-label="Jenis kegiatan">
                  <button type="button" v-for="[k, nama] in [['Mandiri', 'Belajar mandiri'], ['Tryout', 'Tryout']]" :key="k" :aria-pressed="fb.jenis === k" @click="pilihJenis(k)">{{ nama }}</button>
                </div>
                <div class="cpx-pilih" role="group" aria-label="Jenis ujian">
                  <button type="button" v-for="k in ['SKD', 'SKB']" :key="k" :aria-pressed="fb.ujian === k" @click="fb.ujian = k">{{ k }}</button>
                </div>
                <label class="cpx-label" v-if="fb.ujian === 'SKD'">Subtes<select class="form-input" v-model="fb.subtes" @change="fb.topik = ''">
                  <option v-if="fb.jenis === 'Tryout'" value="">Semua subtes</option>
                  <option>TIU</option><option>TKP</option><option>TWK</option>
                </select></label>
                <div class="cpx-combo">
                  <label class="cpx-label" v-if="fb.ujian === 'SKD' && fb.subtes">Materi<select class="form-input" v-model="fb.topik">
                    <option value="">Semua materi {{ fb.subtes }} (campuran)</option>
                    <option v-for="t in topikJadwal" :key="t">{{ t }}</option>
                  </select></label>
                  <label class="cpx-label" v-else-if="fb.ujian === 'SKB'">Materi<input class="form-input" v-model="fb.topik" placeholder="Mis. peraturan sesuai formasi"></label>
                </div>
                <label class="cpx-label">Tanggal<input class="form-input" type="date" v-model="fb.mulai"></label>
                <div class="cpx-duo">
                  <label>Jam mulai<input class="form-input" type="time" v-model="fb.jam"></label>
                  <label>Jam selesai<input class="form-input" type="time" v-model="fb.jamAkhir"></label>
                </div>
                <label class="cpx-label cpx-ket">Keterangan<textarea class="form-input" rows="2" v-model="fb.ket" placeholder="Mis. buku hal. 20–35, ulangi soal yang salah"></textarea></label>
                <label class="cpx-label">Sumber / link<input class="form-input" v-model="fb.sumber" maxlength="500" placeholder="Mis. https://youtube.com/… atau nama buku"></label>
                <small v-if="fb.hari.length">Jadwal ini berulang tiap minggu. Pengulangannya tetap.</small>
                <p class="cpx-err" v-if="errB">{{ errB }}</p>
                <button class="cf-btn-primary cpx-besar" type="submit">{{ fb.id ? 'Simpan perubahan' : 'Tambah jadwal' }}</button>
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
                <div class="cpx-duo"><label>Tanggal tesku<input class="form-input" type="date" v-model="ftes.tgl" :min="ftes.mulai" :max="ftes.akhir"></label><label>Jam (boleh kosong)<input class="form-input" type="time" v-model="ftes.jam"></label></div>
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
                <p class="cpx-soal">Total {{ totalIsian }} <small>dari 550</small></p>
                <p class="cpx-status" v-if="isianLengkap" :class="{ ya: lolos(f) }">{{ lolos(f) ? '✓ Lolos ambang batas' : '✕ Belum lolos ambang batas' }}</p>
                <p class="cpx-err" v-if="errS">{{ errS }}</p>
                <button class="cf-btn-primary cpx-besar" type="submit">Simpan nilai</button>
                <button type="button" class="cpx-link" v-if="tagihan" @click="batalCentang">Ternyata belum selesai, batalkan centang</button>
              </form>

              <form v-else-if="modal === 'latihan'" @submit.prevent="simpanLatihan">
                <p class="cpx-to"><b>{{ fl.subtes }}{{ fl.topik ? ', ' + fl.topik : '' }}</b><small>{{ tgl(fl.tgl) }}</small></p>
                <div class="cpx-duo">
                  <label>Nilaimu<input class="form-input" type="number" min="0" v-model.number="fl.nilai"></label>
                  <label>Nilai maksimal<input class="form-input" type="number" min="1" v-model.number="fl.maks" placeholder="Mis. jumlah soal"></label>
                </div>
                <p class="cpx-err" v-if="errL">{{ errL }}</p>
                <button class="cf-btn-primary cpx-besar" type="submit">Simpan nilai</button>
                <button type="button" class="cpx-link" v-if="tagihan" @click="lewatiNilai">Tidak ada nilai, lewati</button>
                <button type="button" class="cpx-link" v-if="tagihan" @click="batalCentang">Belum selesai, batalkan centang</button>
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
      d: null, bukaTopik: false, aktif: -1, modal: null, errS: '', ft: {}, namaHari: NAMA_HARI, ikon: IKON, kisi: KISI, tab: 'jadwal', pilihTahap: '', agendaOpen: false, rentangHari: 7, tick: 0, statusNama: STATUS, ambang: AMBANG, maks: MAKS,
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
      if (this.d.hasil.skb === 'lulus') return 'Selamat, kamu lulus CPNS!';
      if (this.d.hasil.skd === 'lulus') {
        const n = this.d.tglSkb ? selisih(this.hariIni, this.d.tglSkb) : -1;
        return n > 0 ? n + ' hari lagi SKB' : n === 0 ? 'Hari ini SKB, kamu siap' : 'Lolos SKD, lanjut SKB';
      }
      const n = this.sisaHari;
      return n > 0 ? n + ' hari lagi SKD' : n === 0 ? 'Hari ini SKD, kamu siap' : 'Tanggal SKD sudah lewat';
    },
    infoSanggah() {
      const j = this.d.jadwal.find(x => /sanggah/i.test(x.nama));
      if (this.d.hasil.adm !== 'gagal' || !j || this.hari(j.akhir) < 0) return '';
      return `Kamu masih bisa mengajukan sanggah: ${this.rentang(j.mulai, j.akhir)}. Kalau sanggahmu diterima, ganti jadi Lulus.`;
    },
    dipilih() { return this.urut.find(j => this.kunci(j) === this.pilihTahap) || this.next || this.urut[this.urut.length - 1]; },
    kartuInfo() {
      const j = this.next, lulus = this.d.hasil.skb === 'lulus';
      const tahap = this.belumLolos ? { nilai: 'Belum lolos ' + this.belumLolos, ket: 'Catatan belajarmu tetap tersimpan' }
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
          ket: tes ? 'Tesmu ' + this.tgl(tes.tgl) : `Mulai ${this.tglPendek(jadwal.mulai)}, tanggalmu belum diisi`,
        };
      }
      const t = this.terakhir;
      return [
        { label: 'Tahap sekarang', ikon: 'seleksi', utama: true, ...tahap },
        ...(this.belumLolos || lulus ? [] : [{ label: nama + (tes ? ' kamu' : ' dimulai'), ikon: 'jadwal', ...ujian }]),
        { label: 'Total belajar', ikon: 'timer', nilai: this.jam(this.totalMenit), ket: this.streak + ' hari beruntun' },
        { label: 'Materi dikuasai', ikon: 'materi', nilai: this.persenMateri + '%', ket: 'dari kisi-kisi SKD' },
        { label: 'Tryout terakhir', ikon: 'tryout', nilai: t ? String(this.total(t)) : 'Belum ada', ket: t ? `TO ke-${t.ke}` + (t.beda ? `, ${this.plus(t.beda.total)} poin` : '') : 'Jadwalkan TO pertamamu' },
      ];
    },
    daftarTab() {
      return [['jadwal', 'Jadwal CPNS'], ['belajar', 'Belajar'], ['tryout', 'Tryout' + (this.d.skor.length ? ` (${this.d.skor.length})` : '')], ['materi', `Materi ${this.persenMateri}%`], ['hari', 'Hari Tes']];
    },
    tampilBulatan() { return this.bulatan.length > 0 && !this.belumLolos && this.d.hasil.skd !== 'lulus'; },
    infoSkd() {
      const j = this.d.jadwal.find(x => tesDari(x) === 'skd');
      return (j && tesKu(this.d, j) ? 'Tes SKD-mu ' : 'SKD mulai ') + this.tgl(this.tglUjian);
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
        for (let i = 0; i < this.rentangHari; i++) {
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
        rata: Math.round(l.reduce((n, x) => n + x.persen, 0) / l.length), top: Math.max(...l.map(x => x.persen)) }))
        .sort((a, b) => a.rata - b.rata);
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
    judulModal() {
      return { belajar: this.fb.id ? 'Ubah jadwal' : 'Tambah jadwal', cpns: this.editJ ? 'Ubah jadwal CPNS' : 'Tambah jadwal CPNS',
        timer: 'Timer fokus', kelolaJadwal: 'Kelola jadwal CPNS', tes: 'Tanggal tes ' + (this.ftes.nama || '') + '-ku', latihan: 'Nilai latihan', skor: this.editS ? 'Ubah nilai tryout' : 'Isi nilai tryout', riwayat: 'Riwayat skor', target: 'Ubah formasi', kuis: 'Sidequest: Hitung cepat TIU' }[this.modal] || '';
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
    antreSkor(v) {
      if (!v) return;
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
      if (tes) return `tesmu ${this.tgl(tes.tgl)} ${tes.jam}`.trim();
      if (k && this.hari(j.mulai) > 0 && !this.d.hasil[k]) return `hasil bisa diisi mulai ${this.tglPendek(j.mulai)}`;
      if (j.beres) return 'sudah kamu lakukan';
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
    menitHari(iso) { return SUBTES.reduce((n, s) => n + this.menitSubtes(iso, s), 0); },
    catatan(iso) { if (!this.d.log[iso]) this.d.log[iso] = { fokus: {}, sesi: {} }; return this.d.log[iso]; },
    buka(nama) {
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
      this.modal = null; this.editJ = null; this.editS = null;
    },
    lepasTagihan() { this.tagihan = null; this.tutup(); },
    batalCentang() {
      const { date, id } = this.tagihan, idNotif = this.idPengingat(id, date);
      if (this.d.log[date]) delete this.d.log[date].sesi[id];
      this.lepasTagihan();
      this.tulisStatus(date, idNotif, false);
    },
    jadwalkanTO() { this.bukaBelajar(); this.pilihJenis('Tryout'); },
    ubahSkor(x) {
      this.errS = '';
      this.editS = x.id;
      this.f = { twk: x.twk, tiu: x.tiu, tkp: x.tkp, tgl: x.tgl, nama: x.nama || '' };
      this.modal = 'skor';
    },
    hapusSkor(x) {
      if (confirm(`Hapus nilai TO ke-${x.ke}? Nilai yang dihapus tidak bisa diisi ulang, gunakan Ubah kalau hanya salah ketik.`)) this.hapus('skor', x.id);
    },
    bukaBelajar() { this.batalBelajar(); this.buka('belajar'); },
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
      if (!confirm('Kembalikan tanggal jadwal resmi? Perubahan di jadwal resmi hilang, jadwal buatanmu tetap ada.')) return;
      this.batalJadwal();
      const sudah = new Set(this.d.jadwal.filter(j => j.beres && !j.sendiri).map(j => j.nama));
      this.d.jadwal = [...CPNS_DEFAULT().jadwal.map(j => (sudah.has(j.nama) ? { ...j, beres: true } : j)), ...this.d.jadwal.filter(j => j.sendiri)];
    },
    ringkas(b) {
      const jam = b.jam ? b.jam + (b.jamAkhir ? '–' + b.jamAkhir : '') : 'seharian';
      if (!b.hari.length) return `${this.tgl(b.mulai)}, ${jam}`;
      const hari = NAMA_HARI.filter(([n]) => b.hari.includes(n)).map(([, nama]) => nama).join(', ');
      return `${hari}, ${jam}, mulai ${this.tgl(b.mulai)}${b.akhir ? ' sampai ' + this.tgl(b.akhir) : ''}`;
    },
    ubahBelajar(b) {
      const sub = subtesDari(b.materi);
      this.errB = '';
      this.fb = {
        jenis: /tryout/i.test(b.materi) ? 'Tryout' : 'Mandiri', ujian: /SKB/i.test(b.materi) ? 'SKB' : 'SKD',
        subtes: sub === 'Lainnya' ? '' : sub, topik: b.materi.includes(':') ? b.materi.slice(b.materi.indexOf(':') + 1).trim() : '', ket: '', sumber: '', ...b, hari: [...b.hari],
      };
      if (this.fb.jenis === 'Mandiri' && !this.fb.subtes) this.fb.subtes = 'TIU';
      this.buka('belajar');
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
      this.fb = { ...this.fb, id: null, jenis: 'Mandiri', ujian: 'SKD', subtes: 'TIU', topik: '', ket: '', sumber: '', materi: '', hari: [], mulai: isoLokal(new Date()), akhir: '' };
    },
    simpanBelajar() {
      const b = { ...this.fb, hari: [...this.fb.hari].sort() };
      b.materi = [b.jenis === 'Tryout' ? 'Tryout' : '', b.ujian, b.ujian === 'SKD' ? b.subtes : ''].filter(Boolean).join(' ');
      b.topik = (b.topik || '').trim();
      b.ket = (b.ket || '').trim();
      b.sumber = (b.sumber || '').trim();
      if (b.topik) b.materi += ': ' + b.topik;
      if (!b.hari.length) b.akhir = '';
      if (!b.mulai) { this.errB = 'Isi tanggalnya.'; return; }
      if (b.jamAkhir && (!b.jam || b.jamAkhir <= b.jam)) { this.errB = 'Jam selesai harus setelah jam mulai.'; return; }
      if (b.akhir && b.akhir < b.mulai) { this.errB = 'Tanggal sampai tidak boleh sebelum mulai.'; return; }
      if (!sesiPertama(b, isoLokal(new Date()))) { this.errB = 'Tanggalnya sudah lewat. Pilih hari ini atau sesudahnya.'; return; }
      const i = this.d.belajar.findIndex(x => x.id === b.id);
      if (i >= 0) this.d.belajar.splice(i, 1, b);
      else this.d.belajar.push({ ...b, id: Date.now() });
      this.pesan = 'Jadwal tersimpan dan masuk ke Daily N.';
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
      if (this.editS) {
        const s = this.d.skor.find(x => x.id === this.editS);
        const berubah = s.twk !== twk || s.tiu !== tiu || s.tkp !== tkp;
        Object.assign(s, { twk, tiu, tkp });
        this.tutup();
        if (berubah) this.rayakan = this.pencapaian(s, this.d.skor.filter(x => x.id !== s.id));
      } else if (this.tagihan) {
        const { date, id } = this.tagihan, sesi = this.d.log[date] && this.d.log[date].sesi[id];
        const s = { id: Date.now(), tgl: date, nama: this.f.nama, twk, tiu, tkp };
        this.rayakan = this.pencapaian(s, this.d.skor);
        this.d.skor.unshift(s);
        if (sesi) delete sesi.tanya;
        this.pesan = `Nilai tryout tersimpan, total ${twk + tiu + tkp}.`;
        this.lepasTagihan();
      }
    },
    ubahLatihan(x) { const { persen, ...v } = x; this.errL = ''; this.fl = v; this.buka('latihan'); },
    lewatiNilai() {
      const { date, id } = this.tagihan, sesi = this.d.log[date] && this.d.log[date].sesi[id];
      if (sesi) delete sesi.tanya;
      this.lepasTagihan();
    },
    simpanLatihan() {
      const f = this.fl;
      if (typeof f.nilai !== 'number' || !(f.maks > 0) || f.nilai < 0 || f.nilai > f.maks) { this.errL = 'Isi kedua nilai. Nilaimu tidak boleh melebihi nilai maksimal.'; return; }
      const baru = { ...f, id: f.id || Date.now() };
      const i = this.d.latihan.findIndex(v => v.id === baru.id);
      if (i >= 0) this.d.latihan.splice(i, 1, baru); else this.d.latihan.push(baru);
      if (this.tagihan) this.lewatiNilai(); else this.tutup();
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
      if (!confirm('Kembalikan ke daftar awal? Item tambahanmu akan hilang.')) return;
      this.d.daftarBawaan = null;
      this.editBawaan = false;
    },
    plus(n) { return n > 0 ? '+' + n : String(n); },
    total(s) { return s.twk + s.tiu + s.tkp; },
    hapus(list, id) { this.d[list] = this.d[list].filter(x => x.id !== id); },
  },
};

document.head.insertAdjacentHTML('beforeend', `<style>
.cpx .cpx-tembus{display:inline-block;margin-left:6px;font-weight:700;color:var(--color-terracotta)}
.cpr{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(40,25,20,.5);font-family:'Outfit',sans-serif}
.cpr-konfeti{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:1}
.cpr-konfeti i{position:absolute;top:-20px;width:8px;height:14px;border-radius:2px;animation:cpr-jatuh linear both}
.cpr-kartu{position:relative;width:360px;max-width:100%;max-height:90vh;overflow-y:auto;text-align:center;padding:26px 22px;border-radius:22px;background:var(--bg-card);color:var(--text-dark);border:2px solid var(--color-terracotta);animation:cpr-muncul .45s cubic-bezier(.2,1.6,.4,1) both}
.cpr-emoji{font-size:58px;line-height:1.2}
.cpr-kartu h3{margin:6px 0;font-size:22px}
.cpr-total{margin:0;font-size:40px;font-weight:800;color:var(--color-terracotta)}
.cpr-total small{font-size:12px;font-weight:400;color:var(--text-muted)}
.cpr-kartu ul{list-style:none;margin:14px 0;padding:0;text-align:left;font-size:13px}
.cpr-kartu li{padding:7px 11px;margin-bottom:5px;border-radius:9px;background:rgba(var(--color-terracotta-rgb),.1)}
.cpr-kartu button{justify-content:center;width:100%}
@keyframes cpr-jatuh{to{transform:translateY(105vh) rotate(720deg)}}
@keyframes cpr-muncul{from{transform:scale(.6);opacity:0}}
@media (prefers-reduced-motion:reduce){.cpr-konfeti{display:none}.cpr-kartu{animation:none}}
.cpx{--a:var(--color-terracotta);--argb:var(--color-terracotta-rgb);--garis:var(--color-sand);font-family:'Outfit',sans-serif;color:var(--text-dark);font-size:13.5px}
.cpx *{box-sizing:border-box}
.cpx [data-s=TWK]{--c:var(--color-terracotta)}.cpx [data-s=TIU]{--c:var(--color-gold)}.cpx [data-s=TKP]{--c:var(--color-sage)}.cpx [data-s=Lainnya]{--c:var(--text-muted)}
.cpx fieldset{border:0;padding:0;margin:0;min-width:0}
.cpx h3{margin:0 0 14px;font-family:'Hack',monospace;font-size:15px;font-weight:700;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cpx h3 small{margin-left:auto;font-family:'Outfit',sans-serif}
.cpx h3>span>.cpx-svg{width:16px;height:16px;color:var(--a)}
.cpx-svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;display:block}
.cpx small{display:block;font-size:12px;font-weight:400;color:var(--text-muted)}
.cpx button{font-family:inherit;cursor:pointer}
.cpx button:disabled{cursor:default}
.cpx :focus-visible{outline:2px solid var(--a);outline-offset:2px}
.cpx .cf-btn-primary,.cpx .cf-btn-ghost{justify-content:center;margin:8px 6px 0 0;padding:9px 16px}
.cpx label.cf-hero-stat input{font:inherit;color:var(--text-dark);border:0;background:none;padding:0}
.cpx-ljk{display:flex;flex-wrap:wrap;gap:5px;margin:16px 0 8px;position:relative}
.cpx-ljk i{width:12px;height:12px;border-radius:50%;border:1.5px solid rgba(var(--argb),.45)}
.cpx-ljk i.bolong{border-style:dashed;border-color:var(--garis)}
.cpx-ljk i.isi{background:var(--a);border:1.5px solid var(--a)}
.cpx-ljk i.kini{box-shadow:0 0 0 3px rgba(var(--argb),.3)}
.cpx-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}
.cpx-tiga{grid-template-columns:repeat(3,minmax(0,1fr))}
.cpx-lebar{grid-column:1/-1}
.cpx-kartu{background:var(--bg-card);border:1.5px solid var(--garis);border-radius:16px;padding:18px 20px;margin:0;box-shadow:var(--shadow-sm)}
.cpx-grid>div>.cpx-kartu{margin-bottom:16px}
.cpx-ikon{border:1px solid var(--garis);border-radius:6px;background:var(--bg-cream);color:var(--text-muted);padding:5px;margin-left:5px;display:inline-block;vertical-align:middle}
.cpx-ikon:hover{color:var(--a);border-color:var(--a)}
.cpx-link{border:0;background:none;color:var(--text-muted);text-decoration:underline;padding:10px 0;font-size:12px}
.cpx .form-input{margin:4px 0}
.cpx .form-input.cpx-pendek{width:auto;margin-right:8px}
.cpx-duo{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 10px;margin-top:8px;font-size:12px;color:var(--text-muted)}
.cpx-trio{grid-template-columns:repeat(3,minmax(0,1fr))}
.cpx-chip{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.cpx-chip button,.cpx-chip label{border:1.5px solid var(--garis);background:var(--bg-cream);color:var(--text-muted);border-radius:99px;padding:5px 12px;font-size:12px;font-weight:600;cursor:pointer}
.cpx-chip button[aria-pressed=true],.cpx-chip label.on{background:rgba(var(--argb),.12);border-color:var(--a);color:var(--a)}
.cpx-chip input{position:absolute;opacity:0;width:1px}
.cpx-chip label:focus-within{outline:2px solid var(--a)}
.cpx-fokus{text-align:center}
.cpx-fokus h3{text-align:left}
.cpx-fokus .cpx-chip{justify-content:center}
.cpx-jam{font-size:64px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.3}
.cpx .cpx-besar{width:100%}
.cpx progress{width:100%;height:8px;appearance:none;border:0;border-radius:9px;overflow:hidden;background:var(--garis)}
.cpx progress::-webkit-progress-bar{background:var(--garis)}
.cpx progress::-webkit-progress-value{background:var(--c,var(--a))}
.cpx progress::-moz-progress-bar{background:var(--c,var(--a))}
.cpx-kata{font-weight:600;margin:10px 0}
.cpx-soal{font-family:'Hack',monospace;font-size:22px;font-weight:700;margin:10px 0}
.cpx-soal small{display:inline}
.cpx-opsi{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.cpx-opsi button{padding:11px;border-radius:10px;border:1.5px solid var(--garis);background:var(--bg-cream);color:var(--text-dark);font-size:15px;font-weight:700}
.cpx-opsi button.ya{background:#e8f3e6;border-color:#4d8a4a;color:#2f5f2d}
.cpx-opsi button.salah{background:#fbe9e7;border-color:#c23939;color:#a12d2d}
.cpx-agenda{position:relative;z-index:30}
.cpx-strip{display:flex;align-items:center;gap:10px;padding:6px 8px 6px 12px;border-radius:14px;background:linear-gradient(135deg,rgba(var(--argb),.12),rgba(255,255,255,.6));border:1px solid rgba(var(--argb),.18);box-shadow:0 6px 22px rgba(140,100,70,.1)}
.cpx .cpx-strip-judul{display:inline-flex;align-items:center;gap:7px;border:0;background:none;padding:0;color:var(--text-dark);font-size:13px;flex-shrink:0}
.cpx-strip em{font-style:normal;font-size:10px;font-weight:800;color:#fff;background:var(--a);padding:1px 7px;border-radius:20px}
.cpx-strip em.merah{background:#DC2626}
.cpx-garis{width:1px;height:18px;background:rgba(140,100,70,.18);flex-shrink:0}
.cpx-pratinjau{flex:1;min-width:0;display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;font-size:11.5px;color:var(--text-muted)}
.cpx-pratinjau button{flex-shrink:0;display:inline-flex;align-items:center;gap:6px;max-width:260px;padding:4px 10px;border-radius:20px;font-size:11px;color:var(--text-dark);background:rgba(255,255,255,.7);border:1px solid rgba(var(--argb),.25);white-space:nowrap}
.cpx-pratinjau button span{overflow:hidden;text-overflow:ellipsis;opacity:.85}
.cpx-pratinjau i{width:6px;height:6px;border-radius:50%;background:var(--a);flex-shrink:0}
.cpx-pratinjau button.merah i{background:#DC2626}
.cpx .cpx-panah{width:26px;height:26px;min-width:26px;min-height:26px;flex-shrink:0;display:inline-flex;align-items:center;justify-content:center;background:rgba(255,255,255,.7);border:1px solid rgba(140,100,70,.15);border-radius:50%;color:var(--text-muted);padding:0}
.cpx-panah[aria-expanded=true] svg{transform:rotate(180deg)}
.cpx-pop{position:absolute;left:0;right:0;top:calc(100% + 8px);max-height:min(420px,62vh);overflow-y:auto;border-radius:16px;padding:12px 14px;background:var(--bg-card);opacity:1;border:1px solid var(--garis);box-shadow:0 18px 40px rgba(120,85,55,.18)}
.cpx-pop-atas{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;font-size:11px;font-weight:700;color:var(--text-muted)}
.cpx-hari{display:flex;align-items:center;gap:8px;margin:8px 0 4px}
.cpx-hari b{font-family:'Hack',monospace;font-size:10px;letter-spacing:.7px;text-transform:uppercase;color:var(--text-muted)}
.cpx-hari.kini b{color:var(--a)}
.cpx-hari.merah b{color:#DC2626}
.cpx-hari span{flex:1;height:1px;background:rgba(140,100,70,.12)}
.cpx-entri{display:flex;align-items:center;gap:10px;padding:7px 6px;border-radius:8px;border-bottom:1px solid rgba(140,100,70,.08)}
.cpx-entri.kini{background:rgba(var(--argb),.06)}
.cpx-entri.selesai{opacity:.5}
.cpx-entri.selesai .cpx-judul{text-decoration:line-through}
.cpx-entri i{width:3px;align-self:stretch;border-radius:3px;background:var(--a);flex-shrink:0}
.cpx-entri time{min-width:78px;font-family:'Space Mono',monospace;font-size:10.5px;color:var(--text-muted)}
.cpx .cpx-judul{flex:1;min-width:0;text-align:left;border:0;background:none;padding:0;font-size:12.5px;font-weight:600;color:var(--text-dark);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cpx-entri em{font-style:normal;font-size:10px}
.cpx .cpx-centang{width:24px;height:24px;min-width:24px;min-height:24px;flex-shrink:0;border-radius:50%;border:1.5px solid #D6CEC5;background:#fff;color:#A3B18A;padding:0;font-size:11px}
.cpx .cpx-centang[aria-pressed=true]{background:#A3B18A;border-color:#A3B18A;color:#fff}
.cpx button.cpx-panah:not(#_):not(#__),.cpx button.cpx-centang:not(#_):not(#__){padding:0!important;border-radius:50%!important;line-height:1}
.cpx button.cpx-panah:not(#_):not(#__){width:26px!important;height:26px!important;min-width:26px!important;min-height:26px!important}
.cpx button.cpx-centang:not(#_):not(#__){width:24px!important;height:24px!important;min-width:24px!important;min-height:24px!important}
.cpx .cpx-panah .cpx-svg{width:14px!important;height:14px!important;flex-shrink:0}
.cpx-baris{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--garis)}
.cpx-baris>span:last-child{flex-shrink:0}
.cpx-baris>span:first-child{flex:1 1 auto;min-width:0}
.cpx-materi progress{margin-bottom:10px}
.cpx-materi button{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;text-align:left;padding:9px 11px;margin-bottom:6px;border-radius:10px;border:1.5px solid var(--garis);background:var(--bg-card);color:var(--text-dark)}
.cpx-materi button em{font-style:normal;font-size:11px;font-weight:700;color:var(--text-muted)}
.cpx-materi button.st1{border-color:var(--a)}
.cpx-materi button.st1 em{color:var(--a)}
.cpx-materi button.st2{border-color:rgba(var(--argb),.35);background:rgba(var(--argb),.1)}
.cpx-materi button.st2 em{color:var(--a)}
.cpx-ukur{margin:10px 0}
.cpx-ukur span{display:flex;gap:8px;align-items:baseline}
.cpx-ukur>div{position:relative;height:10px;background:var(--garis);border-radius:9px;margin-top:5px}
.cpx-ukur i{display:block;height:100%;background:var(--c);border-radius:9px}
.cpx-ukur em{position:absolute;top:-4px;width:2px;height:18px;background:var(--text-dark)}
.cpx-grafik{width:100%;margin:10px 0}
.cpx-grafik polyline{fill:none;stroke:var(--a);stroke-width:2.5;stroke-linejoin:round;stroke-linecap:round}
.cpx ol.cpx-alur{position:relative;display:flex;list-style:none;margin:0 0 8px;padding:4px 0 8px;overflow-x:auto}
.cpx-alur li{position:relative;flex:1 0 104px;display:flex;justify-content:center}
.cpx-alur li::before{content:'';position:absolute;top:13px;right:50%;width:100%;height:3px;background:var(--garis)}
.cpx-alur li:first-child::before{display:none}
.cpx .cpx-titik{display:flex;flex-direction:column;align-items:center;gap:3px;width:100%;border:0;background:none;padding:0 3px 4px;color:var(--text-dark);text-align:center;cursor:pointer}
.cpx-alur li.pilih small{color:var(--a);font-weight:700}
.cpx-lulus{display:flex;gap:6px}
.cpx-detail{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin:0 0 8px;padding:10px 12px;border:1.5px solid var(--garis);border-radius:12px;background:var(--bg-cream)}
.cpx-detail>span:first-child b{display:block;font-size:13px}
.cpx .cpx-detail .cpx-panduan{margin-top:6px;font-size:12.5px;color:var(--text-dark)}
.cpx .cpx-cek{display:flex;align-items:flex-start;gap:9px;padding:7px 0;cursor:pointer}
.cpx .cpx-cek input{margin:2px 0 0;accent-color:var(--a)}
.cpx .cpx-isian{display:flex;align-items:center;gap:8px}
.cpx .cpx-isian input{flex:1;min-width:0}
.cpx .cpx-sumber-jadwal{margin-top:10px}
.cpx .cpx-acuan{margin:-6px 0 14px}
.cpx-sumber-jadwal a{color:var(--a);font-weight:600}
.cpx-aksi-tahap{display:flex;flex-wrap:wrap;gap:6px}
.cpx .cpx-pil{border:1.5px solid var(--a);border-radius:99px;background:var(--bg-card);color:var(--a);padding:5px 14px;font-size:12px;font-weight:700}
.cpx .cpx-pil[aria-pressed=true]{background:var(--a);color:#fff}
.cpx-alur li.lewat::before,.cpx-alur li.jalan::before{background:var(--a)}
.cpx-alur i{position:relative;z-index:1;display:flex;align-items:center;justify-content:center;width:28px;height:28px;margin-bottom:3px;border-radius:50%;border:2px solid var(--garis);background:var(--bg-card);color:var(--text-muted);font-style:normal;font-size:12px;font-weight:800}
.cpx-alur li.lewat i,.cpx-alur li.jalan i{border-color:var(--a);color:var(--a)}
.cpx-alur li.lewat i,.cpx-alur li.kini.jalan i{background:var(--a);color:#fff}
.cpx-alur li.kini i{box-shadow:0 0 0 4px rgba(var(--argb),.25)}
.cpx-alur em{font-style:normal;font-size:9.5px;font-weight:800;color:var(--a);border:1px solid var(--a);border-radius:99px;padding:1px 7px;white-space:nowrap}
.cpx-alur li.kini em{background:var(--a);color:#fff}
.cpx-alur b{font-size:12px;line-height:1.3}
.cpx-alur small{font-size:10.5px;line-height:1.3}
.cpx-alur li.lewat b{color:var(--text-muted)}
.cpx-alur li.batal{opacity:.45}
.cpx .cpx-quest{position:fixed;right:22px;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:80;display:flex;align-items:center;gap:8px;border:0;background:none;padding:0;animation:cpx-masuk .6s cubic-bezier(.2,1.6,.4,1) both}
.cpx-quest-bola{position:relative;display:flex;align-items:center;justify-content:center;width:52px;height:52px;border-radius:50%;background:var(--a);color:#fff;box-shadow:var(--shadow-lg);animation:cpx-lompat 2.4s ease-in-out infinite}
.cpx-quest-bola .cpx-svg{width:24px;height:24px}
.cpx-quest-bola::before{content:'';position:absolute;inset:0;border-radius:50%;border:2px solid var(--a);animation:cpx-denyut 1.8s ease-out infinite}
.cpx-quest-bola em{position:absolute;top:-3px;right:-3px;width:19px;height:19px;border-radius:50%;background:#DC2626;border:2px solid #fff;font-style:normal;font-size:11px;font-weight:800;line-height:15px;text-align:center}
.cpx-quest-teks{background:var(--bg-card);border:1.5px solid var(--a);border-radius:12px 12px 2px 12px;padding:6px 11px;text-align:right;color:var(--text-dark);box-shadow:var(--shadow-sm);line-height:1.25}
.cpx-quest-teks b{font-family:'Hack',monospace;font-size:12px;color:var(--a)}
.cpx-quest:hover .cpx-quest-bola{animation-play-state:paused;transform:scale(1.1)}
.cpx-popup-quest{animation:cpx-masuk .45s cubic-bezier(.2,1.5,.4,1) both}
.cpx-popup-quest .cpx-soal{animation:cpx-geser .3s ease-out}
.cpx-langkah{display:grid;grid-template-columns:repeat(10,1fr);gap:4px;margin-top:8px}
.cpx-langkah i{height:7px;border-radius:9px;background:var(--garis);transition:background .3s}
.cpx-langkah i.isi{background:var(--a)}
.cpx-langkah i.kini{box-shadow:0 0 0 2px rgba(var(--argb),.35)}
.cpx-opsi button.ya{animation:cpx-benar .4s ease}
.cpx-opsi button.salah{animation:cpx-getar .4s ease}
.cpx-piala{font-size:58px;text-align:center;animation:cpx-piala .8s cubic-bezier(.2,1.6,.4,1) both}
@keyframes cpx-masuk{from{opacity:0;transform:scale(.5) translateY(30px)}to{opacity:1;transform:none}}
@keyframes cpx-lompat{0%,60%,100%{transform:translateY(0) rotate(0)}70%{transform:translateY(-10px) rotate(-10deg)}80%{transform:translateY(0) rotate(8deg)}90%{transform:translateY(-4px) rotate(-4deg)}}
@keyframes cpx-denyut{from{transform:scale(1);opacity:.8}to{transform:scale(1.7);opacity:0}}
@keyframes cpx-geser{from{opacity:0;transform:translateX(24px)}to{opacity:1;transform:none}}
@keyframes cpx-benar{50%{transform:scale(1.08)}}
@keyframes cpx-getar{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
@keyframes cpx-piala{from{transform:scale(0) rotate(-40deg)}to{transform:none}}
.cpx-quest-teks{opacity:0;transform:translateX(8px);pointer-events:none;transition:.2s}
.cpx-quest:hover .cpx-quest-teks,.cpx-quest:focus-visible .cpx-quest-teks{opacity:1;transform:none}
@media (max-width:760px){.cpx-quest-teks{display:none}}
@media (prefers-reduced-motion:reduce){.cpx-lapis *,.cpx-lapis *::before{animation:none!important}.cpx-quest-bola::before{display:none}}
.cpx-ambang{margin:0 0 10px;font-size:12px;color:var(--text-muted)}
.cpx-ambang span{display:inline-block;margin:4px 4px 0 0;border:1.5px solid var(--garis);border-radius:99px;padding:2px 10px;color:var(--text-dark)}
.cpx-status{display:inline-block;margin:0;border-radius:99px;padding:3px 12px;font-weight:700;background:#fbe9e7;color:#a12d2d}
.cpx-status.ya{background:#e8f3e6;color:#2f5f2d}
.cpx-to{margin:10px 0 0}
.cpx-to b{display:inline-block;background:var(--a);color:#fff;border-radius:99px;padding:2px 10px;margin-right:6px;font-size:12px}
.cpx h4.cpx-judul-to{--c:var(--garis);margin-top:14px}
.cpx-beda{font-weight:800;color:var(--text-muted)}
.cpx-beda.naik{color:#2f5f2d}.cpx-beda.turun{color:#a12d2d}
.cpx .cpx-ubah{padding:0;margin-left:8px}
.cpx-sekarang{margin:0 0 12px;position:relative}
.cpx-sekarang b{display:inline-block;background:var(--a);color:#fff;border-radius:99px;padding:2px 10px;margin-right:6px;font-size:11.5px}
.cpx .cf-hero{padding:14px 18px;margin-bottom:12px}
.cpx .cf-hero .cf-hero-title{font-size:22px;margin:6px 0 2px}
.cpx .cf-hero .cf-hero-sub{margin:0 0 6px}
.cpx .cf-hero .cpx-sekarang{margin:0 0 8px}
.cpx .cf-hero .cf-hero-stats{margin:0;gap:8px}
.cpx .cf-hero .cf-hero-stat{padding:5px 10px}
.cpx .cf-hero .cpx-kata{margin:8px 0 0;font-weight:500;color:var(--text-muted)}
.cpx .cpx-ljk{gap:3px;margin:8px 0 0}
.cpx .cpx-ljk i{width:8px;height:8px}
.cpx .cpx-grid{gap:12px}
.cpx .cpx-kartu{padding:14px 16px}
.cpx .cpx-kartu h3{margin-bottom:10px}
.cpx .cpx-jam{font-size:46px;line-height:1.2}
.cpx-tab{display:flex;gap:4px;margin:12px 0;padding:4px;overflow-x:auto;background:var(--bg-card);border:1.5px solid var(--garis);border-radius:12px;position:sticky;top:env(safe-area-inset-top,0px);z-index:20}
.cpx .cpx-tab button{flex:1 0 auto;border:0;border-radius:9px;background:none;color:var(--text-muted);padding:8px 14px;font-size:13px;font-weight:700}
.cpx .cpx-tab button[aria-selected=true]{background:var(--a);color:#fff}
.cpx-kepala{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;position:relative;z-index:1}
.cpx-info{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;list-style:none;margin:10px 0 0;padding:0;position:relative;z-index:1}
.cpx-info li{display:flex;flex-direction:column;gap:2px;padding:12px 14px;background:var(--bg-card);border:1.5px solid var(--garis);border-radius:14px;box-shadow:var(--shadow-sm)}
.cpx-info li b{font-size:19px;line-height:1.25;color:var(--text-dark)}
.cpx-info li small{font-size:11.5px;color:var(--text-muted)}
.cpx-info-ikon{display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:9px;background:rgba(var(--argb),.14);color:var(--a);margin-bottom:4px}
.cpx-info-ikon .cpx-svg{width:16px;height:16px}
.cpx-info li.utama{background:var(--a);border-color:var(--a)}
.cpx-info li.utama b,.cpx-info li.utama small{color:#fff}
.cpx-info li.utama .cpx-info-ikon{background:rgba(255,255,255,.2);color:#fff}
@media (max-width:600px){.cpx-info{grid-template-columns:1fr 1fr}.cpx-info li.utama{grid-column:1/-1}}
.cpx-materi button span small{display:block;font-size:10.5px;font-weight:400;line-height:1.35;opacity:.75}
.cpx-isi{display:flex;flex-direction:column;align-items:flex-start;flex:1;min-width:0}
.cpx .cpx-isi .cpx-judul{flex:none;max-width:100%}
.cpx-sumber{display:block;font-size:11.5px;color:var(--a);font-weight:700;overflow-wrap:anywhere}
.cpx-lapis .cpx-pesan{position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:10001;width:min(440px,calc(100% - 32px));margin:0;background:var(--bg-card);border:1.5px solid var(--a);border-radius:10px;padding:8px 12px;box-shadow:var(--shadow-lg);font-weight:600;display:flex;justify-content:space-between;align-items:center;gap:8px}
.cpx-latar{position:fixed;inset:0;z-index:10000;background:rgba(44,38,33,.38);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px}
.cpx-popup{width:min(440px,100%);max-height:calc(100vh - 32px);max-height:calc(100dvh - 32px);overflow-y:auto;background:var(--bg-card);border:1.5px solid var(--garis);border-top:3px solid var(--a);border-radius:16px;padding:18px 20px;box-shadow:var(--shadow-lg)}
.cpx-pilih{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:3px;margin-bottom:10px;border:1.5px solid var(--garis);border-radius:10px;background:var(--bg-cream)}
.cpx .cpx-pilih button{border:0;border-radius:8px;background:none;color:var(--text-muted);padding:8px;font-size:12.5px;font-weight:700}
.cpx .cpx-pilih button[aria-pressed=true]{background:var(--a);color:#fff}
.cpx-combo{position:relative}
.cpx ul.cpx-daftar{position:absolute;left:0;right:0;top:100%;z-index:5;margin:-4px 0 0;padding:4px;list-style:none;max-height:234px;overflow-y:auto;background:var(--bg-card);border:1.5px solid var(--garis);border-radius:10px;box-shadow:var(--shadow-lg)}
.cpx-daftar li{padding:8px 10px;border-radius:7px;font-size:13px;font-weight:500;color:var(--text-dark);cursor:pointer}
.cpx-daftar li:hover,.cpx-daftar li.aktif{background:rgba(var(--argb),.1);color:var(--a)}
.cpx-daftar li[aria-selected=true]{background:var(--a);color:#fff}
.cpx .cpx-ket textarea{resize:vertical;min-height:58px;font-family:'Outfit',sans-serif}
.cpx .cpx-catatan{white-space:pre-line}
.cpx-label{display:block;font-size:12px;color:var(--text-muted);margin-bottom:6px}
.cpx .cpx-aksi{margin:0 0 0 auto;padding:6px 12px;font-family:'Outfit',sans-serif}
.cpx h3 small+.cpx-aksi{margin-left:8px}
.cpx .cpx-popup .cpx-besar{margin-top:14px}
.cpx .cf-hero-stats .cf-btn-ghost{margin:0}
.cpx h4{margin:0 0 8px;font-family:'Hack',monospace;font-size:13px;display:flex;justify-content:space-between;align-items:baseline;border-bottom:3px solid var(--c);padding-bottom:6px}
.cpx-gulung{max-height:340px;overflow-y:auto}
.cpx-err{color:#c23939;font-weight:600}
@media (max-width:760px){
  .cpx-grid,.cpx-tiga{grid-template-columns:minmax(0,1fr)}
  .cpx-ljk i{width:10px;height:10px}
  .cpx-garis,.cpx-pratinjau{display:none}
  .cpx-strip{justify-content:space-between}
}
/* Tata letak: satu kolom terpusat, satu topik per tab */
.cpx{max-width:1180px;margin:0 auto;font-size:14px}
.cpx .cpx-tab{gap:2px;margin:14px 0;padding:5px;border-radius:14px;box-shadow:var(--shadow-sm);scrollbar-width:none}
.cpx .cpx-tab button{padding:11px 16px;border-radius:10px;font-size:13.5px;white-space:nowrap}
.cpx .cpx-tab button:not([aria-selected=true]):hover{background:rgba(var(--argb),.08);color:var(--a)}
.cpx .cpx-kartu{padding:22px 24px;box-shadow:none}
.cpx h3{font-family:'Outfit',sans-serif;font-size:18px;margin-bottom:16px}
.cpx .cpx-acuan{margin:-10px 0 20px;font-size:12px;line-height:1.6}
.cpx h3 .cf-btn-ghost.cpx-aksi{margin:0 0 0 auto;padding:6px 12px;font-family:'Outfit',sans-serif}
.cpx h3 .cf-btn-ghost.cpx-aksi+.cpx-aksi{margin-top:0}
.cpx .cpx-detail{margin-top:8px;padding:16px 18px;border-left:4px solid var(--a)}
.cpx .cpx-detail>span:first-child{flex:1 1 320px}
.cpx .cpx-detail>span:first-child b{font-size:16px}
.cpx .cpx-baris{padding:12px 0}
.cpx .cpx-pil{min-height:36px}
.cpx .form-input{min-height:42px}
@media (max-width:760px){
  .cpx .cpx-kartu{padding:16px}
  .cpx ol.cpx-alur{flex-direction:column;overflow:visible}
  .cpx .cpx-alur li{flex:none;justify-content:flex-start}
  .cpx .cpx-alur li::before{top:-50%;left:13px;right:auto;width:3px;height:100%}
  .cpx .cpx-titik{display:grid;grid-template-columns:30px 1fr;column-gap:12px;row-gap:0;text-align:left;padding:8px 0}
  .cpx .cpx-titik i{grid-row:1/span 3;align-self:center;margin:0}
  .cpx .cpx-titik em{justify-self:start;margin-top:3px}
  .cpx .cpx-alur b{font-size:13.5px}
  .cpx .cpx-alur small{font-size:12px}
}
.cpx .cpx-pilih{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}
.cpx .cpx-pilih button{border:1.5px solid var(--garis);border-radius:99px;background:var(--bg-card);color:var(--text-muted);padding:8px 15px;font-weight:700;font-size:12.5px}
.cpx .cpx-pilih button[aria-pressed=true]{border-color:var(--a);background:rgba(var(--argb),.1);color:var(--a)}
.cpx .cpx-rank{display:flex;align-items:center;gap:12px;padding:11px 12px;margin-bottom:7px;border:1.5px solid var(--garis);border-radius:12px}
.cpx .cpx-rank.juara{border-color:var(--a);background:rgba(var(--argb),.06)}
.cpx .cpx-rank>i{flex:0 0 28px;height:28px;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(var(--argb),.12);color:var(--a);font-style:normal;font-weight:800}
.cpx .cpx-rank>i+span,.cpx .cpx-rank>span:first-child{flex:1;min-width:0;overflow-wrap:anywhere}
.cpx .cpx-skor{text-align:right}
.cpx .cpx-skor>b{font-size:20px}
.cpx .cpx-skor small.ya{color:#2f5f2d;font-weight:700}
.cpx .cpx-skor small.tidak{color:#a12d2d;font-weight:700}
.cpx .cpx-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px 12px;align-items:end;margin-bottom:16px}
.cpx .cpx-form .cpx-label{margin:0}
.cpx .cpx-form .cf-btn-primary{margin:0 0 4px;min-height:42px}
@media (max-width:600px){.cpx .cpx-rank{flex-wrap:wrap;gap:8px}}
.cpx .cpx-materi button>span small{font-size:11.5px;line-height:1.45;font-weight:400}
.cpx .cpx-materi button{text-align:left;align-items:center;gap:8px}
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
