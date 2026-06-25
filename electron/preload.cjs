const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("jetaninBooth", {
  platform: process.platform
});
