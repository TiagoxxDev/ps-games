// Electron host do PS Games — janela unica carregando o site estatico local.
const { app, BrowserWindow, Menu, shell } = require("electron");
const path = require("node:path");

const SITE_DIR = path.join(__dirname, "site");
const INDEX = path.join(SITE_DIR, "index.html");

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: "#070b14",
    title: "PS Games",
    icon: path.join(__dirname, "build", "icon.ico"),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  win.once("ready-to-show", () => win.show());
  win.loadFile(INDEX);

  // Links externos (YouTube, lojas) abrem no navegador padrao.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });

  win.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("file://")) {
      event.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  // Atalhos sem barra de menu: F11 tela cheia, Ctrl +/-/0 zoom.
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F11") {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
      return;
    }
    if (input.control && ["+", "=", "-", "0"].includes(input.key)) {
      const wc = win.webContents;
      if (input.key === "0") wc.setZoomLevel(0);
      else if (input.key === "-") wc.setZoomLevel(Math.max(-3, wc.getZoomLevel() - 0.5));
      else wc.setZoomLevel(Math.min(3, wc.getZoomLevel() + 0.5));
      event.preventDefault();
    }
  });

  win.on("closed", () => {
    win = null;
  });
}

app.setAppUserModelId("com.tiagoxxdev.psgames");

app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
