import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import { nanoid } from "nanoid";
import { config, DISCLAIMER, modes, styles } from "./config.js";
import {
  createSession,
  ensureDataDirs,
  getDb,
  getSession,
  listSessions,
  removeSession,
  updateSession
} from "./db.js";
import { generateBabyImage } from "./ai.js";
import { composeFinalImage } from "./compositor.js";
import {
  fileToDataUrl,
  getPublicBaseUrl,
  publicFileUrl,
  saveDataUrlImage
} from "./storage.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function nowIso() {
  return new Date().toISOString();
}

function findOption(options, id) {
  return options.find((option) => option.id === id) || options[0];
}

function sessionDto(session) {
  if (!session) return null;
  return {
    id: session.id,
    mode: session.mode,
    style: session.style,
    status: session.status,
    aiMode: session.ai_mode,
    consent: Boolean(session.consent),
    createdAt: session.created_at,
    updatedAt: session.updated_at,
    error: session.error,
    images: {
      original: publicFileUrl(session.original_path),
      ai: publicFileUrl(session.ai_path),
      final: publicFileUrl(session.final_path),
      qr: publicFileUrl(session.qr_path)
    },
    downloadUrl: session.final_path ? `/api/sessions/${session.id}/download` : null
  };
}

async function runGeneration(session, req) {
  const mode = findOption(modes, session.mode);
  const style = findOption(styles, session.style);
  const aiPath = path.join(config.GENERATED_DIR, `${session.id}.png`);
  const finalPath = path.join(config.FINALS_DIR, `${session.id}.png`);
  const qrPath = path.join(config.QR_DIR, `${session.id}.png`);
  const downloadUrl = `${getPublicBaseUrl(req)}/api/sessions/${session.id}/download`;

  await updateSession(session.id, {
    status: "processing",
    error: null,
    ai_mode: config.AI_MODE,
    updated_at: nowIso()
  });

  await generateBabyImage({
    originalPath: session.original_path,
    originalMime: session.original_mime || "image/jpeg",
    mode: session.mode,
    style: session.style,
    outputPath: aiPath
  });

  await composeFinalImage({
    originalPath: session.original_path,
    aiPath,
    finalPath,
    qrPath,
    downloadUrl,
    modeLabel: mode.label,
    styleLabel: style.label
  });

  await updateSession(session.id, {
    status: "completed",
    ai_path: aiPath,
    final_path: finalPath,
    qr_path: qrPath,
    download_url: downloadUrl,
    error: null,
    updated_at: nowIso()
  });

  return getSession(session.id);
}

export async function startServer({ port = config.PORT } = {}) {
  await ensureDataDirs();
  await getDb();

  const app = express();
  app.disable("x-powered-by");
  app.use(cors());
  app.use(express.json({ limit: `${config.MAX_UPLOAD_MB + 4}mb` }));
  app.use("/files", express.static(config.DATA_DIR, { fallthrough: false }));

  app.get("/api/health", async (_req, res) => {
    res.json({
      ok: true,
      ai_mode: config.AI_MODE,
      mock_mode_available: true,
      gemini_key_configured: Boolean(config.GEMINI_API_KEY),
      model: config.GEMINI_MODEL,
      sqlite: true,
      disclaimer: DISCLAIMER
    });
  });

  app.get("/api/options", (_req, res) => {
    res.json({ modes, styles, disclaimer: DISCLAIMER });
  });

  app.post("/api/sessions", async (req, res) => {
    const payload = req.body || {};
    if (!payload.consent) {
      return res.status(400).json({ error: "กรุณายอมรับ consent ก่อนใช้กล้อง" });
    }
    if (!payload.image) {
      return res.status(400).json({ error: "ไม่พบข้อมูลภาพที่ส่งมา" });
    }

    const id = nanoid(12);
    const createdAt = nowIso();
    const mode = findOption(modes, payload.mode);
    const style = findOption(styles, payload.style);

    try {
      const saved = await saveDataUrlImage(payload.image, config.UPLOADS_DIR, id);
      const session = {
        id,
        mode: mode.id,
        style: style.id,
        status: "queued",
        ai_mode: config.AI_MODE,
        consent: true,
        original_path: saved.filePath,
        original_mime: saved.mime,
        created_at: createdAt,
        updated_at: createdAt
      };
      await createSession(session);
      const completed = await runGeneration(session, req);
      return res.status(201).json({ session: sessionDto(completed) });
    } catch (error) {
      const message = error instanceof Error ? error.message : "เกิดข้อผิดพลาดไม่ทราบสาเหตุ";
      const existing = await getSession(id);
      if (existing) {
        await updateSession(id, {
          status: "failed",
          error: message,
          updated_at: nowIso()
        });
      }
      return res.status(502).json({
        error: message,
        session: sessionDto(await getSession(id))
      });
    }
  });

  app.post("/api/sessions/:id/retry", async (req, res) => {
    const session = await getSession(req.params.id);
    if (!session) return res.status(404).json({ error: "ไม่พบ session" });
    if (!session.original_path) {
      return res.status(400).json({ error: "session นี้ไม่มีภาพต้นฉบับสำหรับ retry" });
    }
    try {
      const completed = await runGeneration(session, req);
      return res.json({ session: sessionDto(completed) });
    } catch (error) {
      const message = error instanceof Error ? error.message : "retry ไม่สำเร็จ";
      await updateSession(session.id, {
        status: "failed",
        error: message,
        updated_at: nowIso()
      });
      return res.status(502).json({
        error: message,
        session: sessionDto(await getSession(session.id))
      });
    }
  });

  app.get("/api/sessions", async (req, res) => {
    const sessions = await listSessions(req.query.limit);
    res.json({ sessions: sessions.map(sessionDto) });
  });

  app.get("/api/sessions/:id", async (req, res) => {
    const session = await getSession(req.params.id);
    if (!session) return res.status(404).json({ error: "ไม่พบ session" });
    res.json({ session: sessionDto(session) });
  });

  app.get("/api/sessions/:id/download", async (req, res) => {
    const session = await getSession(req.params.id);
    if (!session?.final_path || !fs.existsSync(session.final_path)) {
      return res.status(404).json({ error: "ยังไม่มี final image สำหรับดาวน์โหลด" });
    }
    res.download(session.final_path, `jetanin-future-baby-${session.id}.png`);
  });

  app.delete("/api/sessions/:id", async (req, res) => {
    const removed = await removeSession(req.params.id);
    if (!removed) return res.status(404).json({ error: "ไม่พบ session" });
    res.json({ ok: true });
  });

  app.post("/api/generate", async (req, res) => {
    const id = `legacy-${nanoid(10)}`;
    try {
      const saved = await saveDataUrlImage(req.body?.image, config.UPLOADS_DIR, id);
      const aiPath = path.join(config.GENERATED_DIR, `${id}.png`);
      const result = await generateBabyImage({
        originalPath: saved.filePath,
        originalMime: saved.mime,
        mode: req.body?.mode || "general",
        style: req.body?.style || "warm-studio",
        outputPath: aiPath
      });
      return res.json({ image: await fileToDataUrl(result.outputPath, result.mime) });
    } catch (error) {
      const message = error instanceof Error ? error.message : "AI ประมวลผลไม่สำเร็จ";
      return res.status(502).json({ error: message });
    }
  });

  const distDir = path.resolve(__dirname, "..", "dist");
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    app.get("/", (_req, res) => {
      res.type("html").send(
        "<!doctype html><p>Jetanin Baby Booth API is running. Start the Vite client with <code>pnpm client</code>.</p>"
      );
    });
  }

  return new Promise((resolve) => {
    const server = app.listen(port, "0.0.0.0", () => {
      console.log(`Jetanin Baby Booth server running on http://localhost:${port}`);
      resolve({ app, server, port });
    });
  });
}

if (process.argv[1] === __filename) {
  startServer();
}
