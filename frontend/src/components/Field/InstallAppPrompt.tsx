import { useEffect, useState } from "react";
import { Download, Share, MoreVertical, PlusSquare, Smartphone, X, CheckCircle2 } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function detectIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

interface InstallAppPromptProps {
  variant?: "header" | "card";
}

export default function InstallAppPrompt({ variant = "header" }: InstallAppPromptProps) {
  const [installed, setInstalled] = useState(() => isStandaloneMode());
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [osTab, setOsTab] = useState<"ios" | "android">(() => (detectIos() ? "ios" : "android"));

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;

  const handleClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === "header" ? (
        <button
          type="button"
          onClick={handleClick}
          className="h-8 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-semibold inline-flex items-center gap-1 shadow-sm transition"
          title="ติดตั้งเป็นแอปบนหน้าจอมือถือ"
        >
          <Download className="w-3.5 h-3.5" />
          <span>ติดตั้งแอป</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 text-left transition"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-emerald-950">
                ติดตั้งเป็นแอปบนหน้าจอมือถือ
              </div>
              <div className="text-[11px] text-emerald-700 truncate">
                แตะไอคอนเปิดใช้งานได้ทันที ไม่ต้องจำชื่อเว็บ
              </div>
            </div>
          </div>
          <Download className="w-4 h-4 text-emerald-700 shrink-0" />
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 sm:p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-navy-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192.png"
                  alt="แผนน้ำภาคสนาม"
                  className="w-9 h-9 rounded-xl bg-white p-0.5 shrink-0"
                />
                <div>
                  <div className="text-sm font-bold leading-tight">ติดตั้งแอป "แผนน้ำภาคสนาม"</div>
                  <div className="text-[11px] text-sky-200">
                    เปิดใช้งานเต็มจอจากหน้าหลักได้ทันที
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg hover:bg-white/15"
                aria-label="ปิด"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* OS Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100">
                <button
                  type="button"
                  onClick={() => setOsTab("android")}
                  className={`py-2 rounded-lg text-xs font-bold transition ${
                    osTab === "android"
                      ? "bg-white text-navy-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  Android (Chrome)
                </button>
                <button
                  type="button"
                  onClick={() => setOsTab("ios")}
                  className={`py-2 rounded-lg text-xs font-bold transition ${
                    osTab === "ios"
                      ? "bg-white text-navy-900 shadow-xs"
                      : "text-slate-500 hover:text-slate-700"
                  }`}
                >
                  iPhone / iPad (Safari)
                </button>
              </div>

              {osTab === "android" ? (
                <ol className="space-y-3 text-xs text-slate-700">
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-navy-900 text-white font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <div className="pt-0.5">
                      เปิดหน้านี้ด้วย <strong>Google Chrome</strong> แล้วแตะปุ่มเมนู{" "}
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-bold">
                        <MoreVertical className="w-3.5 h-3.5" />
                      </span>{" "}
                      ที่มุมขวาบน
                    </div>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-navy-900 text-white font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div className="pt-0.5">
                      แตะที่เมนู <strong>"เพิ่มลงในหน้าจอหลัก"</strong> (Add to Home screen) หรือ{" "}
                      <strong>"ติดตั้งแอป"</strong>
                    </div>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-navy-900 text-white font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <div className="pt-0.5">
                      แตะ <strong>"เพิ่ม / ติดตั้ง"</strong> — ไอคอน{" "}
                      <strong>"แผนน้ำภาคสนาม"</strong> จะไปอยู่บนหน้าจอมือถือทันที
                    </div>
                  </li>
                </ol>
              ) : (
                <ol className="space-y-3 text-xs text-slate-700">
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-navy-900 text-white font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <div className="pt-0.5">
                      เปิดหน้านี้ด้วยเบราว์เซอร์ <strong>Safari</strong> แล้วแตะปุ่ม{" "}
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-bold">
                        <Share className="w-3.5 h-3.5 text-sky-600" /> แชร์
                      </span>{" "}
                      ที่แถบด้านล่าง
                    </div>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-navy-900 text-white font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div className="pt-0.5">
                      เลื่อนลงแล้วแตะ{" "}
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-bold">
                        <PlusSquare className="w-3.5 h-3.5" /> เพิ่มไปยังหน้าจอโฮม
                      </span>{" "}
                      (Add to Home Screen)
                    </div>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-navy-900 text-white font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <div className="pt-0.5">
                      แตะปุ่ม <strong>"เพิ่ม" (Add)</strong> มุมขวาบน — ไอคอน{" "}
                      <strong>"แผนน้ำภาคสนาม"</strong> จะพร้อมใช้งานบนหน้าจอโฮมทันที
                    </div>
                  </li>
                </ol>
              )}

              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-center gap-2 text-[11px] text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>ครั้งต่อไปเพียงแตะไอคอนบนหน้าจอ ระบบจะเปิดหน้าเก็บข้อมูลภาคสนามให้ทันที</span>
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full h-10 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-xs font-bold transition"
              >
                เข้าใจแล้ว
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
