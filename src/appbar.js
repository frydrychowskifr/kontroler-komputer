// Rezerwacja miejsca w obszarze roboczym Windows przez SHAppBarMessage.
// Rejestrujemy osobne, przezroczyste okno o szerokości samego paska. Okno osi
// jest szersze, aby mieściło też karty otwierane przez użytkownika.
function utworzAppBar({ BrowserWindow, screen, ponow }) {
  let okno, wyslij, wiadomosc, restartPowłoki;
  let rejestracja = false;
  let ostatnie, prostokat, ostatniFizyczny;
  const ABM = { new: 0, remove: 1, queryPos: 2, setPos: 3 };

  const dane = (rc = { left: 0, top: 0, right: 0, bottom: 0 }, uEdge = 0) => {
    const uchwyt = okno.getNativeWindowHandle();
    return { cbSize: wyslij.rozmiar, hWnd: uchwyt.length === 8 ? uchwyt.readBigUInt64LE() : uchwyt.readUInt32LE(), uCallbackMessage: wiadomosc, uEdge, rc, lParam: 0 };
  };
  function przygotuj() {
    if (!wyslij) {
      const koffi = require('koffi');
      const rect = koffi.struct({ left: 'int32_t', top: 'int32_t', right: 'int32_t', bottom: 'int32_t' });
      const appbar = koffi.struct({ cbSize: 'uint32_t', hWnd: 'uintptr_t', uCallbackMessage: 'uint32_t', uEdge: 'uint32_t', rc: rect, lParam: 'intptr_t' });
      wyslij = koffi.load('shell32.dll').func('__stdcall', 'SHAppBarMessage', 'uintptr_t', ['uint32_t', koffi.inout(koffi.pointer(appbar))]);
      wyslij.rozmiar = koffi.sizeof(appbar);
      const zarejestruj = koffi.load('user32.dll').func('__stdcall', 'RegisterWindowMessageW', 'uint32_t', ['str16']);
      wiadomosc = zarejestruj('Kontroler.Komputer.AppBar');
      restartPowłoki = zarejestruj('TaskbarCreated');
      if (!wiadomosc || !restartPowłoki) throw new Error('Windows nie zarejestrował komunikatów AppBar.');
    }
    if (okno) return;
    okno = new BrowserWindow({ show: false, frame: false, skipTaskbar: true, focusable: false, transparent: true,
      webPreferences: { sandbox: true } });
    okno.setIgnoreMouseEvents(true);
    okno.hookWindowMessage(wiadomosc, (wParam) => { if (wParam.readUInt32LE(0) === 1) ponow(); }); // ABN_POSCHANGED
    okno.hookWindowMessage(restartPowłoki, () => { rejestracja = false; ostatnie = ostatniFizyczny = undefined; ponow(); });
  }

  function zwolnij() {
    if (rejestracja) wyslij(ABM.remove, dane());
    rejestracja = false;
    ostatnie = undefined;
    prostokat = undefined;
    ostatniFizyczny = undefined;
  }

  return {
    ustaw(ekran, prawa, szerokosc, force = false) {
      if (process.platform !== 'win32' || !szerokosc) { zwolnij(); return undefined; }
      const klucz = JSON.stringify([ekran.id, ekran.bounds, ekran.scaleFactor, prawa, szerokosc]);
      if (!force && klucz === ostatnie) return prostokat;
      przygotuj();
      if (!rejestracja) rejestracja = Boolean(wyslij(ABM.new, dane()));
      if (!rejestracja) return undefined;
      const fiz = screen.dipToScreenRect(null, ekran.bounds);
      const px = Math.max(1, Math.round(szerokosc * ekran.scaleFactor));
      const abd = dane({ left: fiz.x, top: fiz.y, right: fiz.x + fiz.width, bottom: fiz.y + fiz.height }, prawa ? 2 : 0);
      if (!wyslij(ABM.queryPos, abd)) { zwolnij(); return undefined; }
      if (prawa) abd.rc.left = abd.rc.right - px;
      else abd.rc.right = abd.rc.left + px;
      const fizyczny = JSON.stringify([abd.uEdge, abd.rc]);
      if (fizyczny === ostatniFizyczny && klucz === ostatnie) return prostokat;
      if (!wyslij(ABM.setPos, abd)) { zwolnij(); return undefined; }
      const { left, top, right, bottom } = abd.rc;
      prostokat = screen.screenToDipRect(null, { x: left, y: top, width: right - left, height: bottom - top });
      okno.setBounds(prostokat);
      ostatnie = klucz;
      ostatniFizyczny = fizyczny;
      return prostokat;
    },
    zwolnij,
    zamknij() { zwolnij(); okno?.destroy(); okno = undefined; },
  };
}

module.exports = { utworzAppBar };
