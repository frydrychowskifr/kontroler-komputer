// Kontroler na komputer: cienka skorupka wokół webapki Kontrolera.
// Okna: główne (Kontroler jak w przeglądarce), oś dnia przy krawędzi (?komputer=os),
// ustawienia komputera (?komputer=ustawienia) i jednorazowe „Podaj adres Kontrolera”.
// Cały wygląd i dane osi są w webapce (web/komputer-ui.js) — aktualizują się z serwerem.
// Tu: okna, ikona przy zegarze, powiadomienia, autostart, aktualizacje, ustawienia komputera.

const { app, BrowserWindow, Tray, Menu, Notification, globalShortcut, ipcMain, nativeImage, nativeTheme, powerMonitor, screen, shell } = require('electron');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { autoUpdater } = require('electron-updater');
const { ustawieniaDomyslne, oczyscUstawienia, oczyscAdres, wCiszy, ROZMIARY_OSI } = require('./ustawienia.js');
const { utworzAppBar } = require('./appbar.js');
const { utworzKrawedz } = require('./krawedz.js');

const PARTYCJA = 'persist:kontroler';
const PROTOKOL = 'kontroler-komputer';
const plikUstawien = () => path.join(app.getPath('userData'), 'ustawienia.json');

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}
app.setAppUserModelId('com.kontroler.komputer');
if (!app.isDefaultProtocolClient(PROTOKOL)) app.setAsDefaultProtocolClient(PROTOKOL);

let ust = ustawieniaDomyslne();
try { ust = oczyscUstawienia(JSON.parse(fs.readFileSync(plikUstawien(), 'utf8'))); } catch { /* pierwszy start */ }
// 1.4.0: widżet jeden raz przenosimy na prawą krawędź — tam stoi też pasek T3 (wspólne miejsce, EdgeWidgets).
const przeniesNaPrawo = ust.ukladKrawedzi !== 2;
if (przeniesNaPrawo) { ust.krawedz = 'prawa'; ust.ukladKrawedzi = 2; }
let kolejkaZapisu = Promise.resolve();
const zapisz = () => {
  const dane = JSON.stringify(ust, null, 2);
  kolejkaZapisu = kolejkaZapisu.then(async () => {
    const plik = plikUstawien();
    await fs.promises.writeFile(`${plik}.tmp`, dane);
    await fs.promises.rename(`${plik}.tmp`, plik);
  }).catch((err) => console.warn('Kontroler: zapis ustawień:', err.message));
  return kolejkaZapisu;
};

let glowne = null;
let os = null;
let oknoUstawien = null;
let oknoStartu = null;
let oknoZapisu = null;
let zajetyEkran = false;
let skrotBlad = false;
let zasobnik = null;
let liczba = 0;
let ciszaDo = 0;
let ksztalt = [];
let czekaNaLogowanie = false;
let osGotowa = false;
let wychodze = false;
let trybOsi = ust.rozmiarOsi;
let ostatniWidoczny = trybOsi === 'ukryty' ? 'mniejszy' : trybOsi;
let szerokoscPaska = 0;
let bladAppBar = false;
let pasOsi = null; // { top, bottom, width } w pikselach okna osi — z ka:zajete
const krawedz = utworzKrawedz('kontroler');
const ustawieniaOkien = () => ({ ...ust, trybOsi, wersja: app.getVersion(), skrotBlad, bladAppBar });

const zyje = (w) => w && !w.isDestroyed();
const pochodzenie = () => (ust.adres ? new URL(ust.adres).origin : '');
/** IPC tylko z naszych okien z adresu Kontrolera. */
const zaufane = (event) => {
  try { return new URL(event.senderFrame.url).origin === pochodzenie(); } catch { return false; }
};
const ruch = () => ust.ruch === 'zawsze' || (ust.ruch !== 'nigdy' && !powerMonitor.isOnBatteryPower());
const bezGpu = () => !String(app.getGPUFeatureStatus().gpu_compositing ?? 'enabled').startsWith('enabled');

const webPreferences = () => ({
  partition: PARTYCJA,
  preload: path.join(__dirname, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
});
const pilnujNawigacji = (w) => {
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  w.webContents.on('will-navigate', (e, url) => {
    if (new URL(url).origin !== pochodzenie()) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); }
  });
};

// ── Główne okno ─────────────────────────────────────────────────────────────

const WYSOKOSC_BELKI = 36; // = --belka w web/uklad.css
function pokazGlowne(hash = '') {
  if (!ust.adres) return pokazStart();
  if (!zyje(glowne)) {
    // Bez systemowej belki: strona rysuje swój pasek do przeciągania (web/okno-ui.js), a przyciski
    // okna rysuje Windows w kolorach, które strona podaje przez ka:kolor-okna.
    const ciemny = nativeTheme.shouldUseDarkColors;
    glowne = new BrowserWindow({
      width: 1280, height: 860, show: false, title: 'Kontroler', backgroundColor: ciemny ? '#0C0C0D' : '#F1F1F0', autoHideMenuBar: true,
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: ciemny ? '#0C0C0D' : '#F1F1F0', symbolColor: ciemny ? '#EDEDED' : '#161616', height: WYSOKOSC_BELKI },
      webPreferences: webPreferences(),
    });
    glowne.setMenu(null);
    pilnujNawigacji(glowne);
    glowne.on('close', (e) => { if (!wychodze) { e.preventDefault(); glowne.hide(); } });
    glowne.loadURL(`${ust.adres}/${hash}`);
    glowne.once('ready-to-show', () => glowne.show());
    return;
  }
  if (hash) glowne.webContents.executeJavaScript(`location.hash = ${JSON.stringify(hash)}`).catch(() => {});
  glowne.show();
  glowne.focus();
}

// ── Oś dnia ─────────────────────────────────────────────────────────────────

const SZEROKOSC_OSI = 800;
let ponowAppBar;
const appbar = utworzAppBar({ BrowserWindow, screen, ponow: () => {
  clearTimeout(ponowAppBar);
  ponowAppBar = setTimeout(() => ustawOs(true), 100);
} });
const osWidoczna = () => osGotowa && trybOsi !== 'ukryty' && !zajetyEkran && !wychodze;
function ustawOs(force = false) {
  if (!zyje(os)) return;
  const monitor = screen.getPrimaryDisplay();
  const prawa = ust.krawedz === 'prawa';
  const rezerwa = ust.rezerwujMiejsce && osWidoczna() ? szerokoscPaska : 0;
  let obszar;
  try { obszar = appbar.ustaw(monitor, prawa, rezerwa, force); }
  catch (err) { appbar.zwolnij(); if (!bladAppBar) console.warn('Kontroler AppBar:', err.message); }
  const blad = !!rezerwa && !obszar;
  if (bladAppBar !== blad) {
    bladAppBar = blad;
    if (osGotowa) os.webContents.send('ka:ustawienia', ustawieniaOkien());
  }
  const ekran = obszar ?? screen.getPrimaryDisplay().workArea;
  const szerokosc = Math.min(SZEROKOSC_OSI, monitor.bounds.width);
  const pozycja = { x: prawa ? ekran.x + ekran.width - szerokosc : ekran.x, y: ekran.y, width: szerokosc, height: ekran.height };
  const bylo = os.getBounds();
  if (Object.keys(pozycja).some((k) => pozycja[k] !== bylo[k])) os.setBounds(pozycja);
  zglosKrawedz();
}
/** Wspólne miejsce przy krawędzi: zapisujemy pas widżetu, żeby inne widżety (pasek T3) go omijały. */
function zglosKrawedz() {
  if (!zyje(os) || !osWidoczna() || !pasOsi) { krawedz.zwolnij(); return; }
  const b = os.getBounds();
  const ekran = screen.getDisplayMatching(b).bounds;
  krawedz.ustaw({ edge: ust.krawedz === 'prawa' ? 'right' : 'left', display: { x: ekran.x, y: ekran.y, width: ekran.width, height: ekran.height },
    top: b.y + pasOsi.top, bottom: b.y + pasOsi.bottom, width: pasOsi.width, anchor: 'bottom' });
}
function pokazLubUkryjOs() {
  if (!zyje(os)) return;
  ustawOs();
  if (osWidoczna()) { if (!os.isVisible()) os.showInactive(); }
  else os.hide();
  zglosKrawedz();
}
function zmienTrybOsi(tryb) {
  if (!ROZMIARY_OSI.includes(tryb) || tryb === trybOsi) return;
  trybOsi = tryb;
  if (tryb !== 'ukryty') ostatniWidoczny = tryb;
  pokazLubUkryjOs();
  if (zyje(os)) os.webContents.send('ka:ustawienia', ustawieniaOkien());
  else if (tryb !== 'ukryty') otworzOs();
  odswiezZasobnik();
}
function zastosujKsztalt() {
  if (zyje(os)) os.setShape(bezGpu() ? ksztalt : []);
}
function otworzOs() {
  if (!ust.adres || zyje(os)) return;
  os = new BrowserWindow({
    width: SZEROKOSC_OSI, height: 600, show: false, frame: false, transparent: true, backgroundColor: '#00000000',
    hasShadow: false, resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false,
    skipTaskbar: true, focusable: true, alwaysOnTop: true, webPreferences: { ...webPreferences(), backgroundThrottling: false },
  });
  os.setAlwaysOnTop(true, 'floating');
  os.setIgnoreMouseEvents(true, { forward: true });
  pilnujNawigacji(os);
  os.on('blur', () => { if (zyje(os)) os.webContents.send('ka:utrata-fokusu'); });
  os.on('closed', () => { os = null; osGotowa = false; szerokoscPaska = 0; pasOsi = null; appbar.zwolnij(); krawedz.zwolnij(); });
  // Oś pokazuje się dopiero, gdy strona potwierdzi tryb osi (ka:gotowa). Bez logowania albo ze
  // starszym serwerem bez tego trybu okno zostaje ukryte zamiast zasłaniać pół ekranu.
  osGotowa = false;
  os.webContents.on('did-start-navigation', (info) => {
    if (!info.isMainFrame || info.isSameDocument) return;
    osGotowa = false;
    szerokoscPaska = 0;
    pokazLubUkryjOs();
  });
  ustawOs();
  os.loadURL(`${ust.adres}/?komputer=os`);
}

let obserwator = null;
function pilnujWyjscia() {
  clearInterval(obserwator);
  obserwator = setInterval(() => {
    if (!zyje(os)) return clearInterval(obserwator);
    const p = screen.getCursorScreenPoint();
    const b = os.getBounds();
    if (p.x >= b.x && p.x < b.x + b.width && p.y >= b.y && p.y < b.y + b.height) return;
    clearInterval(obserwator);
    os.setIgnoreMouseEvents(true, { forward: true });
    os.webContents.send('ka:wyjscie');
  }, 200);
}

// ── Ustawienia i pierwszy start ─────────────────────────────────────────────

function pokazUstawienia() {
  if (!ust.adres) return pokazStart();
  if (zyje(oknoUstawien)) return oknoUstawien.focus();
  oknoUstawien = new BrowserWindow({ width: 680, height: 860, title: 'Kontroler na tym komputerze', backgroundColor: '#F5F4EF', autoHideMenuBar: true, webPreferences: webPreferences() });
  oknoUstawien.setMenu(null);
  pilnujNawigacji(oknoUstawien);
  oknoUstawien.on('closed', () => { oknoUstawien = null; });
  oknoUstawien.loadURL(`${ust.adres}/?komputer=ustawienia`);
}

function pokazStart() {
  if (zyje(oknoStartu)) return oknoStartu.focus();
  oknoStartu = new BrowserWindow({ width: 520, height: 360, title: 'Kontroler', resizable: false, backgroundColor: '#F5F4EF', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload-start.js'), contextIsolation: true, sandbox: true } });
  oknoStartu.setMenu(null);
  oknoStartu.on('closed', () => { oknoStartu = null; });
  oknoStartu.loadFile(path.join(__dirname, 'start.html'));
}
ipcMain.handle('start:adres', async (event, surowy) => {
  if (!zyje(oknoStartu) || event.sender !== oknoStartu.webContents) return { ok: false };
  const adres = oczyscAdres(surowy);
  if (!adres) return { ok: false, blad: 'Podaj adres zaczynający się od https://' };
  try {
    const r = await fetch(`${adres}/health`);
    if (!r.ok) throw new Error();
  } catch { return { ok: false, blad: 'Pod tym adresem nie odpowiada Kontroler.' }; }
  ust.adres = adres;
  zapisz();
  oknoStartu.close();
  pokazGlowne();
  otworzOs();
  return { ok: true };
});

// ── Most z webapką (preload.js) ─────────────────────────────────────────────

const zOsi = (event) => zyje(os) && event.sender === os.webContents && zaufane(event);
ipcMain.handle('ka:ustawienia', (event) => (zaufane(event) ? ustawieniaOkien() : null));
ipcMain.on('ka:zapisz', (event, nowe) => {
  if (!zaufane(event) || !zyje(oknoUstawien) || event.sender !== oknoUstawien.webContents) return;
  const poprzedniRozmiar = ust.rozmiarOsi, poprzedniWidok = ust.widok;
  ust = oczyscUstawienia({ ...nowe, adres: ust.adres, ukladKrawedzi: 2 });
  zapisz();
  app.setLoginItemSettings({ openAtLogin: ust.autostart, args: ['--ukryty'] });
  if (poprzedniRozmiar !== ust.rozmiarOsi) zmienTrybOsi(ust.rozmiarOsi);
  pokazLubUkryjOs();
  zarejestrujSkrot();
  pilnujPelnegoEkranu();
  if (zyje(os)) os.webContents.send('ka:ustawienia', ustawieniaOkien());
  // Widżet albo dawna oś — strona wybiera wygląd przy starcie, więc przeładowujemy.
  if (poprzedniWidok !== ust.widok && zyje(os)) { pasOsi = null; os.webContents.reload(); }
});
ipcMain.on('ka:zajete', (event, pas) => {
  if (!zOsi(event) || !pas || ![pas.top, pas.bottom, pas.width].every(Number.isFinite) || pas.bottom <= pas.top) return;
  pasOsi = { top: Math.round(pas.top), bottom: Math.round(pas.bottom), width: Math.round(pas.width) };
  zglosKrawedz();
});
ipcMain.on('ka:rozmiar-osi', (event, tryb) => { if (zOsi(event)) zmienTrybOsi(tryb); });
ipcMain.on('ka:rezerwuj-miejsce', (event, wlacz) => {
  if (!zOsi(event) || typeof wlacz !== 'boolean' || ust.rezerwujMiejsce === wlacz) return;
  ust.rezerwujMiejsce = wlacz;
  zapisz();
  ustawOs();
  for (const okno of [os, oknoUstawien]) if (zyje(okno)) okno.webContents.send('ka:ustawienia', ustawieniaOkien());
});
ipcMain.on('ka:otworz-ustawienia', (event) => { if (zOsi(event)) pokazUstawienia(); });
ipcMain.on('ka:szerokosc-osi', (event, width) => {
  if (!zOsi(event) || !Number.isFinite(width) || width < 0 || width > 380 || szerokoscPaska === width) return;
  szerokoscPaska = Math.round(width);
  ustawOs();
});
ipcMain.on('ka:trafienie', (event, wSrodku) => {
  if (!zOsi(event)) return;
  os.setIgnoreMouseEvents(wSrodku !== true, { forward: true });
  if (wSrodku === true) pilnujWyjscia();
});
ipcMain.on('ka:ksztalt', (event, prostokaty) => {
  if (!zOsi(event) || !Array.isArray(prostokaty)) return;
  ksztalt = prostokaty.slice(0, 16).filter((r) => ['x', 'y', 'width', 'height'].every((k) => Number.isFinite(r?.[k])))
    .map((r) => ({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }));
  zastosujKsztalt();
});
ipcMain.on('ka:menu', (event) => { if (zOsi(event)) menuZasobnika().popup({ window: os }); });
ipcMain.on('ka:otworz', (event, hash) => {
  if (!zaufane(event)) return;
  pokazGlowne(typeof hash === 'string' && /^#[\w\-/]*$/.test(hash) ? hash : '');
});
ipcMain.on('ka:licznik', (event, n) => {
  if (!zOsi(event) || !Number.isFinite(n)) return;
  liczba = Math.max(0, Math.round(n));
  odswiezZasobnik();
});
const KOLOR = /^#[0-9a-f]{6}$/i;
ipcMain.on('ka:kolor-okna', (event, k) => {
  if (!zaufane(event) || !zyje(glowne) || event.sender !== glowne.webContents) return;
  if (!KOLOR.test(k?.tlo ?? '') || !KOLOR.test(k?.symbole ?? '')) return;
  glowne.setTitleBarOverlay({ color: k.tlo, symbolColor: k.symbole, height: WYSOKOSC_BELKI });
  glowne.setBackgroundColor(k.tlo);
});
ipcMain.on('ka:zaloguj', (event) => {
  if (!zaufane(event)) return;
  czekaNaLogowanie = true;
  pokazGlowne();
});
ipcMain.on('ka:zamknij', (event) => {
  if (zyje(oknoUstawien) && event.sender === oknoUstawien.webContents) oknoUstawien.close();
  if (zyje(oknoZapisu) && event.sender === oknoZapisu.webContents) oknoZapisu.hide();
});
ipcMain.on('ka:aktualizuj', (event) => { if (zaufane(event)) autoUpdater.checkForUpdatesAndNotify().catch(() => {}); });
ipcMain.on('ka:powiadom', (event, p) => {
  if (!zOsi(event) || typeof p !== 'object' || p === null) return;
  if (Date.now() < ciszaDo || wCiszy(ust) || zajetyEkran) return;
  pokazPowiadomienie(p);
});

// Przy logowaniu w głównym oknie oś nie wie o nowej sesji — przeładowujemy ją co chwilę, aż zobaczy.
setInterval(() => {
  if (czekaNaLogowanie && zyje(os)) os.webContents.reload();
}, 15_000);
ipcMain.on('ka:gotowa', (event) => {
  if (!zOsi(event)) return;
  czekaNaLogowanie = false;
  osGotowa = true;
  pokazLubUkryjOs();
});
// Oś, która się nie zgłosiła (brak sesji, serwer w trakcie aktualizacji), próbuje ponownie co minutę.
setInterval(() => { if (zyje(os) && !osGotowa && !czekaNaLogowanie) os.webContents.reload(); }, 60_000);

// ── Powiadomienia z przyciskami ─────────────────────────────────────────────

const xml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
function pokazPowiadomienie(p) {
  if (!Notification.isSupported()) return;
  const tytul = String(p.tytul ?? 'Kontroler').slice(0, 200);
  const tresc = String(p.tresc ?? '').slice(0, 400);
  const hash = typeof p.hash === 'string' && /^#[\w\-/]*$/.test(p.hash) ? p.hash : '';
  const akcje = Array.isArray(p.akcje) ? p.akcje.slice(0, 3).filter((a) => Array.isArray(a) && /^[a-z0-9]+$/.test(a[1])) : [];
  const link = (parametry) => `${PROTOKOL}://akcja?${new URLSearchParams(parametry)}`;
  const opcje = { title: tytul, body: tresc };
  if (process.platform === 'win32') {
    opcje.toastXml = `<toast activationType="protocol" launch="${xml(link({ otworz: hash }))}"><visual><binding template="ToastGeneric"><text>${xml(tytul)}</text><text>${xml(tresc)}</text></binding></visual>${
      akcje.length || hash ? `<actions>${akcje.map(([n, a]) => `<action content="${xml(n)}" activationType="protocol" arguments="${xml(link({ klucz: String(p.klucz ?? ''), akcja: a }))}"/>`).join('')}<action content="Otwórz" activationType="protocol" arguments="${xml(link({ otworz: hash }))}"/></actions>` : ''}</toast>`;
  }
  const n = new Notification(opcje);
  n.on('click', () => pokazGlowne(hash));
  n.show();
}
function obsluzLink(url) {
  if (!String(url).startsWith(`${PROTOKOL}://`)) return;
  const q = new URL(url).searchParams;
  if (q.has('akcja') && zyje(os)) os.webContents.send('ka:akcja', { klucz: q.get('klucz'), akcja: q.get('akcja') });
  else pokazGlowne(/^#[\w\-/]*$/.test(q.get('otworz') ?? '') ? q.get('otworz') : '');
}
app.on('second-instance', (_e, argv) => {
  const link = argv.find((a) => a.startsWith(`${PROTOKOL}://`));
  if (link) obsluzLink(link); else pokazGlowne();
});

// ── Szybki zapis pod skrótem ────────────────────────────────────────────────

function pokazZapis() {
  if (!ust.adres) return pokazStart();
  if (!zyje(oknoZapisu)) {
    oknoZapisu = new BrowserWindow({ width: 480, height: 430, show: false, title: 'Zapisz w Kontrolerze', resizable: false, minimizable: false,
      maximizable: false, alwaysOnTop: true, skipTaskbar: true, backgroundColor: '#F5F4EF', autoHideMenuBar: true, webPreferences: webPreferences() });
    oknoZapisu.setMenu(null);
    pilnujNawigacji(oknoZapisu);
    oknoZapisu.on('close', (e) => { if (!wychodze) { e.preventDefault(); oknoZapisu.hide(); } });
    oknoZapisu.on('blur', () => { if (zyje(oknoZapisu)) oknoZapisu.hide(); });
    oknoZapisu.loadURL(`${ust.adres}/?komputer=zapis`);
    oknoZapisu.once('ready-to-show', () => { oknoZapisu.show(); oknoZapisu.focus(); });
    return;
  }
  oknoZapisu.webContents.send('ka:pokaz');
  oknoZapisu.show();
  oknoZapisu.focus();
}
function zarejestrujSkrot() {
  globalShortcut.unregisterAll();
  try { skrotBlad = !globalShortcut.register(ust.skrot.replace('Ctrl', 'CommandOrControl'), pokazZapis); } catch { skrotBlad = true; }
}

// ── Cisza przy pełnym ekranie ───────────────────────────────────────────────
// Windows sam wie, kiedy działa gra, film albo prezentacja na pełnym ekranie
// (SHQueryUserNotificationState). Jeden ukryty PowerShell sprawdza to co 3 s.

let strazPelnego = null;
function pilnujPelnegoEkranu() {
  const chce = ust.pelnyEkran && process.platform === 'win32';
  if (!chce) {
    strazPelnego?.kill();
    strazPelnego = null;
    ustawZajety(false);
    return;
  }
  if (strazPelnego) return;
  // Stan 2 bywa fałszywy: niewidzialna nakładka na cały ekran (np. NVIDIA GeForce Overlay) wystarczy,
  // żeby Windows zgłaszał „pełny ekran” przy zminimalizowanych oknach. Dlatego 2 liczy się tylko,
  // gdy okno na wierzchu naprawdę zakrywa cały swój monitor i nie jest pulpitem.
  const skrypt = "$s='[DllImport(\"shell32.dll\")] public static extern int SHQueryUserNotificationState(out int s);"
    + '[DllImport(\"user32.dll\")] public static extern IntPtr GetForegroundWindow();'
    + '[DllImport(\"user32.dll\")] public static extern bool IsIconic(IntPtr h);'
    + '[DllImport(\"user32.dll\")] public static extern bool GetWindowRect(IntPtr h, out R r);'
    + '[DllImport(\"user32.dll\", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, System.Text.StringBuilder s, int n);'
    + '[DllImport(\"user32.dll\")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint f);'
    + '[DllImport(\"user32.dll\")] public static extern bool GetMonitorInfo(IntPtr m, ref M i);'
    + 'public struct R { public int L, T, P, D; }'
    + 'public struct M { public int cb; public R mon; public R work; public int fl; }'
    + 'public static bool Pelny() { var h = GetForegroundWindow(); if (h == IntPtr.Zero || IsIconic(h)) return false;'
    + ' var c = new System.Text.StringBuilder(64); GetClassName(h, c, 64); var k = c.ToString(); if (k == \"Progman\" || k == \"WorkerW\") return false;'
    + ' R r; if (!GetWindowRect(h, out r)) return false; var m = new M(); m.cb = Marshal.SizeOf(m);'
    + ' if (!GetMonitorInfo(MonitorFromWindow(h, 2), ref m)) return false;'
    + " return r.L <= m.mon.L && r.T <= m.mon.T && r.P >= m.mon.P && r.D >= m.mon.D; }';"
    + 'Add-Type -MemberDefinition $s -Name N -Namespace KK;'
    + 'while ($true) { $v = 0; [void][KK.N]::SHQueryUserNotificationState([ref]$v); if ($v -eq 2 -and -not [KK.N]::Pelny()) { $v = 5 }; [Console]::Out.WriteLine($v); [Console]::Out.Flush(); Start-Sleep -Seconds 3 }';
  strazPelnego = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', skrypt], { windowsHide: true });
  strazPelnego.stdout.on('data', (d) => {
    const ostatni = Number(String(d).trim().split(/\s+/).pop());
    // 2 = program na pełnym ekranie, 3 = gra (Direct3D), 4 = tryb prezentacji.
    ustawZajety([2, 3, 4].includes(ostatni));
  });
  strazPelnego.on('exit', () => { strazPelnego = null; });
}
function ustawZajety(zajety) {
  if (zajety === zajetyEkran) return;
  zajetyEkran = zajety;
  pokazLubUkryjOs();
}

// ── Ikona przy zegarze ──────────────────────────────────────────────────────

function menuZasobnika() {
  const za = (min) => () => { ciszaDo = Date.now() + min * 60_000; odswiezZasobnik(); };
  const doJutra = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(7, 0, 0, 0); ciszaDo = d.getTime(); odswiezZasobnik(); };
  const cisza = Date.now() < ciszaDo;
  return Menu.buildFromTemplate([
    { label: liczba ? `Dziś czeka: ${liczba}` : 'Dziś nic nie czeka', enabled: false },
    { type: 'separator' },
    { label: 'Otwórz Kontroler', click: () => pokazGlowne() },
    { label: 'Szybki zapis', accelerator: ust.skrot.replace('Ctrl', 'CommandOrControl'), click: pokazZapis },
    { label: ust.widok === 'os' ? 'Pokaż oś dnia' : 'Pokaż widżet', type: 'checkbox', checked: trybOsi !== 'ukryty', click: () => zmienTrybOsi(trybOsi === 'ukryty' ? ostatniWidoczny : 'ukryty') },
    { type: 'separator' },
    cisza ? { label: 'Wyłącz ciszę', click: () => { ciszaDo = 0; odswiezZasobnik(); } } : { label: 'Cisza na godzinę', click: za(60) },
    ...(cisza ? [] : [{ label: 'Cisza do jutra', click: doJutra }]),
    { type: 'separator' },
    { label: 'Ustawienia na tym komputerze…', click: pokazUstawienia },
    { label: 'Zmień adres Kontrolera…', click: pokazStart },
    { type: 'separator' },
    { label: 'Zamknij', click: () => { wychodze = true; app.quit(); } },
  ]);
}
function odswiezZasobnik() {
  if (!zasobnik) return;
  const cisza = Date.now() < ciszaDo;
  zasobnik.setToolTip(`Kontroler${liczba ? ` · dziś czeka: ${liczba}` : ''}${cisza ? ' · cisza' : ''}`);
  zasobnik.setContextMenu(menuZasobnika());
}

// ── Start ───────────────────────────────────────────────────────────────────

app.whenReady().then(() => {
  zasobnik = new Tray(nativeImage.createFromPath(path.join(__dirname, 'ikona.png')).resize({ width: 16, height: 16 }));
  zasobnik.on('click', () => pokazGlowne());
  odswiezZasobnik();
  app.setLoginItemSettings({ openAtLogin: ust.autostart, args: ['--ukryty'] });
  zarejestrujSkrot();
  pilnujPelnegoEkranu();
  const link = process.argv.find((a) => a.startsWith(`${PROTOKOL}://`));
  if (!ust.adres) pokazStart();
  else {
    if (przeniesNaPrawo) zapisz();
    otworzOs();
    if (link) obsluzLink(link);
    else if (!process.argv.includes('--ukryty')) pokazGlowne();
  }
  screen.on('display-metrics-changed', () => ustawOs());
  screen.on('display-added', () => ustawOs(true));
  screen.on('display-removed', () => ustawOs(true));
  const ruchZmiana = () => { if (zyje(os)) os.webContents.send('ka:ruch', ruch()); };
  powerMonitor.on('on-battery', ruchZmiana);
  powerMonitor.on('on-ac', ruchZmiana);
  app.on('gpu-info-update', zastosujKsztalt);
  if (app.isPackaged) {
    autoUpdater.checkForUpdatesAndNotify().catch(() => {});
    setInterval(() => autoUpdater.checkForUpdatesAndNotify().catch(() => {}), 6 * 3600_000);
  }
});
ipcMain.handle('ka:ruch', (event) => (zaufane(event) ? ruch() : true));
app.on('window-all-closed', () => { /* zostajemy w zasobniku */ });
app.on('before-quit', () => { wychodze = true; clearTimeout(ponowAppBar); appbar.zamknij(); krawedz.zwolnij(); });
app.on('will-quit', () => { globalShortcut.unregisterAll(); strazPelnego?.kill(); });
