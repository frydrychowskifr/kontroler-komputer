// Ustawienia tego komputera: co i jak pokazywać. Nic z tego nie trafia na serwer.

const ustawieniaDomyslne = () => ({
  adres: '',
  profile: { work: true, personal: true },
  pokaz: { kontrole: true, pytania: true, przypomnienia: true, agenci: true },
  agenci: null,
  wyglad: {},
  krawedz: 'prawa',
  widok: 'widzet',
  ukladKrawedzi: 2,
  godzOd: 8,
  godzDo: 18,
  ruch: 'zasilacz',
  powiadomienia: 'kazda',
  ciszaOd: '18:00',
  ciszaDo: '08:00',
  akcje: true,
  autostart: true,
  chowaj: false,
  rozmiarOsi: 'mniejszy',
  rezerwujMiejsce: false,
  pelnyEkran: true,
  skrot: 'Ctrl+Alt+K',
});

/** Tylko adres https (albo lokalny do testów), bez ścieżki i ukośnika na końcu. */
function oczyscAdres(surowy) {
  try {
    const u = new URL(String(surowy ?? '').trim());
    const lokalny = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.protocol !== 'https:' && !(lokalny && u.protocol === 'http:')) return '';
    return u.origin;
  } catch { return ''; }
}

const godzina = (v, d) => (typeof v === 'string' && /^(([01]\d|2[0-3]):[0-5]\d)?$/.test(v) ? v : d);
const flaga = (v, d) => (typeof v === 'boolean' ? v : d);
const KOLOR = /^#[0-9a-f]{6}$/i;
const TWARZE = ['eyes', 'round', 'visor', 'arcs', 'cyclops'];
const KSZTALTY = ['square', 'circle', 'drop'];
const ROZMIARY_OSI = ['maksymalny', 'mniejszy', 'ikony', 'ukryty'];

/** Każde pole sprawdzone osobno; złe wartości wracają do domyślnych. */
function oczyscUstawienia(s) {
  const d = ustawieniaDomyslne();
  const r = s && typeof s === 'object' ? s : {};
  let od = Number.isInteger(r.godzOd) && r.godzOd >= 0 && r.godzOd <= 23 ? r.godzOd : d.godzOd;
  let doG = Number.isInteger(r.godzDo) && r.godzDo >= 1 && r.godzDo <= 24 ? r.godzDo : d.godzDo;
  if (doG - od < 2) [od, doG] = [d.godzOd, d.godzDo];
  const wyglad = {};
  for (const [id, w] of Object.entries(r.wyglad && typeof r.wyglad === 'object' ? r.wyglad : {}).slice(0, 50)) {
    if (!/^[a-z0-9]{1,30}$/i.test(id) || !w || typeof w !== 'object') continue;
    wyglad[id] = {
      ...(KOLOR.test(w.kolor) ? { kolor: w.kolor } : {}),
      ...(TWARZE.includes(w.twarz) ? { twarz: w.twarz } : {}),
      ...(KSZTALTY.includes(w.ksztalt) ? { ksztalt: w.ksztalt } : {}),
    };
  }
  return {
    adres: oczyscAdres(r.adres),
    profile: { work: flaga(r.profile?.work, true), personal: flaga(r.profile?.personal, true) },
    pokaz: {
      kontrole: flaga(r.pokaz?.kontrole, true), pytania: flaga(r.pokaz?.pytania, true),
      przypomnienia: flaga(r.pokaz?.przypomnienia, true), agenci: flaga(r.pokaz?.agenci, true),
    },
    agenci: Array.isArray(r.agenci) ? r.agenci.filter((a) => typeof a === 'string' && /^[a-z0-9]{1,30}$/i.test(a)).slice(0, 50) : null,
    wyglad,
    krawedz: r.krawedz === 'prawa' ? 'prawa' : 'lewa',
    widok: r.widok === 'os' ? 'os' : 'widzet',
    // 2 = widżet przeniesiony raz na prawą krawędź (wspólne miejsce z paskiem T3, 2026-12-04).
    ukladKrawedzi: r.ukladKrawedzi === 2 ? 2 : 0,
    rozmiarOsi: ROZMIARY_OSI.includes(r.rozmiarOsi) ? r.rozmiarOsi : r.chowaj === true ? 'ikony' : d.rozmiarOsi,
    rezerwujMiejsce: flaga(r.rezerwujMiejsce, d.rezerwujMiejsce),
    godzOd: od,
    godzDo: doG,
    ruch: ['zawsze', 'zasilacz', 'nigdy'].includes(r.ruch) ? r.ruch : d.ruch,
    powiadomienia: ['kazda', 'rano', 'pilne'].includes(r.powiadomienia) ? r.powiadomienia : d.powiadomienia,
    ciszaOd: godzina(r.ciszaOd, d.ciszaOd),
    ciszaDo: godzina(r.ciszaDo, d.ciszaDo),
    akcje: flaga(r.akcje, true),
    autostart: flaga(r.autostart, true),
    chowaj: flaga(r.chowaj, false),
    pelnyEkran: flaga(r.pelnyEkran, true),
    skrot: oczyscSkrot(r.skrot) || d.skrot,
  };
}

/** Skrót globalny: Ctrl/Alt/Shift + litera, cyfra albo F1–F12 (same F-klawisze też wolno). */
function oczyscSkrot(v) {
  if (typeof v !== 'string') return '';
  const czesci = v.split('+');
  const klawisz = czesci.pop();
  const mody = czesci.filter((m, i, t) => ['Ctrl', 'Alt', 'Shift'].includes(m) && t.indexOf(m) === i);
  if (mody.length !== czesci.length) return '';
  if (/^F([1-9]|1[0-2])$/.test(klawisz)) return [...mody, klawisz].join('+');
  return /^[A-Z0-9]$/.test(klawisz) && mody.length ? [...mody, klawisz].join('+') : '';
}

/** Czy teraz trwają godziny ciszy (także przez północ, np. 18:00–8:00). */
function wCiszy(u, teraz = new Date()) {
  if (!u.ciszaOd || !u.ciszaDo) return false;
  const m = (g) => { const [a, b] = g.split(':').map(Number); return a * 60 + b; };
  const t = teraz.getHours() * 60 + teraz.getMinutes();
  const a = m(u.ciszaOd);
  const b = m(u.ciszaDo);
  return a <= b ? t >= a && t < b : t >= a || t < b;
}

module.exports = { ustawieniaDomyslne, oczyscUstawienia, oczyscAdres, oczyscSkrot, wCiszy, ROZMIARY_OSI };
