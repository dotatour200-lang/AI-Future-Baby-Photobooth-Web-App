import path from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow, shell } from "electron";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow;
let serverHandle;

async function createWindow() {
  const isDev = Boolean(process.env.VITE_DEV_SERVER_URL);
  const port = Number.parseInt(process.env.PORT || "5050", 10);

  if (!isDev) {
    process.env.NODE_ENV = "production";
    process.env.DATA_DIR = process.env.DATA_DIR || path.join(app.getPath("userData"), "data");
    const { startServer } = await import("../server/index.js");
    serverHandle = await startServer({ port });
  }

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 980,
    minWidth: 1100,
    minHeight: 760,
    backgroundColor: "#f6f4ef",
    title: "Jetanin AI Future Baby Booth",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.removeMenu();

  const url = isDev
    ? process.env.VITE_DEV_SERVER_URL
    : `http://127.0.0.1:${serverHandle?.port || port}`;
  await mainWindow.loadURL(url);

  mainWindow.webContents.setWindowOpenHandler(({ url: targetUrl }) => {
    shell.openExternal(targetUrl);
    return { action: "deny" };
  });
}

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
