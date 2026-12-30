// ============================================================================
// QUEST BANK — tempel list referensi → Gudang → tandai work / nggak work
// Data disimpan di WorkspaceStorage, key: quest_bank_data
// ============================================================================
const QB_KEY = 'quest_bank_data';

// Tanggal tiap tugas Daily N: { idTugas: 'YYYY-MM-DD' }
function qbTaskDates() {
  try {
    const list = JSON.parse(WorkspaceStorage.getItem('ws_manual_notifs') || '[]');
    return Object.fromEntries(list.map(m => [m.id, m.date]));
  } catch (e) { return {}; }
}

// Catat bahwa sebuah quest sudah dijadikan tugas di Daily N
function qbRecordUse(questId, taskId) {
  try {
    const data = JSON.parse(WorkspaceStorage.getItem(QB_KEY) || 'null');
    const card = data && data.cards.find(c => c.id === questId);
    if (!card) return;
    card.used = card.used || [];
    if (!card.used.includes(taskId)) card.used.push(taskId);
    card.usedDates = card.usedDates || {};
    card.usedDates[taskId] = qbTaskDates()[taskId] || '';
    WorkspaceStorage.setItem(QB_KEY, JSON.stringify(data));
  } catch (e) { console.warn('[QuestBank] gagal mencatat pemakaian', e); }
}

// Pemilih judul dari Quest Bank, dipakai di popup pengingat Daily N
const QuestPicker = {
  props: { reminder: { type: Object, required: true } },
  template: `
  <div class="qp">
    <div v-if="reminder.questId" class="qp-linked">
      <span>Dari Quest Bank</span>
      <button type="button" @click="reminder.questId = ''" aria-label="Lepas dari quest">×</button>
    </div>
    <button v-else-if="cards.length" type="button" class="qp-toggle" :aria-expanded="open" @click="toggle">{{ open ? 'Tutup' : 'Ambil dari Quest Bank' }}</button>
    <div v-if="open && !reminder.questId" class="qp-panel">
      <input class="qp-search" v-model="search" placeholder="Cari quest..." aria-label="Cari quest" />
      <ul>
        <li v-for="c in visible" :key="c.id">
          <button type="button" @click="pick(c)">
            <span>{{ c.text }}</span>
            <small v-if="c.used && c.used.length">{{ c.used.length }}×</small>
          </button>
        </li>
        <li v-if="!visible.length" class="qp-none">Nggak ketemu.</li>
      </ul>
    </div>
  </div>`,
  data() { return { open: false, search: '', cards: [] }; },
  // Form dibuka ulang dengan objek baru → tutup lagi daftarnya
  watch: { reminder() { this.open = false; this.search = ''; this.load(); } },
  async created() { await globalThis._workspaceStorageReady; this.load(); },
  computed: {
    visible() {
      const q = this.search.trim().toLowerCase();
      return this.cards.filter(c => !q || c.text.toLowerCase().includes(q));
    },
  },
  methods: {
    load() {
      try {
        const data = JSON.parse(WorkspaceStorage.getItem(QB_KEY) || 'null');
        // Yang "work" tampil duluan, yang "nggak work" tidak ditawarkan
        this.cards = ((data && data.cards) || []).filter(c => c.verdict !== 'nope')
          .sort((a, b) => (b.verdict === 'work') - (a.verdict === 'work'));
      } catch (e) { this.cards = []; }
    },
    toggle() { if (!this.open) this.load(); this.open = !this.open; },
    pick(card) {
      this.reminder.title = card.text.slice(0, 60);
      // Judul dibatasi 60 huruf, teks lengkapnya disimpan di keterangan
      if (card.text.length > 60 && !this.reminder.subtitle) this.reminder.subtitle = card.text;
      this.reminder.questId = card.id;
      this.open = false; this.search = '';
    },
  },
};

const QuestBank = {
  template: `
  <div class="qb">
    <header class="qb-head">
      <h2>Quest Bank</h2>
      <button type="button" class="qb-add" @click="openForm">+ Tambah list</button>
    </header>

    <teleport to="body">
      <div v-if="showForm" class="qb qb-overlay" @click.self="closeForm" @keydown.esc="closeForm">
        <form class="qb-modal" role="dialog" aria-modal="true" aria-label="Tambah list" @submit.prevent="addList">
          <div class="qb-row">
            <strong>Tambah list</strong>
            <button type="button" class="qb-x" @click="closeForm" aria-label="Tutup">×</button>
          </div>
          <input ref="nameInput" class="form-input" v-model="form.name" @change="fillLink" list="qb-names" placeholder="Nama koleksi, cth. 27 Habits" aria-label="Nama koleksi" />
          <datalist id="qb-names"><option v-for="c in data.collections" :key="c.id" :value="c.name"></option></datalist>
          <input class="form-input" v-model="form.link" inputmode="url" placeholder="Link sumber (opsional)" aria-label="Link sumber" />
          <textarea class="form-input" rows="7" v-model="form.text" placeholder="Tempel list di sini, satu baris satu kartu" aria-label="List"></textarea>
          <div class="qb-row">
            <label class="qb-check"><input type="checkbox" v-model="form.comma" /> Pisah pakai koma</label>
            <button type="submit" class="qb-add" :disabled="!parsed.length || !form.name.trim()">Simpan{{ parsed.length ? ' ' + parsed.length + ' kartu' : '' }}</button>
          </div>
        </form>
      </div>
    </teleport>
    <p v-if="message" class="qb-msg" role="status">{{ message }}</p>

    <p v-if="!data.cards.length" class="qb-empty">Gudang masih kosong. Klik "+ Tambah list" buat mulai.</p>

    <template v-if="data.cards.length">
      <nav class="qb-tabs" aria-label="Koleksi">
        <button type="button" :class="{ on: active === 'all' }" @click="active = 'all'">Semua</button>
        <button type="button" v-for="c in data.collections" :key="c.id" :class="{ on: active === c.id }" @click="active = c.id">{{ c.name }}</button>
      </nav>

      <section class="qb-panel">
        <div v-if="current" class="qb-source">
          <a v-if="safeLink(current.link)" :href="safeLink(current.link)" target="_blank" rel="noopener noreferrer">🔗 {{ current.link }}</a>
          <button type="button" @click="editLink">{{ current.link ? 'Ubah' : '+ Link sumber' }}</button>
        </div>
        <div class="qb-progress">
          <div class="qb-stats">
            <div><b>{{ stats(active).used }}<i>/{{ stats(active).total }}</i></b><span>dipakai</span></div>
            <div><b>{{ stats(active).work }}</b><span>work</span></div>
            <div><b>{{ stats(active).nope }}</b><span>nggak</span></div>
            <div><b>{{ stats(active).total - stats(active).tried }}</b><span>belum dinilai</span></div>
          </div>
          <div class="qb-bar"><i class="w" :style="{ width: stats(active).workPct + '%' }"></i><i class="n" :style="{ width: stats(active).nopePct + '%' }"></i></div>
          <button v-if="history.length" type="button" class="qb-hist-toggle" :aria-expanded="showHistory" @click="showHistory = !showHistory">{{ showHistory ? 'Tutup riwayat' : 'Riwayat dipakai' }}</button>
          <ul v-if="showHistory && history.length" class="qb-hist">
            <li v-for="h in history" :key="h.key">
              <time>{{ fmtDate(h.date) }}</time>
              <span>{{ h.text }}</span>
              <em :class="h.verdict">{{ h.verdict === 'work' ? 'Work' : h.verdict === 'nope' ? 'Nggak' : 'Belum dinilai' }}</em>
            </li>
          </ul>
        </div>

        <div class="qb-row qb-tools">
          <div class="qb-filters">
            <button type="button" v-for="f in filters" :key="f.key" :class="{ on: filter === f.key }" @click="filter = f.key">{{ f.label }}</button>
          </div>
          <input class="qb-search" v-model="search" placeholder="Cari..." aria-label="Cari kartu" />
        </div>

        <p v-if="!visible.length" class="qb-empty">Belum ada kartu di sini.</p>
        <ul class="qb-list">
          <li v-for="card in visible" :key="card.id" :class="card.verdict">
            <div class="qb-text">
              <span>{{ card.text }}</span>
              <small v-if="active === 'all'">{{ collectionName(card.collectionId) }}</small>
              <small v-if="openCard === card.id && usesOf(card).length">Dipakai: {{ usesOf(card).map(u => fmtDate(u.date)).join(', ') }}</small>
              <input v-if="card.verdict" class="qb-note" :value="card.note" @change="setNote(card, $event.target.value)" placeholder="+ catatan" aria-label="Catatan singkat" />
            </div>
            <button type="button" class="qb-v qb-work" :class="{ on: card.verdict === 'work' }" :aria-pressed="card.verdict === 'work'" @click="setVerdict(card, 'work')" title="Work buat aku">✓ Work</button>
            <button type="button" class="qb-v qb-nope" :class="{ on: card.verdict === 'nope' }" :aria-pressed="card.verdict === 'nope'" @click="setVerdict(card, 'nope')" title="Nggak work">✕ Nggak</button>
            <button type="button" class="qb-x" @click="removeCard(card)" aria-label="Hapus kartu">×</button>
            <span class="qb-slot">
              <button v-if="usesOf(card).length" type="button" class="qb-count" :aria-expanded="openCard === card.id" :aria-label="'Dipakai ' + usesOf(card).length + ' kali, lihat tanggal'" @click="openCard = openCard === card.id ? '' : card.id">{{ usesOf(card).length }}</button>
            </span>
          </li>
        </ul>
      </section>
      <button v-if="active !== 'all'" type="button" class="qb-link" @click="removeCollection">Hapus koleksi ini</button>
    </template>
  </div>`,
  data() {
    return {
      data: { collections: [], cards: [] },
      form: { name: '', link: '', text: '', comma: false },
      active: 'all', filter: 'all', search: '', message: '', ready: false, showForm: false, showHistory: false, openCard: '', taskDates: {},
      filters: [
        { key: 'all', label: 'Semua' }, { key: 'new', label: 'Belum' },
        { key: 'work', label: 'Work' }, { key: 'nope', label: 'Nggak' },
      ],
    };
  },
  computed: {
    history() {
      return this.data.cards
        .filter(c => this.active === 'all' || c.collectionId === this.active)
        .flatMap(c => this.usesOf(c).map(u => ({ key: c.id + u.id, date: u.date, text: c.text, verdict: c.verdict })))
        .sort((a, b) => b.date.localeCompare(a.date));
    },
    current() { return this.data.collections.find(c => c.id === this.active); },
    parsed() {
      const splitter = this.form.comma ? /[\n,;]+/ : /\n+/;
      // Buang penomoran/bullet di depan, tapi angka biasa ("5 menit jalan") tetap aman
      return this.form.text.split(splitter)
        .map(s => s.replace(/^\s*(?:\d{1,3}[.)](?=\s|\D)|[-*•▪◦☐✓✔])\s*/, '').trim())
        .filter(Boolean);
    },
    visible() {
      const q = this.search.trim().toLowerCase();
      return this.data.cards.filter(c =>
        (this.active === 'all' || c.collectionId === this.active) &&
        (this.filter === 'all' || (this.filter === 'new' ? !c.verdict : c.verdict === this.filter)) &&
        (!q || c.text.toLowerCase().includes(q)));
    },
  },
  async created() {
    await globalThis._workspaceStorageReady;
    try {
      const saved = JSON.parse(WorkspaceStorage.getItem(QB_KEY) || 'null');
      if (saved && Array.isArray(saved.cards) && Array.isArray(saved.collections)) this.data = saved;
      this.ready = true;
      this.taskDates = qbTaskDates();
    } catch (e) {
      // Data rusak: jangan ditimpa dengan data kosong
      this.message = 'Data Quest Bank gagal dibaca, jadi belum bisa disimpan. Coba refresh.';
    }
  },
  methods: {
    openForm() {
      const c = this.current;
      // Kalau lagi buka satu koleksi, isi otomatis; tapi jangan timpa ketikan yang belum disimpan
      if (c && !this.form.text) { this.form.name = c.name; this.form.link = c.link || ''; }
      this.message = ''; this.showForm = true;
      this.$nextTick(() => this.$refs.nameInput && this.$refs.nameInput.focus());
    },
    closeForm() { this.showForm = false; },
    fillLink() {
      const c = this.data.collections.find(x => x.name.toLowerCase() === this.form.name.trim().toLowerCase());
      this.form.link = c ? c.link || '' : '';
    },
    // Hanya http/https yang boleh jadi link
    safeLink(v) {
      const t = (v || '').trim();
      if (!t) return '';
      try {
        const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : 'https://' + t);
        return ['http:', 'https:'].includes(u.protocol) ? u.href : '';
      } catch (e) { return ''; }
    },
    editLink() {
      const v = prompt('Link sumber untuk "' + this.current.name + '"', this.current.link || '');
      if (v === null) return;
      if (v.trim() && !this.safeLink(v)) return alert('Link-nya belum valid.');
      this.current.link = v.trim();
      this.save();
    },
    save() { if (this.ready) WorkspaceStorage.setItem(QB_KEY, JSON.stringify(this.data)); },
    uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); },
    addList() {
      const name = this.form.name.trim();
      if (!this.ready || !name || !this.parsed.length) return;
      const link = this.form.link.trim();
      if (link && !this.safeLink(link)) return alert('Link sumbernya belum valid.');
      let col = this.data.collections.find(c => c.name.toLowerCase() === name.toLowerCase());
      if (!col) { col = { id: this.uid(), name }; this.data.collections.push(col); }
      if (link) col.link = link;
      const seen = new Set(this.data.cards.filter(c => c.collectionId === col.id).map(c => c.text.toLowerCase()));
      let added = 0, skipped = 0;
      this.parsed.forEach(text => {
        if (seen.has(text.toLowerCase())) { skipped++; return; }
        seen.add(text.toLowerCase());
        this.data.cards.push({ id: this.uid(), collectionId: col.id, text, verdict: '', note: '', triedAt: null });
        added++;
      });
      this.save();
      this.message = added + ' kartu masuk ke "' + col.name + '"' + (skipped ? ', ' + skipped + ' dobel dilewati.' : '.');
      this.form.text = ''; this.form.name = ''; this.form.link = '';
      this.showForm = false;
      this.active = col.id; this.filter = 'all'; this.search = '';
    },
    stats(id) {
      const list = id === 'all' ? this.data.cards : this.data.cards.filter(c => c.collectionId === id);
      const work = list.filter(c => c.verdict === 'work').length;
      const nope = list.filter(c => c.verdict === 'nope').length;
      const pct = n => (list.length ? (n / list.length) * 100 : 0);
      return { used: list.filter(c => c.used && c.used.length).length, total: list.length, work, nope, tried: work + nope, workPct: pct(work), nopePct: pct(nope) };
    },
    // Tanggal terbaru dari tugasnya; kalau tugas sudah dihapus, pakai tanggal saat dicatat
    usesOf(card) {
      return (card.used || []).map(id => ({ id, date: this.taskDates[id] || (card.usedDates || {})[id] || '' }));
    },
    fmtDate(d) {
      if (!d) return 'tanpa tanggal';
      const [y, m, day] = d.split('-').map(Number);
      return new Date(y, m - 1, day).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    },
    collectionName(id) { return (this.data.collections.find(c => c.id === id) || {}).name || ''; },
    // Klik tombol yang sama sekali lagi = batalkan
    setVerdict(card, v) {
      card.verdict = card.verdict === v ? '' : v;
      card.triedAt = card.verdict ? new Date().toISOString() : null;
      this.save();
    },
    setNote(card, note) { card.note = note.trim(); this.save(); },
    removeCard(card) {
      if (!confirm('Hapus kartu "' + card.text + '"?')) return;
      this.data.cards = this.data.cards.filter(c => c.id !== card.id);
      this.save();
    },
    removeCollection() {
      if (!confirm('Hapus koleksi "' + this.collectionName(this.active) + '" beserta semua kartunya?')) return;
      this.data.cards = this.data.cards.filter(c => c.collectionId !== this.active);
      this.data.collections = this.data.collections.filter(c => c.id !== this.active);
      this.active = 'all';
      this.save();
    },
  },
};

(function () {
  const style = document.createElement('style');
  style.textContent = `
  .qb{color:var(--text-dark);max-width:720px;margin:0 auto}
  .qb button,.qb input,.qb textarea{font-family:inherit}
  .qb button{cursor:pointer}
  .qb-row{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
  .qb-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px} .qb-head h2{margin:0;font-size:22px}
  .qb.qb-overlay{position:fixed;inset:0;max-width:none;margin:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(44,38,33,.45)}
  .qb-modal{width:100%;max-width:460px;max-height:100%;overflow:auto;display:flex;flex-direction:column;gap:10px;background:var(--bg-card);border-radius:18px;padding:18px;box-shadow:0 20px 50px rgba(0,0,0,.2)}
  .qb-modal textarea{resize:vertical}
  .qb-source{display:flex;align-items:center;gap:10px;margin-bottom:12px;font-size:12.5px}
  .qb-source a{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--color-terracotta);font-weight:600}
  .qb-source button{flex:none;border:0;background:none;color:var(--text-muted);font-size:11.5px;text-decoration:underline;padding:0}
  .qb-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;text-align:center}
  .qb-stats div{display:flex;flex-direction:column;background:var(--bg-cream);border-radius:12px;padding:8px 4px}
  .qb-stats b{font-size:18px} .qb-stats b i{font-style:normal;font-size:12px;color:var(--text-muted)} .qb-stats span{font-size:11px!important}
  .qb .qb-hist-toggle{border:0;background:none;padding:6px 0 0;font-size:11.5px;font-weight:600;color:var(--color-terracotta);min-height:0!important}
  .qb-hist{list-style:none;margin:6px 0 0;padding:0;max-height:180px;overflow:auto}
  .qb-hist li{display:flex;gap:10px;align-items:baseline;padding:4px 0;font-size:12px} .qb-hist time{flex:none;width:84px;color:var(--text-muted)} .qb-hist span{flex:1;min-width:0;overflow-wrap:anywhere;color:var(--text-dark);font-size:12px!important}
  .qb-hist em{font-style:normal;font-size:11px;font-weight:700;color:var(--text-muted)} .qb-hist em.work{color:var(--color-sage)} .qb-hist em.nope{color:var(--color-terracotta)}
  .qb-slot{flex:none;width:28px;display:flex;justify-content:center}
  .qb .qb-count{width:26px;height:26px;min-width:0!important;min-height:0!important;padding:0;border:0;border-radius:50%;background:var(--color-terracotta);color:#fff;font-size:12px;font-weight:700;line-height:26px}
  .qp{margin-top:4px}
  .qp button{font-family:inherit;cursor:pointer;min-height:0!important}
  .qp-toggle{border:0;background:none;padding:2px 0;font-size:11.5px;font-weight:600;color:var(--color-terracotta)}
  .qp-linked{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--text-muted)} .qp-linked button{border:0;background:none;color:var(--text-muted);min-width:0!important;padding:0 4px;font-size:14px}
  .qp-panel{margin-top:4px;border:1px solid var(--color-sand);border-radius:10px;background:var(--bg-card);overflow:hidden}
  .qp .qp-panel input.qp-search{width:100%;box-sizing:border-box;border:0;border-bottom:1px solid var(--color-sand);border-radius:0;background:none;color:var(--text-dark);padding:8px 10px;font-size:13px}
  .qp ul{list-style:none;margin:0;padding:0;max-height:180px;overflow:auto}
  .qp li button{width:100%;display:flex;justify-content:space-between;gap:8px;align-items:center;border:0;background:none;color:var(--text-dark);text-align:left;padding:8px 10px;font-size:13px}
  .qp li button:hover,.qp li button:focus-visible{background:var(--bg-cream)}
  .qp li small{color:var(--color-terracotta);font-weight:700} .qp-none{padding:8px 10px;font-size:12px;color:var(--text-muted)}
  .qb-add{border:0;border-radius:999px;background:var(--color-terracotta);color:#fff;padding:8px 16px;font-size:12.5px;font-weight:700} .qb-add:disabled{opacity:.45;cursor:not-allowed}
  .qb-check{display:flex;gap:6px;align-items:center;font-size:12px;color:var(--text-muted)}
  .qb-msg{margin:0 0 10px;font-size:12px;color:var(--text-muted)}
  .qb-tabs{display:flex;gap:6px;overflow-x:auto;margin-bottom:10px;padding-bottom:2px}
  .qb-tabs button{white-space:nowrap;border:1px solid var(--color-sand);background:var(--bg-card);color:var(--text-dark);border-radius:999px;padding:6px 14px;font-size:12.5px;font-weight:600}
  .qb-tabs button.on{background:var(--text-dark);border-color:var(--text-dark);color:var(--bg-card)}
  .qb-panel{background:var(--bg-card);border:1px solid var(--color-sand);border-radius:18px;padding:16px}
  .qb-progress strong{font-size:13.5px} .qb-progress span{font-size:12px;color:var(--text-muted)}
  .qb-bar{display:flex;height:6px;margin-top:8px;border-radius:6px;overflow:hidden;background:var(--color-sand)} .qb-bar i{transition:width .3s} .qb-bar .w{background:var(--color-sage)} .qb-bar .n{background:var(--color-terracotta)}
  .qb-tools{margin-top:14px;padding-bottom:10px;border-bottom:1px solid var(--color-sand)}
  .qb-filters{display:flex;flex-wrap:wrap;gap:2px} .qb-filters button{border:0;background:none;color:var(--text-muted);border-radius:8px;padding:5px 9px;font-size:12px;font-weight:600} .qb-filters button.on{background:var(--bg-cream);color:var(--text-dark)}
  .qb-search{width:130px;border:1px solid var(--color-sand);border-radius:8px;background:var(--bg-cream);color:var(--text-dark);padding:5px 10px;font-size:12px}
  .qb-list{list-style:none;margin:0;padding:0}
  .qb-list li{display:flex;align-items:center;gap:6px;padding:10px 0;border-bottom:1px solid var(--color-sand)} .qb-list li:last-child{border-bottom:0;padding-bottom:0}
  .qb-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;font-size:13.5px;overflow-wrap:anywhere} .qb-text small{font-size:11px;color:var(--text-muted)}
  .qb-note{border:0;background:none;padding:0;font-size:12px;color:var(--text-muted);width:100%}
  .qb-v{flex:none;border:1px solid var(--color-sand);background:none;color:var(--text-muted);border-radius:999px;padding:5px 11px;font-size:11.5px;font-weight:700;white-space:nowrap}
  .qb-work.on{background:var(--color-sage);border-color:var(--color-sage);color:#1f2a10} .qb-nope.on{background:var(--color-terracotta);border-color:var(--color-terracotta);color:#fff}
  .qb-x{border:0;background:none;color:var(--text-muted);font-size:17px;line-height:1;padding:4px;opacity:.5}
  .qb-link{display:block;margin:10px auto 0;border:0;background:none;color:var(--text-muted);font-size:11.5px;text-decoration:underline}
  .qb-empty{text-align:center;color:var(--text-muted);font-size:13px;padding:20px 0 4px;margin:0}
  @media (max-width:520px){
    .qb .qb-filters button,.qb .qb-v,.qb .qb-tabs button,.qb .qb-add{min-height:34px!important}
    .qb .qb-filters{width:100%;flex-wrap:nowrap;justify-content:space-between} .qb .qb-filters button{padding:5px 6px;white-space:nowrap}
    .qb .qb-search{width:100%;min-height:36px!important;height:36px}
    .qb .qb-list input.qb-note{min-height:0!important;height:22px!important;padding:0!important;border:0!important;background:none!important;box-shadow:none!important;margin:0;font-size:16px!important}
    .qb .qb-x,.qb .qb-source button{min-height:0!important;min-width:0!important}
    .qb .qb-list li{flex-wrap:wrap}.qb .qb-text{flex-basis:100%}.qb .qb-x{margin-left:auto}}`;
  document.head.appendChild(style);
})();
