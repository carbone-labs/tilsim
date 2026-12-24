import { app, BrowserWindow, dialog, ipcMain, Menu, protocol, session, shell } from 'electron';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { CSP, isLocalRequest } from '../shared/security';

const ORIGIN = 'app://airpiano';
const ROOT = join(__dirname, '..', 'renderer');
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.task': 'application/octet-stream',
};

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);
// Üçüncü kat: hiçbir alan adı çözülemez.
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

/** Otomatik denemeler kullanıcının ekranına pencere açmaz ve odağı çalmaz. */
const OFFSCREEN = app.commandLine.hasSwitch('offscreen-test');
if (OFFSCREEN) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

let win: BrowserWindow | null = null;

async function serve(request: Request): Promise<Response> {
  const path = decodeURIComponent(new URL(request.url).pathname);
  const file = normalize(join(ROOT, path === '/' ? 'index.html' : path));
  if (!file.startsWith(ROOT + sep)) return new Response(null, { status: 403 });
  try {
    return new Response(new Uint8Array(await readFile(file)), {
      headers: {
        'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
        'Content-Security-Policy': CSP,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}

function lockDown(): void {
  const s = session.defaultSession;
  s.webRequest.onBeforeRequest((details, done) => {
    const ok = isLocalRequest(details.url);
    if (!ok) console.warn('[ag] engellendi:', details.url);
    done({ cancel: !ok });
  });
  const allowed = new Set(['media', 'speaker-selection', 'fullscreen']);
  s.setPermissionRequestHandler((wc, permission, done, details) => {
    const types = 'mediaTypes' in details ? details.mediaTypes : undefined;
    const micRequested = permission === 'media' && (types?.includes('audio') ?? false);
    done(allowed.has(permission) && !micRequested && wc.getURL().startsWith(ORIGIN));
  });
  s.setPermissionCheckHandler((_wc, permission, origin) => allowed.has(permission) && origin.startsWith(ORIGIN));
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 1440, height: 860, minWidth: 1180, minHeight: 700, show: false,
    ...(OFFSCREEN ? { x: -4000, y: 0, skipTaskbar: true, focusable: false } : {}),
    backgroundColor: '#131415', title: 'Hava Piyanosu',
    titleBarStyle: 'hidden', titleBarOverlay: { color: '#1b1c1d', symbolColor: '#a9a59b', height: 43 },
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false,
    },
  });
  win.once('ready-to-show', () => (OFFSCREEN ? win?.showInactive() : win?.show()));
  win.on('closed', () => (win = null));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win?.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    }
  });
  void win.loadURL(`${ORIGIN}/`);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    lockDown();
    protocol.handle('app', serve);
    ipcMain.handle('open-camera-settings', () => shell.openExternal('ms-settings:privacy-webcam'));
    ipcMain.handle('save-wav', async (event, name: unknown, bytes: unknown) => {
      if (!event.senderFrame?.url.startsWith(ORIGIN) || !win || typeof name !== 'string' || !(bytes instanceof Uint8Array)) return 'failed';
      // Yol yalnızca kullanıcının pencerede seçtiği yerden gelir, sayfadan değil.
      const { canceled, filePath } = await dialog.showSaveDialog(win, {
        defaultPath: join(app.getPath('music'), name.replace(/[^\p{L}\p{N} ._-]/gu, '')), filters: [{ name: 'WAV', extensions: ['wav'] }],
      });
      if (canceled || !filePath) return 'cancelled';
      return writeFile(filePath, bytes).then(() => 'saved', () => 'failed');
    });
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
