const { app, BrowserWindow, session, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
// Import handler OCR
const { processOCR } = require('./ocr-handler');

let mainWindow = null;

// Hanya izinkan SATU jendela/proses aplikasi. Proses ganda yang menahan database
// (IndexedDB) bisa membuat data tampak hilang / kembali ke data default.
const adaInstansiUtama = app.requestSingleInstanceLock();

function folderBackup() {
  const dir = path.join(app.getPath('userData'), 'backups');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    title: 'Syazani Kasir - Offline Pro',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      // Preload script dibutuhkan agar Frontend bisa berkomunikasi aman dengan Main Process
      preload: path.join(__dirname, 'preload.js') 
    }
  });

  mainWindow.loadFile('index.html');
  mainWindow.setMenuBarVisibility(false);
  mainWindow.on('closed', () => { mainWindow = null; });
}

if (!adaInstansiUtama) {
  // Sudah ada aplikasi yang berjalan: tutup yang ini.
  app.quit();
} else {
  // Kalau aplikasi dibuka lagi, tampilkan jendela yang sudah ada.
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    // Handler untuk memproses OCR dari tampilan Kasir (Frontend)
    ipcMain.handle('scan-ocr', async (event, imagePath) => {
      try {
        const result = await processOCR(imagePath);
        return result;
      } catch (error) {
        return { status: false, error: error.message };
      }
    });

    // Perbaikan bug Electron di Windows: setelah alert()/confirm() native muncul,
    // kolom input (text/number) tidak bisa diketik lagi sampai jendela di-minimize.
    // Solusi: lepas lalu kembalikan fokus jendela & webContents setelah dialog ditutup.
    ipcMain.on('refocus-window', (event) => {
      const w = BrowserWindow.fromWebContents(event.sender);
      if (w && !w.isDestroyed()) {
        w.blur();
        w.focus();
        w.webContents.focus();
      }
    });

    // Auto-backup: tulis file JSON ke folder data aplikasi (userData\backups).
    //  - label 'harian'        -> AutoBackup-YYYY-MM-DD.json (ditimpa tiap hari, simpan 14 terakhir)
    //  - label 'sebelum-impor' -> SebelumImpor-YYYY-MM-DD_HHMMSS.json (simpan 5 terakhir)
    ipcMain.handle('auto-backup', async (event, label, isiJson) => {
      try {
        if (typeof isiJson !== 'string' || isiJson.length < 2) {
          return { status: false, error: 'Data backup kosong.' };
        }
        const dir = folderBackup();
        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const tgl = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

        let nama, prefix, simpanTerakhir;
        if (label === 'sebelum-impor') {
          nama = `SebelumImpor-${tgl}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.json`;
          prefix = 'SebelumImpor-';
          simpanTerakhir = 5;
        } else {
          nama = `AutoBackup-${tgl}.json`;
          prefix = 'AutoBackup-';
          simpanTerakhir = 14;
        }

        // Tulis ke file sementara dulu, baru ganti nama, supaya file lama tidak rusak kalau gagal di tengah jalan.
        const target = path.join(dir, nama);
        const sementara = target + '.tmp';
        await fs.promises.writeFile(sementara, isiJson, 'utf8');
        await fs.promises.rename(sementara, target);

        // Pangkas file yang lebih lama dari batas simpan.
        const semua = (await fs.promises.readdir(dir))
          .filter((f) => f.startsWith(prefix) && f.endsWith('.json'))
          .sort();
        const hapus = semua.slice(0, Math.max(0, semua.length - simpanTerakhir));
        for (const f of hapus) {
          await fs.promises.unlink(path.join(dir, f)).catch(() => {});
        }

        return { status: true, file: nama };
      } catch (error) {
        return { status: false, error: error.message };
      }
    });

    ipcMain.handle('buka-folder-backup', async () => {
      try {
        const gagal = await shell.openPath(folderBackup());
        return { status: !gagal, error: gagal || undefined };
      } catch (error) {
        return { status: false, error: error.message };
      }
    });

    // Izinkan akses kamera/mikrofon (media) untuk fitur scan barcode.
    // Tanpa ini, Electron otomatis MENOLAK permintaan getUserMedia()
    // dari halaman web tanpa pesan error yang jelas ke pengguna.
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      if (permission === 'media') {
        callback(true);
      } else {
        callback(false);
      }
    });

    // Beberapa versi Electron juga mengecek izin lewat handler ini,
    // terpisah dari setPermissionRequestHandler di atas.
    session.defaultSession.setPermissionCheckHandler((webContents, permission) => {
      return permission === 'media';
    });

    createWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
