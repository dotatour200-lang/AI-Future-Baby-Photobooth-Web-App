import fs from "node:fs/promises";
import QRCode from "qrcode";
import sharp from "sharp";
import { DISCLAIMER } from "./config.js";

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function textSvg({ dateLabel, modeLabel, styleLabel }) {
  const disclaimer = escapeXml(DISCLAIMER);
  return `
  <svg width="1600" height="1000" viewBox="0 0 1600 1000" xmlns="http://www.w3.org/2000/svg">
    <rect width="1600" height="1000" fill="#f7f3eb"/>
    <rect x="56" y="52" width="1488" height="896" rx="34" fill="#ffffff" stroke="#d9c8a7" stroke-width="3"/>
    <rect x="88" y="88" width="1424" height="90" rx="20" fill="#153d5b"/>
    <text x="126" y="145" font-family="Arial, Tahoma, sans-serif" font-size="38" font-weight="700" fill="#ffffff">JETANIN</text>
    <text x="330" y="145" font-family="Georgia, serif" font-size="30" font-style="italic" fill="#f2d39c">Where Families Begin</text>
    <text x="1474" y="145" text-anchor="end" font-family="Arial, Tahoma, sans-serif" font-size="22" fill="#d4eee7">${escapeXml(dateLabel)}</text>
    <rect x="116" y="222" width="620" height="620" rx="26" fill="#173a66"/>
    <rect x="864" y="222" width="620" height="620" rx="26" fill="#c96d5d"/>
    <text x="426" y="886" text-anchor="middle" font-family="Arial, Tahoma, sans-serif" font-size="28" font-weight="700" fill="#173a66">ภาพต้นฉบับ</text>
    <text x="1174" y="886" text-anchor="middle" font-family="Arial, Tahoma, sans-serif" font-size="28" font-weight="700" fill="#173a66">ภาพ AI เพื่อความบันเทิง</text>
    <text x="800" y="868" text-anchor="middle" font-family="Arial, Tahoma, sans-serif" font-size="24" fill="#8b6f3d">${escapeXml(modeLabel)} · ${escapeXml(styleLabel)}</text>
    <text x="104" y="938" font-family="Arial, Tahoma, sans-serif" font-size="20" fill="#5d6470">${disclaimer}</text>
    <text x="1474" y="930" text-anchor="end" font-family="Arial, Tahoma, sans-serif" font-size="18" fill="#5d6470">สแกน QR เพื่อดาวน์โหลด</text>
  </svg>`;
}

export async function composeFinalImage({
  originalPath,
  aiPath,
  finalPath,
  qrPath,
  downloadUrl,
  modeLabel,
  styleLabel
}) {
  await QRCode.toFile(qrPath, downloadUrl, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 220,
    color: {
      dark: "#153d5b",
      light: "#ffffff"
    }
  });

  const original = await sharp(originalPath)
    .rotate()
    .resize(580, 580, { fit: "cover" })
    .png()
    .toBuffer();
  const ai = await sharp(aiPath)
    .rotate()
    .resize(580, 580, { fit: "cover" })
    .png()
    .toBuffer();
  const qr = await fs.readFile(qrPath);
  const dateLabel = new Intl.DateTimeFormat("th-TH", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date());

  await sharp(Buffer.from(textSvg({ dateLabel, modeLabel, styleLabel })))
    .composite([
      { input: original, left: 136, top: 242 },
      { input: ai, left: 884, top: 242 },
      { input: qr, left: 1300, top: 704 }
    ])
    .png()
    .toFile(finalPath);
}
