import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ quiet: true });

const appRoot = process.env.APP_ROOT || process.cwd();
const dataDir = process.env.DATA_DIR || path.join(appRoot, "data");
const port = Number.parseInt(process.env.PORT || "5050", 10);

export const config = {
  APP_ROOT: appRoot,
  DATA_DIR: dataDir,
  DB_PATH: process.env.DB_PATH || path.join(dataDir, "booth.sqlite"),
  UPLOADS_DIR: path.join(dataDir, "uploads"),
  GENERATED_DIR: path.join(dataDir, "generated"),
  FINALS_DIR: path.join(dataDir, "finals"),
  QR_DIR: path.join(dataDir, "qr"),
  PORT: Number.isFinite(port) ? port : 5050,
  PUBLIC_BASE_URL: process.env.PUBLIC_BASE_URL || "",
  AI_MODE: (process.env.AI_MODE || "mock").toLowerCase(),
  GEMINI_API_KEY: (process.env.GEMINI_API_KEY || "").trim(),
  GEMINI_MODEL: process.env.GEMINI_MODEL || "gemini-2.5-flash-image",
  MAX_UPLOAD_MB: Number.parseInt(process.env.MAX_UPLOAD_MB || "12", 10)
};

export const DISCLAIMER =
  "ภาพนี้สร้างโดย AI เพื่อความบันเทิงเท่านั้น ไม่ใช่การทำนายทางพันธุกรรมหรือผลลัพธ์ทางการแพทย์";

export const modes = [
  {
    id: "couple",
    label: "คู่รัก",
    promptHint: "two adults or a couple in the source image"
  },
  {
    id: "single",
    label: "คุณแม่ / ผู้ใช้คนเดียว",
    promptHint: "one adult in the source image"
  },
  {
    id: "general",
    label: "โหมดทั่วไป",
    promptHint: "the person or people in the source image"
  }
];

export const styles = [
  {
    id: "warm-studio",
    label: "Warm Studio",
    promptHint: "warm studio lighting, gentle neutral background"
  },
  {
    id: "soft-natural",
    label: "Soft Natural",
    promptHint: "soft daylight, natural skin tones, clean background"
  },
  {
    id: "storybook",
    label: "Storybook",
    promptHint: "dreamy lifestyle portrait with subtle storybook warmth"
  }
];
