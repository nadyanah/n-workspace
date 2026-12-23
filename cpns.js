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
  skor: [], belajar: [],
  log: {}, materi: {}, targetMenit: 60, tglUjian: '', sejak: '', jalur: 'umum', timer: null,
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

// Salin jadwal ke pengingat Daily N (ws_manual_notifs).
// d.terkirim mencegah pengingat yang sudah kamu hapus di Daily N muncul lagi.
function syncDailyN(d) {
  let list;
  try { list = JSON.parse(WorkspaceStorage.getItem('ws_manual_notifs') || '[]'); } catch (_e) { return; }
  const now = new Date();
  const today = isoLokal(now);
  const kemarin = isoLokal(new Date(now - 864e5));
  const mau = new Map();
  if (!d.archived) {
    d.jadwal.forEach(j => {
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
  const ids = [...mau.keys()];
  if (ids.join('|') !== lama.join('|')) d.terkirim = ids;
  if (JSON.stringify(hasil) === JSON.stringify(list)) return;
  WorkspaceStorage.setItem('ws_manual_notifs', JSON.stringify(hasil));
  globalThis.dispatchEvent(new CustomEvent('ws-manual-notif-updated'));
}

const SUBTES = ['TWK', 'TIU', 'TKP', 'Lainnya'];
const subtesDari = (teks) => SUBTES.find(x => new RegExp('\\b' + x + '\\b', 'i').test(teks)) || 'Lainnya';

// Kisi-kisi SKD
const KISI = [
  { s: 'TWK', nama: 'Wawasan kebangsaan', soal: 30, topik: ['Nasionalisme', 'Integritas', 'Bela negara', 'Pancasila, UUD 1945, Bhinneka, NKRI', 'Bahasa Indonesia'] },
  { s: 'TIU', nama: 'Intelegensia umum', soal: 35, topik: ['Analogi verbal', 'Silogisme', 'Analitis', 'Berhitung', 'Deret angka', 'Perbandingan kuantitatif', 'Soal cerita', 'Figural: analogi', 'Figural: ketidaksamaan', 'Figural: serial'] },
  { s: 'TKP', nama: 'Karakteristik pribadi', soal: 45, topik: ['Pelayanan publik', 'Jejaring kerja', 'Sosial budaya', 'Teknologi informasi', 'Profesionalisme', 'Anti radikalisme'] },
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
        <div class="cf-hero-badge"><span class="cf-hero-badge-dot"></span> Persiapan CPNS</div>
        <h2 class="cf-hero-title">{{ sisaHari > 0 ? sisaHari + ' hari lagi SKD' : sisaHari === 0 ? 'Hari ini SKD, kamu siap' : 'Tanggal SKD sudah lewat' }}</h2>
        <p class="cf-hero-sub">{{ [d.instansi, d.formasi].filter(Boolean).join(', ') || 'CPNS 2026–2027' }}, SKD {{ tgl(tglUjian) }}. {{ kata }}</p>
        <div class="cf-hero-stats">
          <div class="cf-hero-stat"><span class="cf-hero-stat-num">{{ streak }}</span><span>hari beruntun</span></div>
          <div class="cf-hero-stat"><span class="cf-hero-stat-num">{{ jam(totalMenit) }}</span><span>total belajar</span></div>
          <div class="cf-hero-stat"><span class="cf-hero-stat-num">{{ persenMateri }}%</span><span>materi dikuasai</span></div>
          <button type="button" class="cf-btn-ghost" :disabled="d.archived" @click="buka('target')"><span v-html="ikon.ubah"></span> Atur target</button>
        </div>
        <div class="cpx-ljk" v-if="bulatan.length">
          <i v-for="b in bulatan" :key="b.iso" :class="b.kelas" :title="tgl(b.iso) + (b.m ? ', ' + b.m + ' menit' : '')"></i>
        </div>
        <small v-if="bulatan.length">Satu bulatan satu hari sampai SKD. Belajar untuk mengisinya.</small>
      </header>

      <p v-if="d.archived" class="cpx-kartu">Halaman ini diarsipkan (hanya bisa dibaca). <button type="button" class="cf-btn-primary" @click="d.archived = false">Aktifkan lagi</button></p>

      <fieldset :disabled="d.archived">
        <div class="cpx-grid">
          <div class="cpx-agenda cpx-lebar" @click.stop>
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
                  <button type="button" class="cpx-judul" @click="ubahDariAgenda(e)" title="Ubah jadwal">{{ e.title }}<small v-if="e.ket">{{ e.ket }}</small></button>
                  <em v-if="e.ulang">🔁</em>
                  <button type="button" class="cpx-centang" @click="toggleAgenda(e)" :aria-pressed="e.done" :aria-label="'Tandai selesai: ' + e.title">✓</button>
                </div>
              </div>
              <button type="button" class="cpx-link" @click="bukaDailyN">Buka di Daily N</button>
            </div>
          </div>

          <section class="cpx-kartu cpx-fokus">
            <h3><span v-html="ikon.timer"></span>Timer fokus</h3>
            <div class="cpx-chip">
              <button type="button" v-for="x in subtesList" :key="x" :aria-pressed="(d.timer ? d.timer.s : subtes) === x" :disabled="!!d.timer" @click="subtes = x">{{ x }}</button>
            </div>
            <div class="cpx-jam">{{ tampilTimer }}</div>
            <div class="cpx-chip" v-if="!d.timer">
              <button type="button" v-for="m in [15, 25, 45, 100]" :key="m" :aria-pressed="durasi === m" @click="durasi = m">{{ m }} mnt</button>
            </div>
            <button type="button" class="cf-btn-primary cpx-besar" v-if="!d.timer" @click="mulaiTimer">Mulai fokus</button>
            <template v-else>
              <button type="button" class="cf-btn-primary" @click="jedaTimer">{{ d.timer.akhir ? 'Jeda' : 'Lanjutkan' }}</button>
              <button type="button" class="cf-btn-ghost" @click="selesaiTimer">Selesai & simpan</button>
              <button type="button" class="cf-btn-ghost" @click="d.timer = null">Batal</button>
            </template>
          </section>

          <section class="cpx-kartu">
            <h3><span v-html="ikon.target"></span>Target hari ini</h3>
            <p class="cpx-besarangka"><b>{{ menitHari(hariIni) }}</b> / {{ d.targetMenit }} menit</p>
            <progress :value="menitHari(hariIni)" :max="d.targetMenit || 60"></progress>
            <p class="cpx-kata" v-if="menitHari(hariIni) >= d.targetMenit">Target hari ini tercapai. Mantap!</p>
            <div class="cpx-minggu">
              <div v-for="h in minggu" :key="h.iso">
                <span class="cpx-batang"><i v-for="p in h.isi" :key="p.s" :data-s="p.s" :style="{ height: p.t + '%' }" :title="p.s + ' ' + p.m + ' menit'"></i></span>
                <small>{{ h.nama }}</small>
              </div>
            </div>
          </section>

          <section class="cpx-kartu">
            <h3><span v-html="ikon.cek"></span>Sesi hari ini</h3>
            <p v-if="!sesiHariIni.length">Belum ada sesi hari ini.</p>
            <label v-for="b in sesiHariIni" :key="b.id" class="cpx-sesi" :data-s="subtesDari(b.materi)">
              <input type="checkbox" :checked="sudah(b)" @change="centang(b)">
              <span><b :class="{ coret: sudah(b) }">{{ b.materi }}</b><small>{{ b.jam || 'Seharian' }}{{ b.jamAkhir ? '–' + b.jamAkhir : '' }}</small><small class="cpx-catatan" v-if="b.ket">{{ b.ket }}</small></span>
            </label>
            <button type="button" class="cf-btn-ghost" @click="buka('kuis')"><span v-html="ikon.kuis"></span> Hitung cepat TIU</button>
          </section>

          <section class="cpx-kartu">
            <h3><span v-html="ikon.tryout"></span>Tryout SKD <button type="button" class="cf-btn-primary cpx-aksi" @click="buka('skor')">+ Catat skor</button></h3>
            <p v-if="!terakhir">Catat tryout pertamamu untuk melihat posisimu terhadap passing grade.</p>
            <template v-else>
              <p class="cpx-soal">{{ total(terakhir) }} <small>dari 550, {{ syarat.label.toLowerCase() }}</small></p>
              <div v-for="x in ['twk', 'tiu', 'tkp']" :key="x" class="cpx-ukur" :data-s="x.toUpperCase()">
                <span>{{ x.toUpperCase() }} <b>{{ terakhir[x] }}</b><small v-if="syarat[x]">minimal {{ syarat[x] }}</small></span>
                <div><i :style="{ width: Math.min(100, terakhir[x] / maks[x] * 100) + '%' }"></i><em v-if="syarat[x]" :style="{ left: syarat[x] / maks[x] * 100 + '%' }"></em></div>
              </div>
              <p class="cpx-kata">{{ saran }}</p>
              <button type="button" class="cpx-link" @click="buka('riwayat')">Riwayat skor ({{ d.skor.length }})</button>
            </template>
          </section>

          <section class="cpx-kartu cpx-lebar">
            <h3><span v-html="ikon.materi"></span>Materi SKD <small>klik topik untuk ganti status</small></h3>
            <div class="cpx-grid cpx-tiga">
              <div v-for="k in kisi" :key="k.s" class="cpx-materi" :data-s="k.s">
                <h4>{{ k.s }} <small>{{ k.soal }} soal</small></h4>
                <progress :value="nilaiMateri(k)" :max="k.topik.length * 2"></progress>
                <button type="button" v-for="t in k.topik" :key="t" :class="'st' + status(k.s, t)" @click="putar(k.s, t)">
                  <span>{{ t }}</span><em>{{ statusNama[status(k.s, t)] }}</em>
                </button>
              </div>
            </div>
          </section>

          <section class="cpx-kartu">
            <h3><span v-html="ikon.jadwal"></span>Jadwal belajar <button type="button" class="cf-btn-primary cpx-aksi" @click="bukaBelajar">+ Tambah</button></h3>
            <p v-if="!d.belajar.length">Belum ada jadwal belajar.</p>
            <div class="cpx-gulung">
              <div v-for="b in d.belajar" :key="b.id" class="cpx-baris">
                <span><b>{{ b.materi }}</b><small>{{ ringkas(b) }}</small><small class="cpx-catatan" v-if="b.ket">{{ b.ket }}</small></span>
                <span><button type="button" class="cpx-ikon" @click="ubahBelajar(b)" :aria-label="'Ubah ' + b.materi" v-html="ikon.ubah"></button><button type="button" class="cpx-ikon" @click="hapusBelajar(b.id)" :aria-label="'Hapus ' + b.materi" v-html="ikon.hapus"></button></span>
              </div>
            </div>
          </section>

          <section class="cpx-kartu">
            <h3><span v-html="ikon.seleksi"></span>Jadwal CPNS <button type="button" class="cf-btn-primary cpx-aksi" @click="bukaJadwal">+ Tambah</button></h3>
            <ol class="cpx-gulung">
              <li v-for="j in urut" :key="j.nama + j.mulai + j.akhir" :class="{ lewat: hari(j.akhir) < 0, kini: j === next }">
                <div class="cpx-baris">
                  <span><b>{{ j.nama }}</b><small>{{ rentang(j.mulai, j.akhir) }}<template v-if="j === next">, {{ sisa(j) }}</template></small></span>
                  <span><button type="button" class="cpx-ikon" @click="ubahJadwal(j)" :aria-label="'Ubah ' + j.nama" v-html="ikon.ubah"></button><button type="button" class="cpx-ikon" @click="hapusJadwal(j)" :aria-label="'Hapus ' + j.nama" v-html="ikon.hapus"></button></span>
                </div>
              </li>
            </ol>
            <button type="button" class="cpx-link" @click="resetResmi">Kembalikan jadwal resmi</button>
            <small>Resmi per 22 Des 2026, cek lagi di sscasn.bkn.go.id.</small>
          </section>

          <section class="cpx-kartu cpx-lebar">
            <h3><span v-html="ikon.lencana"></span>Lencana <small>{{ lencana.filter(l => l.dapat).length }} dari {{ lencana.length }}</small></h3>
            <ul class="cpx-lencana">
              <li v-for="l in lencana" :key="l.nama" :class="{ dapat: l.dapat }"><i>{{ l.dapat ? '✓' : '' }}</i><b>{{ l.nama }}</b><small>{{ l.syarat }}</small></li>
            </ul>
          </section>
        </div>
      </fieldset>
      <button v-if="!d.archived" type="button" class="cpx-link" @click="d.archived = true">Arsipkan halaman ini</button>

      <teleport to="body">
        <div class="cpx cpx-lapis">
          <p v-if="pesan" class="cpx-pesan" role="status">{{ pesan }} <button type="button" class="cpx-ikon" @click="pesan = ''" aria-label="Tutup pesan">✕</button></p>
          <div v-if="modal" class="cpx-latar" @mousedown.self="tutup">
            <div class="cpx-popup" role="dialog" aria-modal="true" :aria-label="judulModal">
              <h3>{{ judulModal }} <button type="button" class="cpx-ikon cpx-aksi" @click="tutup" aria-label="Tutup">✕</button></h3>

              <form v-if="modal === 'belajar'" @submit.prevent="simpanBelajar">
                <div class="cpx-pilih" role="group" aria-label="Jenis kegiatan">
                  <button type="button" v-for="[k, nama] in [['Mandiri', 'Belajar mandiri'], ['Tryout', 'Tryout']]" :key="k" :aria-pressed="fb.jenis === k" @click="pilihJenis(k)">{{ nama }}</button>
                </div>
                <div class="cpx-pilih" role="group" aria-label="Jenis ujian">
                  <button type="button" v-for="k in ['SKD', 'SKB']" :key="k" :aria-pressed="fb.ujian === k" @click="fb.ujian = k">{{ k }}</button>
                </div>
                <label class="cpx-label" v-if="fb.ujian === 'SKD'">Subtes<select class="form-input" v-model="fb.subtes">
                  <option v-if="fb.jenis === 'Tryout'" value="">Semua subtes</option>
                  <option>TIU</option><option>TKP</option><option>TWK</option>
                </select></label>
                <div class="cpx-combo">
                  <label class="cpx-label">Materi<input class="form-input" v-model="fb.topik" autocomplete="off" role="combobox" :aria-expanded="bukaTopik && saranTopik.length > 0"
                    :placeholder="fb.ujian === 'SKB' ? 'Mis. peraturan sesuai formasi' : 'Pilih atau ketik sendiri'"
                    @focus="bukaTopik = true; aktif = -1" @click="bukaTopik = true" @input="bukaTopik = true; aktif = -1" @blur="bukaTopik = false"
                    @keydown.down.prevent="geserTopik(1)" @keydown.up.prevent="geserTopik(-1)" @keydown.enter="enterTopik" @keydown.esc="escTopik"></label>
                  <ul v-if="bukaTopik && saranTopik.length" class="cpx-daftar" role="listbox">
                    <li v-for="(t, i) in saranTopik" :key="t" role="option" :aria-selected="fb.topik === t" :class="{ aktif: i === aktif }" @mousedown.prevent="pilihTopik(t)">{{ t }}</li>
                  </ul>
                </div>
                <label class="cpx-label">Tanggal<input class="form-input" type="date" v-model="fb.mulai"></label>
                <div class="cpx-duo">
                  <label>Jam mulai<input class="form-input" type="time" v-model="fb.jam"></label>
                  <label>Jam selesai<input class="form-input" type="time" v-model="fb.jamAkhir"></label>
                </div>
                <label class="cpx-label cpx-ket">Keterangan<textarea class="form-input" rows="2" v-model="fb.ket" placeholder="Mis. buku hal. 20–35, ulangi soal yang salah"></textarea></label>
                <small v-if="fb.hari.length">Jadwal ini berulang tiap minggu. Pengulangannya tetap.</small>
                <p class="cpx-err" v-if="errB">{{ errB }}</p>
                <button class="cf-btn-primary cpx-besar" type="submit">{{ fb.id ? 'Simpan perubahan' : 'Tambah jadwal' }}</button>
              </form>

              <form v-else-if="modal === 'cpns'" @submit.prevent="simpanJadwal">
                <label class="cpx-label">Nama jadwal<input class="form-input" v-model="fj.nama" placeholder="Mis. Tryout akbar"></label>
                <div class="cpx-duo"><label>Mulai<input class="form-input" type="date" v-model="fj.mulai"></label><label>Sampai<input class="form-input" type="date" v-model="fj.akhir" :min="fj.mulai"></label></div>
                <p class="cpx-err" v-if="errJ">{{ errJ }}</p>
                <button class="cf-btn-primary cpx-besar" type="submit">{{ editJ ? 'Simpan perubahan' : 'Tambah jadwal' }}</button>
              </form>

              <form v-else-if="modal === 'skor'" @submit.prevent="tambahSkor">
                <div class="cpx-duo cpx-trio">
                  <label v-for="x in ['twk', 'tiu', 'tkp']" :key="x">{{ x.toUpperCase() }}<input class="form-input" type="number" min="0" :max="maks[x]" v-model.number="f[x]" :placeholder="'0–' + maks[x]"></label>
                </div>
                <p class="cpx-err" v-if="errS">{{ errS }}</p>
                <button class="cf-btn-primary cpx-besar" type="submit">Catat skor</button>
              </form>

              <template v-else-if="modal === 'riwayat'">
                <svg v-if="d.skor.length > 1" viewBox="0 0 300 90" class="cpx-grafik" role="img" aria-label="Grafik total skor tryout"><polyline :points="garis"/></svg>
                <p v-if="!d.skor.length">Belum ada skor.</p>
                <div v-for="x in d.skor" :key="x.id" class="cpx-baris">
                  <span><b>{{ total(x) }}</b><small>{{ tgl(x.tgl) }}: TWK {{ x.twk }}, TIU {{ x.tiu }}, TKP {{ x.tkp }}</small></span>
                  <button type="button" class="cpx-ikon" @click="hapus('skor', x.id)" aria-label="Hapus skor" v-html="ikon.hapus"></button>
                </div>
                <small>Lolos ambang batas belum menjamin ikut SKB, karena tetap diperingkat.</small>
              </template>

              <form v-else-if="modal === 'target'" @submit.prevent="simpanTarget">
                <label class="cpx-label">Instansi tujuan<input class="form-input" v-model="ft.instansi"></label>
                <label class="cpx-label">Formasi / jabatan<input class="form-input" v-model="ft.formasi"></label>
                <label class="cpx-label">Jenis formasi<select class="form-input" v-model="ft.jalur"><option v-for="(a, k) in ambang" :key="k" :value="k">{{ a.label }}</option></select></label>
                <div class="cpx-duo">
                  <label>Tanggal SKD-mu<input class="form-input" type="date" v-model="ft.tglUjian"></label>
                  <label>Target menit per hari<input class="form-input" type="number" min="10" step="5" v-model.number="ft.targetMenit"></label>
                </div>
                <button class="cf-btn-primary cpx-besar" type="submit">Simpan target</button>
              </form>

              <template v-else-if="modal === 'kuis' && kuis">
                <template v-if="kuis.no <= 10">
                  <small>Soal {{ kuis.no }} dari 10, benar {{ kuis.benar }}</small>
                  <p class="cpx-soal">{{ kuis.soal.q }}</p>
                  <div class="cpx-opsi">
                    <button type="button" v-for="o in kuis.soal.opsi" :key="o" :disabled="kuis.pilih !== null" :class="kuis.pilih === null ? '' : o === kuis.soal.benar ? 'ya' : o === kuis.pilih ? 'salah' : ''" @click="jawab(o)">{{ o }}</button>
                  </div>
                  <button type="button" class="cf-btn-primary cpx-besar" v-if="kuis.pilih !== null" @click="lanjutKuis">{{ kuis.no === 10 ? 'Lihat hasil' : 'Soal berikutnya' }}</button>
                </template>
                <template v-else>
                  <p class="cpx-soal">{{ kuis.benar }}/10 benar dalam {{ kuis.detik }} detik</p>
                  <button type="button" class="cf-btn-primary cpx-besar" @click="mulaiKuis">Main lagi</button>
                </template>
              </template>
            </div>
          </div>
        </div>
      </teleport>
    </template>
    <career-nav-fab current="cpnsPrep"></career-nav-fab>
  </div>`,
  data() {
    return {
      d: null, bukaTopik: false, aktif: -1, modal: null, errS: '', ft: {}, namaHari: NAMA_HARI, ikon: IKON, kisi: KISI, agendaOpen: false, rentangHari: 7, tick: 0, statusNama: STATUS, ambang: AMBANG, maks: MAKS,
      subtesList: SUBTES, subtes: 'TIU', durasi: 25, sekarang: Date.now(), pesan: '', kuis: null,
      f: { twk: '', tiu: '', tkp: '' },
      fj: { nama: '', mulai: '', akhir: '' }, editJ: null, errJ: '',
      fb: { id: null, jenis: 'Mandiri', ujian: 'SKD', subtes: 'TIU', topik: '', ket: '', materi: '', hari: [], jam: '19:00', jamAkhir: '20:00', mulai: isoLokal(new Date()), akhir: '' }, errB: '',
    };
  },
  computed: {
    hariIni() { return isoLokal(new Date(this.sekarang)); },
    urut() { return [...this.d.jadwal].sort((a, b) => a.mulai.localeCompare(b.mulai)); },
    next() { return this.d.jadwal.filter(j => this.hari(j.akhir) >= 0).sort((a, b) => a.akhir.localeCompare(b.akhir))[0]; },
    tglUjian() { return this.d.tglUjian || (this.d.jadwal.find(j => j.nama === 'SKD') || {}).mulai || '2027-02-02'; },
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
    minggu() {
      const hari = Array.from({ length: 7 }, (_, i) => geser(this.hariIni, i - 6));
      const puncak = Math.max(this.d.targetMenit || 60, ...hari.map(h => this.menitHari(h)));
      return hari.map(iso => ({
        iso, nama: NAMA_HARI.find(([n]) => n === new Date(iso + 'T12:00').getDay())[1],
        isi: SUBTES.map(s => ({ s, m: this.menitSubtes(iso, s) })).filter(p => p.m).map(p => ({ ...p, t: p.m / puncak * 100 })),
      }));
    },
    sesiHariIni() {
      const hari = new Date(this.hariIni + 'T12:00').getDay();
      return this.d.belajar.filter(b => b.hari.length
        ? b.hari.includes(hari) && b.mulai <= this.hariIni && (!b.akhir || b.akhir >= this.hariIni)
        : b.mulai === this.hariIni).sort((a, b) => a.jam.localeCompare(b.jam));
    },
    persenMateri() {
      const maks = KISI.reduce((n, k) => n + k.topik.length * 2, 0);
      return Math.round(KISI.reduce((n, k) => n + this.nilaiMateri(k), 0) / maks * 100);
    },
    terakhir() { return this.d.skor[0]; },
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
    saranTopik() {
      if (this.fb.ujian !== 'SKD') return [];
      const semua = KISI.filter(k => !this.fb.subtes || k.s === this.fb.subtes).flatMap(k => k.topik);
      const cari = (this.fb.topik || '').trim().toLowerCase();
      return !cari || semua.some(t => t.toLowerCase() === cari) ? semua : semua.filter(t => t.toLowerCase().includes(cari));
    },
    judulModal() {
      return { belajar: this.fb.id ? 'Ubah jadwal' : 'Tambah jadwal', cpns: this.editJ ? 'Ubah jadwal CPNS' : 'Tambah jadwal CPNS',
        skor: 'Catat skor tryout', riwayat: 'Riwayat skor', target: 'Atur target', kuis: 'Hitung cepat TIU' }[this.modal] || '';
    },
    garis() {
      const t = [...this.d.skor].reverse().slice(-12).map(this.total);
      return t.map((v, i) => `${5 + i * 290 / (t.length - 1)},${85 - v / 550 * 80}`).join(' ');
    },
    lencana() {
      const m = this.totalMenit, l = (nama, syarat, dapat) => ({ nama, syarat, dapat });
      return [
        l('Langkah pertama', 'Belajar 1 sesi', m > 0),
        l('Mulai rutin', '3 hari beruntun', this.streak >= 3),
        l('Seminggu penuh', '7 hari beruntun', this.streak >= 7),
        l('10 jam', 'Total belajar', m >= 600),
        l('Berani diuji', 'Catat 1 tryout', this.d.skor.length > 0),
        l('Tembus ambang', 'Tryout lolos passing grade', this.d.skor.some(s => ['twk', 'tiu', 'tkp'].every(x => s[x] >= this.syarat[x]) && this.total(s) >= this.syarat.total)),
        l('Khatam kisi-kisi', 'Semua topik paham', this.persenMateri === 100),
      ];
    },
    kata() { return SEMANGAT[Math.abs(selisih('2026-01-01', this.hariIni)) % SEMANGAT.length]; },
    tampilTimer() {
      const t = this.d.timer;
      const det = !t ? this.durasi * 60 : t.akhir ? Math.max(0, Math.ceil((t.akhir - this.sekarang) / 1000)) : t.sisa;
      return String(Math.floor(det / 60)).padStart(2, '0') + ':' + String(det % 60).padStart(2, '0');
    },
  },
  watch: {
    d: { deep: true, handler(v) { if (!v) return; syncDailyN(v); WorkspaceStorage.setItem(CPNS_KEY, JSON.stringify(v)); } },
  },
  async mounted() {
    await globalThis._workspaceStorageReady;
    const d = loadCpns();
    if (d && !d.sejak) d.sejak = isoLokal(new Date());
    this.d = d;
    this.detak = setInterval(() => this.cekTimer(), 500);
    this.segarkan = () => { this.tick++; this.cocokkanStatus(); };
    this.tutupAgenda = () => { this.agendaOpen = false; };
    this.tombolEsc = (e) => { if (e.key === 'Escape') this.tutup(); };
    document.addEventListener('keydown', this.tombolEsc);
    addEventListener('ws-notif-status-updated', this.segarkan);
    addEventListener('ws-manual-notif-updated', this.segarkan);
    document.addEventListener('click', this.tutupAgenda);
    this.$nextTick(this.segarkan);
  },
  beforeUnmount() {
    clearInterval(this.detak);
    removeEventListener('ws-notif-status-updated', this.segarkan);
    removeEventListener('ws-manual-notif-updated', this.segarkan);
    document.removeEventListener('click', this.tutupAgenda);
    document.removeEventListener('keydown', this.tombolEsc);
  },
  methods: {
    subtesDari,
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
    sudah(b) { return !!(this.d.log[this.hariIni] && this.d.log[this.hariIni].sesi[b.id]); },
    centang(b) {
      const l = this.catatan(this.hariIni);
      if (l.sesi[b.id]) { delete l.sesi[b.id]; this.tulisStatus(this.hariIni, this.idPengingat(b.id, this.hariIni), false); return; }
      this.tulisStatus(this.hariIni, this.idPengingat(b.id, this.hariIni), true);
      const m = b.jam && b.jamAkhir ? menit(b.jamAkhir) - menit(b.jam) : 30;
      l.sesi[b.id] = { m, s: subtesDari(b.materi), dn: true };
      this.pesan = `Sesi ${b.materi} selesai, +${m} menit.`;
    },
    buka(nama) {
      if (nama === 'skor') { this.errS = ''; this.f = { twk: '', tiu: '', tkp: '' }; }
      if (nama === 'target') this.ft = { instansi: this.d.instansi, formasi: this.d.formasi, jalur: this.d.jalur, tglUjian: this.tglUjian, targetMenit: this.d.targetMenit };
      if (nama === 'kuis') this.mulaiKuis();
      this.agendaOpen = false;
      this.modal = nama;
      this.$nextTick(() => { const el = document.querySelector('.cpx-popup input:not([type=checkbox]), .cpx-popup select'); if (el) el.focus(); });
    },
    tutup() { this.modal = null; this.editJ = null; },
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
      const date = isoLokal(new Date()), st = this.statusNotif()[date] || {};
      this.d.belajar.forEach(b => {
        const id = this.idPengingat(b.id, date);
        if (!id) return;
        const ada = this.d.log[date] && this.d.log[date].sesi[b.id];
        if (st[id] === true && !ada) this.catatan(date).sesi[b.id] = { m: this.durasiSesi(b), s: subtesDari(b.materi), dn: true };
        else if (st[id] !== true && ada && ada.dn) delete this.d.log[date].sesi[b.id];
      });
    },
    durasiSesi(b) { return b.jam && b.jamAkhir ? menit(b.jamAkhir) - menit(b.jam) : 30; },
    toggleAgenda(e) {
      if (e.date > this.hariIni) { this.pesan = 'Sesi ini belum waktunya. Centang di harinya, ya.'; return; }
      const done = !e.done;
      this.tulisStatus(e.date, e.id, done);
      const b = this.d.belajar.find(x => String(x.id) === e.id.split('_')[3]);
      if (!b) return;
      if (done) this.catatan(e.date).sesi[b.id] = { m: this.durasiSesi(b), s: subtesDari(b.materi), dn: true };
      else if (this.d.log[e.date]) delete this.d.log[e.date].sesi[b.id];
    },
    ubahDariAgenda(e) {
      const b = this.d.belajar.find(x => String(x.id) === e.id.split('_')[3]);
      if (b) { this.ubahBelajar(b); this.agendaOpen = false; }
    },
    bukaDailyN() { globalThis.dispatchEvent(new CustomEvent('navigate-to-page', { detail: 'googleCalendar' })); },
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
      if (k.no > 10) k.detik = Math.round((Date.now() - k.awal) / 1000);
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
      this.batalJadwal();
    },
    hapusJadwal(j) {
      if (!confirm(`Hapus jadwal "${j.nama}"?`)) return;
      this.d.jadwal.splice(this.d.jadwal.indexOf(j), 1);
    },
    resetResmi() {
      if (!confirm('Kembalikan tanggal jadwal resmi? Perubahan di jadwal resmi hilang, jadwal buatanmu tetap ada.')) return;
      this.batalJadwal();
      this.d.jadwal = [...CPNS_DEFAULT().jadwal, ...this.d.jadwal.filter(j => j.sendiri)];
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
        subtes: sub === 'Lainnya' ? '' : sub, topik: b.materi.includes(':') ? b.materi.slice(b.materi.indexOf(':') + 1).trim() : '', ket: '', ...b, hari: [...b.hari],
      };
      if (this.fb.jenis === 'Mandiri' && !this.fb.subtes) this.fb.subtes = 'TIU';
      this.buka('belajar');
    },
    pilihTopik(t) { this.fb.topik = t; this.bukaTopik = false; },
    geserTopik(n) {
      const total = this.saranTopik.length;
      if (!total) return;
      this.bukaTopik = true;
      this.aktif = (Math.max(this.aktif, n > 0 ? -1 : 0) + n + total) % total;
      this.$nextTick(() => { const el = document.querySelector('.cpx-daftar .aktif'); if (el) el.scrollIntoView({ block: 'nearest' }); });
    },
    enterTopik(e) {
      if (!this.bukaTopik || !this.saranTopik[this.aktif]) return;
      e.preventDefault();
      this.pilihTopik(this.saranTopik[this.aktif]);
    },
    escTopik(e) { if (this.bukaTopik && this.saranTopik.length) { e.stopPropagation(); this.bukaTopik = false; } },
    pilihJenis(k) {
      this.fb.jenis = k;
      this.fb.subtes = k === 'Tryout' ? '' : this.fb.subtes || 'TIU';
    },
    batalBelajar() {
      this.modal = null;
      this.errB = '';
      this.fb = { ...this.fb, id: null, jenis: 'Mandiri', ujian: 'SKD', subtes: 'TIU', topik: '', ket: '', materi: '', hari: [], mulai: isoLokal(new Date()), akhir: '' };
    },
    simpanBelajar() {
      const b = { ...this.fb, hari: [...this.fb.hari].sort() };
      b.materi = [b.jenis === 'Tryout' ? 'Tryout' : '', b.ujian, b.ujian === 'SKD' ? b.subtes : ''].filter(Boolean).join(' ');
      b.topik = (b.topik || '').trim();
      b.ket = (b.ket || '').trim();
      if (b.topik) b.materi += ': ' + b.topik;
      if (!b.hari.length) b.akhir = '';
      if (!b.mulai) { this.errB = 'Isi tanggalnya.'; return; }
      if (b.jamAkhir && (!b.jam || b.jamAkhir <= b.jam)) { this.errB = 'Jam selesai harus setelah jam mulai.'; return; }
      if (b.akhir && b.akhir < b.mulai) { this.errB = 'Tanggal sampai tidak boleh sebelum mulai.'; return; }
      if (!sesiPertama(b, isoLokal(new Date()))) { this.errB = 'Tanggalnya sudah lewat. Pilih hari ini atau sesudahnya.'; return; }
      const i = this.d.belajar.findIndex(x => x.id === b.id);
      if (i >= 0) this.d.belajar.splice(i, 1, b);
      else this.d.belajar.push({ ...b, id: Date.now() });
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
      const n = new Date();
      const hariIni = new Date(n - n.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
      this.d.skor.unshift({ id: Date.now(), tgl: hariIni, twk, tiu, tkp });
      this.f = { twk: '', tiu: '', tkp: '' };
      this.modal = null;
    },
    total(s) { return s.twk + s.tiu + s.tkp; },
    hapus(list, id) { this.d[list] = this.d[list].filter(x => x.id !== id); },
  },
};

document.head.insertAdjacentHTML('beforeend', `<style>
.cpx{--a:var(--color-terracotta);--argb:var(--color-terracotta-rgb);--garis:var(--color-sand);font-family:'Outfit',sans-serif;color:var(--text-dark);font-size:13.5px}
.cpx *{box-sizing:border-box}
.cpx [data-s=TWK]{--c:var(--color-terracotta)}.cpx [data-s=TIU]{--c:var(--color-gold)}.cpx [data-s=TKP]{--c:var(--color-sage)}.cpx [data-s=Lainnya]{--c:var(--text-muted)}
.cpx fieldset{border:0;padding:0;margin:0;min-width:0}
.cpx h3{margin:0 0 14px;font-family:'Hack',monospace;font-size:15px;font-weight:700;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.cpx h3 small{margin-left:auto;font-family:'Outfit',sans-serif}
.cpx h3 .cpx-svg{width:16px;height:16px;color:var(--a)}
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
.cpx-besarangka{margin:0 0 8px;color:var(--text-muted)}
.cpx-besarangka b{font-size:38px;font-weight:700;color:var(--a)}
.cpx-besarangka input{width:64px;font:inherit;border:0;border-bottom:1.5px dashed var(--garis);background:none;color:var(--text-dark);text-align:center}
.cpx progress{width:100%;height:8px;appearance:none;border:0;border-radius:9px;overflow:hidden;background:var(--garis)}
.cpx progress::-webkit-progress-bar{background:var(--garis)}
.cpx progress::-webkit-progress-value{background:var(--c,var(--a))}
.cpx progress::-moz-progress-bar{background:var(--c,var(--a))}
.cpx-kata{font-weight:600;margin:10px 0}
.cpx-minggu{display:grid;grid-template-columns:repeat(7,1fr);gap:8px;text-align:center;margin-top:12px}
.cpx-batang{display:flex;flex-direction:column-reverse;height:64px;background:var(--bg-cream);border:1px solid var(--garis);border-radius:8px;overflow:hidden}
.cpx-batang i{background:var(--c);display:block}
.cpx-sesi{display:flex;gap:12px;align-items:center;padding:10px 12px;border:1.5px solid var(--garis);border-left:4px solid var(--c);border-radius:10px;margin-bottom:8px;cursor:pointer}
.cpx input[type=checkbox]{accent-color:var(--a)}
.cpx-sesi input{width:18px;height:18px}
.cpx .coret{text-decoration:line-through;opacity:.55}
.cpx-soal{font-family:'Hack',monospace;font-size:22px;font-weight:700;margin:10px 0}
.cpx-soal small{display:inline}
.cpx-opsi{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.cpx-opsi button{padding:11px;border-radius:10px;border:1.5px solid var(--garis);background:var(--bg-cream);color:var(--text-dark);font-size:15px;font-weight:700}
.cpx-opsi button.ya{background:#e8f3e6;border-color:#4d8a4a;color:#2f5f2d}
.cpx-opsi button.salah{background:#fbe9e7;border-color:#c23939;color:#a12d2d}
.cpx-lencana{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(125px,1fr));gap:10px;text-align:center}
.cpx-lencana li{border:1.5px dashed var(--garis);border-radius:12px;padding:12px 8px;color:var(--text-muted)}
.cpx-lencana li.dapat{border:1.5px solid rgba(var(--argb),.35);background:rgba(var(--argb),.07);color:var(--text-dark)}
.cpx-lencana i{display:flex;align-items:center;justify-content:center;width:36px;height:36px;margin:0 auto 6px;border-radius:50%;background:var(--garis);font-style:normal;font-weight:800;color:#fff}
.cpx-lencana li.dapat i{background:var(--a)}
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
.cpx ol{list-style:none;margin:0 0 12px;padding:0}
.cpx ol li{border-left:2px solid var(--garis);padding-left:14px}
.cpx ol li.kini{border-left-color:var(--a);background:rgba(var(--argb),.07)}
.cpx li.lewat .cpx-baris{opacity:.5}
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
</style>`);
