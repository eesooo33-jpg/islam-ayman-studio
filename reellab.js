// Islam Ayman Studio — the Reel Lab section.
//
// Reel Lab is a local Python app (main.py, app/engine.py, store.py…) that serves its own page on
// http://127.0.0.1:8765. Studio does not rewrite it: it starts that Python engine in the background when you open
// the Reel Lab section, shows its page inside Studio, and stops it when Studio closes.
//
// Everything Reel Lab keeps (its database, data/config.json, its media) moves into Studio's own data folder,
// Documents/Islam Ayman Studio/reellab, next to the rest of Studio's data. The engine is told where that is with
// the environment variable REELLAB_DATA_DIR (Reel Lab's store.py reads it; see REELLAB-MERGE.md, step 4).
//
// Nothing secret is stored by Studio: the Instagram / TikTok keys stay inside Reel Lab's own config.json in that folder.
const { app, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, spawnSync } = require('child_process');

const PORT = 8765;
const HOST = '127.0.0.1';
const URL = `http://${HOST}:${PORT}/`;
const DATA = () => path.join(app.getPath('documents'), 'Islam Ayman Studio', 'reellab');
const LINK = () => path.join(app.getPath('documents'), 'Islam Ayman Studio', 'reellab-link.json');

let proc = null, lastLog = [], starting = null;
const log = (s) => { lastLog.push(String(s)); if (lastLog.length > 60) lastLog = lastLog.slice(-60); };
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };

// where Reel Lab's code is on this computer (chosen once, remembered)
function link() { return readJson(LINK(), {}); }
function saveLink(l) { fs.mkdirSync(path.dirname(LINK()), { recursive: true }); fs.writeFileSync(LINK(), JSON.stringify(l, null, 1)); }
function looksLikeReelLab(dir) { return !!dir && fs.existsSync(path.join(dir, 'main.py')); }

// which Python to use: Reel Lab's own virtual environment first, then the Windows launcher / system Python
function findPython(dir) {
  const c = [];
  if (dir) for (const v of ['.venv', 'venv', 'env']) {
    c.push(path.join(dir, v, 'Scripts', 'python.exe'), path.join(dir, v, 'bin', 'python3'), path.join(dir, v, 'bin', 'python'));
  }
  for (const p of c) if (fs.existsSync(p)) return { cmd: p, args: [] };
  const tries = process.platform === 'win32' ? [['py', ['-3']], ['python', []], ['python3', []]] : [['python3', []], ['python', []]];
  for (const [cmd, args] of tries) {
    try { const r = spawnSync(cmd, [...args, '--version'], { timeout: 5000, windowsHide: true }); if (r.status === 0) return { cmd, args }; } catch (e) {}
  }
  return null;
}

async function alive() {
  try { const r = await net.fetch(URL, { cache: 'no-store', signal: AbortSignal.timeout(1500) }); return r.status < 500; } catch (e) { return false; }
}

async function status() {
  const l = link();
  return { linked: looksLikeReelLab(l.dir), dir: l.dir || '', dataDir: DATA(), running: await alive(), ours: !!proc, url: URL,
    python: l.dir ? !!findPython(l.dir) : null, log: lastLog.slice(-12) };
}

async function start() {
  if (await alive()) return { ok: true, url: URL, already: true };   // already running (Studio's or one you opened yourself)
  if (starting) return starting;
  starting = (async () => {
    const l = link();
    if (!looksLikeReelLab(l.dir)) return { ok: false, code: 'nolink' };
    const py = findPython(l.dir); if (!py) return { ok: false, code: 'nopython' };
    fs.mkdirSync(DATA(), { recursive: true });
    lastLog = [];
    proc = spawn(py.cmd, [...py.args, 'main.py'], {
      cwd: l.dir, windowsHide: true,
      env: { ...process.env, REELLAB_DATA_DIR: DATA(), REELLAB_PORT: String(PORT), REELLAB_HOST: HOST, REELLAB_NO_BROWSER: '1', PYTHONUNBUFFERED: '1' }
    });
    proc.stdout.on('data', d => log(d)); proc.stderr.on('data', d => log(d));
    proc.on('exit', (code) => { log('exit ' + code); proc = null; });
    proc.on('error', (e) => { log('error ' + e.message); proc = null; });
    for (let i = 0; i < 40; i++) { if (await alive()) return { ok: true, url: URL }; if (!proc) break; await new Promise(r => setTimeout(r, 500)); }
    return { ok: false, code: 'nostart', log: lastLog.slice(-12) };
  })();
  try { return await starting; } finally { starting = null; }
}

function stop() {
  if (!proc) return false;
  try { if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true }); else proc.kill(); } catch (e) {}
  proc = null; return true;
}

// copy Reel Lab's current data (its data folder) into Studio's data folder, once; the original stays as a backup
function importData(fromDir) {
  const src = fromDir || path.join(link().dir || '', 'data');
  if (!src || !fs.existsSync(src)) return { ok: false, code: 'nodata' };
  const dst = DATA();
  if (fs.existsSync(dst) && fs.readdirSync(dst).length) return { ok: false, code: 'notempty', dst };
  const wasRunning = stop();   // its database must not be open while it is copied
  fs.mkdirSync(dst, { recursive: true });
  fs.cpSync(src, dst, { recursive: true, errorOnExist: false, force: false });
  return { ok: true, dst, restart: wasRunning };
}

// Reel Lab's list of sections for Studio's side bar: GET /studio-nav.json →
//   [{ "id": "reels", "label": "الريلز", "label_en": "Reels", "path": "/reels", "icon": "reels" }, …]
// Only paths on Reel Lab's own address are accepted. If Reel Lab doesn't have the list yet, Studio shows one "Reel Lab" icon.
const ICONS = ['home', 'reels', 'publish', 'schedule', 'stories', 'analytics', 'accounts', 'library', 'templates', 'ideas', 'captions', 'music', 'inbox', 'settings'];
async function nav() {
  try {
    const r = await net.fetch(URL + 'studio-nav.json', { cache: 'no-store', signal: AbortSignal.timeout(2500) });
    if (!r.ok) return { ok: false, code: 'none' };
    const j = await r.json(); if (!Array.isArray(j)) return { ok: false, code: 'bad' };
    const items = j.slice(0, 30).map(x => ({ id: String(x.id || '').slice(0, 40), label: String(x.label || x.id || '').slice(0, 60), label_en: String(x.label_en || '').slice(0, 60),
      path: String(x.path || '/'), icon: ICONS.includes(x.icon) ? x.icon : 'home' }))
      .filter(x => x.id && /^\/(?!\/)/.test(x.path) && !/^\/\\/.test(x.path));
    return { ok: true, items };
  } catch (e) { return { ok: false, code: 'none' }; }
}

function register(ipcMain, dialog, getWin) {
  ipcMain.handle('rl-nav', () => nav());
  ipcMain.handle('rl-status', () => status());
  ipcMain.handle('rl-pick', async () => {
    const r = await dialog.showOpenDialog(getWin(), { title: 'اختار فولدر Reel Lab (اللي فيه main.py)', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    if (!looksLikeReelLab(r.filePaths[0])) return { ok: false, code: 'notreellab' };
    saveLink({ ...link(), dir: r.filePaths[0] }); return { ok: true, dir: r.filePaths[0] };
  });
  ipcMain.handle('rl-start', () => start());
  ipcMain.handle('rl-stop', () => stop());
  ipcMain.handle('rl-import', async () => { const r = importData(); if (r.ok && r.restart) await new Promise(res => setTimeout(res, 800)); return r; });
  app.on('before-quit', stop);
}

module.exports = { register, status, start, stop, nav, URL, PORT, HOST };
