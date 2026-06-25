import fs from "node:fs/promises";
import path from "node:path";
import { config } from "./config.js";

const mimeToExt = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};

export function parseDataUrl(dataUrl) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-zA-Z0-9+/=\s]+)$/.exec(
    dataUrl || ""
  );
  if (!match) {
    throw new Error("รูปแบบไฟล์ภาพไม่ถูกต้อง กรุณาถ่ายภาพใหม่อีกครั้ง");
  }
  const mime = match[1];
  const buffer = Buffer.from(match[2].replace(/\s/g, ""), "base64");
  const maxBytes = config.MAX_UPLOAD_MB * 1024 * 1024;
  if (!buffer.length) {
    throw new Error("ไม่พบข้อมูลภาพที่ส่งมา");
  }
  if (buffer.length > maxBytes) {
    throw new Error(`ไฟล์ภาพใหญ่เกิน ${config.MAX_UPLOAD_MB}MB`);
  }
  return { mime, ext: mimeToExt[mime], buffer };
}

export async function saveDataUrlImage(dataUrl, directory, basename) {
  const parsed = parseDataUrl(dataUrl);
  await fs.mkdir(directory, { recursive: true });
  const filePath = path.join(directory, `${basename}.${parsed.ext}`);
  await fs.writeFile(filePath, parsed.buffer);
  return { filePath, mime: parsed.mime, buffer: parsed.buffer };
}

export async function fileToDataUrl(filePath, mime = "image/png") {
  const buffer = await fs.readFile(filePath);
  return `data:${mime};base64,${buffer.toString("base64")}`;
}

export function publicFileUrl(filePath) {
  if (!filePath) return null;
  const relative = path.relative(config.DATA_DIR, filePath).replace(/\\/g, "/");
  return `/files/${relative}`;
}

export function getPublicBaseUrl(req) {
  if (config.PUBLIC_BASE_URL) return config.PUBLIC_BASE_URL.replace(/\/$/, "");
  const protocol = req.get("x-forwarded-proto") || req.protocol || "http";
  return `${protocol}://${req.get("host")}`;
}
