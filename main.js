'use strict';
const { app, BrowserWindow, Menu, dialog, session, shell, screen } = require('electron');
const path = require('path');
const fs = require('fs');

const SMOKE = process.argv.includes('--smoke-test');

// Large texture packs: allow a big V8 heap and keep the renderer at full speed when the window is in the background.
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=8192');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');

let win = null, forceClose = false, stateTimer = null;
const dataDir = () => app.getPath('userData');
const log = (...a) => {
  try {
    const d = path.join(dataDir(), 'logs');
    fs.mkdirSync(d, { recursive: true });
    fs.appendFileSync(path.join(d, 'main.log'), '[' + new Date().toISOString() + '] ' + a.join(' ') + '\n');
  } catch (e) { /* logging must never crash the app */ }
};
process.on('uncaughtException', e => log('uncaughtException', (e && e.stack) || e));

/* ---- remember window size / position ---- */
const stateFile = () => path.join(dataDir(), 'window-state.json');
function loadState() {
  try {
    const s = JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
    const onScreen = screen.getAllDisplays().some(d => {
      const b = d.workArea;
      return s.x >= b.x - 50 && s.y >= b.y - 50 && s.x < b.x + b.width - 100 && s.y < b.y + b.height - 100;
    });
    return onScreen ? s : { width: s.width, height: s.height, max: s.max };
  } catch (e) { return {}; }
}
function saveState() {
  if (!win || win.isDestroyed()) return;
  try { fs.writeFileSync(stateFile(), JSON.stringify(Object.assign(win.getNormalBounds(), { max: win.isMaximized() }))); } catch (e) { /* ignore */ }
}
const saveSoon = () => { clearTimeout(stateTimer); stateTimer = setTimeout(saveState, 400); };

/* ---- is there anything the user would lose by closing? (asks the page itself) ---- */
const DIRTY_JS = `(()=>{try{
  if(typeof hist!=='undefined'&&typeof hp!=='undefined'&&hist[hp]&&hist[hp].length)return true;
  if(typeof peds!=='undefined')for(const y of peds.ytd)for(const t of y.tex)if(t.edit&&t.edit.hist&&t.edit.hist[t.edit.hp]&&t.edit.hist[t.edit.hp].length)return true;
  return false}catch(e){return true}})()`;

function buildMenu() {
  // Deliberately NO Edit menu and no accelerators for O / S / Z / Y / A / C: the app handles those keys itself.
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [
      { label: 'Open Data Folder (logs, window state)', click: () => shell.openPath(dataDir()) },
      { type: 'separator' },
      { label: 'Exit', click: () => app.quit() }
    ] },
    { label: 'View', submenu: [{ role: 'togglefullscreen' }, { role: 'toggleDevTools' }] },
    { label: 'Help', submenu: [{
      label: 'About',
      click: () => dialog.showMessageBox(win, {
        type: 'info', title: 'FiveM Texture Studio', message: 'FiveM Texture Studio ' + app.getVersion(),
        detail: 'Desktop edition\nElectron ' + process.versions.electron + ' / Chromium ' + process.versions.chrome
      })
    }] }
  ]));
}

function createWindow() {
  const s = loadState();
  win = new BrowserWindow({
    width: s.width || 1500, height: s.height || 920, x: s.x, y: s.y, minWidth: 1000, minHeight: 640,
    backgroundColor: '#09090b', show: false, title: 'FiveM Texture Studio', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      backgroundThrottling: false, spellcheck: false
    }
  });
  const wc = win.webContents;
  wc.setVisualZoomLevelLimits(1, 1);
  win.once('ready-to-show', () => { if (s.max) win.maximize(); win.show(); });
  win.on('resize', saveSoon); win.on('move', saveSoon);

  // A file dropped outside the app's drop handler must never navigate away and wipe the user's work.
  wc.on('will-navigate', e => e.preventDefault());
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));

  wc.on('render-process-gone', (e, d) => {
    log('render-process-gone', d.reason, d.exitCode);
    if (SMOKE) return app.exit(1);
    const r = dialog.showMessageBoxSync(win, { type: 'error', buttons: ['Reload', 'Quit'], defaultId: 0, title: 'FiveM Texture Studio',
      message: 'The editor stopped unexpectedly (' + d.reason + ').', detail: 'Reloading starts a fresh session; unsaved edits cannot be recovered.' });
    r === 0 ? win.reload() : app.quit();
  });
  win.on('unresponsive', () => {
    log('unresponsive');
    const r = dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Keep waiting', 'Reload'], defaultId: 0, title: 'FiveM Texture Studio',
      message: 'The editor is busy or not responding.', detail: 'Large texture packs can take a while. Keep waiting unless it stays stuck.' });
    if (r === 1) win.reload();
  });

  win.on('close', e => {
    saveState();
    if (forceClose || SMOKE) return;
    e.preventDefault();
    Promise.race([wc.executeJavaScript(DIRTY_JS, true), new Promise(r => setTimeout(() => r(false), 1500))])
      .catch(() => true)
      .then(dirty => {
        if (!dirty) { forceClose = true; return win.close(); }
        const r = dialog.showMessageBoxSync(win, { type: 'warning', buttons: ['Cancel', 'Close without saving'], defaultId: 0, cancelId: 0,
          title: 'Unsaved edits', message: 'You have edits that have not been saved or exported.',
          detail: 'Closing now discards them. Choose Cancel, then use Save Project or Export to keep them.' });
        if (r === 1) { forceClose = true; win.close(); }
      });
  });
  win.on('closed', () => { win = null; });

  if (SMOKE) {
    wc.once('did-finish-load', async () => {
      try {
        const r = await wc.executeJavaScript("[typeof finalOf,typeof importPed,typeof applyRe2,typeof peds,typeof window.desktop].join(',')");
        console.log('SMOKE ' + r);
        app.exit(r === 'function,function,function,object,object' ? 0 : 1);
      } catch (e) { console.log('SMOKE FAIL ' + e); app.exit(1); }
    });
    setTimeout(() => app.exit(2), 45000);
  }
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
}

if (!SMOKE && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    const ses = session.defaultSession;
    // The app uses the File System Access API (folder export, save dialogs) and the clipboard.
    ses.setPermissionRequestHandler((wc, perm, cb) => cb(['fileSystem', 'clipboard-sanitized-write', 'clipboard-read'].includes(perm)));
    ses.setPermissionCheckHandler((wc, perm) => ['fileSystem', 'clipboard-sanitized-write', 'clipboard-read'].includes(perm));
    // Exports that go through normal downloads show a native Save dialog, plus taskbar progress for big files.
    ses.on('will-download', (e, item) => {
      item.on('updated', () => { const t = item.getTotalBytes(); if (t > 0 && win) win.setProgressBar(item.getReceivedBytes() / t); });
      item.once('done', (ev, state) => {
        if (win) win.setProgressBar(-1);
        if (state === 'interrupted') dialog.showErrorBox('Save failed', 'The file could not be saved: ' + item.getFilename());
      });
    });
    buildMenu();
    createWindow();
    app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
  });
  app.on('window-all-closed', () => app.quit());
}
