// Most między webapką Kontrolera (web/komputer-ui.js) a aplikacją. Główny proces sprawdza,
// czy wiadomość przyszła z adresu Kontrolera, więc obca strona niczego tu nie zrobi.
const { contextBridge, ipcRenderer } = require('electron');

let ruch = true;
ipcRenderer.invoke('ka:ruch').then((v) => { ruch = v !== false; }).catch(() => {});
const nasluch = (kanal, fn) => {
  const h = (_e, v) => fn(v);
  ipcRenderer.on(kanal, h);
  return () => ipcRenderer.removeListener(kanal, h);
};

contextBridge.exposeInMainWorld('kontrolerKomputer', {
  ustawienia: () => ipcRenderer.invoke('ka:ustawienia'),
  zapiszUstawienia: (u) => ipcRenderer.send('ka:zapisz', u),
  rozmiarOsi: (rozmiar) => ipcRenderer.send('ka:rozmiar-osi', rozmiar),
  szerokoscOsi: (szerokosc) => ipcRenderer.send('ka:szerokosc-osi', szerokosc),
  rezerwujMiejsce: (wlacz) => ipcRenderer.send('ka:rezerwuj-miejsce', wlacz),
  zajete: (pas) => ipcRenderer.send('ka:zajete', pas),
  onUtrataFokusu: (fn) => nasluch('ka:utrata-fokusu', fn),
  otworzUstawienia: () => ipcRenderer.send('ka:otworz-ustawienia'),
  onUstawienia: (fn) => nasluch('ka:ustawienia', fn),
  ruch: () => ruch,
  onRuch: (fn) => nasluch('ka:ruch', (v) => { ruch = v !== false; fn(ruch); }),
  trafienie: (wSrodku) => ipcRenderer.send('ka:trafienie', wSrodku === true),
  ksztalt: (r) => ipcRenderer.send('ka:ksztalt', r),
  onWyjscie: (fn) => nasluch('ka:wyjscie', fn),
  menu: () => ipcRenderer.send('ka:menu'),
  otworz: (hash) => ipcRenderer.send('ka:otworz', hash),
  powiadom: (p) => ipcRenderer.send('ka:powiadom', p),
  onAkcjaPowiadomienia: (fn) => nasluch('ka:akcja', fn),
  licznik: (n) => ipcRenderer.send('ka:licznik', n),
  zaloguj: () => ipcRenderer.send('ka:zaloguj'),
  kolorOkna: (k) => ipcRenderer.send('ka:kolor-okna', k),
  gotowa: () => ipcRenderer.send('ka:gotowa'),
  zamknij: () => ipcRenderer.send('ka:zamknij'),
  aktualizuj: () => ipcRenderer.send('ka:aktualizuj'),
  onPokaz: (fn) => nasluch('ka:pokaz', fn),
});
