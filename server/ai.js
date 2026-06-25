import fs from "node:fs/promises";
import sharp from "sharp";
import { config, modes, styles } from "./config.js";

function findOption(options, id) {
  return options.find((option) => option.id === id) || options[0];
}

function buildPrompt(modeId, styleId) {
  const mode = findOption(modes, modeId);
  const style = findOption(styles, styleId);
  return [
    "Entertainment-only image generation for an event photo booth.",
    "Do not imply medical, genetic, fertility, ancestry, or health prediction.",
    `Use the visible facial characteristics from ${mode.promptHint} only as loose visual inspiration.`,
    "Generate one separate photorealistic portrait of a happy baby or toddler.",
    style.promptHint,
    "No adults from the source image, no text, no watermark, no hospital branding in the generated image."
  ].join(" ");
}

export async function generateBabyImage({
  originalPath,
  originalMime = "image/jpeg",
  mode,
  style,
  outputPath
}) {
  if (config.AI_MODE === "real") {
    if (!config.GEMINI_API_KEY) {
      throw new Error("AI_MODE=real แต่ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน .env");
    }
    return generateWithGemini({
      originalPath,
      originalMime,
      mode,
      style,
      outputPath
    });
  }
  return generateMockImage({ mode, style, outputPath });
}

async function generateWithGemini({
  originalPath,
  originalMime,
  mode,
  style,
  outputPath
}) {
  const imageBase64 = (await fs.readFile(originalPath)).toString("base64");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.GEMINI_MODEL}:generateContent`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": config.GEMINI_API_KEY
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              inline_data: {
                mime_type: originalMime,
                data: imageBase64
              }
            },
            { text: buildPrompt(mode, style) }
          ]
        }
      ],
      generationConfig: { responseModalities: ["TEXT", "IMAGE"] }
    })
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`AI ประมวลผลไม่สำเร็จ (${response.status}) ${detail.slice(0, 180)}`);
  }

  const result = await response.json();
  const parts = result?.candidates?.[0]?.content?.parts || [];
  const imagePart = parts.find((part) => part.inlineData || part.inline_data);
  const inline = imagePart?.inlineData || imagePart?.inline_data;
  const data = inline?.data;
  if (!data) {
    throw new Error("AI ไม่ส่งภาพกลับมา กรุณาลองใหม่อีกครั้ง");
  }

  await fs.writeFile(outputPath, Buffer.from(data, "base64"));
  return {
    outputPath,
    mime: inline.mimeType || inline.mime_type || "image/png"
  };
}

async function generateMockImage({ mode, style, outputPath }) {
  const modeOption = findOption(modes, mode);
  const styleOption = findOption(styles, style);
  const svg = `
    <svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stop-color="#f8d9cf"/>
          <stop offset="0.48" stop-color="#f8f5ec"/>
          <stop offset="1" stop-color="#c9e7df"/>
        </linearGradient>
        <radialGradient id="glow" cx="50%" cy="38%" r="48%">
          <stop offset="0" stop-color="#ffffff" stop-opacity="0.92"/>
          <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1024" height="1024" fill="url(#bg)"/>
      <circle cx="512" cy="388" r="330" fill="url(#glow)"/>
      <ellipse cx="512" cy="470" rx="250" ry="276" fill="#f2c5ac"/>
      <path d="M272 404c38-168 188-250 344-206 86 24 143 86 164 172-90-52-174-63-256-34-82 29-161 28-252 68z" fill="#49362f"/>
      <circle cx="414" cy="478" r="23" fill="#2b2420"/>
      <circle cx="610" cy="478" r="23" fill="#2b2420"/>
      <circle cx="404" cy="468" r="8" fill="#ffffff"/>
      <circle cx="600" cy="468" r="8" fill="#ffffff"/>
      <path d="M488 536c22 16 46 16 70 0" fill="none" stroke="#b56d62" stroke-width="14" stroke-linecap="round"/>
      <path d="M392 612c74 74 172 76 246 0" fill="none" stroke="#9b5049" stroke-width="17" stroke-linecap="round"/>
      <circle cx="336" cy="540" r="34" fill="#e99a8f" opacity="0.55"/>
      <circle cx="688" cy="540" r="34" fill="#e99a8f" opacity="0.55"/>
      <rect x="224" y="740" width="576" height="92" rx="46" fill="#ffffff" opacity="0.82"/>
      <text x="512" y="792" text-anchor="middle" font-size="34" font-family="Arial, sans-serif" fill="#315d66">AI MOCK MODE</text>
      <text x="512" y="848" text-anchor="middle" font-size="25" font-family="Arial, sans-serif" fill="#6f6259">${modeOption.label} · ${styleOption.label}</text>
    </svg>`;

  await sharp(Buffer.from(svg)).png().toFile(outputPath);
  return { outputPath, mime: "image/png" };
}
