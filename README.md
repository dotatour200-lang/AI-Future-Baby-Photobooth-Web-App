# Jetanin AI Future Baby Photobooth

Web App / Desktop App สำหรับบูธ AI Future Baby ที่รันบนเครื่องเดียว รองรับ mock mode สำหรับทดสอบฟรี และ real AI mode ผ่าน API key ใน `.env`

> ภาพนี้สร้างโดย AI เพื่อความบันเทิงเท่านั้น ไม่ใช่การทำนายทางพันธุกรรมหรือผลลัพธ์ทางการแพทย์

## สถานะโปรเจกต์

- Stack ใหม่: React, Tailwind CSS, Node.js, Express, SQLite, Electron, Sharp, QRCode
- Stack เดิมยังอยู่เป็น legacy reference: `app.py` และ `static/index.html`
- Mock mode เปิดเป็นค่าเริ่มต้น จึงทดสอบ flow ได้โดยไม่ใช้ API key
- Real mode ใช้ `GEMINI_API_KEY` จาก `.env` เท่านั้น
- ภาพและฐานข้อมูลถูกเก็บใน `data/` ภายในเครื่อง

## โครงสร้างหลัก

```text
server/             Express API, SQLite, AI adapter, image composition
src/                React + Tailwind frontend
electron/           Electron desktop wrapper
data/               local database and generated images (สร้างอัตโนมัติ)
static/, app.py     legacy Flask version จากโปรเจกต์เดิม
```

## ติดตั้ง

ต้องมี Node.js 20+ และ pnpm

```bash
pnpm install
cp .env.example .env
```

บน Windows ถ้าไม่มี `cp` ให้ copy `.env.example` เป็น `.env` ด้วย File Explorer หรือ PowerShell:

```powershell
Copy-Item .env.example .env
```

## รันแบบ Web App

```bash
pnpm dev
```

บน Windows เครื่องนี้ script จะตั้ง `NODE_OPTIONS=--use-system-ca` ให้อัตโนมัติ เพื่อให้ Node ใช้ certificate store ของระบบตอนเรียก Google API

เปิด:

- Frontend: `http://localhost:5173`
- Backend health: `http://localhost:5050/api/health`
- Admin: `http://localhost:5173/#admin`

## รันเฉพาะ production server

```bash
pnpm build
pnpm start
```

เปิด `http://localhost:5050`

## รันแบบ Desktop App

```bash
pnpm electron:dev
```

สร้าง package:

```bash
pnpm dist:win
pnpm dist:mac
```

โดยทั่วไปควร build Windows บน Windows และ build macOS บน Mac

## การตั้งค่า AI

ค่าเริ่มต้นคือ mock mode:

```env
AI_MODE=mock
```

ใช้ real AI:

```env
AI_MODE=real
GEMINI_API_KEY=ใส่คีย์จริงในไฟล์ .env เท่านั้น
GEMINI_MODEL=gemini-2.5-flash-image
```

## API สำคัญ

- `GET /api/health`
- `GET /api/options`
- `POST /api/sessions`
- `POST /api/sessions/:id/retry`
- `GET /api/sessions`
- `GET /api/sessions/:id`
- `GET /api/sessions/:id/download`
- `DELETE /api/sessions/:id`

## วิธีทดสอบเร็ว

1. รัน `pnpm dev`
2. เปิด `http://localhost:5173`
3. ยอมรับ consent
4. เลือก mode/style
5. เปิดกล้อง ถ่ายภาพ และสร้างภาพ
6. ตรวจว่า result มี original, mock/AI image, final image, QR และปุ่ม download
7. เปิด `http://localhost:5173/#admin` เพื่อตรวจ session และลองลบรายการ

## หมายเหตุ

- ห้าม commit หรือส่งต่อไฟล์ `.env`
- ถ้าเปิดกล้องไม่ได้ ให้ตรวจ permission ของ browser หรือ Electron
- ถ้า real AI fail ให้ดู error ใน terminal และตรวจ `GEMINI_API_KEY`, quota, billing, model
