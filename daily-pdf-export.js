// ============================================================================
// DAILY N — EXPORT PDF (daily-pdf-export.js)
// Semua halaman: A5 PORTRAIT. Minggu & Agenda = 1 halaman (huruf mengecil kalau padat);
// Bulan = 2 kolom per halaman, otomatis beberapa halaman kalau tugasnya banyak.
// ============================================================================
// Tombol "PDF" di toolbar Daily N membuka dialog ini:
//   • Bulan  → 2 kolom per halaman (hemat kertas), 1 bulan = 1 atau beberapa halaman
//   • Minggu → 1 minggu = 1 halaman (7 baris hari)
//   • Agenda → 1 hari  = 1 halaman (daftar lengkap + ringkasan)
//   • Rentang tanggal "dari – sampai"
//
// Status tiap tugas dibuat jelas dengan ikon (bukan emoji, supaya aman di PDF):
//   [✓ hijau]  selesai      [kotak kosong]  belum
//   [✕ merah]  terlewat     [LIBUR oranye]  habit yang diliburkan hari itu
//   [● biru]   acara (tidak punya status centang)
//
// File ini HANYA MEMBACA data (lewat localAllItemsForDate milik GoogleCalendar
// + ws_notif_action_status / habit skipDays). Tidak ada data yang diubah.
// Pakai jsPDF yang sudah dimuat di index.html.
// ============================================================================

const DailyPdfExport = (() => {
  const MONTHS = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  const DOW_FULL = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
  const DOW_SHORT = ['MIN','SEN','SEL','RAB','KAM','JUM','SAB'];

  const C = {
    text: '#3D2B1F', muted: '#8A7F76', line: '#E8DFD8', soft: '#FAF6F1',
    done: '#2E9E6B', missed: '#D64545', missedBg: '#FDECEC', pending: '#9A8F86',
    libur: '#E08A1E', liburBg: '#FDF0DC', event: '#4285F4', off: '#F3EFEA'
  };

  // ── util tanggal ──
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => new Date(s + 'T12:00:00');
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const fmtMin = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
  const longDate = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

  // jsPDF (Helvetica) hanya paham Latin-1 — buang emoji/simbol lain supaya tidak jadi karakter rusak
  const clean = (t) => String(t == null ? '' : t)
    .replace(/[\u{1F000}-\u{1FFFF}☀-➿️‍⃣]/gu, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E -ÿ–—‘’“”•…]/g, '')
    .replace(/\s{2,}/g, ' ').trim();

  const hexRgb = (hex) => {
    const h = String(hex || '#999999').replace('#', '');
    return [parseInt(h.substr(0, 2), 16) || 0, parseInt(h.substr(2, 2), 16) || 0, parseInt(h.substr(4, 2), 16) || 0];
  };
  const tint = (hex, a) => {
    const [r, g, b] = hexRgb(hex);
    const m = (v) => Math.round(v * a + 255 * (1 - a));
    return `#${[m(r), m(g), m(b)].map(v => pad(v.toString(16))).join('')}`;
  };

  function themeColor() {
    try {
      const v = getComputedStyle(document.documentElement).getPropertyValue('--color-terracotta').trim();
      if (/^#[0-9a-fA-F]{6}$/.test(v)) return v;
    } catch (e) { /* abaikan */ }
    return '#D67B52';
  }

  // ── ambil data satu hari (read-only) ──
  function skippedHabits(vm, ds) {
    if (vm.agendaFilters && vm.agendaFilters.habit === false) return [];
    try {
      const raw = WorkspaceStorage.getItem('aesthetic_habit_tracker_habits');
      if (!raw) return [];
      return JSON.parse(raw)
        .filter(h => Array.isArray(h.skipDays) && h.skipDays.includes(ds) &&
          !(h.createdAt && ds < String(h.createdAt).split('T')[0]))
        .map(h => clean(h.name));
    } catch (e) { return []; }
  }

  function typeLabel(vm, it) {
    if (it.type === 'task') return 'Task Plan';
    if (it.type === 'habit') return 'Habit';
    if (it.type === 'event') return 'Acara';
    if (it.type === 'manual') {
      if (it.category && it.category !== 'manual') {
        const c = (vm.customReminderCategories || []).find(x => x.key === it.category);
        if (c && c.label) return clean(c.label) || 'Pengingat';
      }
      return 'Pengingat';
    }
    return '';
  }

  function dayData(vm, ds) {
    const entries = [];
    const stat = { done: 0, pending: 0, missed: 0, libur: 0 };
    (vm.localAllItemsForDate(ds) || []).forEach(it => {
      const status = it.type === 'event' ? 'event' : (it.missed ? 'missed' : (it.done ? 'done' : 'pending'));
      if (status !== 'event') stat[status]++;
      entries.push({
        kind: 'item', status, title: clean(it.title) || '(tanpa judul)', color: it.color || '#999999',
        startMin: it.startMin, endMin: it.endMin, label: typeLabel(vm, it)
      });
    });
    skippedHabits(vm, ds).forEach(name => {
      stat.libur++;
      entries.push({ kind: 'libur', status: 'libur', title: name || '(habit)', color: C.libur, startMin: null, label: 'Libur' });
    });
    return { ds, date: parse(ds), entries, stat };
  }

  const sumStats = (days) => days.reduce((a, d) => {
    a.done += d.stat.done; a.pending += d.stat.pending; a.missed += d.stat.missed; a.libur += d.stat.libur; return a;
  }, { done: 0, pending: 0, missed: 0, libur: 0 });

  // ── primitif gambar ──
  function setTxt(doc, size, style, color) {
    doc.setFont('helvetica', style || 'normal'); doc.setFontSize(size); doc.setTextColor(color || C.text);
  }
  const mm = (pt) => pt * 0.3528;

  function fitText(doc, text, maxW) {
    if (maxW <= 0) return '';
    if (doc.getTextWidth(text) <= maxW) return text;
    let s = text;
    while (s.length > 1 && doc.getTextWidth(s + '...') > maxW) s = s.slice(0, -1);
    return s.trimEnd() + '...';
  }

  function drawStatusIcon(doc, status, x, y, s, color) {
    if (status === 'event') {
      doc.setFillColor(color || C.event);
      doc.circle(x + s / 2, y + s / 2, s * 0.3, 'F');
      return;
    }
    doc.setLineWidth(0.25);
    if (status === 'done') {
      doc.setFillColor(C.done); doc.setDrawColor(C.done);
      doc.roundedRect(x, y, s, s, s * 0.22, s * 0.22, 'FD');
      doc.setDrawColor('#FFFFFF'); doc.setLineWidth(Math.max(0.3, s * 0.12));
      doc.line(x + s * 0.2, y + s * 0.55, x + s * 0.42, y + s * 0.76);
      doc.line(x + s * 0.42, y + s * 0.76, x + s * 0.8, y + s * 0.26);
    } else if (status === 'missed') {
      doc.setFillColor(C.missedBg); doc.setDrawColor(C.missed);
      doc.roundedRect(x, y, s, s, s * 0.22, s * 0.22, 'FD');
      doc.setLineWidth(Math.max(0.3, s * 0.12));
      doc.line(x + s * 0.28, y + s * 0.28, x + s * 0.72, y + s * 0.72);
      doc.line(x + s * 0.72, y + s * 0.28, x + s * 0.28, y + s * 0.72);
    } else {
      doc.setFillColor('#FFFFFF'); doc.setDrawColor(C.pending);
      doc.roundedRect(x, y, s, s, s * 0.22, s * 0.22, 'FD');
    }
  }

  // pill kecil "LIBUR"; return lebar
  function drawLiburPill(doc, x, yTop, h, fs) {
    setTxt(doc, fs, 'bold', C.libur);
    const w = doc.getTextWidth('LIBUR') + 1.8;
    doc.setFillColor(C.liburBg); doc.setDrawColor(C.libur); doc.setLineWidth(0.2);
    doc.roundedRect(x, yTop, w, h, h * 0.35, h * 0.35, 'FD');
    doc.text('LIBUR', x + 0.9, yTop + h / 2 + mm(fs) * 0.33);
    return w;
  }

  // satu baris entri (ikon + [jam] + judul). return tidak ada.
  function drawEntryLine(doc, e, x, yTop, w, lh, fs, showTime, titleLines) {
    const s = Math.min(lh * 0.78, 3.6);
    const iy = yTop + (lh - s) / 2;
    const base = yTop + lh / 2 + mm(fs) * 0.33;
    let cx = x;
    // bar kategori tipis
    if (e.kind === 'item') {
      doc.setFillColor(e.color); doc.rect(cx, iy, 0.7, s, 'F'); cx += 1.3;
    }
    if (e.kind === 'libur') {
      cx += drawLiburPill(doc, cx, iy, s, Math.max(3.4, fs * 0.62)) + 1.2;
    } else {
      drawStatusIcon(doc, e.status, cx, iy, s, e.color);
      cx += s + 1.2;
    }
    if (showTime && e.startMin != null) {
      setTxt(doc, fs * 0.85, 'bold', C.muted);
      const t = fmtMin(e.startMin);
      doc.text(t, cx, base);
      cx += doc.getTextWidth(t) + 1.2;
    }
    const color = e.status === 'done' ? '#8B8580' : (e.status === 'missed' ? '#B03A3A' : (e.kind === 'libur' ? '#9A5B0B' : C.text));
    setTxt(doc, fs, e.status === 'pending' || e.status === 'event' ? 'normal' : 'normal', color);
    const tl = titleLines || [fitText(doc, e.title, x + w - cx)];
    tl.forEach((txt, k) => {
      const by = base + k * lh;
      doc.text(txt, cx, by);
      if (e.status === 'done' || e.status === 'missed') {
        doc.setDrawColor(e.status === 'missed' ? C.missed : '#8B8580'); doc.setLineWidth(0.2);
        doc.line(cx, by - mm(fs) * 0.28, cx + doc.getTextWidth(txt), by - mm(fs) * 0.28);
      }
    });
  }

  // Hitung judul entri untuk kolom sempit: dibungkus maksimal 2 baris (baris ke-2 dipotong "...")
  function layoutEntry(doc, e, fs, w) {
    const s = Math.min(fs * 0.3528 * 1.62 * 0.78, 3.6);
    let off = 0;
    if (e.kind === 'item') off += 1.3;
    if (e.kind === 'libur') { setTxt(doc, Math.max(3.4, fs * 0.62), 'bold'); off += doc.getTextWidth('LIBUR') + 1.8 + 1.2; }
    else off += s + 1.2;
    if (e.startMin != null) { setTxt(doc, fs * 0.85, 'bold'); off += doc.getTextWidth(fmtMin(e.startMin)) + 1.2; }
    setTxt(doc, fs, 'normal');
    const tw = Math.max(8, w - off);
    let lines = doc.splitTextToSize(e.title, tw);
    if (lines.length > 2) lines = [lines[0], fitText(doc, lines.slice(1).join(' '), tw)];
    return { e, tl: lines, n: lines.length };
  }

  // gambar daftar entri dalam kotak (boleh >1 kolom). return jumlah yang tidak muat.
  function drawEntries(doc, entries, x, y, w, h, cfg, showTime) {
    const perCol = Math.max(0, Math.floor(h / cfg.lh));
    const cap = perCol * cfg.cols;
    if (cap <= 0) return entries.length;
    const over = entries.length > cap;
    const shown = over ? cap - 1 : entries.length;
    const colW = (w - (cfg.cols - 1) * 2) / cfg.cols;
    for (let i = 0; i < shown; i++) {
      const col = Math.floor(i / perCol), row = i % perCol;
      drawEntryLine(doc, entries[i], x + col * (colW + 2), y + row * cfg.lh, colW, cfg.lh, cfg.fs, showTime);
    }
    if (over) {
      const i = shown; const col = Math.floor(i / perCol), row = i % perCol;
      setTxt(doc, cfg.fs * 0.9, 'bold', C.muted);
      doc.text(`+${entries.length - shown} lagi (lihat halaman lanjutan)`, x + col * (colW + 2), y + row * cfg.lh + cfg.lh / 2 + mm(cfg.fs) * 0.33);
      return entries.length - shown;
    }
    return 0;
  }

  // ── kerangka halaman (A5 portrait: 148 x 210 mm) ──
  const PW = 148, PH = 210, MX = 8;

  function newPage(doc, ctx) {
    if (ctx.first) { ctx.first = false; return; }
    doc.addPage('a5', 'portrait');
  }

  function header(doc, ctx, title, sub, stat) {
    doc.setFillColor(ctx.theme); doc.roundedRect(MX, 8, 1.8, 11, 0.9, 0.9, 'F');
    setTxt(doc, 14, 'bold', C.text); doc.text(clean(title), MX + 4, 14.2);
    setTxt(doc, 7, 'normal', C.muted); doc.text(clean(sub), MX + 4, 18.4);
    if (stat) {
      const chips = [['Selesai', stat.done, C.done], ['Belum', stat.pending, C.pending], ['Terlewat', stat.missed, C.missed], ['Libur', stat.libur, C.libur]];
      let x = PW - MX;
      for (let i = chips.length - 1; i >= 0; i--) {
        const [lab, n, col] = chips[i];
        setTxt(doc, 6.3, 'bold', col);
        const txt = `${lab} ${n}`;
        const w = doc.getTextWidth(txt) + 4.4;
        x -= w;
        doc.setFillColor(tint(col, 0.13)); doc.setDrawColor(tint(col, 0.5)); doc.setLineWidth(0.15);
        doc.roundedRect(x, 9.2, w, 5, 2.5, 2.5, 'FD');
        doc.text(txt, x + 2.2, 12.7);
        x -= 1.4;
      }
    }
  }

  function legendAndFooter(doc) {
    const total = doc.getNumberOfPages();
    for (let p = 1; p <= total; p++) {
      doc.setPage(p);
      const y = PH - 6.2, s = 2.7;
      let x = MX;
      [['done', 'Selesai'], ['pending', 'Belum'], ['missed', 'Terlewat'], ['event', 'Acara']].forEach(([st, lab]) => {
        drawStatusIcon(doc, st, x, y - 2.1, s, C.event);
        setTxt(doc, 6, 'normal', C.muted);
        doc.text(lab, x + s + 1, y);
        x += s + 1 + doc.getTextWidth(lab) + 3.6;
      });
      x += drawLiburPill(doc, x, y - 2.2, 3, 3.6) + 1;
      setTxt(doc, 6, 'normal', C.muted); doc.text('Libur', x, y);
      doc.text(`hal ${p}/${total}`, PW - MX, y, { align: 'right' });
    }
  }

  // ── Flow: susun entri berjejer ke samping (chip) dan turun baris kalau penuh ──
  function measureChip(doc, e, fs, lh, showTime, maxW) {
    const s = Math.min(lh * 0.78, 3.6);
    let w = 0;
    if (e.kind === 'item') w += 1.3;
    if (e.kind === 'libur') { setTxt(doc, Math.max(3.4, fs * 0.62), 'bold'); w += doc.getTextWidth('LIBUR') + 1.8 + 1.2; }
    else w += s + 1.2;
    if (showTime && e.startMin != null) { setTxt(doc, fs * 0.85, 'bold'); w += doc.getTextWidth(fmtMin(e.startMin)) + 1.2; }
    setTxt(doc, fs, 'normal'); w += doc.getTextWidth(e.title) + 0.5;
    return Math.min(w, maxW);
  }

  function flow(doc, entries, fs, lh, showTime, areaW) {
    const lines = []; let cur = [], x = 0;
    entries.forEach(e => {
      const w = measureChip(doc, e, fs, lh, showTime, areaW);
      if (cur.length && x + w > areaW) { lines.push(cur); cur = []; x = 0; }
      cur.push({ e, x, w }); x += w + 2.4;
    });
    if (cur.length) lines.push(cur);
    return lines;
  }

  // Susun entri ke kolom sejajar (urut kiri → kanan, lalu turun baris)
  function gridLines(entries, cols, areaW) {
    const gap = 3, w = (areaW - (cols - 1) * gap) / cols, lines = [];
    entries.forEach((e, i) => {
      const li = Math.floor(i / cols);
      if (!lines[li]) lines[li] = [];
      lines[li].push({ e, x: (i % cols) * (w + gap), w });
    });
    return lines;
  }

  // ═════════════ MODE: BULAN & MINGGU (daftar baris per hari, semua muat 1 halaman) ═════════════
  // Ukuran huruf dicari otomatis: dimulai dari besar, dikecilkan sampai SEMUA tugas
  // muat di halaman yang sama (tanpa halaman lanjutan).
  function renderPeriod(doc, ctx, p) {
    newPage(doc, ctx);
    const rows = p.rows, n = rows.length;
    header(doc, ctx, p.title, p.sub, sumStats(rows.filter(r => r.data).map(r => r.data)));

    const top = 23, bottom = PH - 9, gap = p.big ? 1.3 : 0.3;
    const avail = bottom - top - (n - 1) * gap;
    const dateW = p.big ? 17 : 14;
    const areaX = MX + dateW + 2, areaW = PW - MX - areaX - 1.4;

    // Cari kombinasi (jumlah kolom, ukuran huruf) terbaik: huruf terbesar yang membuat
    // SEMUA tugas muat. Item disusun dalam kolom yang sejajar (rapi), bukan berjejer acak.
    const build = (cols, f) => {
      const l = f * 0.3528 * 1.6;
      const laid = rows.map(r => {
        const lines = (r.data && r.data.entries.length) ? gridLines(r.data.entries, cols, areaW) : [];
        return { lines, need: Math.max(p.minRow, (p.big ? 2.2 : 1.2) + Math.max(1, lines.length) * l) };
      });
      return { cols, fs: f, lh: l, laid, sum: laid.reduce((a, r) => a + r.need, 0) };
    };
    let best = null;
    for (const cols of p.colsOpts) {
      for (let f = p.fsMax; f >= 3; f -= 0.25) {
        const c = build(cols, f);
        if (c.sum <= avail) { if (!best || c.fs > best.fs + 0.01) best = c; break; }
      }
    }
    if (!best) best = build(p.colsOpts[p.colsOpts.length - 1], 3); // sangat padat: mampatkan
    const { fs, lh, laid, sum } = best;
    if (ctx.fsLog) ctx.fsLog.push({ title: p.title, fs: +fs.toFixed(2), cols: best.cols });
    const scale = avail / sum;

    let y = top;
    rows.forEach((r, i) => {
      const h = laid[i].need * scale;
      const sun = r.dt.getDay() === 0;
      doc.setFillColor(r.active ? '#FFFFFF' : C.off); doc.setDrawColor(C.line); doc.setLineWidth(0.18);
      doc.roundedRect(MX, y, PW - 2 * MX, h, p.big ? 1.8 : 0.8, p.big ? 1.8 : 0.8, 'FD');
      doc.setFillColor(r.active ? (sun ? tint(ctx.theme, 0.16) : C.soft) : C.off);
      doc.rect(MX + 0.15, y + 0.15, dateW - 0.15, h - 0.3, 'F');
      doc.setDrawColor(C.line); doc.line(MX + dateW, y, MX + dateW, y + h);

      const dcol = r.active ? (sun ? ctx.theme : C.text) : '#BDB5AD';
      if (p.big) {
        setTxt(doc, 6.5, 'bold', sun ? ctx.theme : C.muted);
        doc.text(DOW_SHORT[r.dt.getDay()], MX + dateW / 2, y + 4.6, { align: 'center' });
        setTxt(doc, 15, 'bold', dcol);
        doc.text(String(r.dt.getDate()), MX + dateW / 2, y + 10.8, { align: 'center' });
        setTxt(doc, 6, 'normal', C.muted);
        doc.text(MONTHS_SHORT[r.dt.getMonth()], MX + dateW / 2, y + 14.2, { align: 'center' });
      } else {
        const cy = y + Math.min(h / 2 + 1.2, 3.9);
        setTxt(doc, 7.6, 'bold', dcol);
        doc.text(String(r.dt.getDate()), MX + 2, cy);
        setTxt(doc, 5.6, 'bold', sun ? ctx.theme : C.muted);
        doc.text(DOW_SHORT[r.dt.getDay()], MX + dateW - 1.6, cy, { align: 'right' });
      }

      if (!r.active) {
        setTxt(doc, 6.5, 'italic', '#BDB5AD'); doc.text('di luar rentang', areaX, y + h / 2 + 1);
      } else if (!laid[i].lines.length) {
        if (p.big) { setTxt(doc, 7, 'italic', '#B5ACA3'); doc.text('Tidak ada agenda', areaX, y + h / 2 + 1); }
      } else {
        const lineH = lh * Math.min(scale, 1.0 + 0 * scale);
        laid[i].lines.forEach((ln, li) => {
          ln.forEach(c => drawEntryLine(doc, c.e, areaX + c.x, y + (p.big ? 1.1 : 0.6) + li * lh, c.w, lh, fs, p.showTime));
        });
        void lineH;
      }
      y += h + gap;
    });
  }

  // ═════════════ MODE: BULAN — 2 KOLOM per halaman ═════════════
  // Urutan seperti kalender: hari 1 kiri, hari 2 kanan, hari 3 di bawah hari 1, dst.
  // Judul panjang dibungkus (maks. 2 baris). Satu hari yang sangat padat boleh
  // bersambung ke baris/halaman berikutnya (ditandai "lanj.").
  function renderMonth(doc, ctx, vm, year, mo, from, to) {
    const dim = new Date(year, mo + 1, 0).getDate(), days = [];
    for (let d = 1; d <= dim; d++) {
      const ds = `${year}-${pad(mo + 1)}-${pad(d)}`;
      if (ds < from || ds > to) continue;
      days.push({ dt: parse(ds), ds, data: dayData(vm, ds) });
    }
    if (!days.length) return;

    const top = 23, bottom = PH - 9, gap = 0.5, dateW = 11, colGap = 3;
    const colW = (PW - 2 * MX - colGap) / 2;
    const areaOff = dateW + 1.5, areaW = colW - areaOff - 1.2;
    const MINROW = 5.2, PAD = 1.6, cap = bottom - top;

    // pass 1: susun BARIS berpasangan (hari 1 kiri, hari 2 kanan, hari 3 di bawah hari 1, dst.)
    // lalu bagi baris ke halaman. Tinggi kedua kotak dalam satu baris disamakan.
    const paginate = (fs) => {
      const lh = fs * 0.3528 * 1.62;
      const pages = [[]]; let used = 0;
      const sumL = (arr) => arr.reduce((a, x) => a + x.n, 0);
      for (let k = 0; k < days.length; k += 2) {
        const slots = [days[k], days[k + 1]].filter(Boolean).map((d, idx) => ({
          d, idx, i: 0, cont: false, shown: false,
          ents: d.data.entries.map(e => layoutEntry(doc, e, fs, areaW))
        }));
        const fullH = () => Math.max(MINROW, ...slots.map(sl => PAD + Math.max(1, sumL(sl.ents.slice(sl.i))) * lh));
        do {
          const fh = fullH();
          if (used > 0 && fh > cap - used - gap && fh <= cap) { pages.push([]); used = 0; }
          let fit = Math.floor((cap - used - PAD - gap) / lh);
          if (fit < 2 && used > 0) { pages.push([]); used = 0; fit = Math.floor((cap - PAD - gap) / lh); }
          let maxAcc = 1;
          const cells = slots.map(sl => {
            if (sl.shown && sl.i >= sl.ents.length) return null;
            let j = sl.i, acc = 0;
            while (j < sl.ents.length && (j === sl.i || acc + sl.ents[j].n <= fit)) { acc += sl.ents[j].n; j++; }
            const cell = { idx: sl.idx, d: sl.d, seg: sl.ents.slice(sl.i, j), cont: sl.cont };
            if (j > sl.i) sl.cont = true;
            sl.i = j; sl.shown = true;
            maxAcc = Math.max(maxAcc, acc);
            return cell;
          });
          const h = Math.max(MINROW, PAD + maxAcc * lh);
          pages[pages.length - 1].push({ cells, h });
          used += h + gap;
        } while (slots.some(sl => sl.i < sl.ents.length));
      }
      return { pages, lh };
    };
    // huruf terbesar yang tidak menambah jumlah halaman dibanding huruf minimal
    const FS = [7, 6.6, 6.2, 5.8, 5.6];
    const base = paginate(FS[FS.length - 1]).pages.length;
    let fs = FS[FS.length - 1];
    for (const f of FS) { if (paginate(f).pages.length === base) { fs = f; break; } }
    const { pages, lh } = paginate(fs);
    const nPages = pages.length;
    if (ctx.fsLog) ctx.fsLog.push({ title: `${MONTHS[mo]} ${year}`, fs, pages: nPages });

    const stat = sumStats(days.map(d => d.data));
    pages.forEach((rows, pi) => {
      newPage(doc, ctx);
      header(doc, ctx, `${MONTHS[mo]} ${year}`, nPages > 1 ? `Rencana bulanan · hal ${pi + 1} dari ${nPages}` : 'Rencana bulanan · status tugas per hari', stat);
      let y = top;
      rows.forEach(({ cells, h }) => {
        cells.forEach(c => {
          if (!c) return;
          const { d, seg, cont } = c;
          const cx0 = MX + c.idx * (colW + colGap), areaX = cx0 + areaOff;
          const sun = d.dt.getDay() === 0;
          doc.setFillColor('#FFFFFF'); doc.setDrawColor(C.line); doc.setLineWidth(0.18);
          doc.roundedRect(cx0, y, colW, h, 0.9, 0.9, 'FD');
          doc.setFillColor(sun ? tint(ctx.theme, 0.16) : C.soft);
          doc.rect(cx0 + 0.15, y + 0.15, dateW - 0.15, h - 0.3, 'F');
          doc.setDrawColor(C.line); doc.line(cx0 + dateW, y, cx0 + dateW, y + h);
          const cy = y + Math.min(h / 2 + 1.3, 4.1);
          setTxt(doc, 7.5, 'bold', sun ? ctx.theme : C.text);
          doc.text(String(d.dt.getDate()), cx0 + 1.6, cy);
          setTxt(doc, 4.8, 'bold', sun ? ctx.theme : C.muted);
          doc.text(cont ? 'lanj.' : DOW_SHORT[d.dt.getDay()], cx0 + dateW - 1.2, cy, { align: 'right' });
          let line = 0;
          seg.forEach(({ e, tl, n }) => {
            drawEntryLine(doc, e, areaX, y + PAD / 2 + line * lh, areaW, lh, fs, true, tl);
            line += n;
          });
        });
        y += h + gap;
      });
    });
  }

  function renderWeek(doc, ctx, vm, start, from, to) {
    const rows = [];
    for (let i = 0; i < 7; i++) {
      const dt = addDays(start, i), ds = fmt(dt), active = ds >= from && ds <= to;
      rows.push({ dt, ds, active, data: active ? dayData(vm, ds) : null });
    }
    const end = addDays(start, 6);
    const title = start.getMonth() === end.getMonth()
      ? `${start.getDate()} – ${end.getDate()} ${MONTHS[end.getMonth()]} ${end.getFullYear()}`
      : `${start.getDate()} ${MONTHS_SHORT[start.getMonth()]} – ${end.getDate()} ${MONTHS_SHORT[end.getMonth()]} ${end.getFullYear()}`;
    renderPeriod(doc, ctx, { title, sub: 'Rencana mingguan · status tugas per hari', rows, showTime: true, big: true, fsMax: 8, minRow: 15.5, colsOpts: [1, 2] });
  }

  // ═════════════ MODE: HARI (AGENDA) — 1 hari = 1 halaman ═════════════
  function renderDay(doc, ctx, vm, ds) {
    newPage(doc, ctx);
    const d = dayData(vm, ds);
    header(doc, ctx, `${DOW_FULL[d.date.getDay()]}, ${longDate(d.date)}`, 'Agenda harian · status tugas', d.stat);

    let y = 24;
    const tot = d.stat.done + d.stat.pending + d.stat.missed;
    if (tot > 0) {
      const bw = PW - 2 * MX;
      doc.setFillColor(C.line); doc.roundedRect(MX, y, bw, 2.4, 1.2, 1.2, 'F');
      let bx = MX;
      [[d.stat.done, C.done], [d.stat.missed, C.missed]].forEach(([n, col]) => {
        if (!n) return;
        const w = bw * n / tot;
        doc.setFillColor(col); doc.roundedRect(bx, y, Math.max(w, 2), 2.4, 1.2, 1.2, 'F'); bx += w;
      });
      setTxt(doc, 6.3, 'normal', C.muted);
      doc.text(`${Math.round(d.stat.done / tot * 100)}% selesai (${d.stat.done} dari ${tot} tugas)`, MX, y + 5.6);
      y += 8.6;
    }

    const items = d.entries.filter(e => e.kind === 'item');
    const libur = d.entries.filter(e => e.kind === 'libur');
    if (!items.length && !libur.length) {
      setTxt(doc, 9, 'italic', '#B5ACA3');
      doc.text('Tidak ada agenda di hari ini.', PW / 2, y + 30, { align: 'center' });
      return;
    }

    const bottom = PH - 10, avail = bottom - y;
    const titleX = 31.5, rightW = 19, titleW = PW - MX - rightW - titleX;
    // cari faktor skala f (1 → kecil) sampai semua baris muat
    let f = 1, rowsL = [], total = 0;
    const calc = (ff) => {
      const lhh = 4.1 * ff, fsT = 8.6 * ff;
      setTxt(doc, fsT, 'normal');
      const rr = items.map(e => {
        const lines = doc.splitTextToSize(e.title, titleW).slice(0, ff > 0.62 ? 3 : 5);
        const timed = e.startMin != null && e.endMin != null;
        return { e, lines, h: Math.max((timed ? 9.6 : 7.4) * ff, lines.length * lhh + 3 * ff) };
      });
      const sec = (items.length ? 7 * ff : 0) + (libur.length ? 7 * ff + libur.length * 6.4 * ff + 3 * ff : 0);
      return { rr, tot: rr.reduce((a, r) => a + r.h, 0) + sec + (items.length && libur.length ? 3 * ff : 0), lhh, fsT };
    };
    let L = calc(1);
    for (f = 1; f > 0.3 && L.tot > avail; f -= 0.03) L = calc(f);
    rowsL = L.rr; const lhh = L.lhh, fsT = L.fsT;

    const section = (t) => {
      setTxt(doc, 6.8 * f, 'bold', C.muted); doc.text(t, MX, y + 3.6 * f);
      doc.setDrawColor(C.line); doc.setLineWidth(0.18); doc.line(MX, y + 5 * f, PW - MX, y + 5 * f);
      y += 7 * f;
    };

    if (items.length) {
      section('AGENDA');
      rowsL.forEach(({ e, lines, h }) => {
        const s = 4 * f;
        const timed = e.startMin != null;
        setTxt(doc, 7.6 * f, 'bold', C.muted);
        doc.text(timed ? fmtMin(e.startMin) : 'Seharian', MX + 1, y + h / 2 + (e.endMin != null && timed ? -0.2 : 1) * f);
        if (timed && e.endMin != null) { setTxt(doc, 5.6 * f, 'normal', C.muted); doc.text('s/d ' + fmtMin(e.endMin), MX + 1, y + h / 2 + 3 * f); }
        doc.setFillColor(e.color); doc.rect(MX + 15.5, y + 1.2 * f, 0.8, h - 2.4 * f, 'F');
        drawStatusIcon(doc, e.status, MX + 18, y + (h - s) / 2, s, e.color);
        const color = e.status === 'done' ? '#8B8580' : (e.status === 'missed' ? '#B03A3A' : C.text);
        setTxt(doc, fsT, 'normal', color);
        const ty0 = y + (h - lines.length * lhh) / 2 + lhh * 0.78;
        lines.forEach((ln, i) => {
          const ty = ty0 + i * lhh;
          doc.text(ln, titleX, ty);
          if (e.status === 'done' || e.status === 'missed') {
            doc.setDrawColor(e.status === 'missed' ? C.missed : '#8B8580'); doc.setLineWidth(0.2);
            doc.line(titleX, ty - fsT * 0.3528 * 0.3, titleX + doc.getTextWidth(ln), ty - fsT * 0.3528 * 0.3);
          }
        });
        setTxt(doc, 5.6 * f, 'bold', C.muted);
        doc.text(e.label.toUpperCase(), PW - MX - 1, y + h / 2 - 0.3 * f, { align: 'right' });
        const stTxt = { done: 'Selesai', missed: 'Terlewat', pending: 'Belum', event: '' }[e.status];
        if (stTxt) {
          setTxt(doc, 6.2 * f, 'bold', e.status === 'done' ? C.done : (e.status === 'missed' ? C.missed : C.pending));
          doc.text(stTxt, PW - MX - 1, y + h / 2 + 3 * f, { align: 'right' });
        }
        doc.setDrawColor(C.line); doc.setLineWidth(0.12); doc.line(MX, y + h, PW - MX, y + h);
        y += h;
      });
      y += 3 * f;
    }

    if (libur.length) {
      section('LIBUR HARI INI');
      libur.forEach(e => {
        const rh = 6.4 * f;
        drawLiburPill(doc, MX + 1, y + rh / 2 - 1.9 * f, 3.8 * f, Math.max(3.4, 4.6 * f));
        setTxt(doc, 8.2 * f, 'normal', '#9A5B0B');
        doc.text(fitText(doc, e.title, PW - 2 * MX - 14), MX + 11 * f + 1, y + rh / 2 + 1 * f);
        doc.setDrawColor(C.line); doc.setLineWidth(0.12); doc.line(MX, y + rh, PW - MX, y + rh);
        y += rh;
      });
    }
  }

  // ═════════════════════════ ENTRY POINT ═════════════════════════
  function generate(vm, opts) {
    const J = window.jspdf && window.jspdf.jsPDF;
    if (!J) throw new Error('Library PDF (jsPDF) belum termuat. Coba refresh halaman.');
    const { mode, from, to } = opts;
    if (!from || !to || from > to) throw new Error('Rentang tanggal tidak valid.');
    const days = Math.round((parse(to) - parse(from)) / 86400000) + 1;
    if (days > 400) throw new Error('Rentang terlalu panjang (maksimal ±13 bulan per PDF).');

    const doc = new J({ orientation: 'portrait', unit: 'mm', format: 'a5' });
    const ctx = { first: true, theme: themeColor() };
    const f = parse(from), t = parse(to);

    if (mode === 'month') {
      let y = f.getFullYear(), m = f.getMonth();
      while (y < t.getFullYear() || (y === t.getFullYear() && m <= t.getMonth())) {
        renderMonth(doc, ctx, vm, y, m, from, to);
        m++; if (m > 11) { m = 0; y++; }
      }
    } else if (mode === 'week') {
      let s = addDays(f, -((f.getDay() + 6) % 7));
      while (fmt(s) <= to) { renderWeek(doc, ctx, vm, s, from, to); s = addDays(s, 7); }
    } else {
      for (let i = 0; i < days; i++) renderDay(doc, ctx, vm, fmt(addDays(f, i)));
    }

    legendAndFooter(doc);
    const name = { month: 'bulan', week: 'minggu', day: 'harian' }[mode];
    doc.save(`daily-n_${name}_${from}_sd_${to}.pdf`);
    return doc.getNumberOfPages();
  }

  return { generate, fmt, parse, addDays, MONTHS };
})();
window.DailyPdfExport = DailyPdfExport;

// ============================================================================
// DIALOG: <daily-pdf-dialog> — pilih mode & rentang tanggal
// ============================================================================
(function injectDailyPdfStyle() {
  const old = document.getElementById('dpd-style'); if (old) old.remove();
  const st = document.createElement('style');
  st.id = 'dpd-style';
  st.textContent = `
  .gcal-pdf-btn{display:inline-flex;align-items:center;gap:6px;border:1.5px solid var(--color-sand,#E8DFD8);background:#fff;color:var(--text-dark,#3D2B1F);border-radius:999px;padding:7px 14px;font-size:13px;font-weight:600;cursor:pointer;font-family:inherit;transition:all .15s;}
  .gcal-pdf-btn:hover{border-color:var(--color-terracotta,#D67B52);color:var(--color-terracotta,#D67B52);}
  .dpd-backdrop{position:fixed;inset:0;z-index:9000;background:rgba(44,38,33,.25);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;}
  .dpd-card{background:var(--bg-cream,#FDFBF7);border:1.5px solid var(--color-sand,#E8DFD8);border-radius:var(--border-radius-lg,24px);width:100%;max-width:460px;max-height:92vh;overflow-y:auto;box-shadow:var(--shadow-lg);font-family:'Outfit',sans-serif;color:var(--text-dark,#3D2B1F);}
  .dpd-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:20px 22px 8px;}
  .dpd-title{font-family:'Playfair Display',serif;font-size:21px;font-weight:700;margin:0;}
  .dpd-sub{font-size:12.5px;color:var(--text-muted,#8A7F76);margin-top:3px;}
  .dpd-x{background:none;border:none;font-size:26px;line-height:1;cursor:pointer;color:var(--text-muted,#8A7F76);padding:0 4px;}
  .dpd-x:hover{color:var(--color-terracotta,#D67B52);}
  .dpd-body{padding:10px 22px 6px;display:flex;flex-direction:column;gap:14px;}
  .dpd-lab{font-family:'Space Mono',monospace;font-size:10.5px;font-weight:700;color:var(--text-muted,#8A7F76);letter-spacing:.04em;text-transform:uppercase;margin-bottom:6px;}
  .dpd-modes{display:flex;flex-direction:column;gap:8px;}
  .dpd-mode{display:flex;align-items:center;gap:12px;padding:10px 12px;background:#fff;border:1.5px solid var(--color-sand,#E8DFD8);border-radius:12px;cursor:pointer;text-align:left;font-family:inherit;color:inherit;width:100%;}
  .dpd-mode:hover{border-color:var(--color-terracotta,#D67B52);}
  .dpd-mode.on{border-color:var(--color-terracotta,#D67B52);background:rgba(var(--color-terracotta-rgb,214,123,82),.08);}
  .dpd-mode-ico{font-size:22px;width:30px;text-align:center;}
  .dpd-mode-name{font-size:14px;font-weight:600;}
  .dpd-mode-desc{font-size:11.5px;color:var(--text-muted,#8A7F76);margin-top:1px;}
  .dpd-dates{display:grid;grid-template-columns:1fr 1fr;gap:10px;}
  .dpd-input{border:2px solid var(--color-sand,#E8DFD8);border-radius:8px;padding:9px 10px;font-size:14px;color:var(--text-dark,#3D2B1F);background:#fff;outline:none;width:100%;box-sizing:border-box;font-family:inherit;}
  .dpd-input:focus{border-color:var(--color-terracotta,#D67B52);}
  .dpd-quick{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;}
  .dpd-chip{border:1.5px solid var(--color-sand,#E8DFD8);background:#fff;color:var(--text-muted,#8A7F76);border-radius:999px;padding:4px 11px;font-size:12px;font-weight:500;cursor:pointer;font-family:inherit;}
  .dpd-chip:hover{border-color:var(--color-terracotta,#D67B52);color:var(--color-terracotta,#D67B52);}
  .dpd-info{font-size:12px;color:var(--text-muted,#8A7F76);line-height:1.55;background:#fff;border:1.5px dashed var(--color-sand,#E8DFD8);border-radius:10px;padding:9px 12px;}
  .dpd-info b{color:var(--text-dark,#3D2B1F);}
  .dpd-err{font-size:12.5px;color:#C23939;font-weight:600;}
  .dpd-legend{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:11.5px;color:var(--text-muted,#8A7F76);}
  .dpd-foot{padding:14px 22px 18px;display:flex;gap:10px;}
  .dpd-btn{flex:1;border-radius:8px;padding:11px 0;font-size:14px;font-weight:600;cursor:pointer;border:none;background:var(--color-sand,#E8DFD8);color:var(--text-dark,#3D2B1F);font-family:inherit;}
  .dpd-btn.primary{background:var(--color-terracotta,#D67B52);color:var(--bg-cream,#FDFBF7);}
  .dpd-btn:disabled{opacity:.5;cursor:not-allowed;}
  @media (max-width:480px){.dpd-backdrop{align-items:flex-end;padding:0;}.dpd-card{border-radius:var(--border-radius-lg,24px) var(--border-radius-lg,24px) 0 0;}}
  `;
  document.head.appendChild(st);
})();

const DailyPdfDialog = {
  props: {
    show:     { type: Boolean, default: false },
    view:     { type: String,  default: 'month' },   // localView: month | week | agenda
    anchor:   { type: String,  default: '' },        // tanggal acuan (localCurDate)
    selected: { type: String,  default: '' }         // localSelectedDate
  },
  emits: ['close', 'generate'],
  data() { return { mode: 'month', from: '', to: '', busy: false }; },
  computed: {
    err() {
      if (!this.from || !this.to) return 'Isi tanggal mulai dan sampai.';
      if (this.from > this.to) return 'Tanggal "dari" harus sebelum atau sama dengan "sampai".';
      if (this.nDays > 400) return 'Rentang terlalu panjang (maksimal ±13 bulan per PDF).';
      return '';
    },
    nDays() {
      if (!this.from || !this.to) return 0;
      return Math.round((DailyPdfExport.parse(this.to) - DailyPdfExport.parse(this.from)) / 86400000) + 1;
    },
    nPages() {
      if (this.err) return 0;
      const f = DailyPdfExport.parse(this.from), t = DailyPdfExport.parse(this.to);
      if (this.mode === 'day') return this.nDays;
      if (this.mode === 'month') return (t.getFullYear() - f.getFullYear()) * 12 + t.getMonth() - f.getMonth() + 1;
      const s = DailyPdfExport.addDays(f, -((f.getDay() + 6) % 7));
      return Math.floor((DailyPdfExport.parse(DailyPdfExport.fmt(t)) - s) / 86400000 / 7) + 1;
    },
    modeWord() { return { month: 'bulan', week: 'minggu', day: 'hari' }[this.mode]; }
  },
  watch: { show(v) { if (v) { this.busy = false; this.reset(); } } },
  template: `
    <div v-if="show" class="dpd-backdrop" @click.self="$emit('close')">
      <div class="dpd-card" role="dialog" aria-label="Buat PDF Daily N">
        <div class="dpd-head">
          <div>
            <h3 class="dpd-title">📄 Buat PDF</h3>
            <div class="dpd-sub">Status tugas tampil jelas: selesai, belum, terlewat, libur</div>
          </div>
          <button class="dpd-x" @click="$emit('close')" title="Tutup">&times;</button>
        </div>
        <div class="dpd-body">
          <div>
            <div class="dpd-lab">Tata letak</div>
            <div class="dpd-modes">
              <button class="dpd-mode" :class="{on: mode==='month'}" @click="setMode('month')">
                <span class="dpd-mode-ico">📆</span>
                <span><div class="dpd-mode-name">Bulan</div><div class="dpd-mode-desc">2 kolom per halaman, hemat kertas</div></span>
              </button>
              <button class="dpd-mode" :class="{on: mode==='week'}" @click="setMode('week')">
                <span class="dpd-mode-ico">📅</span>
                <span><div class="dpd-mode-name">Minggu</div><div class="dpd-mode-desc">1 minggu = 1 halaman (Senin–Minggu)</div></span>
              </button>
              <button class="dpd-mode" :class="{on: mode==='day'}" @click="setMode('day')">
                <span class="dpd-mode-ico">📋</span>
                <span><div class="dpd-mode-name">Agenda</div><div class="dpd-mode-desc">1 hari = 1 halaman (daftar + progres)</div></span>
              </button>
            </div>
          </div>
          <div>
            <div class="dpd-lab">Rentang tanggal</div>
            <div class="dpd-dates">
              <div><div class="dpd-sub" style="margin:0 0 4px;">Dari</div><input type="date" class="dpd-input" v-model="from" /></div>
              <div><div class="dpd-sub" style="margin:0 0 4px;">Sampai</div><input type="date" class="dpd-input" v-model="to" /></div>
            </div>
            <div class="dpd-quick">
              <button class="dpd-chip" @click="quick('today')">Hari ini</button>
              <button class="dpd-chip" @click="quick('week')">Minggu ini</button>
              <button class="dpd-chip" @click="quick('month')">Bulan ini</button>
              <button class="dpd-chip" @click="quick('nextmonth')">Bulan depan</button>
              <button class="dpd-chip" @click="quick('year')">Tahun ini</button>
            </div>
          </div>
          <div v-if="err" class="dpd-err">{{ err }}</div>
          <div v-else-if="mode==='month'" class="dpd-info">Ukuran <b>A5 portrait</b>, tata letak <b>2 kolom</b> per halaman. Tiap bulan minimal <b>{{ nPages }} halaman</b>; kalau tugasnya banyak, otomatis berlanjut ke halaman berikutnya. Mengikuti <b>filter agenda</b> yang sedang aktif.</div>
          <div v-else class="dpd-info">Akan jadi <b>{{ nPages }} halaman</b> ({{ modeWord }}) untuk {{ nDays }} hari. Ukuran <b>A5 portrait</b>, semua tugas dimuat di halaman yang sama (kalau padat, huruf otomatis mengecil). Mengikuti <b>filter agenda</b> yang sedang aktif.</div>
        </div>
        <div class="dpd-foot">
          <button class="dpd-btn" @click="$emit('close')">Batal</button>
          <button class="dpd-btn primary" :disabled="!!err || busy" @click="go">{{ busy ? 'Membuat PDF...' : 'Buat PDF' }}</button>
        </div>
      </div>
    </div>
  `,
  methods: {
    reset() {
      const D = DailyPdfExport, anchor = this.anchor ? D.parse(this.anchor) : new Date();
      if (this.view === 'week') {
        this.mode = 'week';
        const s = D.addDays(anchor, -((anchor.getDay() + 6) % 7));
        this.from = D.fmt(s); this.to = D.fmt(D.addDays(s, 6));
      } else if (this.view === 'agenda') {
        this.mode = 'day';
        this.from = this.to = this.selected || D.fmt(anchor);
      } else {
        this.mode = 'month';
        this.from = D.fmt(new Date(anchor.getFullYear(), anchor.getMonth(), 1, 12));
        this.to = D.fmt(new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0, 12));
      }
    },
    setMode(m) { this.mode = m; },
    quick(k) {
      const D = DailyPdfExport, n = new Date();
      n.setHours(12, 0, 0, 0);
      if (k === 'today') { this.from = this.to = D.fmt(n); }
      else if (k === 'week') { const s = D.addDays(n, -((n.getDay() + 6) % 7)); this.from = D.fmt(s); this.to = D.fmt(D.addDays(s, 6)); }
      else if (k === 'month') { this.from = D.fmt(new Date(n.getFullYear(), n.getMonth(), 1, 12)); this.to = D.fmt(new Date(n.getFullYear(), n.getMonth() + 1, 0, 12)); }
      else if (k === 'nextmonth') { this.from = D.fmt(new Date(n.getFullYear(), n.getMonth() + 1, 1, 12)); this.to = D.fmt(new Date(n.getFullYear(), n.getMonth() + 2, 0, 12)); }
      else if (k === 'year') { this.from = `${n.getFullYear()}-01-01`; this.to = `${n.getFullYear()}-12-31`; }
    },
    go() {
      if (this.err || this.busy) return;
      this.busy = true;
      // beri waktu browser menampilkan "Membuat PDF..." sebelum proses berat
      setTimeout(() => this.$emit('generate', { mode: this.mode, from: this.from, to: this.to }), 30);
    }
  }
};
window.DailyPdfDialog = DailyPdfDialog;
