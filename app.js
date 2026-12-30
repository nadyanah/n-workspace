// ============================================================================
// LOGIKA UTAMA APLIKASI VUE 3 (app.js)
// ============================================================================
// Berfungsi untuk mengelola navigasi halaman, state global bulan (untuk Habit Tracker 
// & Kalender), koordinat drag-and-drop benda di meja, serta memuat pengaturan ikon.
// Semua data otomatis tersimpan di penyimpanan lokal browser Anda (localStorage).
// Sangat sederhana, tanpa kompilasi rumit, sehingga Anda bisa langsung edit file ini!

    const { createApp, ref, reactive, onMounted } = Vue;

// ============================================================================
// MEJA RAPI: nama di bawah ikon, ikon dikelompokkan.
// Hanya MEMBACA data (posisi ikon lama tidak ditulis ulang).
// ============================================================================
const KELOMPOK_MEJA = [
  ['harian', 'Harian', ['googleCalendar', 'habitTracker', 'dailyNutrition']],
  ['karier', 'Karier', ['jobLogbook', 'careerFoundation', 'interviewPractice']],
  ['konten', 'Karya & Impian', ['contentTracker', 'financialTracker', 'bucketList', 'inspirationBoard', 'questBank']],
];
// Ikon halaman tambahan di meja (tidak ditulis ke storage)
const IKON_BARU = {
  googleCalendar: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20100%22%3E%3Cellipse%20cx%3D%2250%22%20cy%3D%2291%22%20rx%3D%2232%22%20ry%3D%225%22%20fill%3D%22%233D2E22%22%20opacity%3D%22.1%22/%3E%3Crect%20x%3D%2216%22%20y%3D%2220%22%20width%3D%2268%22%20height%3D%2265%22%20rx%3D%228%22%20fill%3D%22%23F4EFEA%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M16%2040V28a8%208%200%200%201%208-8h52a8%208%200%200%201%208%208v12z%22%20fill%3D%22%23D67B52%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2229%22%20y%3D%2211%22%20width%3D%228%22%20height%3D%2218%22%20rx%3D%224%22%20fill%3D%22%23E3B55B%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2263%22%20y%3D%2211%22%20width%3D%228%22%20height%3D%2218%22%20rx%3D%224%22%20fill%3D%22%23E3B55B%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2227%22%20y%3D%2248%22%20width%3D%2211%22%20height%3D%2210%22%20rx%3D%223%22%20fill%3D%22%23FEFAE0%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2227%22%20y%3D%2264%22%20width%3D%2211%22%20height%3D%2210%22%20rx%3D%223%22%20fill%3D%22%23FEFAE0%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2244%22%20y%3D%2248%22%20width%3D%2211%22%20height%3D%2210%22%20rx%3D%223%22%20fill%3D%22%23FEFAE0%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2244%22%20y%3D%2264%22%20width%3D%2211%22%20height%3D%2210%22%20rx%3D%223%22%20fill%3D%22%23FEFAE0%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2261%22%20y%3D%2248%22%20width%3D%2211%22%20height%3D%2210%22%20rx%3D%223%22%20fill%3D%22%23FEFAE0%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2261%22%20y%3D%2264%22%20width%3D%2211%22%20height%3D%2210%22%20rx%3D%223%22%20fill%3D%22%23606C38%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3C/svg%3E',
  habitTracker: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20100%22%3E%3Cellipse%20cx%3D%2250%22%20cy%3D%2291%22%20rx%3D%2232%22%20ry%3D%225%22%20fill%3D%22%233D2E22%22%20opacity%3D%22.1%22/%3E%3Cpath%20d%3D%22M31%2060h38l-5%2026H36z%22%20fill%3D%22%23D67B52%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2227%22%20y%3D%2253%22%20width%3D%2246%22%20height%3D%2211%22%20rx%3D%224%22%20fill%3D%22%23E8B4A0%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M50%2053V30%22%20fill%3D%22none%22%20stroke%3D%22%23606C38%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M50%2042C34%2044%2024%2035%2024%2022c15-2%2026%207%2026%2020z%22%20fill%3D%22%23B7C09A%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M50%2034c-1-14%209-23%2026-22%201%2015-11%2024-26%2022z%22%20fill%3D%22%23606C38%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3C/svg%3E',
  dailyNutrition: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20100%22%3E%3Cellipse%20cx%3D%2250%22%20cy%3D%2291%22%20rx%3D%2232%22%20ry%3D%225%22%20fill%3D%22%233D2E22%22%20opacity%3D%22.1%22/%3E%3Ccircle%20cx%3D%2250%22%20cy%3D%2231%22%20r%3D%2218%22%20fill%3D%22%23E3B55B%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2242%22%20y%3D%2247%22%20width%3D%2216%22%20height%3D%2210%22%20rx%3D%223%22%20fill%3D%22%23C99A6B%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M45%2047V36l-4-6M55%2047V36l4-6M45%2036h10%22%20fill%3D%22none%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M22%2031h6M72%2031h6M27%2011l5%205M73%2011l-5%205M50%204v4%22%20fill%3D%22none%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M10%2060c15-6%2029-4%2040%205%2011-9%2025-11%2040-5v24c-15-5-29-3-40%204-11-7-25-9-40-4z%22%20fill%3D%22%23D67B52%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M15%2057c14-4%2026-1%2035%207v18c-10-7-22-9-35-6z%22%20fill%3D%22%23F4EFEA%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M85%2057c-14-4-26-1-35%207v18c10-7%2022-9%2035-6z%22%20fill%3D%22%23F4EFEA%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M22%2065c7-1%2014%200%2020%204M78%2065c-7-1-14%200-20%204%22%20fill%3D%22none%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22/%3E%3C/svg%3E',
  jobLogbook: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20100%22%3E%3Cellipse%20cx%3D%2250%22%20cy%3D%2291%22%20rx%3D%2232%22%20ry%3D%225%22%20fill%3D%22%233D2E22%22%20opacity%3D%22.1%22/%3E%3Crect%20x%3D%2224%22%20y%3D%2214%22%20width%3D%2256%22%20height%3D%2272%22%20rx%3D%228%22%20fill%3D%22%23606C38%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2231%22%20y%3D%2214%22%20width%3D%2249%22%20height%3D%2266%22%20rx%3D%226%22%20fill%3D%22%23B7C09A%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2240%22%20y%3D%2226%22%20width%3D%2231%22%20height%3D%2218%22%20rx%3D%223%22%20fill%3D%22%23FEFAE0%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M46%2033h19M46%2038h12%22%20fill%3D%22none%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M20%2030h10M20%2046h10M20%2062h10%22%20fill%3D%22none%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M62%2014h10v46l-5-6-5%206z%22%20fill%3D%22%23C84B31%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3C/svg%3E',
  careerFoundation: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20100%22%3E%3Cellipse%20cx%3D%2250%22%20cy%3D%2291%22%20rx%3D%2232%22%20ry%3D%225%22%20fill%3D%22%233D2E22%22%20opacity%3D%22.1%22/%3E%3Cpath%20d%3D%22M38%2031v-8a5%205%200%200%201%205-5h14a5%205%200%200%201%205%205v8%22%20fill%3D%22none%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2214%22%20y%3D%2230%22%20width%3D%2272%22%20height%3D%2254%22%20rx%3D%228%22%20fill%3D%22%23D67B52%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M14%2038a8%208%200%200%201%208-8h56a8%208%200%200%201%208%208v13L50%2062%2014%2051z%22%20fill%3D%22%23C99A6B%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2242%22%20y%3D%2254%22%20width%3D%2216%22%20height%3D%2214%22%20rx%3D%223%22%20fill%3D%22%23E3B55B%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3C/svg%3E',
  interviewPractice: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20100%22%3E%3Cellipse%20cx%3D%2250%22%20cy%3D%2291%22%20rx%3D%2232%22%20ry%3D%225%22%20fill%3D%22%233D2E22%22%20opacity%3D%22.1%22/%3E%3Cpath%20d%3D%22M28%2044v5a22%2022%200%200%200%2044%200v-5M50%2071v13M35%2084h30%22%20fill%3D%22none%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2236%22%20y%3D%2211%22%20width%3D%2228%22%20height%3D%2250%22%20rx%3D%2214%22%20fill%3D%22%23E8B4A0%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M37%2027h9M37%2037h9M63%2027h-9M63%2037h-9%22%20fill%3D%22none%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2236%22%20y%3D%2245%22%20width%3D%2228%22%20height%3D%227%22%20rx%3D%222%22%20fill%3D%22%23C84B31%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3C/svg%3E',
  contentTracker: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20100%22%3E%3Cellipse%20cx%3D%2250%22%20cy%3D%2291%22%20rx%3D%2232%22%20ry%3D%225%22%20fill%3D%22%233D2E22%22%20opacity%3D%22.1%22/%3E%3Crect%20x%3D%2215%22%20y%3D%2218%22%20width%3D%2270%22%20height%3D%2249%22%20rx%3D%228%22%20fill%3D%22%23F4EFEA%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2222%22%20y%3D%2225%22%20width%3D%2256%22%20height%3D%2235%22%20rx%3D%223%22%20fill%3D%22%23E8B4A0%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M43%2033l18%2010-18%2010z%22%20fill%3D%22%23FEFAE0%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M8%2070h84l-4%209a5%205%200%200%201-4%203H16a5%205%200%200%201-4-3z%22%20fill%3D%22%23D67B52%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M42%2074h16%22%20fill%3D%22none%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22/%3E%3C/svg%3E',
  financialTracker: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20100%22%3E%3Cellipse%20cx%3D%2250%22%20cy%3D%2291%22%20rx%3D%2232%22%20ry%3D%225%22%20fill%3D%22%233D2E22%22%20opacity%3D%22.1%22/%3E%3Cpath%20d%3D%22M25%2034l42-17%2010%2022z%22%20fill%3D%22%23B7C09A%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2214%22%20y%3D%2232%22%20width%3D%2272%22%20height%3D%2252%22%20rx%3D%228%22%20fill%3D%22%23606C38%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Crect%20x%3D%2258%22%20y%3D%2248%22%20width%3D%2232%22%20height%3D%2222%22%20rx%3D%227%22%20fill%3D%22%23D67B52%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Ccircle%20cx%3D%2269%22%20cy%3D%2259%22%20r%3D%224%22%20fill%3D%22%23FEFAE0%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Ccircle%20cx%3D%2227%22%20cy%3D%2222%22%20r%3D%2211%22%20fill%3D%22%23E3B55B%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M27%2017v10%22%20fill%3D%22none%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22/%3E%3C/svg%3E',
};
const IKON_TAMBAHAN = {
  questBank: { label: 'Quest Bank', customUrl: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20100%22%3E%3Cellipse%20cx%3D%2250%22%20cy%3D%2291%22%20rx%3D%2234%22%20ry%3D%225%22%20fill%3D%22%234A3F35%22%20opacity%3D%22.12%22/%3E%3Cpath%20d%3D%22M10%2031L36%2022V76L10%2085z%22%20fill%3D%22%23B5BD98%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22/%3E%3Cpath%20d%3D%22M36%2022L64%2031V85L36%2076z%22%20fill%3D%22%23F4EFEA%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22/%3E%3Cpath%20d%3D%22M64%2031L90%2022V76L64%2085z%22%20fill%3D%22%23C99A6B%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22/%3E%3Cpath%20d%3D%22M19%2072C20%2055%2040%2070%2045%2056S54%2042%2074%2049%22%20fill%3D%22none%22%20stroke%3D%22%23D67B52%22%20stroke-width%3D%223.5%22%20stroke-linecap%3D%22round%22%20stroke-dasharray%3D%221%207%22/%3E%3Ccircle%20cx%3D%2219%22%20cy%3D%2273%22%20r%3D%224.5%22%20fill%3D%22%23E3B55B%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22/%3E%3Cpath%20d%3D%22M74%2050V13%22%20fill%3D%22none%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22/%3E%3Cpath%20d%3D%22M74%2013L55%2020L74%2028z%22%20fill%3D%22%23D67B52%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22/%3E%3Ccircle%20cx%3D%2274%22%20cy%3D%2250%22%20r%3D%223.5%22%20fill%3D%22%23D67B52%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linejoin%3D%22round%22%20stroke-linecap%3D%22round%22/%3E%3Cpath%20d%3D%22M28%204L30.4%209.6L36%2012L30.4%2014.4L28%2020L25.6%2014.4L20%2012L25.6%209.6z%22%20fill%3D%22%23E3B55B%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%221.8%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M89%203L90.8%207.2L95%209L90.8%2010.8L89%2015L87.2%2010.8L83%209L87.2%207.2z%22%20fill%3D%22%23E3B55B%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%221.8%22%20stroke-linejoin%3D%22round%22/%3E%3Cpath%20d%3D%22M52%2061L53.8%2065.2L58%2067L53.8%2068.8L52%2073L50.2%2068.8L46%2067L50.2%2065.2z%22%20fill%3D%22%23E3B55B%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%221.8%22%20stroke-linejoin%3D%22round%22/%3E%3C/svg%3E' },
  bucketList: { label: 'Bucket List', customUrl: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20100%22%3E%3Cellipse%20cx%3D%2250%22%20cy%3D%2291%22%20rx%3D%2232%22%20ry%3D%225%22%20fill%3D%22%233D2E22%22%20opacity%3D%22.1%22/%3E%3Crect%20x%3D%2222%22%20y%3D%2216%22%20width%3D%2256%22%20height%3D%2270%22%20rx%3D%228%22%20fill%3D%22%23D67B52%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22/%3E%3Crect%20x%3D%2227%22%20y%3D%2224%22%20width%3D%2246%22%20height%3D%2257%22%20rx%3D%224%22%20fill%3D%22%23F4EFEA%22/%3E%3Crect%20x%3D%2238%22%20y%3D%2210%22%20width%3D%2224%22%20height%3D%2214%22%20rx%3D%224%22%20fill%3D%22%23606C38%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22/%3E%3Crect%20x%3D%2231%22%20y%3D%2234%22%20width%3D%229%22%20height%3D%229%22%20rx%3D%222%22%20fill%3D%22%23FEFAE0%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222%22/%3E%3Cpath%20d%3D%22M48%2039h22%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22/%3E%3Crect%20x%3D%2231%22%20y%3D%2250%22%20width%3D%229%22%20height%3D%229%22%20rx%3D%222%22%20fill%3D%22%23FEFAE0%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222%22/%3E%3Cpath%20d%3D%22M48%2055h22%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22/%3E%3Crect%20x%3D%2231%22%20y%3D%2266%22%20width%3D%229%22%20height%3D%229%22%20rx%3D%222%22%20fill%3D%22%23FEFAE0%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222%22/%3E%3Cpath%20d%3D%22M48%2071h22%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22/%3E%3Cpath%20d%3D%22M32%2038l3%203%207-9%22%20fill%3D%22none%22%20stroke%3D%22%23C84B31%22%20stroke-width%3D%223.5%22%20stroke-linecap%3D%22round%22/%3E%3C/svg%3E' },
  inspirationBoard: { label: 'Word Affirmation', customUrl: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%20100%20100%22%3E%3Cellipse%20cx%3D%2250%22%20cy%3D%2291%22%20rx%3D%2232%22%20ry%3D%225%22%20fill%3D%22%233D2E22%22%20opacity%3D%22.1%22/%3E%3Crect%20x%3D%2212%22%20y%3D%2214%22%20width%3D%2276%22%20height%3D%2270%22%20rx%3D%228%22%20fill%3D%22%23C99A6B%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22/%3E%3Crect%20x%3D%2220%22%20y%3D%2225%22%20width%3D%2230%22%20height%3D%2230%22%20fill%3D%22%23FEFAE0%22%20transform%3D%22rotate%28-6%2035%2040%29%22/%3E%3Crect%20x%3D%2254%22%20y%3D%2222%22%20width%3D%2226%22%20height%3D%2224%22%20fill%3D%22%23E8B4A0%22%20transform%3D%22rotate%285%2067%2034%29%22/%3E%3Crect%20x%3D%2242%22%20y%3D%2252%22%20width%3D%2236%22%20height%3D%2224%22%20fill%3D%22%23B7C09A%22%20transform%3D%22rotate%28-3%2060%2064%29%22/%3E%3Cg%20fill%3D%22%23C84B31%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%221.5%22%3E%3Ccircle%20cx%3D%2235%22%20cy%3D%2226%22%20r%3D%224%22/%3E%3Ccircle%20cx%3D%2267%22%20cy%3D%2224%22%20r%3D%224%22/%3E%3Ccircle%20cx%3D%2260%22%20cy%3D%2254%22%20r%3D%224%22/%3E%3C/g%3E%3Cpath%20d%3D%22M27%2039h16M27%2046h11M50%2063h20M50%2069h13%22%20stroke%3D%22%234A3F35%22%20stroke-width%3D%222.5%22%20stroke-linecap%3D%22round%22/%3E%3C/svg%3E' },
};
// Nama pendek di bawah ikon. Halaman baru yang belum ada di sini memakai label aslinya.
const NAMA_MEJA = {
  googleCalendar: 'Daily N', habitTracker: 'Habit', dailyNutrition: 'Nutrition', pomodoroTimer: 'Pomodoro',
  jobLogbook: 'Job Logbook', careerFoundation: 'Career', interviewPractice: 'Interview',
  contentTracker: 'Content Plan', financialTracker: 'Financial',
};
// ── Widget 365 Days di beranda HP (desktop disembunyikan lewat CSS) ─────────
const NAMA_HP = { jobLogbook: 'Logbook', contentTracker: 'Content', inspirationBoard: 'Affirmation' };
const BULAN_365 = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const Widget365 = {
  emits: ['buka'],
  template: `
  <section class="w365" aria-label="Preview 365 Days">
    <div class="w365-kepala">
      <h2>{{ judulTanggal }}</h2>
      <button type="button" class="w365-bulat" @click="$emit('buka', terpilih.tgl)" aria-label="Buka hari ini di 365 Days">+</button>
    </div>
    <div class="w365-isi">
      <button type="button" class="w365-foto" :class="{ ada: preview.foto }" @click="$emit('buka', terpilih.tgl)" aria-label="Buka foto momen">
        <img v-if="preview.foto" :src="$ph(preview.foto)" alt="" referrerpolicy="no-referrer">
        <template v-else>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>
          <span>Add photo</span>
        </template>
        <i v-if="preview.foto" aria-hidden="true">★</i>
      </button>
      <button type="button" class="w365-cerita" @click="$emit('buka', terpilih.tgl)">
        <b :class="{ kosong: !preview.judul }">{{ preview.judul || 'Moment title (optional)' }}</b>
        <span :class="{ kosong: !preview.teks }">{{ preview.teks || 'write about this moment...' }}</span>
      </button>
    </div>
    <div class="w365-bar">
      <div class="w365-tahun">
        <button type="button" @click="gantiTahun(-1)" aria-label="Tahun sebelumnya">‹</button>
        <span>{{ tahun }}</span>
        <button type="button" @click="gantiTahun(1)" aria-label="Tahun berikutnya">›</button>
      </div>
      <span class="w365-jumlah">{{ jumlah }} / {{ hari.length }} days filled ✦</span>
    </div>
    <div class="w365-grid">
      <button type="button" v-for="d in hari" :key="d.tgl" class="w365-titik"
        :class="{ isi: d.isi, nanti: d.nanti && !d.isi, sekarang: d.tgl === hariIni, pilih: d.tgl === terpilih.tgl }"
        :style="d.foto ? { backgroundImage: 'url(' + $ph(d.foto) + ')' } : {}"
        :aria-label="d.label + (d.isi ? ', ada cerita' : '')" :aria-pressed="d.tgl === terpilih.tgl"
        @click="dipilih = d.tgl"></button>
    </div>
  </section>`,
  data() {
    let entri = {};
    try { entri = JSON.parse(WorkspaceStorage.getItem('gcal_year_dots_entries') || '{}') || {}; } catch (e) { entri = {}; }
    const n = new Date();
    return { entri, tahun: n.getFullYear(), hariIni: this.fmt(n), dipilih: null };
  },
  computed: {
    hari() {
      const hasil = [];
      for (let i = 0, d = new Date(this.tahun, 0, 1); d.getFullYear() === this.tahun; d.setDate(d.getDate() + 1), i++) {
        const tgl = this.fmt(d);
        const e = this.entri[tgl];
        hasil.push({ tgl, label: d.getDate() + ' ' + BULAN_365[d.getMonth()], isi: !!e, nanti: tgl > this.hariIni, foto: e ? this.sampul(e).photo || '' : '' });
      }
      return hasil;
    },
    jumlah() { return this.hari.filter(d => d.isi).length; },
    terpilih() {
      return this.hari.find(d => d.tgl === this.dipilih) || this.hari.find(d => d.tgl === this.hariIni) || this.hari[0];
    },
    judulTanggal() {
      return new Date(this.terpilih.tgl + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    },
    preview() {
      const e = this.entri[this.terpilih.tgl];
      const m = e ? this.sampul(e) : {};
      const bersih = (v) => String(v || '').replace(/<[^>]*>/g, ' ').trim();
      return { foto: m.photo || '', judul: bersih(m.title), teks: bersih(m.text) };
    },
  },
  methods: {
    fmt(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); },
    gantiTahun(n) { this.tahun += n; this.dipilih = null; },
    // Momen sampul suatu hari. Format baru: e.moments[]; format lama: isi langsung di e
    sampul(e) {
      const daftar = Array.isArray(e.moments) ? e.moments : [e];
      return daftar.find(x => x.id === e.coverId) || daftar[0] || {};
    },
  },
};

const DeskRapi = {
  components: { 'widget-365': Widget365 },
  props: ['icons', 'pool'],
  emits: ['open'],
  template: `
  <div class="meja">
    <div class="meja-tengah">
      <h1 class="desk-title">n daily workspace</h1>
      <slot></slot>
    </div>
    <widget-365 @buka="bukaHari"></widget-365>
    <div class="meja-ikonan">
    <section v-for="g in kelompok" :key="g.kunci" class="meja-grup" :class="'meja-' + g.kunci" :aria-label="g.nama">
      <div>
        <button type="button" v-for="x in g.isi" :key="x.kunci" @click="$emit('open', x.kunci)">
          <span class="meja-ikon" aria-hidden="true"><img v-if="x.cfg.customUrl" :src="x.cfg.customUrl" alt=""><i v-else v-html="pool[x.cfg.iconId] && pool[x.cfg.iconId].svg"></i></span>
          <span class="meja-nama meja-nama-lebar">{{ x.nama }}</span>
          <span class="meja-nama meja-nama-hp">{{ x.namaHp }}</span>
        </button>
      </div>
    </section>
    </div>
  </div>`,
  methods: {
    bukaHari(tgl) {
      // Dibaca halaman Daily N saat dimuat: langsung buka tab 365 Days di tanggal ini
      globalThis.__wsPendingQuickAction = 'openYear365:' + tgl;
      this.$emit('open', 'googleCalendar');
    },
  },
  computed: {
    kelompok() {
      const ikon = { ...this.icons, ...IKON_TAMBAHAN };
      const sisa = Object.keys(ikon).filter(k => k !== 'pomodoroTimer'); // ada di tombol ✦
      const buat = (kunci) => {
        const cfg = IKON_BARU[kunci] ? { ...ikon[kunci], customUrl: IKON_BARU[kunci] } : ikon[kunci];
        const nama = NAMA_MEJA[kunci] || String(cfg.label || kunci).replace(/^\s*\d+\.\s*/, '');
        return { kunci, cfg, nama, namaHp: NAMA_HP[kunci] || nama };
      };
      const hasil = KELOMPOK_MEJA.map(([kunci, nama, daftar]) => ({
        kunci, nama, isi: daftar.filter(k => sisa.includes(k)).map(buat),
      }));
      const dikenal = KELOMPOK_MEJA.flatMap(k => k[2]);
      const lain = sisa.filter(k => !dikenal.includes(k)).map(buat);
      if (lain.length) hasil.push({ kunci: 'lain', nama: 'Lainnya', isi: lain });
      return hasil.filter(g => g.isi.length);
    },
  },
};

document.head.insertAdjacentHTML('beforeend', `<style>
.meja{position:absolute;inset:20px 24px;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto 1fr auto;grid-template-areas:'harian .' 'tengah tengah' 'konten karier';gap:16px;z-index:20}
.meja-tengah{grid-area:tengah;align-self:center;text-align:center;min-width:0}
.meja-harian{grid-area:harian;justify-self:start}.meja-karier{grid-area:karier;justify-self:end;text-align:right}
.meja-konten{grid-area:konten;justify-self:start}.meja-inspirasi{grid-area:inspirasi;justify-self:end;text-align:right}
.meja .meja-grup h2{font:700 11px/1.4 'Outfit',sans-serif!important;letter-spacing:.12em;text-transform:uppercase;color:var(--text-muted);margin:0 8px 6px}
.meja-grup>div{display:flex;flex-wrap:wrap;gap:4px}
.meja-karier>div,.meja-inspirasi>div{justify-content:flex-end}
.meja .meja-grup button{width:96px;min-height:0!important;display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 4px;border:1px solid transparent;border-radius:16px;background:none;cursor:pointer;color:var(--text-dark)}
.meja .meja-grup button:hover,.meja .meja-grup button:focus-visible{background:var(--bg-card);border-color:var(--color-sand)}
.meja-ikon{width:56px;height:56px;display:flex;align-items:center;justify-content:center}
.meja-ikon img,.meja-ikon i,.meja-ikon svg{width:100%;height:100%;object-fit:contain;display:block}
.meja-nama{font:600 12px/1.3 'Outfit',sans-serif;text-align:center;overflow-wrap:anywhere}
.lain .desk-settings-submenu{position:absolute;right:0;bottom:100%;margin-bottom:10px;align-items:flex-end;width:max-content}
.lain-baris{display:flex;align-items:center;justify-content:flex-end;gap:10px}
.meja .desk-quote-ticker{position:static;max-width:min(560px,100%);min-height:40px;margin:4px auto 0}
.meja .desk-quote-text{justify-content:center;text-align:center}
.atur-latar{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(44,38,33,.35)}
.atur{width:min(380px,100%);max-height:calc(100dvh - 32px);overflow-y:auto;padding:20px;border-radius:16px;background:var(--bg-card);box-shadow:var(--shadow-lg);font-family:'Outfit',sans-serif;color:var(--text-dark);text-align:left}
.atur-kepala{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.atur .atur-kepala h3{margin:0;font:700 16px 'Outfit',sans-serif!important}
.atur h4{margin:0 0 8px;font:600 12px 'Outfit',sans-serif!important;color:var(--text-muted)}
.atur .atur-tutup{width:34px;height:34px;min-height:0!important;padding:0!important;border-radius:8px;border:1px solid var(--color-sand);background:none;color:var(--text-muted);cursor:pointer}
.atur-warna{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:14px}
.atur .atur-warna .theme-preset-dot{width:30px;height:30px;min-height:0!important;padding:0!important;display:flex;align-items:center;justify-content:center}
.atur-kustom{display:flex;cursor:pointer}
.atur .atur-warna .theme-preset-dot{border-radius:50%!important;min-width:30px!important}
.atur .atur-kustom input{width:30px!important;height:30px!important;min-height:0!important;padding:0!important;border-radius:8px}
.atur .atur-baris{display:flex;width:100%;align-items:center;gap:12px;margin-top:6px;padding:10px 12px!important;border-radius:12px;border:1px solid var(--color-sand);background:none;text-align:left;color:var(--text-dark);cursor:pointer}
.atur .atur-baris:hover{border-color:var(--color-terracotta)}
.atur-baris i{font-style:normal;font-size:20px}
.atur-baris b{display:block;font:600 14px 'Outfit',sans-serif}
.atur-baris small{display:block;font:400 12px 'Outfit',sans-serif;color:var(--text-muted)}
.meja .desk-title{font-size:92px!important}
@media (min-width:701px){
.desk-viewport .floating-action-dock{top:20px;bottom:auto;right:93px;align-items:flex-start}
.desk-viewport .desk-notif-float::before{content:"";position:absolute;left:-13px;top:8px;height:28px;border-left:1.5px solid var(--color-sand)}
.desk-viewport .floating-action-dock .quick-shortcut-menu,.desk-viewport .floating-action-dock .desk-settings-submenu{position:absolute;top:100%;bottom:auto;margin:10px 0 0;width:max-content}
.desk-viewport .floating-action-dock .quick-shortcut-menu,.desk-viewport .floating-action-dock .lain .desk-settings-submenu{right:0}
}
.meja-ikonan{display:contents}
.w365,.meja .meja-nama-hp{display:none}
@media (min-width:701px) and (max-height:760px){.meja .desk-title{font-size:64px!important}.meja-ikon{width:44px;height:44px}.meja{inset:16px 20px}}
.bl100-overlay.sebagai-halaman{position:static!important;background:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;padding:0!important;z-index:auto!important}
.sebagai-halaman .bl100-sheet{width:100%;max-width:900px;max-height:none;box-shadow:var(--shadow-lg);animation:none}
.sebagai-halaman .bl100-close{display:none}
.manif{font-family:'Outfit',sans-serif;color:var(--text-dark)}
.manif header{border-bottom:2px solid var(--color-sand);padding-bottom:16px;margin-bottom:24px}
.manif h2{font-size:24px;font-weight:800;margin:0 0 4px}
.manif header p{margin:0;font-size:13.5px;color:var(--text-muted)}
.manif-tulis{display:flex;gap:10px;background:var(--bg-card);border:1px solid var(--color-sand);border-radius:12px;padding:8px}
.manif-tulis input{flex:1;min-width:0;border:0;background:none;padding:0 8px;font:400 14px 'Outfit',sans-serif;color:var(--text-dark)}
.manif-tulis button:disabled{opacity:.45;cursor:default}
.manif ul{list-style:none;margin:16px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
.manif li{display:flex;flex-direction:column;justify-content:space-between;gap:14px;padding:16px;border-radius:12px;background:var(--bg-card);border:1px solid var(--color-sand)}
.manif blockquote{margin:0;padding:0;border:0;background:none;font-size:15px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere}
.manif li footer{display:flex;justify-content:flex-end;align-items:center;gap:8px;font-size:12px;color:var(--text-muted)}
.manif li button{border:0;background:none;color:var(--text-muted);font:500 12px 'Outfit',sans-serif;cursor:pointer;padding:6px}
.manif li button:hover{color:var(--color-terracotta)}
.manif-kosong{margin-top:28px;text-align:center;color:var(--text-muted);font-size:14px}
@media (max-width:700px),(pointer:coarse) and (orientation:portrait){
  .app-container:has(>.desk-viewport){padding:0;min-height:0}
.desk-viewport{height:100vh;height:100dvh;border:0;border-radius:0;box-shadow:none}
.desk-viewport .meja{inset:calc(env(safe-area-inset-top) + 68px) 0 0;display:flex;flex-direction:column;justify-content:space-between;gap:14px;overflow-y:auto;padding:4px 16px calc(env(safe-area-inset-bottom) + 16px)}
.desk-viewport .meja>*{flex-shrink:0}
.desk-viewport .meja-tengah{order:-1;align-self:stretch}.meja .desk-title{font-size:min(11vw,44px)!important}

  /* tombol +, 🌙, ✦ di kiri atas; lonceng di kanan atas */
.desk-viewport .floating-action-dock{top:calc(env(safe-area-inset-top) + 12px);left:16px;right:auto;bottom:auto;gap:8px;align-items:flex-start}
.desk-viewport .desk-notif-float{top:calc(env(safe-area-inset-top) + 12px);right:16px}
.desk-viewport .quick-shortcut-group,.desk-viewport .desk-settings-group{align-items:flex-start}
.desk-viewport .floating-action-dock .quick-shortcut-menu,.desk-viewport .floating-action-dock .desk-settings-submenu{position:absolute;top:100%;left:0;right:auto;bottom:auto;margin:10px 0 0;width:max-content;align-items:flex-start}
.desk-viewport .floating-action-dock .quick-shortcut-row,.desk-viewport .floating-action-dock .lain-baris{flex-direction:row-reverse;justify-content:flex-end}
.desk-viewport .star-decorator:nth-of-type(n+4){display:none}
.desk-viewport .star-decorator:nth-of-type(1){left:52%!important;top:calc(env(safe-area-inset-top) + 24px)!important}
.desk-viewport .star-decorator:nth-of-type(2){left:65%!important;top:calc(env(safe-area-inset-top) + 10px)!important}
.desk-viewport .star-decorator:nth-of-type(3){left:72%!important;top:calc(env(safe-area-inset-top) + 36px)!important}

  /* ikon berjejer 5 per baris */
.desk-viewport .meja-ikonan{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));row-gap:8px;margin:0 -8px}
.desk-viewport .meja-ikonan .meja-grup,.desk-viewport .meja-ikonan .meja-grup>div{display:contents}
.desk-viewport .meja .meja-grup button{width:100%;gap:4px;padding:4px 0!important;font-size:11.5px!important}
.desk-viewport .meja-ikon{width:42px;height:42px}
.desk-viewport .meja .meja-nama{font-size:11.5px;white-space:nowrap}
.desk-viewport .meja .meja-nama-lebar{display:none}.meja .meja-nama-hp{display:block}

  /* widget 365 Days: gaya popup momen + bulatan sama seperti halaman 365 Days */
.desk-viewport .w365{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:24px;background:var(--bg-card);border:1px solid var(--color-sand);box-shadow:var(--shadow-md);font-family:'Outfit',sans-serif;color:var(--text-muted)}
.desk-viewport .w365-kepala{display:flex;align-items:center;justify-content:space-between;gap:10px}
.desk-viewport .w365 h2{margin:0;font:700 15px 'Outfit',sans-serif!important;color:var(--text-muted)}
.desk-viewport .w365 .w365-bulat{width:34px;height:34px;flex-shrink:0;min-height:0!important;padding:0!important;border-radius:50%!important;border:1.5px solid var(--color-sand);background:var(--bg-card);color:var(--text-muted);font:400 20px 'Outfit',sans-serif!important;cursor:pointer}
.desk-viewport .w365-isi{display:grid;grid-template-columns:112px minmax(0,1fr);gap:10px}
.desk-viewport .w365 .w365-foto{position:relative;height:112px;min-height:0!important;padding:0!important;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;overflow:hidden;border-radius:18px!important;border:1.5px dashed var(--color-sand);background:var(--bg-cream);color:var(--text-muted);font:600 12px 'Outfit',sans-serif!important;cursor:pointer}
.desk-viewport .w365 .w365-foto.ada{border-style:solid}
.desk-viewport .w365 .w365-foto img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.desk-viewport .w365 .w365-foto i{position:absolute;top:6px;left:6px;width:24px;height:24px;border-radius:50%;background:#DDA15E;color:#fff;font:400 12px/24px sans-serif}
.desk-viewport .w365 .w365-cerita{height:112px;min-height:0!important;padding:12px 14px!important;display:flex;flex-direction:column;align-items:flex-start;gap:4px;overflow:hidden;text-align:left;border-radius:18px!important;border:1.5px solid var(--color-sand);background:var(--bg-cream);color:var(--text-dark);font-family:'Outfit',sans-serif;cursor:pointer}
.desk-viewport .w365-cerita b{max-width:100%;font-size:15px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.desk-viewport .w365-cerita span{font-size:13px;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow-wrap:anywhere}
.desk-viewport .w365-cerita .kosong{font-style:italic;color:var(--text-muted)}
.desk-viewport .w365-bar{display:flex;align-items:center;justify-content:space-between}
.desk-viewport .w365-tahun{display:flex;align-items:center;font:800 15px 'Hack',monospace;color:var(--text-dark)}
.desk-viewport .w365 .w365-tahun button{width:28px;height:28px;min-height:0!important;padding:0!important;border:0;background:none;color:var(--text-muted);font-size:20px!important;cursor:pointer}
.desk-viewport .w365-jumlah{font-size:11.5px;font-weight:600;background:var(--bg-cream);border:1.5px solid var(--color-sand);padding:4px 10px;border-radius:20px}
.desk-viewport .w365-grid{display:grid;grid-template-columns:repeat(21,minmax(0,1fr));gap:4px}
.desk-viewport .w365 .w365-titik{display:block;width:100%;height:auto;min-width:0!important;min-height:0!important;aspect-ratio:1;box-sizing:border-box;padding:0!important;border-radius:50%!important;border:1.5px solid var(--color-sand);background-color:var(--bg-cream);background-size:cover;background-position:center;cursor:pointer}
.desk-viewport .w365 .w365-titik.isi{background-color:var(--color-terracotta);border-color:var(--color-terracotta)}
.desk-viewport .w365 .w365-titik.nanti{opacity:.4}
.desk-viewport .w365 .w365-titik.sekarang{border:2px solid var(--color-terracotta);box-shadow:0 0 0 3px rgba(var(--color-terracotta-rgb),.15)}
.desk-viewport .w365 .w365-titik.pilih{opacity:1;border:2px solid var(--text-dark)}
.desk-viewport .meja .meja-tengah{margin:0}
.desk-viewport .meja .desk-title{font-size:min(9.5vw,56px)!important}
.desk-viewport .meja .desk-quote-text{font-size:max(11px,2.8vw)}
.desk-viewport .meja>.w365,.desk-viewport .meja>.meja-ikonan{width:100%;max-width:520px;align-self:center}
.desk-viewport .floating-action-dock .desk-config-floating-btn,.desk-viewport .desk-notif-float .desk-notif-float-btn{width:44px;height:44px;min-height:0!important;padding:0!important;border-radius:50%!important;font-size:20px!important;line-height:1}
.desk-viewport .floating-action-dock .quick-shortcut-group,.desk-viewport .floating-action-dock .desk-settings-group{position:static}
.desk-viewport .floating-action-dock .quick-shortcut-menu,.desk-viewport .floating-action-dock .desk-settings-submenu,.desk-viewport .floating-action-dock .lain .desk-settings-submenu{left:0;right:auto}
.desk-viewport .desk-notif-float::before{display:none}
}

/* ── HP: konten di tengah, tidak mepet atas & bawah ── */
@media (max-width:700px),(pointer:coarse) and (orientation:portrait){
.desk-viewport .meja{justify-content:flex-start;gap:22px;padding-bottom:max(env(safe-area-inset-bottom),32px)}
.desk-viewport .meja>.meja-tengah{margin-top:auto}
.desk-viewport .meja>.meja-ikonan{margin:0 auto auto;box-sizing:border-box;padding:14px 6px;row-gap:12px;border-radius:24px;background:var(--bg-card);border:1px solid var(--color-sand);box-shadow:var(--shadow-md)}
.desk-viewport .floating-action-dock{top:calc(env(safe-area-inset-top) + 16px);left:20px}
.desk-viewport .desk-notif-float{top:calc(env(safe-area-inset-top) + 16px);right:20px}
}
/* ── HP yang layout-nya terbaca lebar (tampilan jadi kecil di tengah) ── */
@media (min-width:600px) and (pointer:coarse) and (orientation:portrait){
.desk-viewport .meja{inset:calc(env(safe-area-inset-top) + 96px) 0 0}
.desk-viewport .meja>.w365,.desk-viewport .meja>.meja-ikonan{zoom:1.35}
.desk-viewport .meja .desk-title{font-size:76px!important}
.desk-viewport .meja .desk-quote-text{font-size:19px}
.desk-viewport .floating-action-dock{left:max(20px,calc(50% - 351px))}
.desk-viewport .desk-notif-float{right:max(20px,calc(50% - 351px))}
.desk-viewport .floating-action-dock .desk-config-floating-btn,.desk-viewport .desk-notif-float .desk-notif-float-btn{width:58px;height:58px;font-size:26px!important}
.desk-viewport .floating-action-dock .quick-shortcut-label{font-size:17px}
}
</style>`);

const App = {
  setup() {
    const showRefleksi = ref(false);
    const showPengaturan = ref(false);
    globalThis.addEventListener('keydown', (e) => { if (e.key === 'Escape') showPengaturan.value = false; });
    // --- 1. STATE NAVIGASI & DIALOG ---
    // activePage menentukan halaman mana yang sedang aktif ('dashboard' atau key halaman sub-program)
    const activePage = ref('dashboard');
    const showNavDrawer = ref(false);
    const showNotifPanel = ref(false);
    const showJournalModal = ref(false);
    const showDzikirModal = ref(false);
    const showQuranModal = ref(false);
    const showWishListModal = ref(false);
    const showDailyStokModal = ref(false);
    const showPageGuideModal = ref(false);
    const showNotifSoundModal = ref(false);

    // --- TAB BAR STATE (mirip Chrome) ---
    // Lucide SVG path strings — dirender via v-html di tab favicon
    const _lc = (paths) =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

    const PAGE_LABELS = {
      dashboard: {
        label: 'My Desk',
        icon: _lc('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>')
      },
      jobLogbook: {
        label: 'Job Logbook',
        icon: _lc('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>')
      },
      calendarMoment: {
        label: 'Calendar Moment',
        icon: _lc('<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>')
      },
      contentTracker: {
        label: 'Content Tracker',
        icon: _lc('<path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/>')
      },
      interviewPractice: {
        label: 'Interview Practice',
        icon: _lc('<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/>')
      },
      dailyNutrition: {
        label: 'Daily Nutrition',
        icon: _lc('<path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/>')
      },
      habitTracker: {
        label: 'Habit Tracker',
        icon: _lc('<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>')
      },
      questBank: {
        label: 'Quest Bank',
        icon: _lc('<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>')
      },
      pomodoroTimer: {
        label: 'Pomodoro',
        icon: _lc('<path d="M5 2h14"/><path d="M5 22h14"/><path d="M19 2v4c0 3-2.5 4.5-5 5.5 2.5 1 5 2.5 5 5.5v4"/><path d="M5 2v4c0 3 2.5 4.5 5 5.5-2.5 1-5 2.5-5 5.5v4"/>')
      },
      googleCalendar: {
        label: 'Daily N',
        icon: _lc('<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>')
      },
      bucketList: {
        label: 'Bucket List',
        icon: _lc('<path d="M9 6h12M9 12h12M9 18h12M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2"/>')
      },
      inspirationBoard: {
        label: 'Word Affirmation',
        icon: _lc('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>')
      },
      financialTracker: {
        label: 'Financial',
        icon: _lc('<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/>')
      },
      careerFoundation: {
        label: 'Career',
        icon: _lc('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>')
      },
      cpnsPrep: {
        label: 'CPNS',
        icon: _lc('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/>')
      },
      myPortfolio: {
        label: 'My Portfolio',
        icon: _lc('<rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>')
      },
      magnetConnectionTracker: {
        label: 'Magnet Connection',
        icon: _lc('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>')
      },
      jobApplicationTracker: {
        label: 'Job Apply Tracker',
        icon: _lc('<rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6"/><path d="M9 16h6"/>')
      },
      companyDatabase: {
        label: 'Database Perusahaan',
        icon: _lc('<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>')
      },
      missedTasksPage: {
        label: 'Tugas Terlewat',
        icon: _lc('<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>')
      },
    };

    // openTabs: array of { id, pageKey } — urutan tab
    const openTabs = ref([
      { id: 'tab-dashboard', pageKey: 'dashboard' }
    ]);
    const activeTabId = ref('tab-dashboard');
    let _tabCounter = 1;

    // Buka tab baru atau fokus ke tab yang sudah ada
    const openOrFocusTab = (pageKey) => {
      // Cek apakah tab dengan pageKey ini sudah ada
      const existing = openTabs.value.find(t => t.pageKey === pageKey);
      if (existing) {
        activeTabId.value = existing.id;
        activePage.value = pageKey;
        return;
      }
      // Buat tab baru
      const newId = `tab-${++_tabCounter}`;
      openTabs.value.push({ id: newId, pageKey });
      activeTabId.value = newId;
      activePage.value = pageKey;
    };

    // Tutup tab
    const closeTab = (tabId) => {
      const idx = openTabs.value.findIndex(t => t.id === tabId);
      if (idx === -1) return;
      // Jangan tutup kalau cuma 1 tab tersisa
      if (openTabs.value.length <= 1) return;
      openTabs.value.splice(idx, 1);
      // Kalau tab yang ditutup adalah tab aktif, pindah ke tab sebelah kiri (atau kanan)
      if (activeTabId.value === tabId) {
        const newIdx = Math.max(0, idx - 1);
        activeTabId.value = openTabs.value[newIdx].id;
        activePage.value = openTabs.value[newIdx].pageKey;
      }
    };

    // Pindah ke tab
    const switchTab = (tab) => {
      activeTabId.value = tab.id;
      activePage.value = tab.pageKey;
    };

    // Desk quote ticker state
    const deskQuotes = ref([]);
    const deskQuoteIndex = ref(0);
    const deskQuoteVisible = ref(false);

    const loadDeskQuotes = () => {
      try {
        const saved = WorkspaceStorage.getItem('inspiration_quotes');
        if (saved) {
          const parsed = JSON.parse(saved);
          deskQuotes.value = parsed;
          deskQuoteVisible.value = parsed.length > 0;
        }
      } catch(_e) {}
    };

    const deskCurrentQuote = Vue.computed(() => {
      if (!deskQuotes.value.length) return '';
      return deskQuotes.value[deskQuoteIndex.value]?.quote || '';
    });
    const deskCurrentSource = Vue.computed(() => {
      if (!deskQuotes.value.length) return '';
      return deskQuotes.value[deskQuoteIndex.value]?.source || '';
    });

    let _deskQuoteTimer = null;
    const startDeskQuoteCycle = () => {
      if (_deskQuoteTimer) clearInterval(_deskQuoteTimer);
      _deskQuoteTimer = setInterval(() => {
        loadDeskQuotes();
        if (deskQuotes.value.length > 1) {
          deskQuoteIndex.value = (deskQuoteIndex.value + 1) % deskQuotes.value.length;
        }
      }, 7000);
    };

    // Settings group toggle (Pengaturan Ikon + My Mood Colour)
    const showSettingsGroup = ref(false);

    // Color customization variables
    const showColorPicker = ref(false);
    const dominantColor = ref('#D67B52');
    const presetColors = ref([
      { label: 'Terracotta', hex: '#D67B52' },
      { label: 'Sage Green', hex: '#5F8575' },
      { label: 'Sunset Rose', hex: '#EC4899' },
      { label: 'Ocean Dusk', hex: '#4A7A96' },
      { label: 'Lavender Dusk', hex: '#8A609C' },
      { label: 'Warm Wood', hex: '#8C6239' },
      { label: 'Forest Green', hex: '#283618' },
      { label: 'Cherry Red', hex: '#C23939' }
    ]);

    // Helper: hex -> { r, g, b }
    const hexToRgb = (hex) => {
      const h = hex.replace('#', '');
      return {
        r: parseInt(h.substring(0,2), 16),
        g: parseInt(h.substring(2,4), 16),
        b: parseInt(h.substring(4,6), 16)
      };
    };
    // Helper: { r, g, b } -> hex
    const rgbToHex = ({ r, g, b }) =>
      '#' + [r, g, b].map(v => Math.min(255, Math.max(0, Math.round(v))).toString(16).padStart(2,'0')).join('');
    // Darken: kurangi brightness sekian persen
    const darkenColor = (hex, amount) => {
      const { r, g, b } = hexToRgb(hex);
      return rgbToHex({ r: r * (1 - amount), g: g * (1 - amount), b: b * (1 - amount) });
    };
    // Lighten: naikkan brightness (disimpan untuk penggunaan di masa depan)
    const _lightenColor = (hex, amount) => {
      const { r, g, b } = hexToRgb(hex);
      return rgbToHex({ r: r + (255 - r) * amount, g: g + (255 - g) * amount, b: b + (255 - b) * amount });
    };
    void _lightenColor; // suppress unused warning

    const setDominantColor = (colorHex) => {
      dominantColor.value = colorHex;
      WorkspaceStorage.setItem('aesthetic_workspace_dominant_color', colorHex);
      // Warna utama tema
      document.documentElement.style.setProperty('--color-terracotta', colorHex);
      // RGB triplet untuk dipakai di rgba() — misal neumorphic tab border
      const { r: tr, g: tg, b: tb } = hexToRgb(colorHex);
      document.documentElement.style.setProperty('--color-terracotta-rgb', `${tr}, ${tg}, ${tb}`);
      // --color-amber: versi lebih gelap dari tema, dipakai mode missed popup
      const amberColor = darkenColor(colorHex, 0.18);
      document.documentElement.style.setProperty('--color-amber', amberColor);
      // --color-amber-bg: background item missed (sangat transparan)
      const { r, g, b } = hexToRgb(amberColor);
      document.documentElement.style.setProperty('--color-amber-bg', `rgba(${r},${g},${b},0.10)`);
      document.documentElement.style.setProperty('--color-amber-bg-light', `rgba(${r},${g},${b},0.06)`);
    };

    // Global Date State for Month Trackers (Habit & Calendar)
    // Selalu mulai dari bulan & tahun berjalan (ambil dari jam sistem device), bukan nilai tetap.
    const _habitNow = new Date();
    const habitYearMonth = ref(`${_habitNow.getFullYear()}-${String(_habitNow.getMonth() + 1).padStart(2, '0')}`);
    const habitDaysInMonth = ref(new Date(_habitNow.getFullYear(), _habitNow.getMonth() + 1, 0).getDate());
    const habitMonthKey = ref(String(_habitNow.getMonth() + 1).padStart(2, '0'));

    const updateHabitDays = () => {
      const [year, month] = habitYearMonth.value.split('-').map(Number);
      habitDaysInMonth.value = new Date(year, month, 0).getDate();
      habitMonthKey.value = String(month).padStart(2, '0');
    };

    const prevMonth = () => {
      let [year, month] = habitYearMonth.value.split('-').map(Number);
      month--;
      if (month < 1) {
        month = 12;
        year--;
      }
      habitYearMonth.value = `${year}-${String(month).padStart(2, '0')}`;
      updateHabitDays();
    };

    const nextMonth = () => {
      let [year, month] = habitYearMonth.value.split('-').map(Number);
      month++;
      if (month > 12) {
        month = 1;
        year++;
      }
      habitYearMonth.value = `${year}-${String(month).padStart(2, '0')}`;
      updateHabitDays();
    };

    // Decorative stars on desk
    const stars = ref([
      { x: 10, y: 15 },
      { x: 14, y: 45 },
      { x: 45, y: 18 },
      { x: 85, y: 12 },
      { x: 75, y: 55 },
      { x: 65, y: 88 },
      { x: 35, y: 82 },
      { x: 92, y: 72 }
    ]);

    // Benda-benda dekorasi visual (diambil dari aset dalam assets.js)
    const iconPool = ref(DESK_ASSETS);
    const availableIconsList = ref(Object.keys(DESK_ASSETS));

    // --- 3. PETA default POSISI & IKON MEJA ---
    // x dan y merupakan persentase (%) relatif terhadap ukuran meja virtual.
    // Jika Anda ingin mengubah posisi awal benda di meja, ganti angka x dan y di bawah!
    const defaultAssignedIcons = {
      jobLogbook: {
        iconId: 'alarm_clock',
        x: 62,
        y: 35,
        customUrl: '',
        label: 'my 8-4 job logbook',
        num: '01'
      },
      calendarMoment: {
        iconId: 'globe_notes',
        x: 20,
        y: 22,
        customUrl: '',
        label: 'calendar moment',
        num: '02'
      },
      contentTracker: {
        iconId: 'aesthetic_laptop',
        x: 52,
        y: 65,
        customUrl: '',
        label: '3. content plan and tracker',
        num: '04'
      },
      interviewPractice: {
        iconId: 'interview_mic',
        x: 10,
        y: 50,
        customUrl: '',
        label: '4. interview practice',
        num: '02'
      },
      dailyNutrition: {
        iconId: 'tomato',
        x: 75,
        y: 60,
        customUrl: '',
        label: '5. daily nutrition',
        num: '17'
      },
      habitTracker: {
        iconId: 'cat_plush',
        x: 35,
        y: 48,
        customUrl: '',
        label: '6. personal habit tracker',
        num: '06'
      },
      pomodoroTimer: {
        iconId: 'hourglass',
        x: 85,
        y: 22,
        customUrl: '',
        label: '7. jam pasir pomodoro',
        num: '07'
      },
      googleCalendar: {
        iconId: 'google_calendar',
        x: 18,
        y: 64,
        customUrl: '',
        label: '8. Daily N',
        num: '08'
      },
      financialTracker: {
        iconId: 'Lime Green Pager',   // ganti iconId sesuai icon yang kamu mau
        x: 40,
        y: 70,
        customUrl: '',
        label: '9. Financial Tracker',
        num: '09'
      },
      careerFoundation: {
        iconId: 'alarm_clock',
        x: 55,
        y: 80,
        customUrl: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%2080%2080%22%20fill%3D%22none%22%3E%3Cellipse%20cx%3D%2240%22%20cy%3D%2272%22%20rx%3D%2228%22%20ry%3D%225%22%20fill%3D%22rgba%2861%2C46%2C34%2C0.10%29%22/%3E%3Crect%20x%3D%2210%22%20y%3D%2230%22%20width%3D%2260%22%20height%3D%2240%22%20rx%3D%226%22%20fill%3D%22%23FAF7F2%22%20stroke%3D%22%23E8DFD8%22%20stroke-width%3D%222%22/%3E%3Crect%20x%3D%2210%22%20y%3D%2230%22%20width%3D%2260%22%20height%3D%2210%22%20rx%3D%226%22%20fill%3D%22%23F0EAE2%22/%3E%3Crect%20x%3D%2210%22%20y%3D%2236%22%20width%3D%2260%22%20height%3D%224%22%20fill%3D%22%23F0EAE2%22/%3E%3Crect%20x%3D%2232%22%20y%3D%2246%22%20width%3D%2216%22%20height%3D%2210%22%20rx%3D%223%22%20fill%3D%22%23D67B52%22%20opacity%3D%220.9%22/%3E%3Ccircle%20cx%3D%2240%22%20cy%3D%2251%22%20r%3D%222.5%22%20fill%3D%22%23FAF7F2%22/%3E%3Cpath%20d%3D%22M28%2030%20C28%2022%2052%2022%2052%2030%22%20stroke%3D%22%23C8BDB5%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%20fill%3D%22none%22/%3E%3Ctext%20x%3D%2254%22%20y%3D%2222%22%20font-size%3D%2210%22%20fill%3D%22%23D67B52%22%20opacity%3D%220.8%22%3E%26%2310022%3B%3C/text%3E%3Cline%20x1%3D%2210%22%20y1%3D%2240%22%20x2%3D%2270%22%20y2%3D%2240%22%20stroke%3D%22%23E8DFD8%22%20stroke-width%3D%221.5%22/%3E%3C/svg%3E',
        label: '11. Career Foundation',
        num: '11'
      }
    };

    const assignedIcons = reactive({});

    // Halaman yang disembunyikan dari tampilan meja (desk) tapi datanya tetap aman di storage
    const HIDDEN_PAGES = ['calendarMoment'];
    const visibleAssignedIcons = Vue.computed(() => {
      const out = {};
      for (const key in assignedIcons) {
        if (!HIDDEN_PAGES.includes(key)) out[key] = assignedIcons[key];
      }
      return out;
    });

    // Drag and Drop tracking state
    let draggingKey = null;
    let dragStartOffset = { x: 0, y: 0 }; // object properties mutated, not reassigned
    let hasDragged = false;
    const deskViewport = ref(null);

    // Load configs from storage or use defaults
    const loadConfig = () => {
      const saved = WorkspaceStorage.getItem('personal_workspace_assigned_icons');
      if (saved) {
        Object.assign(assignedIcons, JSON.parse(saved));
        // Simpan salinan posisi "bawaan bersama" (hasil sinkron Supabase). Posisi ini TIDAK akan
        // ditimpa oleh drag di device mana pun — hanya jadi titik awal untuk device yang belum
        // punya posisi sendiri.
        sharedPositions = {};
        for (const k in assignedIcons) {
          const ic = assignedIcons[k];
          if (ic && typeof ic.x === 'number' && typeof ic.y === 'number') sharedPositions[k] = { x: ic.x, y: ic.y };
        }
        // Ensure habitTracker & pomodoroTimer exist in loaded configs
        if (!assignedIcons.habitTracker) {
          assignedIcons.habitTracker = { ...defaultAssignedIcons.habitTracker };
        }
        if (!assignedIcons.pomodoroTimer) {
          assignedIcons.pomodoroTimer = { ...defaultAssignedIcons.pomodoroTimer };
        }
        if (!assignedIcons.googleCalendar) {
          assignedIcons.googleCalendar = { ...defaultAssignedIcons.googleCalendar };
        }
        if (!assignedIcons.financialTracker) {
          assignedIcons.financialTracker = { ...defaultAssignedIcons.financialTracker };
        }
        if (!assignedIcons.careerFoundation) {
          assignedIcons.careerFoundation = { ...defaultAssignedIcons.careerFoundation };
        }
        // Force-update customUrl jika sebelumnya pakai iconId 'notebook' yang tidak ada di assets
        if (!assignedIcons.careerFoundation.customUrl && assignedIcons.careerFoundation.iconId === 'notebook') {
          assignedIcons.careerFoundation.customUrl = 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%2080%2080%22%20fill%3D%22none%22%3E%3Cellipse%20cx%3D%2240%22%20cy%3D%2272%22%20rx%3D%2228%22%20ry%3D%225%22%20fill%3D%22rgba%2861%2C46%2C34%2C0.10%29%22/%3E%3Crect%20x%3D%2210%22%20y%3D%2230%22%20width%3D%2260%22%20height%3D%2240%22%20rx%3D%226%22%20fill%3D%22%23FAF7F2%22%20stroke%3D%22%23E8DFD8%22%20stroke-width%3D%222%22/%3E%3Crect%20x%3D%2210%22%20y%3D%2230%22%20width%3D%2260%22%20height%3D%2210%22%20rx%3D%226%22%20fill%3D%22%23F0EAE2%22/%3E%3Crect%20x%3D%2210%22%20y%3D%2236%22%20width%3D%2260%22%20height%3D%224%22%20fill%3D%22%23F0EAE2%22/%3E%3Crect%20x%3D%2232%22%20y%3D%2246%22%20width%3D%2216%22%20height%3D%2210%22%20rx%3D%223%22%20fill%3D%22%23D67B52%22%20opacity%3D%220.9%22/%3E%3Ccircle%20cx%3D%2240%22%20cy%3D%2251%22%20r%3D%222.5%22%20fill%3D%22%23FAF7F2%22/%3E%3Cpath%20d%3D%22M28%2030%20C28%2022%2052%2022%2052%2030%22%20stroke%3D%22%23C8BDB5%22%20stroke-width%3D%223%22%20stroke-linecap%3D%22round%22%20fill%3D%22none%22/%3E%3Ctext%20x%3D%2254%22%20y%3D%2222%22%20font-size%3D%2210%22%20fill%3D%22%23D67B52%22%20opacity%3D%220.8%22%3E%26%2310022%3B%3C/text%3E%3Cline%20x1%3D%2210%22%20y1%3D%2240%22%20x2%3D%2270%22%20y2%3D%2240%22%20stroke%3D%22%23E8DFD8%22%20stroke-width%3D%221.5%22/%3E%3C/svg%3E';
        }
        applyDevicePositions();
        saveConfig();
      } else {
        Object.assign(assignedIcons, JSON.parse(JSON.stringify(defaultAssignedIcons)));
        applyDevicePositions();
        saveConfig();
      }
    };

    // ── Posisi icon PER-DEVICE ─────────────────────────────────────────────
    // Posisi (x, y) disimpan di localStorage browser/device ini saja, jadi geser icon di
    // laptop tidak mengubah tata letak di HP/tablet, dan sebaliknya. Pilihan icon
    // (iconId/customUrl) tetap sinkron lewat Supabase seperti biasa.
    // Device yang baru pertama kali buka memakai posisi yang sudah tersimpan sebelumnya
    // (jadi tata letak lama kamu tidak hilang), lalu mulai berdiri sendiri.
    const DEVICE_POS_KEY = 'ws_icon_positions_this_device';
    let sharedPositions = {};

    const readDevicePositions = () => {
      try {
        const raw = localStorage.getItem(DEVICE_POS_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (_e) { return null; }
    };

    const writeDevicePositions = () => {
      try {
        const out = {};
        for (const k in assignedIcons) {
          const ic = assignedIcons[k];
          if (ic && typeof ic.x === 'number' && typeof ic.y === 'number') out[k] = { x: ic.x, y: ic.y };
        }
        localStorage.setItem(DEVICE_POS_KEY, JSON.stringify(out));
      } catch (_e) { /* abaikan */ }
    };

    const applyDevicePositions = () => {
      const local = readDevicePositions();
      if (!local) { writeDevicePositions(); return; } // device baru: kunci posisi saat ini sebagai miliknya
      for (const k in local) {
        const p = local[k];
        if (assignedIcons[k] && p && typeof p.x === 'number' && typeof p.y === 'number') {
          assignedIcons[k].x = p.x;
          assignedIcons[k].y = p.y;
        }
      }
    };

    const saveConfig = () => {
      // Data yang disinkron ke Supabase: posisi x/y dikembalikan ke nilai bersama (tidak ikut
      // berubah karena geseran di device ini).
      const toSave = JSON.parse(JSON.stringify(assignedIcons));
      for (const k in sharedPositions) {
        if (toSave[k]) { toSave[k].x = sharedPositions[k].x; toSave[k].y = sharedPositions[k].y; }
      }
      WorkspaceStorage.setItem('personal_workspace_assigned_icons', JSON.stringify(toSave));
      writeDevicePositions();
    };

    const resetLayout = () => {
      Object.assign(assignedIcons, JSON.parse(JSON.stringify(defaultAssignedIcons)));
      saveConfig();
    };

    // Navigation helper — buka di tab baru jika belum terbuka, atau fokus tab existing
    const navigateTo = (pageKey) => {
      // Career Foundation langsung arahkan ke My Portfolio
      if (pageKey === 'careerFoundation') pageKey = 'myPortfolio';
      openOrFocusTab(pageKey);
      showNavDrawer.value = false;
    };

    // ══════════════════════════════════════════════════════════════
    // FLOATING SHORTCUT: jalan pintas "input baru" dari Main Page (Desk)
    // langsung menuju halaman tujuan + auto-buka form/aksi terkait.
    // Tinggal tambah item baru di array ini kalau mau nambah shortcut lain.
    // `action` akan dibaca oleh halaman tujuan (lihat mounted() komponennya)
    // lewat globalThis.__wsPendingQuickAction.
    // ══════════════════════════════════════════════════════════════
    const showQuickShortcut = ref(false);
    // Hanya satu menu mengambang yang boleh terbuka
    const menuMengambang = [showQuickShortcut, showSettingsGroup, showRefleksi];
    menuMengambang.forEach((menu) => Vue.watch(menu, (buka) => {
      if (buka) menuMengambang.forEach((lain) => { if (lain !== menu) lain.value = false; });
    }));
    const quickShortcutActions = [
      {
        key: 'setReminder',
        label: 'Set Pengingat',
        // Lucide "bell" icon — sama seperti tombol notifikasi
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
        page: 'googleCalendar',
        action: 'openReminderForm',
      },
      {
        key: 'addLog',
        label: 'Catat Hari Baru',
        // Ikon sama persis dengan tombol "Catat Hari Baru" di Job Logbook
        icon: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="12" y1="14" x2="12" y2="19"/><line x1="9.5" y1="16.5" x2="14.5" y2="16.5"/></svg>',
        page: 'jobLogbook',
        action: 'openAddLog',
      },
      {
        key: 'addTaskPlan',
        label: 'Tambah Task Plan',
        // Ikon sama persis dengan tombol "Tambah Task Plan" di Job Logbook
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="4" rx="1" ry="1"/><path d="M9 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3"/><line x1="8" y1="11" x2="16" y2="11"/><line x1="8" y1="15" x2="13" y2="15"/></svg>',
        page: 'jobLogbook',
        action: 'openAddPlan',
      },
      {
        key: 'addYear365Moment',
        label: 'Catat Momen Hari Ini',
        // Ikon bunga — senada dengan tema tab "365 Days" di halaman Daily N
        icon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2a3 3 0 0 1 3 3 3 3 0 0 1-3 3 3 3 0 0 1-3-3 3 3 0 0 1 3-3Z"/><path d="M12 22a3 3 0 0 0 3-3 3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3Z"/><path d="M2 12a3 3 0 0 1 3-3 3 3 0 0 1 3 3 3 3 0 0 1-3 3 3 3 0 0 1-3-3Z"/><path d="M22 12a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3Z"/></svg>',
        page: 'googleCalendar',
        action: 'openYear365Today',
      },
    ];

    const triggerQuickShortcut = (qa) => {
      globalThis.__wsPendingQuickAction = qa.action;
      navigateTo(qa.page);
      showQuickShortcut.value = false;
    };

    // Click handler for desk icons — skip navigation if it was a drag
    const handleIconClick = (pageKey) => {
      if (hasDragged) return;
      // Career Foundation langsung arahkan ke My Portfolio
      if (pageKey === 'careerFoundation') pageKey = 'myPortfolio';
      openOrFocusTab(pageKey);
    };

    // Drag-and-drop mechanics
    const startDrag = (event, pageKey) => {
      // Don't drag if clicking buttons/inputs inside label, only handle main element
      if (event.target.tagName === 'BUTTON' || event.target.tagName === 'INPUT') return;
      
      draggingKey = pageKey;
      hasDragged = false;
      const clientX = event.type.startsWith('touch') ? event.touches[0].clientX : event.clientX;
      const clientY = event.type.startsWith('touch') ? event.touches[0].clientY : event.clientY;

      const rect = event.currentTarget.getBoundingClientRect();
      
      // Save click offset inside the dragged element
      dragStartOffset.x = clientX - rect.left;
      dragStartOffset.y = clientY - rect.top;

      // Add dynamic dragging listeners globally
      globalThis.addEventListener('mousemove', onDrag);
      globalThis.addEventListener('touchmove', onDrag, { passive: false });
      globalThis.addEventListener('mouseup', endDrag);
      globalThis.addEventListener('touchend', endDrag);
    };

    const onDrag = (event) => {
      if (!draggingKey) return;
      event.preventDefault();
      hasDragged = true;

      const clientX = event.type.startsWith('touch') ? event.touches[0].clientX : event.clientX;
      const clientY = event.type.startsWith('touch') ? event.touches[0].clientY : event.clientY;

      const viewportRect = deskViewport.value.getBoundingClientRect();

      // Calculate relative X and Y positions inside the desk
      let relativeX = clientX - viewportRect.left - dragStartOffset.x;
      let relativeY = clientY - viewportRect.top - dragStartOffset.y;

      // Restrict boundaries (keep items inside the desk screen)
      const maxX = viewportRect.width - 120;
      const maxY = viewportRect.height - 120;

      relativeX = Math.max(10, Math.min(relativeX, maxX));
      relativeY = Math.max(10, Math.min(relativeY, maxY));

      // Save as percentage values so it remains responsive on resize
      assignedIcons[draggingKey].x = parseFloat(((relativeX / viewportRect.width) * 100).toFixed(2));
      assignedIcons[draggingKey].y = parseFloat(((relativeY / viewportRect.height) * 100).toFixed(2));
    };

    const endDrag = () => {
      if (draggingKey) {
        saveConfig();
        draggingKey = null;
      }
      // hasDragged stays true briefly so the @click handler can read it,
      // then reset after a microtask (click fires after mouseup)
      setTimeout(() => { hasDragged = false; }, 0);
      globalThis.removeEventListener('mousemove', onDrag);
      globalThis.removeEventListener('touchmove', onDrag);
      globalThis.removeEventListener('mouseup', endDrag);
      globalThis.removeEventListener('touchend', endDrag);
    };

    // Callback when icon manager maps icons
    const handleUpdateMapping = ({ pageKey, iconId, customUrl }) => {
      if (iconId !== undefined) {
        assignedIcons[pageKey].iconId = iconId;
      }
      if (customUrl !== undefined) {
        assignedIcons[pageKey].customUrl = customUrl;
      }
      saveConfig();
    };

    onMounted(async () => {
      // ✅ FIX: Tunggu Supabase storage selesai fetch data sebelum baca/tulis apapun.
      // Tanpa ini, komponen baca data sebelum Supabase kelar → dapat null →
      // tulis default value → overwrite data device utama di Supabase.
      await globalThis._workspaceStorageReady;

      loadConfig();
      updateHabitDays();

      // Load and apply custom dominant color theme
      const savedThemeColor = WorkspaceStorage.getItem('aesthetic_workspace_dominant_color');
      if (savedThemeColor) {
        setDominantColor(savedThemeColor);
      } else {
        setDominantColor('#D67B52');
      }

    // Handle navigation triggered by other components (e.g. sync from Logbook)
      globalThis.addEventListener('navigate-to-page', (e) => {
        navigateTo(e.detail);
      });

      // Handle navigasi langsung ke careerFoundation (bypass redirect ke myPortfolio)
      globalThis.addEventListener('navigate-to-career-foundation', () => {
        openOrFocusTab('careerFoundation');
        showNavDrawer.value = false;
      });

      // Handle navigation from MissedTasksPage (ws-navigate event)
      globalThis.addEventListener('ws-navigate', (e) => {
        if (e.detail && e.detail.page) navigateTo(e.detail.page);
      });

      // Habit Tracker / Daily N meminta panel Dzikir dibuka (habit Dzikir Waktu masih terkunci)
      globalThis.addEventListener('ws-open-dzikir', () => onOpenDzikir());

      // Handle klik notifikasi push (habit) — diteruskan dari push-notifications.js
      globalThis.addEventListener('ws-trigger-habit', (e) => {
        if (e.detail && e.detail.habitId) onTriggerHabit(e.detail.habitId);
      });

      // Load & start quote ticker after storage ready
      globalThis._workspaceStorageReady.then(() => {
        loadDeskQuotes();
        startDeskQuoteCycle();

        // Shortcut dari ikon HP / manifest: ?shortcut=addLog, setReminder, addTaskPlan, addYear365Moment
        // Hanya membuka halaman + form tujuan. Tidak membaca/menulis data apa pun.
        try {
          const sc = new URLSearchParams(location.search).get('shortcut');
          if (sc) {
            const qa = quickShortcutActions.find(a => a.key === sc);
            if (qa) triggerQuickShortcut(qa);
            // bersihkan URL supaya refresh tidak memicu ulang
            history.replaceState(null, '', location.pathname);
          }
        } catch (_e) { /* abaikan, app tetap jalan normal */ }
      });

      // Refresh quotes when InspirationBoard saves new ones
      globalThis.addEventListener('inspiration-quotes-updated', () => {
        loadDeskQuotes();
      });
    });

    // Badge notif bell — diupdate reactif oleh event 'unread-count-changed' dari NotificationPanel
    const notifPanelRef = ref(null);
    const notifUnreadCount = ref(0);

    // Pending habit trigger — set saat klik habit di notif, dikonsumsi oleh HabitTracker
    const pendingHabitTrigger = ref(null);

    // Handler dipanggil oleh <notification-panel @unread-count-changed="...">
    const onUnreadCountChanged = (count) => {
      notifUnreadCount.value = count;
    };

    // Handler dipanggil saat item "Dzikir Waktu" yang masih terkunci diklik di notif panel
    // → buka modal Dzikir Counter supaya user bisa langsung menuntaskan dzikirnya.
    const onOpenDzikir = () => {
      showNotifPanel.value = false;
      showDzikirModal.value = true;
    };

    // Handler dipanggil saat tombol "Baca Surah Ini" di popup ayat jam 12 siang diklik
    // → buka modal Quran Reader (surahNo terkait sudah disimpan ke ws_quran_prefs sebelumnya)
    const onOpenQuran = () => {
      showNotifPanel.value = false;
      showQuranModal.value = true;
    };

    // Handler dipanggil saat klik habit di notif panel / reminder popup
    const onTriggerHabit = (habitId) => {
      openOrFocusTab('habitTracker');
      showNotifPanel.value = false;
      // Beri jeda kecil agar HabitTracker sempat mount sebelum trigger dikirim
      setTimeout(() => {
        pendingHabitTrigger.value = habitId;
      }, 120);
    };

    // Reset trigger setelah HabitTracker mengonsumsinya
    const onHabitTriggered = () => {
      pendingHabitTrigger.value = null;
    };

    return {
      activePage,
      showNavDrawer,
      showNotifPanel,
      showJournalModal,
      showDzikirModal,
      showQuranModal,
      showWishListModal,
      showDailyStokModal,
      showPageGuideModal,
      showNotifSoundModal,
      showSettingsGroup,
      // Tab bar
      openTabs,
      activeTabId,
      PAGE_LABELS,
      closeTab,
      switchTab,
      openOrFocusTab,
      deskQuotes,
      deskQuoteIndex,
      deskQuoteVisible,
      deskCurrentQuote,
      deskCurrentSource,
      showColorPicker,
      dominantColor,
      presetColors,
      setDominantColor,
      stars,
      showRefleksi,
      showPengaturan,
      iconPool,
      availableIconsList,
      assignedIcons,
      visibleAssignedIcons,
      deskViewport,
      habitYearMonth,
      habitDaysInMonth,
      habitMonthKey,
      prevMonth,
      nextMonth,
      startDrag,
      resetLayout,
      navigateTo,
      showQuickShortcut,
      quickShortcutActions,
      triggerQuickShortcut,
      handleIconClick,
      handleUpdateMapping,
      notifPanelRef,
      notifUnreadCount,
      onUnreadCountChanged,
      onOpenDzikir,
      onOpenQuran,
      pendingHabitTrigger,
      onTriggerHabit,
      onHabitTriggered


    };
  }
};

// ============================================================================
// FLOATING COUNTDOWN TIMER — Global Persistent Component
// ============================================================================
// Membaca state Pomodoro dari localStorage (ditulis oleh PomodoroTimer setiap
// detik). Hanya tampil saat timer sedang BERJALAN (isRunning === true).
// Disembunyikan otomatis saat pause, selesai, atau idle.
// Tidak muncul di halaman 'dashboard' dan 'pomodoroTimer' (sudah ada timer-nya).
// ============================================================================
// ============================================================================
// FLOATING COUNTDOWN TIMER — Global Persistent Component
// ============================================================================
// Aturan sederhana:
//   - HANYA muncul jika localStorage('pomo_floating_state').everStarted === true
//     DAN (isRunning === true ATAU timeLeft > 0 / sedang pause)
//   - Saat PomodoroTimer mount: dia set everStarted=true tiap broadcast
//   - Saat PomodoroTimer reset: dia hapus localStorage dan broadcast everStarted=false
//   - Tombol pause: FloatingCountdownTimer handle sendiri (PomodoroTimer sudah unmount)
//   - Klik area timer: navigate ke pomodoroTimer
// ============================================================================
const FloatingCountdownTimer = {
  template: `
    <transition name="fct-slide">
      <div v-if="visible" class="fct-wrapper" @click.self="goToPomodoro">
        <div class="fct-icon" @click="goToPomodoro" style="cursor:pointer;" title="Buka Jam Pasir Pomodoro">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
               stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"
               class="fct-hg-icon"
               :style="{ animationPlayState: isRunning ? 'running' : 'paused' }">
            <path d="M5 2h14"></path>
            <path d="M5 22h14"></path>
            <path d="M19 2v4c0 3-2.5 4.5-5 5.5c2.5 1 5 2.5 5 5.5v4"></path>
            <path d="M5 2v4c0 3 2.5 4.5 5 5.5c-2.5 1-5 2.5-5 5.5v4"></path>
          </svg>
        </div>
        <div class="fct-body" @click="goToPomodoro" style="cursor:pointer;">
          <span class="fct-label">{{ isRunning ? 'WAKTU TERSISA' : 'DIJEDA' }}</span>
          <span class="fct-time" :style="{ opacity: isRunning ? 1 : 0.55 }">{{ formattedTime }}</span>
        </div>
        <svg class="fct-ring" viewBox="0 0 36 36" width="52" height="52"
             @click="goToPomodoro" style="cursor:pointer;">
          <circle class="fct-ring-bg" cx="18" cy="18" r="15.5" fill="none" stroke-width="2.5"/>
          <circle class="fct-ring-fill" cx="18" cy="18" r="15.5" fill="none" stroke-width="2.5"
            :stroke-dasharray="97.4" :stroke-dashoffset="ringOffset"
            stroke-linecap="round" transform="rotate(-90 18 18)"
            :style="{ opacity: isRunning ? 1 : 0.45 }"/>
        </svg>
        <div class="fct-btn-group">
          <button class="fct-pause-btn" @click.stop="togglePause"
                  :title="isRunning ? 'Jeda timer' : 'Lanjutkan timer'">
            <svg v-if="isRunning" viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
              <rect x="6" y="4" width="4" height="16" rx="1"/>
              <rect x="14" y="4" width="4" height="16" rx="1"/>
            </svg>
            <svg v-else viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
              <polygon points="5,3 19,12 5,21"/>
            </svg>
          </button>
          <button class="fct-reset-btn" @click.stop="resetTimer" title="Setel ulang timer">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor"
                 stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M23 4v6h-6"></path>
              <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
            </svg>
          </button>
        </div>
      </div>
    </transition>
  `,
  props: {
    activePage: { type: String, default: 'dashboard' }
  },
  data() {
    return {
      isRunning:     false,
      timeLeft:      0,
      totalDuration: 0,
      deadline:      null,
      currentMode:   'focus',
      everStarted:   false,
    };
  },
  computed: {
    visible() {
      // Hanya tampil jika pernah distart DAN masih ada waktu (running atau pause)
      // DAN bukan di halaman yang sudah punya timer sendiri
      return this.everStarted
          && (this.isRunning || this.timeLeft > 0)
          && this.activePage !== 'dashboard'
          && this.activePage !== 'pomodoroTimer';
    },
    formattedTime() {
      const t = Math.max(0, this.timeLeft);
      return `${String(Math.floor(t / 60)).padStart(2,'0')} : ${String(t % 60).padStart(2,'0')}`;
    },
    ringOffset() {
      if (this.totalDuration <= 0) return 97.4;
      const fraction = Math.min(1, Math.max(0,
        (this.totalDuration - this.timeLeft) / this.totalDuration));
      return (97.4 * fraction).toFixed(2);
    }
  },
  mounted() {
    this._loadFromStorage();
    globalThis.addEventListener('pomo-state-update', this._onPomoUpdate);
    this._ticker = setInterval(this._tick, 1000);
  },
  beforeUnmount() {
    globalThis.removeEventListener('pomo-state-update', this._onPomoUpdate);
    clearInterval(this._ticker);
  },
  methods: {
    // ── Baca state dari localStorage saat pertama mount ──
    _loadFromStorage() {
      try {
        const raw = localStorage.getItem('pomo_floating_state');
        if (!raw) return;
        const s = JSON.parse(raw);
        // Guard utama: hanya apply kalau memang pernah distart
        if (!s.everStarted) return;
        this._applyState(s);
      } catch(_e) { /* ignore parse errors */ }
    },

    // ── Tick setiap detik ──
    _tick() {
      // Saat di halaman PomodoroTimer, dia yang handle — skip
      if (this.activePage === 'pomodoroTimer') return;
      // Saat pause, timeLeft sudah tersimpan — tidak perlu hitung dari deadline
      if (!this.isRunning) return;
      // Running: hitung dari deadline
      if (!this.deadline) return;
      const remaining = Math.round((this.deadline - Date.now()) / 1000);
      if (remaining <= 0) {
        this.timeLeft    = 0;
        this.isRunning   = false;
        this.deadline    = null;
        this.everStarted = false;
        localStorage.removeItem('pomo_floating_state');
      } else {
        this.timeLeft = remaining;
      }
    },

    // ── Terima update dari PomodoroTimer via CustomEvent ──
    _onPomoUpdate(e) {
      this._applyState(e.detail);
    },

    _applyState(s) {
      // Jika everStarted false → reset semua (timer direset/belum pernah jalan)
      if (!s.everStarted) {
        this.everStarted   = false;
        this.isRunning     = false;
        this.timeLeft      = 0;
        this.totalDuration = 0;
        this.deadline      = null;
        return;
      }
      this.everStarted   = true;
      this.isRunning     = !!s.isRunning;
      this.totalDuration = s.totalDuration || 0;
      this.currentMode   = s.currentMode   || 'focus';
      this.deadline      = s.deadline      || null;

      if (this.isRunning && this.deadline) {
        // Running: hitung timeLeft aktual dari deadline
        this.timeLeft = Math.max(0, Math.round((this.deadline - Date.now()) / 1000));
      } else {
        // Pause atau idle: pakai timeLeft yang tersimpan
        this.timeLeft = s.timeLeft || 0;
      }
    },

    // ── Pause / Resume — FloatingCountdownTimer handle sendiri ──
    // PomodoroTimer sudah unmount saat user di halaman lain.
    // Saat user balik ke pomodoroTimer, loadState() akan baca localStorage
    // dan resume dari state yang tersimpan di sini.
    togglePause() {
      if (this.isRunning) {
        // ── PAUSE ──
        const actualLeft = this.deadline
          ? Math.max(0, Math.round((this.deadline - Date.now()) / 1000))
          : this.timeLeft;

        this.isRunning = false;
        this.deadline  = null;
        this.timeLeft  = actualLeft;

        const state = {
          isRunning:     false,
          timeLeft:      actualLeft,
          totalDuration: this.totalDuration,
          currentMode:   this.currentMode,
          deadline:      null,
          everStarted:   true,
          ts:            Date.now()
        };
        localStorage.setItem('pomo_floating_state', JSON.stringify(state));

      } else if (this.timeLeft > 0) {
        // ── RESUME ──
        const newDeadline = Date.now() + (this.timeLeft * 1000);

        this.isRunning = true;
        this.deadline  = newDeadline;

        const state = {
          isRunning:     true,
          timeLeft:      this.timeLeft,
          totalDuration: this.totalDuration,
          currentMode:   this.currentMode,
          deadline:      newDeadline,
          everStarted:   true,
          ts:            Date.now()
        };
        localStorage.setItem('pomo_floating_state', JSON.stringify(state));
      }
    },

    goToPomodoro() {
      globalThis.dispatchEvent(new CustomEvent('navigate-to-page', { detail: 'pomodoroTimer' }));
    },

    // ── Reset — hentikan & hapus sesi sepenuhnya, sync ke semua tempat ──
    // Perilakunya sama persis dengan tombol "Setel Ulang" di halaman Pomodoro Timer:
    // stop timer, hapus localStorage, broadcast everStarted:false supaya widget ini
    // (dan panel Agenda Detail Popup) langsung kembali ke kondisi awal / tersembunyi.
    resetTimer() {
      this.isRunning = false;
      this.timeLeft = 0;
      this.totalDuration = 0;
      this.deadline = null;
      this.everStarted = false;

      localStorage.removeItem('pomo_floating_state');
      globalThis.dispatchEvent(new CustomEvent('pomo-state-update', { detail: {
        isRunning: false, timeLeft: 0, totalDuration: 0, deadline: null, everStarted: false
      }}));
    }
  }
};

// ============================================================================
// PAGE GUIDE — popup "Petunjuk Page" (tombol 🧭 di dock main page)
// ============================================================================
// Daftar petunjuk/arah page yang isinya dibuat sendiri oleh user:
//   - judul           → nama petunjuk (mis. "Catatan kerja harian")
//   - keterangan      → "page ini ada di sini: ..." (bebas ditulis)
//   - tautan page     → opsional, pilih salah satu page agar ada tombol "Buka page"
// Awalnya KOSONG. Disimpan di WorkspaceStorage key `ws_page_guide`.
// ============================================================================
(function injectPageGuideStyle() {
  const old = document.getElementById('pg-style'); if (old) old.remove();
  const st = document.createElement('style');
  st.id = 'pg-style';
  // Pakai variabel tema app (--color-terracotta dst.) supaya ikut berubah saat "My Mood Colour" diganti
  st.textContent = `
  .pg-backdrop{position:fixed;inset:0;z-index:9000;background:rgba(44,38,33,.25);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;}
  .pg-card{background:var(--bg-cream,#FDFBF7);border:1.5px solid var(--color-sand);border-radius:var(--border-radius-lg,24px);width:100%;max-width:480px;max-height:88vh;display:flex;flex-direction:column;box-shadow:var(--shadow-lg);overflow:hidden;font-family:'Outfit',sans-serif;color:var(--text-dark);}
  .pg-card button,.pg-card select,.pg-card input,.pg-card textarea{opacity:1;filter:none;font-family:inherit;box-sizing:border-box;-webkit-appearance:none;appearance:none;}
  .pg-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:20px 22px 14px;}
  .pg-title{font-family:'Playfair Display',serif;font-size:21px;font-weight:700;color:var(--text-dark);margin:0;line-height:1.25;}
  .pg-sub{font-size:12.5px;color:var(--text-muted);margin-top:3px;}
  .pg-x{flex-shrink:0;background:none;border:none;font-size:26px;line-height:1;cursor:pointer;color:var(--text-muted);transition:var(--transition-fast);padding:0 4px;}
  .pg-x:hover{color:var(--color-terracotta);}
  .pg-toolbar{display:flex;align-items:center;justify-content:space-between;padding:0 22px 10px;font-family:'Space Mono',monospace;font-size:10.5px;color:var(--text-muted);letter-spacing:.04em;text-transform:uppercase;}
  .pg-link-btn{background:none;border:none;color:var(--color-terracotta);font-family:'Space Mono',monospace;font-size:10.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;cursor:pointer;padding:2px 0;}
  .pg-link-btn:hover{text-decoration:underline;}
  .pg-body{padding:14px 22px 18px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;flex:1;min-height:120px;border-top:1.5px solid var(--color-sand);}
  .pg-empty{text-align:center;padding:30px 12px;color:var(--text-muted);font-size:13.5px;line-height:1.7;}
  .pg-empty b{display:block;font-size:34px;margin-bottom:8px;}

  /* Kategori (bisa dibuka/ditutup) */
  .pg-group{flex-shrink:0;background:var(--bg-card);border:1.5px solid var(--color-sand);border-radius:var(--border-radius-md,16px);box-shadow:var(--shadow-sm);overflow:hidden;}
  .pg-group-h{width:100%;display:flex;align-items:center;gap:10px;padding:12px 14px;background:none;border:none;cursor:pointer;text-align:left;color:var(--text-dark);}
  .pg-group-h:hover{background:rgba(var(--color-terracotta-rgb,214,123,82),.05);}
  .pg-dot{width:10px;height:10px;border-radius:50%;flex-shrink:0;background:var(--pg-c);}
  .pg-group-name{flex:1;font-size:14px;font-weight:600;}
  .pg-count{font-family:'Space Mono',monospace;font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:999px;color:var(--pg-c);background:color-mix(in srgb,var(--pg-c) 13%,transparent);}
  .pg-chev{flex-shrink:0;color:var(--text-muted);transition:transform .25s cubic-bezier(.4,0,.2,1);}
  .pg-group.closed .pg-chev{transform:rotate(-90deg);}
  .pg-group-list{display:flex;flex-direction:column;gap:10px;padding:0 12px 12px;}

  /* Kartu petunjuk */
  .pg-item{flex-shrink:0;background:var(--bg-cream,#FDFBF7);border:1.5px solid var(--color-sand);border-radius:var(--border-radius-sm,8px);overflow:hidden;}
  .pg-item-main{padding:11px 13px;}
  .pg-item-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;}
  .pg-item-title{font-size:14px;font-weight:600;color:var(--text-dark);line-height:1.35;word-break:break-word;}
  .pg-item-note{font-size:12.5px;color:var(--text-muted);margin-top:6px;line-height:1.55;white-space:pre-wrap;word-break:break-word;}
  .pg-actions{display:flex;gap:4px;flex-shrink:0;}
  .pg-ico{width:28px;height:28px;border-radius:8px;border:none;background:none;color:var(--text-muted);cursor:pointer;display:flex;align-items:center;justify-content:center;transition:var(--transition-fast);}
  .pg-ico:hover{background:var(--color-sand);color:var(--color-terracotta);}
  .pg-ico.del:hover{color:#C23939;}
  /* Bagian tautan: section sendiri di bawah kartu */
  .pg-item-link{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 13px;border-top:1.5px dashed var(--color-sand);background:rgba(var(--color-terracotta-rgb,214,123,82),.06);}
  .pg-item-link-label{min-width:0;font-family:'Space Mono',monospace;font-size:10.5px;color:var(--text-muted);letter-spacing:.03em;text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
  .pg-item-link-label b{color:var(--text-dark);font-weight:700;}
  .pg-go{flex-shrink:0;border:none;border-radius:var(--border-radius-sm,8px);padding:6px 12px;font-size:12px;font-weight:500;cursor:pointer;background:var(--color-terracotta);color:var(--bg-cream,#FDFBF7);transition:var(--transition-fast);}
  .pg-go:hover{filter:brightness(.92);}

  /* Form */
  .pg-field{display:flex;flex-direction:column;gap:5px;}
  .pg-field>label{font-family:'Space Mono',monospace;font-size:10.5px;font-weight:700;color:var(--text-muted);letter-spacing:.04em;text-transform:uppercase;}
  .pg-input{border:2px solid var(--color-sand);border-radius:var(--border-radius-sm,8px);padding:10px 12px;font-size:14px;color:var(--text-dark);background:#fff;outline:none;width:100%;resize:vertical;transition:border-color .2s;}
  .pg-input:focus{border-color:var(--color-terracotta);}
  select.pg-input{background-image:linear-gradient(45deg,transparent 50%,var(--text-muted) 50%),linear-gradient(135deg,var(--text-muted) 50%,transparent 50%);background-position:calc(100% - 18px) 50%,calc(100% - 13px) 50%;background-size:5px 5px;background-repeat:no-repeat;padding-right:32px;}
  .pg-suggest{display:flex;flex-wrap:wrap;gap:6px;}
  .pg-chip{border:1.5px solid var(--color-sand);background:#fff;color:var(--text-muted);border-radius:999px;padding:4px 11px;font-size:12px;font-weight:500;cursor:pointer;}
  .pg-chip.on{background:var(--color-terracotta);border-color:var(--color-terracotta);color:var(--bg-cream,#FDFBF7);}
  .pg-section{border-top:1.5px dashed var(--color-sand);padding-top:14px;display:flex;flex-direction:column;gap:5px;}

  .pg-foot{padding:14px 22px 18px;border-top:1.5px solid var(--color-sand);display:flex;gap:10px;flex-shrink:0;}
  .pg-btn{flex:1;border-radius:var(--border-radius-sm,8px);padding:11px 0;font-size:14px;font-weight:500;cursor:pointer;border:none;background:var(--color-sand);color:var(--text-dark);transition:var(--transition-fast);}
  .pg-btn:hover:not(:disabled){filter:brightness(.96);}
  .pg-btn.primary{background:var(--color-terracotta);color:var(--bg-cream,#FDFBF7);}
  .pg-btn.primary:hover:not(:disabled){filter:brightness(.92);}
  .pg-btn:disabled{opacity:.45;cursor:not-allowed;}
  @media (max-width:480px){.pg-backdrop{align-items:flex-end;padding:0;}.pg-card{border-radius:var(--border-radius-lg,24px) var(--border-radius-lg,24px) 0 0;max-height:92vh;}}
  `;
  document.head.appendChild(st);
})();

const PageGuide = {
  props: {
    show:  { type: Boolean, default: false },
    pages: { type: Object,  default: () => ({}) }   // PAGE_LABELS dari App
  },
  emits: ['close', 'go'],
  template: `
    <div v-if="show" class="pg-backdrop" @click.self="$emit('close')">
      <div class="pg-card" role="dialog" aria-label="Petunjuk Page">

        <div class="pg-head">
          <div>
            <h3 class="pg-title">🧭 Petunjuk Page</h3>
            <div class="pg-sub">{{ editing ? (form.id ? 'Edit petunjuk' : 'Petunjuk baru') : 'Catatan arah: page ini ada di mana' }}</div>
          </div>
          <button class="pg-x" @click="$emit('close')" title="Tutup">&times;</button>
        </div>

        <!-- Buka / tutup semua kategori -->
        <div class="pg-toolbar" v-if="!editing && groups.length">
          <span>{{ items.length }} petunjuk · {{ groups.length }} kategori</span>
          <button class="pg-link-btn" @click="toggleAll">{{ allClosed ? 'Buka semua' : 'Tutup semua' }}</button>
        </div>

        <!-- Form tambah / edit -->
        <div class="pg-body" v-if="editing">
          <div class="pg-field">
            <label>Judul</label>
            <input class="pg-input" v-model="form.title" maxlength="80" placeholder="mis. Catatan kerja harian" @keydown.enter="save" />
          </div>
          <div class="pg-field">
            <label>Kategori</label>
            <input class="pg-input" v-model="form.category" maxlength="30" placeholder="ketik kategori baru, atau pilih di bawah" />
            <div class="pg-suggest" v-if="categories.length">
              <button v-for="c in categories" :key="c" type="button" class="pg-chip" :class="{ on: form.category === c }" @click="form.category = c">{{ c }}</button>
            </div>
          </div>
          <div class="pg-field">
            <label>Keterangan (page ini ada di mana?)</label>
            <textarea class="pg-input" rows="4" v-model="form.note" maxlength="600" placeholder="mis. Ada di meja, ikon jam weker. Atau di menu ☰ → Job Logbook"></textarea>
          </div>
          <div class="pg-section">
            <div class="pg-field">
              <label>Tautan ke page (opsional)</label>
              <select class="pg-input" v-model="form.pageKey">
                <option value="">— tanpa tautan —</option>
                <option v-for="(p, k) in pages" :key="k" :value="k">{{ p.label }}</option>
              </select>
            </div>
          </div>
        </div>

        <!-- Daftar per kategori -->
        <div class="pg-body" v-else>
          <div v-if="!items.length" class="pg-empty">
            <b>🗺️</b>
            Belum ada petunjuk.<br>Tekan <strong>+ Tambah petunjuk</strong> untuk menulis<br>"page ini ada di sini".
          </div>

          <div v-for="g in groups" :key="g.key" class="pg-group" :class="{ closed: isClosed(g.key) }" :style="{ '--pg-c': g.color }">
            <button class="pg-group-h" @click="toggle(g.key)" :aria-expanded="!isClosed(g.key)">
              <span class="pg-dot"></span>
              <span class="pg-group-name">{{ g.name }}</span>
              <span class="pg-count">{{ g.items.length }}</span>
              <svg class="pg-chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>
            </button>

            <div class="pg-group-list" v-show="!isClosed(g.key)">
              <div v-for="it in g.items" :key="it.id" class="pg-item">
                <div class="pg-item-main">
                  <div class="pg-item-top">
                    <div class="pg-item-title">{{ it.title }}</div>
                    <div class="pg-actions">
                      <button class="pg-ico" @click="startEdit(it)" title="Edit">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                      </button>
                      <button class="pg-ico del" @click="remove(it)" title="Hapus">
                        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                      </button>
                    </div>
                  </div>
                  <div v-if="it.note" class="pg-item-note">{{ it.note }}</div>
                </div>
                <!-- Tautan: section sendiri di bawah kartu -->
                <div v-if="it.pageKey && pages[it.pageKey]" class="pg-item-link">
                  <span class="pg-item-link-label">Page: <b>{{ pages[it.pageKey].label }}</b></span>
                  <button class="pg-go" @click="$emit('go', it.pageKey)">Buka →</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="pg-foot">
          <template v-if="editing">
            <button class="pg-btn" @click="cancel">Batal</button>
            <button class="pg-btn primary" :disabled="!form.title.trim()" @click="save">Simpan</button>
          </template>
          <button v-else class="pg-btn primary" @click="startAdd">+ Tambah petunjuk</button>
        </div>
      </div>
    </div>
  `,
  data() {
    return {
      items: [], editing: false,
      collapsed: {},   // { namaKategori: true } → kategori yang sedang ditutup
      form: { id: null, title: '', category: '', note: '', pageKey: '' }
    };
  },
  computed: {
    categories() {
      const seen = [];
      this.items.forEach(i => { const c = (i.category || '').trim(); if (c && !seen.includes(c)) seen.push(c); });
      return seen.sort((a, b) => a.localeCompare(b, 'id'));
    },
    groups() {
      const map = {};
      this.items.forEach(i => {
        const name = (i.category || '').trim() || 'Tanpa kategori';
        (map[name] = map[name] || []).push(i);
      });
      return Object.keys(map)
        .sort((a, b) => (a === 'Tanpa kategori') - (b === 'Tanpa kategori') || a.localeCompare(b, 'id'))
        .map(name => ({ key: name, name, color: this.colorOf(name), items: map[name] }));
    },
    allClosed() { return this.groups.length > 0 && this.groups.every(g => this.collapsed[g.key]); }
  },
  watch: {
    show(v) { if (v) { this.load(); this.editing = false; } }
  },
  created() {
    // Status buka/tutup kategori = kenyamanan per-device, cukup di browser (bukan data penting)
    try { this.collapsed = JSON.parse(localStorage.getItem('ws_page_guide_collapsed') || '{}') || {}; } catch (_e) { this.collapsed = {}; }
  },
  methods: {
    colorOf(name) {
      // Warna mengikuti palet tema app; yang pertama ikut warna tema aktif
      const palette = ['var(--color-terracotta)', '#5F8575', '#4A7A96', '#8A609C', '#8C6239', '#DDA15E', '#A3B18A', '#C23939'];
      if (name === 'Tanpa kategori') return '#A09488';
      let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
      return palette[h % palette.length];
    },
    isClosed(key) { return !!this.collapsed[key]; },
    saveCollapsed() { try { localStorage.setItem('ws_page_guide_collapsed', JSON.stringify(this.collapsed)); } catch (_e) { /* abaikan */ } },
    toggle(key) { this.collapsed = { ...this.collapsed, [key]: !this.collapsed[key] }; this.saveCollapsed(); },
    toggleAll() {
      const close = !this.allClosed;
      const next = {};
      this.groups.forEach(g => { if (close) next[g.key] = true; });
      this.collapsed = next; this.saveCollapsed();
    },
    load() {
      try {
        const raw = WorkspaceStorage.getItem('ws_page_guide');
        const arr = raw ? JSON.parse(raw) : [];
        this.items = Array.isArray(arr) ? arr : [];
      } catch (_e) { this.items = []; }
    },
    persist() {
      try { WorkspaceStorage.setItem('ws_page_guide', JSON.stringify(this.items)); } catch (_e) { /* abaikan */ }
    },
    startAdd() { this.form = { id: null, title: '', category: '', note: '', pageKey: '' }; this.editing = true; },
    startEdit(it) {
      this.form = { id: it.id, title: it.title, category: it.category || '', note: it.note || '', pageKey: it.pageKey || '' };
      this.editing = true;
    },
    cancel() { this.editing = false; },
    save() {
      const title = this.form.title.trim();
      if (!title) return;
      const data = { title, category: this.form.category.trim(), note: this.form.note.trim(), pageKey: this.form.pageKey || '' };
      if (this.form.id) {
        this.items = this.items.map(x => x.id === this.form.id ? { ...x, ...data } : x);
      } else {
        this.items = [...this.items, { id: 'pg-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ...data }];
      }
      this.persist();
      // Pastikan kategori tempat item disimpan terbuka, supaya langsung kelihatan
      const key = data.category || 'Tanpa kategori';
      if (this.collapsed[key]) { this.collapsed = { ...this.collapsed, [key]: false }; this.saveCollapsed(); }
      this.editing = false;
    },
    remove(it) {
      if (!confirm(`Hapus petunjuk "${it.title}"?`)) return;
      this.items = this.items.filter(x => x.id !== it.id);
      this.persist();
    }
  }
};

// Start application
const app = createApp(App);

// Helper global di template: ubah referensi foto privat (sb:...) → signed URL sementara
app.config.globalProperties.$ph = (v) => (globalThis.PhotoStorage ? PhotoStorage.url(v) : v);

// Register individual modular components
app.component('desk-rapi', DeskRapi);
app.component('job-logbook', JobLogbook);
app.component('calendar-moment', CalendarMoment);
app.component('content-tracker', ContentTracker);
app.component('interview-practice', InterviewPractice);
app.component('daily-nutrition', DailyNutrition);
app.component('habit-tracker', HabitTracker);
app.component('quest-bank', QuestBank);
app.component('quest-picker', QuestPicker);
app.component('pomodoro-timer', PomodoroTimer);
app.component('google-calendar', GoogleCalendar);
app.component('floating-countdown-timer', FloatingCountdownTimer);
app.component('financial-tracker', FinancialTracker);
app.component('career-foundation', CareerFoundation);
app.component('my-portfolio', MyPortfolio);
app.component('cpns-prep', CpnsPrep);
app.component('job-application-tracker', JobApplicationTracker);
app.component('magnet-connection-tracker', MagnetConnectionTracker);
app.component('company-database', CompanyDatabase);
app.component('career-nav-fab', CareerNavFab);
app.component('notification-panel', NotificationPanel);
app.component('expandable-text', ExpandableText);
app.component('reminder-popup', ReminderPopup);
app.component('reminder-checklist', ReminderChecklist);
app.component('quran-noon-popup', QuranNoonPopup);
app.component('daily-quote-popup', DailyQuotePopup);
app.component('moment-evening-popup', MomentEveningPopup);
app.component('missed-tasks-page', MissedTasksPage);
app.component('inspiration-board', InspirationBoard);
app.component('journal-question-board', JournalQuestionBoard);
app.component('dzikir-counter', DzikirCounter);
app.component('bucket-list-yearly', BucketList100);
app.component('quran-reader', QuranReader);
app.component('wish-list-2026', WishList2026);
app.component('daily-stok', DailyStok);
app.component('page-guide', PageGuide);
app.component('notif-sound-settings', NotifSoundSettings);
app.component('daily-pdf-dialog', DailyPdfDialog);
app.component('push-notif-toggle', PushNotifToggle);
app.component('daily-question-float', DailyQuestionFloat);
app.component('daily-question-float-circle', DailyQuestionFloatCircle);

app.mount('#app');
