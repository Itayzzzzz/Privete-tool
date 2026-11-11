'use strict';
// Exposes a tiny read-only marker so the page can tell it runs as the desktop edition. The HTML app does not need it.
const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('desktop', Object.freeze({
  isDesktop: true,
  platform: process.platform,
  versions: Object.freeze({ electron: process.versions.electron, chrome: process.versions.chrome })
}));
