// Okno pierwszego startu: tylko zapis adresu Kontrolera.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kontrolerStart', {
  ustawAdres: (adres) => ipcRenderer.invoke('start:adres', adres),
});
