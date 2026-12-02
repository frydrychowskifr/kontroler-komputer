// Ręczny test bez ekranu: ładuje oś (albo ustawienia) z podanego adresu w oknie poza ekranem,
// zapisuje zrzut i wypisuje konsolę. Użycie:
//   ADRES=http://localhost:8099/?komputer=os ZRZUT=zrzut.png [NAJEDZ=x,y] [KLIK=1] npx electron narzedzia/podglad-osi.js
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

// Adres przez zmienną: Electron na Windows nie przyjmuje adresu http jako argumentu.
const adres = process.env.ADRES;
const plik = process.env.ZRZUT ?? 'zrzut.png';
const najedz = process.env.NAJEDZ;
const ust = { profile: { work: true, personal: true }, pokaz: {}, krawedz: 'lewa', godzOd: 8, godzDo: 18, powiadomienia: 'kazda', ciszaOd: '', ciszaDo: '', akcje: true, wersja: 'test' };
ipcMain.handle('ka:ustawienia', () => ust);
ipcMain.handle('ka:ruch', () => true);
for (const k of ['ka:trafienie', 'ka:ksztalt', 'ka:menu', 'ka:otworz', 'ka:licznik', 'ka:zaloguj', 'ka:gotowa', 'ka:powiadom', 'ka:zapisz']) {
  ipcMain.on(k, (_e, v) => console.log('MOST', k, JSON.stringify(v)?.slice(0, 300)));
}

app.whenReady().then(async () => {
  const w = new BrowserWindow({
    width: 720, height: 820, show: false, transparent: true, frame: false, backgroundColor: '#00000000',
    webPreferences: { offscreen: true, preload: path.join(__dirname, '..', 'src', 'preload.js'), contextIsolation: true, sandbox: true },
  });
  w.webContents.on('console-message', (e) => console.log('KONSOLA', e.level ?? '', e.message));
  await w.loadURL(adres);
  await new Promise((r) => setTimeout(r, 2500));
  if (najedz) {
    const [x, y] = najedz.split(',').map(Number);
    w.webContents.sendInputEvent({ type: 'mouseMove', x, y });
    await new Promise((r) => setTimeout(r, 500));
    if (process.env.KLIK === '1') {
      w.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
      w.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
      await new Promise((r) => setTimeout(r, 700));
    }
  }
  const obraz = await w.webContents.capturePage();
  fs.writeFileSync(plik, obraz.toPNG());
  console.log('ZRZUT', plik);
  app.quit();
});
