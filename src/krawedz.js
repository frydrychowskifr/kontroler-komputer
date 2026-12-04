// EdgeWidgets: wspólne miejsce przy krawędzi ekranu dla widżetów różnych aplikacji (np. pasek T3).
// Każdy widżet trzyma JEDEN plik %LOCALAPPDATA%\EdgeWidgets\<id>.json z pasem, który zajmuje:
//   { id, pid, edge: 'right'|'left', display: {x,y,width,height}, top, bottom, width, anchor: 'top'|'bottom', updated }
// (współrzędne ekranu w DIP, jak w Electronie). Plik jest odświeżany co 30 s i usuwany, gdy widżet znika.
// Czytający bierze tylko świeże wpisy (≤ 90 s) żywych procesów. Umowa: widżety „top” trzymają się nad „bottom”.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const katalog = () => path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'EdgeWidgets');
const ZYWY_MS = 90_000;

function zyjeProces(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

function utworzKrawedz(id, { dir = katalog } = {}) {
  let ostatni = null;
  let zegar = null;
  const plik = () => path.join(dir(), `${id}.json`);
  const zapisz = (w) => {
    try {
      fs.mkdirSync(dir(), { recursive: true });
      const tmp = `${plik()}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ ...w, id, pid: process.pid, updated: Date.now() }));
      fs.renameSync(tmp, plik());
    } catch (err) { console.warn('EdgeWidgets: zapis:', err.message); }
  };
  return {
    /** Zapisuje pas (tylko gdy się zmienił; i tak odświeżany co 30 s). */
    ustaw(w) {
      const s = JSON.stringify(w);
      if (s !== JSON.stringify(ostatni)) { ostatni = w; zapisz(w); }
      if (!zegar) { zegar = setInterval(() => { if (ostatni) zapisz(ostatni); }, 30_000); zegar.unref?.(); }
    },
    zwolnij() {
      ostatni = null;
      clearInterval(zegar); zegar = null;
      try { fs.unlinkSync(plik()); } catch { /* już nie ma */ }
    },
    /** Świeże wpisy innych widżetów. */
    inne() {
      let pliki = [];
      try { pliki = fs.readdirSync(dir()).filter((f) => f.endsWith('.json') && f !== `${id}.json`); } catch { return []; }
      const teraz = Date.now();
      return pliki.flatMap((f) => {
        try {
          const w = JSON.parse(fs.readFileSync(path.join(dir(), f), 'utf8'));
          const ok = Number.isFinite(w.top) && Number.isFinite(w.bottom) && teraz - w.updated <= ZYWY_MS && (!w.pid || zyjeProces(w.pid));
          return ok ? [w] : [];
        } catch { return []; }
      });
    },
  };
}

module.exports = { utworzKrawedz, katalog };
