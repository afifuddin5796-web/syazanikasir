const { contextBridge, ipcRenderer } = require('electron');

// Jembatan aman antara Renderer (index.html) dan Main Process (main.js).
// Dipakai untuk fitur "Jepret & Baca Angka" (OCR) di tab Database.
contextBridge.exposeInMainWorld('electronAPI', {
  scanOCR: (imageDataUrl) => ipcRenderer.invoke('scan-ocr', imageDataUrl),
  // Dipanggil setelah alert()/confirm() supaya kolom ketik tidak "beku" di Windows
  refocus: () => ipcRenderer.send('refocus-window'),
  // Auto-backup ke folder data aplikasi + tombol buka folder (Pengaturan)
  autoBackup: (label, isiJson) => ipcRenderer.invoke('auto-backup', label, isiJson),
  bukaFolderBackup: () => ipcRenderer.invoke('buka-folder-backup')
});
