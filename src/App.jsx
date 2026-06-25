import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Baby,
  Camera,
  Check,
  Download,
  Home,
  ImageDown,
  Loader2,
  MonitorCog,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Users
} from "lucide-react";
import {
  createSession,
  deleteSession,
  getHealth,
  getOptions,
  listSessions,
  retrySession
} from "./api.js";

const fallbackDisclaimer =
  "ภาพนี้สร้างโดย AI เพื่อความบันเทิงเท่านั้น ไม่ใช่การทำนายทางพันธุกรรมหรือผลลัพธ์ทางการแพทย์";

const modeIcons = {
  couple: Users,
  single: User,
  general: Baby
};

function IconButton({ children, icon: Icon, className = "", ...props }) {
  return (
    <button
      className={`booth-focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
      {...props}
    >
      {Icon ? <Icon size={19} strokeWidth={2.2} /> : null}
      <span>{children}</span>
    </button>
  );
}

function StepShell({ title, eyebrow, children, aside }) {
  return (
    <main className="grid min-h-[calc(100vh-92px)] grid-cols-1 gap-6 px-5 pb-20 pt-3 lg:grid-cols-[minmax(0,1fr)_360px] lg:px-8">
      <section className="flex min-h-[560px] flex-col justify-center rounded-md border border-slate-200 bg-white/78 px-5 py-7 shadow-booth backdrop-blur lg:px-10">
        <div className="mb-7">
          {eyebrow ? (
            <div className="mb-3 text-sm font-bold uppercase tracking-[0.18em] text-teal-700">
              {eyebrow}
            </div>
          ) : null}
          <h1 className="font-display text-3xl font-semibold leading-tight text-slate-900 md:text-5xl">
            {title}
          </h1>
        </div>
        {children}
      </section>
      <aside className="rounded-md border border-slate-200 bg-[#153d5b] p-5 text-white shadow-booth">
        {aside}
      </aside>
    </main>
  );
}

function Disclaimer({ text }) {
  return (
    <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-slate-200 bg-white/92 px-4 py-3 text-center text-xs font-medium text-slate-600 backdrop-blur">
      {text}
    </div>
  );
}

export default function App() {
  const [view, setView] = useState("start");
  const [health, setHealth] = useState(null);
  const [options, setOptions] = useState({ modes: [], styles: [], disclaimer: fallbackDisclaimer });
  const [mode, setMode] = useState("couple");
  const [style, setStyle] = useState("warm-studio");
  const [consent, setConsent] = useState(false);
  const [stream, setStream] = useState(null);
  const [countdown, setCountdown] = useState(null);
  const [capturedDataUrl, setCapturedDataUrl] = useState("");
  const [session, setSession] = useState(null);
  const [error, setError] = useState("");
  const [adminSessions, setAdminSessions] = useState([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const videoRef = useRef(null);

  const selectedMode = useMemo(
    () => options.modes.find((item) => item.id === mode) || options.modes[0],
    [mode, options.modes]
  );
  const selectedStyle = useMemo(
    () => options.styles.find((item) => item.id === style) || options.styles[0],
    [style, options.styles]
  );

  useEffect(() => {
    getHealth().then(setHealth).catch(() => setHealth({ ok: false }));
    getOptions()
      .then((data) => {
        setOptions(data);
        setMode(data.modes?.[0]?.id || "couple");
        setStyle(data.styles?.[0]?.id || "warm-studio");
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const applyHash = () => {
      if (window.location.hash === "#admin") {
        setView("admin");
        refreshAdmin();
      }
    };
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, []);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  function stopCamera() {
    stream?.getTracks().forEach((track) => track.stop());
    setStream(null);
  }

  async function startCamera() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Browser นี้ไม่รองรับ MediaDevices API");
      setView("error");
      return;
    }
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1440 },
          height: { ideal: 1080 },
          facingMode: "user"
        },
        audio: false
      });
      setStream(nextStream);
      setView("camera");
    } catch (err) {
      setError(`เปิดกล้องไม่สำเร็จ: ${err.message}`);
      setView("error");
    }
  }

  function captureFrame() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      setError("กล้องยังไม่พร้อม กรุณาลองอีกครั้ง");
      setView("error");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    setCapturedDataUrl(dataUrl);
    stopCamera();
    setView("review");
  }

  function beginCountdown() {
    if (countdown) return;
    let next = 3;
    setCountdown(next);
    const timer = window.setInterval(() => {
      next -= 1;
      if (next <= 0) {
        window.clearInterval(timer);
        setCountdown(null);
        captureFrame();
        return;
      }
      setCountdown(next);
    }, 800);
  }

  async function generate() {
    setBusy(true);
    setError("");
    setView("processing");
    try {
      const data = await createSession({
        image: capturedDataUrl,
        mode,
        style,
        consent
      });
      setSession(data.session);
      setView("result");
    } catch (err) {
      setSession(err.data?.session || null);
      setError(err.message);
      setView("error");
    } finally {
      setBusy(false);
    }
  }

  async function retryCurrent() {
    if (!session?.id) {
      await generate();
      return;
    }
    setBusy(true);
    setError("");
    setView("processing");
    try {
      const data = await retrySession(session.id);
      setSession(data.session);
      setView("result");
    } catch (err) {
      setSession(err.data?.session || session);
      setError(err.message);
      setView("error");
    } finally {
      setBusy(false);
    }
  }

  async function refreshAdmin() {
    setAdminLoading(true);
    try {
      const data = await listSessions();
      setAdminSessions(data.sessions || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setAdminLoading(false);
    }
  }

  async function removeSession(id) {
    const ok = window.confirm("ลบ session และไฟล์ภาพทั้งหมดของรายการนี้?");
    if (!ok) return;
    await deleteSession(id);
    await refreshAdmin();
  }

  function resetFlow() {
    stopCamera();
    setCountdown(null);
    setCapturedDataUrl("");
    setSession(null);
    setError("");
    setConsent(false);
    setView("start");
    window.history.replaceState(null, "", window.location.pathname);
  }

  const statusText = health?.ok
    ? health.ai_mode === "real"
      ? "Real AI mode"
      : "Mock AI mode"
    : "API offline";

  return (
    <div className="min-h-screen bg-[linear-gradient(135deg,#f6f4ef_0%,#eef6f4_44%,#f7e8e3_100%)] text-slate-900">
      <header className="flex min-h-[92px] items-center justify-between px-5 py-4 lg:px-8">
        <button
          className="booth-focus-ring inline-flex items-center gap-3 rounded-md px-2 py-2 text-left"
          onClick={resetFlow}
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-md bg-[#153d5b] text-white">
            <Sparkles size={24} />
          </div>
          <div>
            <div className="text-sm font-bold uppercase tracking-[0.2em] text-teal-800">
              Jetanin
            </div>
            <div className="font-display text-xl font-semibold">AI Future Baby Booth</div>
          </div>
        </button>
        <div className="flex items-center gap-2">
          <div className="hidden rounded-md border border-white/80 bg-white/70 px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm sm:block">
            {statusText}
          </div>
          <button
            className="booth-focus-ring inline-flex h-11 w-11 items-center justify-center rounded-md border border-slate-200 bg-white/75 text-slate-700 shadow-sm"
            title="Admin"
            onClick={() => {
              window.location.hash = "admin";
              setView("admin");
              refreshAdmin();
            }}
          >
            <MonitorCog size={21} />
          </button>
        </div>
      </header>

      {view === "start" ? (
        <StepShell
          eyebrow="Photo booth"
          title="สร้างภาพที่ระลึกจาก AI สำหรับกิจกรรมในบูธ"
          aside={<BoothStatus health={health} mode={selectedMode} style={selectedStyle} />}
        >
          <div className="grid gap-4 md:max-w-2xl">
              <p className="text-lg leading-8 text-slate-600">
              ระบบนี้ทำงานบนเครื่องเดียว เปิดกล้อง ถ่ายภาพ สร้าง session และรวมภาพเป็นไฟล์พร้อม QR สำหรับดาวน์โหลด
            </p>
            <div className="flex flex-wrap gap-3">
              <IconButton
                icon={ShieldCheck}
                className="bg-[#153d5b] text-white hover:bg-[#1d526f]"
                onClick={() => setView("consent")}
              >
                เริ่มใช้งาน
              </IconButton>
              <IconButton
                icon={MonitorCog}
                className="border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                onClick={() => {
                  setView("admin");
                  refreshAdmin();
                }}
              >
                Admin
              </IconButton>
            </div>
          </div>
        </StepShell>
      ) : null}

      {view === "consent" ? (
        <StepShell
          eyebrow="Consent"
          title="ขออนุญาตใช้ภาพถ่ายก่อนเปิดกล้อง"
          aside={<BoothStatus health={health} mode={selectedMode} style={selectedStyle} />}
        >
          <label className="flex max-w-3xl cursor-pointer gap-4 rounded-md border border-teal-200 bg-teal-50 p-5 text-left">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="mt-1 h-5 w-5 accent-teal-700"
            />
            <span className="text-base leading-7 text-slate-800">
              ฉันยินยอมให้ใช้ภาพถ่ายของฉันเพื่อสร้างภาพ AI ในกิจกรรมนี้ และเข้าใจว่า {options.disclaimer || fallbackDisclaimer}
            </span>
          </label>
          <div className="mt-6 flex flex-wrap gap-3">
            <IconButton
              icon={Check}
              disabled={!consent}
              className="bg-[#153d5b] text-white hover:bg-[#1d526f]"
              onClick={() => setView("setup")}
            >
              ต่อไป
            </IconButton>
            <IconButton
              icon={Home}
              className="border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
              onClick={resetFlow}
            >
              กลับ
            </IconButton>
          </div>
        </StepShell>
      ) : null}

      {view === "setup" ? (
        <StepShell
          eyebrow="Mode & Style"
          title="เลือกโหมดและสไตล์ภาพ"
          aside={<BoothStatus health={health} mode={selectedMode} style={selectedStyle} />}
        >
          <OptionGroup
            title="โหมด"
            items={options.modes}
            selected={mode}
            onSelect={setMode}
            icons={modeIcons}
          />
          <OptionGroup
            title="สไตล์"
            items={options.styles}
            selected={style}
            onSelect={setStyle}
          />
          <div className="mt-7 flex flex-wrap gap-3">
            <IconButton
              icon={Camera}
              className="bg-[#153d5b] text-white hover:bg-[#1d526f]"
              onClick={startCamera}
            >
              เปิดกล้อง
            </IconButton>
            <IconButton
              icon={RotateCcw}
              className="border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
              onClick={() => setView("consent")}
            >
              ย้อนกลับ
            </IconButton>
          </div>
        </StepShell>
      ) : null}

      {view === "camera" ? (
        <main className="px-5 pb-20 lg:px-8">
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="camera-preview relative aspect-[4/3] max-h-[calc(100vh-170px)] overflow-hidden rounded-md bg-slate-950 shadow-booth">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover"
              />
              {countdown ? (
                <div className="absolute inset-0 flex items-center justify-center bg-slate-950/20 font-display text-[130px] font-semibold text-white">
                  {countdown}
                </div>
              ) : null}
            </div>
            <div className="flex flex-col justify-between rounded-md border border-slate-200 bg-white/80 p-5 shadow-booth">
              <div>
                <div className="mb-2 text-sm font-bold uppercase tracking-[0.18em] text-teal-700">
                  Camera
                </div>
                <h1 className="font-display text-3xl font-semibold">พร้อมถ่ายภาพ</h1>
                <p className="mt-3 leading-7 text-slate-600">
                  {selectedMode?.label} · {selectedStyle?.label}
                </p>
              </div>
              <div className="mt-6 flex flex-col gap-3">
                <button
                  className="booth-focus-ring flex h-24 w-24 items-center justify-center self-center rounded-full border-[6px] border-[#c96d5d] bg-white shadow-booth transition active:scale-95"
                  onClick={beginCountdown}
                  title="ถ่ายภาพ"
                >
                  <span className="h-16 w-16 rounded-full bg-[#153d5b]" />
                </button>
                <IconButton
                  icon={RotateCcw}
                  className="border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                  onClick={() => {
                    stopCamera();
                    setView("setup");
                  }}
                >
                  เปลี่ยนโหมด
                </IconButton>
              </div>
            </div>
          </section>
        </main>
      ) : null}

      {view === "review" ? (
        <StepShell
          eyebrow="Review"
          title="ตรวจภาพก่อนสร้างด้วย AI"
          aside={<BoothStatus health={health} mode={selectedMode} style={selectedStyle} />}
        >
          <img
            src={capturedDataUrl}
            alt="ภาพที่ถ่าย"
            className="aspect-[4/3] w-full max-w-3xl rounded-md object-cover shadow-booth"
          />
          <div className="mt-6 flex flex-wrap gap-3">
            <IconButton
              icon={Sparkles}
              className="bg-[#153d5b] text-white hover:bg-[#1d526f]"
              onClick={generate}
              disabled={busy}
            >
              สร้างภาพ AI
            </IconButton>
            <IconButton
              icon={RotateCcw}
              className="border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
              onClick={startCamera}
            >
              ถ่ายใหม่
            </IconButton>
          </div>
        </StepShell>
      ) : null}

      {view === "processing" ? (
        <StepShell
          eyebrow="Processing"
          title={health?.ai_mode === "real" ? "กำลังส่งภาพให้ AI ประมวลผล" : "กำลังสร้างภาพใน mock mode"}
          aside={<BoothStatus health={health} mode={selectedMode} style={selectedStyle} />}
        >
          <div className="flex items-center gap-4 text-slate-700">
            <Loader2 className="animate-spin text-teal-700" size={40} />
            <div>
              <div className="text-xl font-semibold">กรุณารอสักครู่</div>
              <div className="mt-1 text-slate-600">ระบบกำลังบันทึก session และรวม final image</div>
            </div>
          </div>
        </StepShell>
      ) : null}

      {view === "result" && session ? (
        <main className="px-5 pb-20 lg:px-8">
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="rounded-md border border-slate-200 bg-white/80 p-4 shadow-booth">
              <img
                src={session.images.final}
                alt="final result"
                className="aspect-[16/10] w-full rounded-md object-contain"
              />
            </div>
            <div className="rounded-md border border-slate-200 bg-white/85 p-5 shadow-booth">
              <div className="text-sm font-bold uppercase tracking-[0.18em] text-teal-700">
                Result
              </div>
              <h1 className="mt-2 font-display text-3xl font-semibold">ภาพพร้อมดาวน์โหลด</h1>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <img src={session.images.original} alt="original" className="aspect-square rounded-md object-cover" />
                <img src={session.images.ai} alt="ai generated" className="aspect-square rounded-md object-cover" />
              </div>
              {session.images.qr ? (
                <div className="mt-5 flex items-center gap-4 rounded-md bg-slate-50 p-3">
                  <img src={session.images.qr} alt="download qr" className="h-24 w-24" />
                  <div className="text-sm leading-6 text-slate-600">QR Code สำหรับดาวน์โหลดภาพ final บนเครื่องเดียวกัน</div>
                </div>
              ) : null}
              <div className="mt-5 flex flex-col gap-3">
                <IconButton
                  icon={Download}
                  className="bg-[#153d5b] text-white hover:bg-[#1d526f]"
                  onClick={() => {
                    window.location.href = session.downloadUrl;
                  }}
                >
                  ดาวน์โหลด final image
                </IconButton>
                <IconButton
                  icon={RefreshCw}
                  className="border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                  onClick={retryCurrent}
                  disabled={busy}
                >
                  Retry AI generation
                </IconButton>
                <IconButton
                  icon={Camera}
                  className="border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                  onClick={resetFlow}
                >
                  ถ่าย session ใหม่
                </IconButton>
              </div>
            </div>
          </section>
        </main>
      ) : null}

      {view === "error" ? (
        <StepShell
          eyebrow="Error"
          title="เกิดข้อผิดพลาด"
          aside={<BoothStatus health={health} mode={selectedMode} style={selectedStyle} />}
        >
          <div className="flex max-w-3xl gap-4 rounded-md border border-red-200 bg-red-50 p-5 text-red-800">
            <AlertTriangle className="mt-1 shrink-0" />
            <div className="leading-7">{error || "ระบบทำงานไม่สำเร็จ กรุณาลองอีกครั้ง"}</div>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            {session?.id || capturedDataUrl ? (
              <IconButton
                icon={RefreshCw}
                className="bg-[#153d5b] text-white hover:bg-[#1d526f]"
                onClick={retryCurrent}
              >
                Retry
              </IconButton>
            ) : null}
            <IconButton
              icon={Home}
              className="border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
              onClick={resetFlow}
            >
              เริ่มใหม่
            </IconButton>
          </div>
        </StepShell>
      ) : null}

      {view === "admin" ? (
        <AdminView
          sessions={adminSessions}
          loading={adminLoading}
          onRefresh={refreshAdmin}
          onDelete={removeSession}
          onHome={resetFlow}
        />
      ) : null}

      <Disclaimer text={options.disclaimer || fallbackDisclaimer} />
    </div>
  );
}

function OptionGroup({ title, items, selected, onSelect, icons = {} }) {
  return (
    <section className="mt-4">
      <h2 className="mb-3 text-sm font-bold uppercase tracking-[0.18em] text-slate-500">{title}</h2>
      <div className="grid gap-3 md:grid-cols-3">
        {items.map((item) => {
          const ActiveIcon = icons[item.id] || ImageDown;
          const active = item.id === selected;
          return (
            <button
              key={item.id}
              className={`booth-focus-ring flex min-h-24 flex-col items-start justify-between rounded-md border p-4 text-left transition ${
                active
                  ? "border-[#153d5b] bg-[#153d5b] text-white shadow-booth"
                  : "border-slate-200 bg-white text-slate-800 hover:border-teal-500"
              }`}
              onClick={() => onSelect(item.id)}
            >
              <ActiveIcon size={22} />
              <span className="text-lg font-semibold">{item.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function BoothStatus({ health, mode, style }) {
  return (
    <div className="flex h-full flex-col justify-between gap-5">
      <div>
        <div className="text-sm font-bold uppercase tracking-[0.2em] text-[#a9dad3]">Session</div>
        <div className="mt-5 space-y-4">
          <StatusLine label="AI" value={health?.ai_mode === "real" ? "Real" : "Mock"} />
          <StatusLine label="API key" value={health?.gemini_key_configured ? "Set" : "Not set"} />
          <StatusLine label="Mode" value={mode?.label || "-"} />
          <StatusLine label="Style" value={style?.label || "-"} />
        </div>
      </div>
      <div className="rounded-md bg-white/10 p-4 text-sm leading-6 text-white/82">
        Mock mode ใช้ทดสอบได้เสมอโดยไม่เสียค่า API ส่วน real mode อ่าน API key จากไฟล์ `.env` เท่านั้น
      </div>
    </div>
  );
}

function StatusLine({ label, value }) {
  return (
    <div className="flex items-center justify-between border-b border-white/14 pb-3">
      <span className="text-white/65">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

function AdminView({ sessions, loading, onRefresh, onDelete, onHome }) {
  return (
    <main className="px-5 pb-20 lg:px-8">
      <section className="rounded-md border border-slate-200 bg-white/85 p-5 shadow-booth">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold uppercase tracking-[0.18em] text-teal-700">Admin</div>
            <h1 className="mt-2 font-display text-3xl font-semibold">Sessions</h1>
          </div>
          <div className="flex gap-2">
            <IconButton
              icon={RefreshCw}
              className="border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
              onClick={onRefresh}
            >
              Refresh
            </IconButton>
            <IconButton
              icon={Home}
              className="bg-[#153d5b] text-white hover:bg-[#1d526f]"
              onClick={onHome}
            >
              Home
            </IconButton>
          </div>
        </div>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[900px] border-separate border-spacing-y-2 text-left text-sm">
            <thead>
              <tr className="text-slate-500">
                <th className="px-3 py-2">Session</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Mode</th>
                <th className="px-3 py-2">Created</th>
                <th className="px-3 py-2">Images</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td className="px-3 py-8 text-slate-500" colSpan="6">
                    Loading...
                  </td>
                </tr>
              ) : null}
              {!loading && sessions.length === 0 ? (
                <tr>
                  <td className="px-3 py-8 text-slate-500" colSpan="6">
                    ยังไม่มี session
                  </td>
                </tr>
              ) : null}
              {sessions.map((item) => (
                <tr key={item.id} className="bg-slate-50">
                  <td className="rounded-l-md px-3 py-3 font-mono text-xs">{item.id}</td>
                  <td className="px-3 py-3">
                    <span className="rounded-md bg-white px-2 py-1 font-semibold text-slate-700">
                      {item.status}
                    </span>
                  </td>
                  <td className="px-3 py-3">{item.mode} · {item.style}</td>
                  <td className="px-3 py-3">{new Date(item.createdAt).toLocaleString()}</td>
                  <td className="px-3 py-3">
                    <div className="flex gap-2">
                      {item.images.original ? <Thumb src={item.images.original} label="original" /> : null}
                      {item.images.ai ? <Thumb src={item.images.ai} label="ai" /> : null}
                      {item.images.final ? <Thumb src={item.images.final} label="final" /> : null}
                      {item.images.qr ? <QrCode size={24} className="text-slate-500" /> : null}
                    </div>
                  </td>
                  <td className="rounded-r-md px-3 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      {item.downloadUrl ? (
                        <a
                          className="booth-focus-ring inline-flex h-10 w-10 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700"
                          href={item.downloadUrl}
                          title="Download"
                        >
                          <Download size={18} />
                        </a>
                      ) : null}
                      <button
                        className="booth-focus-ring inline-flex h-10 w-10 items-center justify-center rounded-md border border-red-200 bg-white text-red-700"
                        onClick={() => onDelete(item.id)}
                        title="Delete"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

function Thumb({ src, label }) {
  return <img src={src} alt={label} className="h-12 w-12 rounded-md object-cover" />;
}
