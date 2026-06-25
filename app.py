# -*- coding: utf-8 -*-
"""
Jetanin "Where Families Begin" — AI Future-Baby Photo Booth
--------------------------------------------------------------
ระบบหลังบ้านเล็กๆ ที่ทำหน้าที่:
1. เสิร์ฟหน้าเว็บ (static/index.html) ให้เบราว์เซอร์บน Mac เปิดแบบ kiosk
2. รับภาพที่ถ่ายจากกล้อง (webcam) แล้วส่งต่อให้ Gemini API ("Nano Banana")
   เพื่อสร้างภาพ "ใบหน้าลูกในอนาคต" กลับมา
3. เก็บ GEMINI_API_KEY ไว้ฝั่งเซิร์ฟเวอร์เท่านั้น ไม่ส่งให้เบราว์เซอร์เห็น
   (ปลอดภัยกว่าการเรียก API ตรงจาก JavaScript ที่หน้าจอบูธ)

วิธีรัน:
    1) pip install -r requirements.txt
    2) คัดลอก .env.example เป็น .env แล้วใส่ค่า GEMINI_API_KEY ของคุณ
    3) python app.py
    4) เปิดเบราว์เซอร์ไปที่ http://localhost:5000
"""

import os
import base64
import logging

from flask import Flask, request, jsonify, send_from_directory

try:
    import requests
except ImportError as exc:  # pragma: no cover
    raise SystemExit("กรุณารัน: pip install -r requirements.txt") from exc

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    # ถ้าไม่มี python-dotenv ก็ยังรันได้ แค่ต้อง export GEMINI_API_KEY เองทาง terminal
    pass

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("jetanin-booth")

app = Flask(__name__, static_folder="static", static_url_path="")

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()

# โมเดลภาพของ Gemini ("Nano Banana") — ราคาประหยัดสุดสำหรับงบจำกัด
# เปลี่ยนเป็น "gemini-3-pro-image-preview" ได้ถ้าต้องการคุณภาพสูงขึ้น (แพงขึ้น)
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash-image")
GEMINI_URL = (
    f"https://generativelanguage.googleapis.com/v1beta/models/"
    f"{GEMINI_MODEL}:generateContent"
)

# พรอมป์ที่ส่งให้ AI — ปรับคำได้ตามต้องการ แต่อย่าลืมคงโทน "เพื่อความบันเทิง"
GENERATION_PROMPT = (
    "This is a fun, entertainment-only activity at a fertility hospital's marketing "
    "booth (theme: 'Where Families Begin'). Look at the face or faces of the person "
    "or couple in the attached photo. Generate ONE new, separate photorealistic "
    "portrait of a healthy, happy baby or toddler whose facial features (eye shape, "
    "nose, mouth, skin tone, hair color) plausibly blend the facial characteristics "
    "visible in the attached photo. Soft warm studio lighting, neutral light "
    "background, gentle smiling expression, high-quality realistic photography "
    "style, no text or watermark overlays. The output image must contain ONLY the "
    "baby/toddler portrait — do not include the adults from the original photo."
)


@app.route("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.route("/api/health")
def health():
    return jsonify(
        {
            "ok": True,
            "gemini_key_configured": bool(GEMINI_API_KEY),
            "model": GEMINI_MODEL,
        }
    )


@app.route("/api/generate", methods=["POST"])
def generate():
    if not GEMINI_API_KEY:
        return (
            jsonify(
                {
                    "error": "ยังไม่ได้ตั้งค่า GEMINI_API_KEY บนเซิร์ฟเวอร์ "
                    "กรุณาดูวิธีตั้งค่าในไฟล์ README.md"
                }
            ),
            500,
        )

    payload_in = request.get_json(silent=True) or {}
    image_data_url = payload_in.get("image", "")

    if not image_data_url:
        return jsonify({"error": "ไม่พบข้อมูลภาพที่ส่งมา"}), 400

    # data URL หน้าตาแบบ "data:image/jpeg;base64,XXXXX" — ตัดเอาแต่ส่วน base64
    if "," in image_data_url:
        _, b64data = image_data_url.split(",", 1)
    else:
        b64data = image_data_url

    request_body = {
        "contents": [
            {
                "parts": [
                    {"inline_data": {"mime_type": "image/jpeg", "data": b64data}},
                    {"text": GENERATION_PROMPT},
                ]
            }
        ],
        "generationConfig": {"responseModalities": ["TEXT", "IMAGE"]},
    }

    headers = {
        "x-goog-api-key": GEMINI_API_KEY,
        "Content-Type": "application/json",
    }

    try:
        resp = requests.post(
            GEMINI_URL, headers=headers, json=request_body, timeout=60
        )
    except requests.RequestException as exc:
        log.exception("เรียก Gemini API ไม่สำเร็จ")
        return jsonify({"error": f"เชื่อมต่อ AI ไม่สำเร็จ: {exc}"}), 502

    if resp.status_code != 200:
        log.error("Gemini API error %s: %s", resp.status_code, resp.text[:500])
        return (
            jsonify(
                {
                    "error": "AI ประมวลผลไม่สำเร็จ ลองใหม่อีกครั้ง "
                    f"(รหัสข้อผิดพลาด {resp.status_code})"
                }
            ),
            502,
        )

    result = resp.json()

    try:
        parts = result["candidates"][0]["content"]["parts"]
    except (KeyError, IndexError, TypeError):
        log.error("รูปแบบผลลัพธ์ไม่ตรงตามที่คาด: %s", result)
        return jsonify({"error": "AI ไม่ส่งภาพกลับมา ลองถ่ายใหม่อีกครั้ง"}), 502

    for part in parts:
        inline = part.get("inlineData") or part.get("inline_data")
        if inline:
            mime = inline.get("mimeType") or inline.get("mime_type") or "image/png"
            data = inline.get("data")
            if data:
                return jsonify({"image": f"data:{mime};base64,{data}"})

    return jsonify({"error": "AI ไม่ได้สร้างภาพกลับมาในครั้งนี้ ลองใหม่อีกครั้ง"}), 502


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    if not GEMINI_API_KEY:
        log.warning(
            "ยังไม่พบ GEMINI_API_KEY — ตั้งค่าในไฟล์ .env ก่อนเริ่มใช้งานจริง "
            "(ดูวิธีทำใน README.md)"
        )
    app.run(host="0.0.0.0", port=port, debug=False)
