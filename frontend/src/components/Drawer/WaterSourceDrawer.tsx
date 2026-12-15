import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  X,
  MapPin,
  Droplets,
  Ruler,
  AlertTriangle,
  ExternalLink,
  Image as ImageIcon,
  Maximize2,
  FileText,
  Building2,
  Waves,
  FolderKanban,
  Navigation,
} from "lucide-react";
import type { WaterSource } from "../../types/Water";
import {
  fetchWaterSourceDetail,
  type WaterSourceDetail,
} from "../../services/apiService";
import { formatNumber, getWaterTypeColor } from "../../lib/format";

interface WaterSourceDrawerProps {
  water: WaterSource | null;
  onClose: () => void;
}

export default function WaterSourceDrawer({
  water,
  onClose,
}: WaterSourceDrawerProps) {
  const [detail, setDetail] = useState<WaterSourceDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    if (!water?.id) {
      setDetail(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    fetchWaterSourceDetail(water.id, controller.signal)
      .then(setDetail)
      .catch((err) => {
        if (err.name !== "AbortError") console.error("Failed to fetch detail:", err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [water?.id]);

  if (!water) return null;

  const active = detail && detail.id === water.id ? detail : null;
  const imgUrl = active?.image || water.image;
  const typeColor = getWaterTypeColor(water.type);
  const primaryStorage = active?.storageEntries?.[0];

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
      />

      {/* Slide-over Panel */}
      <aside className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-lg bg-white shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-white">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold text-white"
                style={{ backgroundColor: typeColor }}
              >
                <Droplets className="w-3 h-3" />
                {water.type || "แหล่งน้ำ"}
              </span>
              {active?.subType && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                  {active.subType}
                </span>
              )}
              {primaryStorage?.conditionStatus && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {primaryStorage.conditionStatus}
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-navy-900 leading-snug break-words">
              {water.name || "ไม่ระบุชื่อแหล่งน้ำ"}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>
                {water.moo ? `หมู่ ${water.moo} ` : ""}
                {water.village ? `${water.village} ` : ""}
                ต.{water.subdistrict} อ.{water.district} จ.{water.province}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition shrink-0"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Photo Hero */}
          <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[16/10] flex items-center justify-center group">
            {imgUrl ? (
              <>
                <img
                  src={imgUrl}
                  alt={water.name}
                  className="w-full h-full object-cover cursor-zoom-in"
                  onClick={() => setLightboxOpen(true)}
                />
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900/75 hover:bg-slate-900 text-white text-xs font-medium backdrop-blur-sm transition"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>ขยายภาพ</span>
                </button>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 text-slate-400">
                <ImageIcon className="w-10 h-10 stroke-[1.5]" />
                <span className="text-xs">ยังไม่มีภาพถ่ายสำหรับแหล่งน้ำนี้</span>
              </div>
            )}
          </div>

          {/* Quick Action Buttons */}
          <div className="flex flex-wrap gap-2">
            {water.lat != null && water.lng != null && (
              <a
                href={`https://www.google.com/maps?q=${water.lat},${water.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-navy-900 text-white hover:bg-navy-800 transition"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>เปิดพิกัดใน Google Maps</span>
                <ExternalLink className="w-3 h-3 opacity-80" />
              </a>
            )}
            {(active?.subdistrictId || water.subdistrictId) && (
              <Link
                to={`/tambon/${active?.subdistrictId || water.subdistrictId}`}
                onClick={onClose}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-hydro-50 text-hydro-700 border border-hydro-200 hover:bg-hydro-100 transition"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>ดูรายงาน ต.{water.subdistrict}</span>
              </Link>
            )}
          </div>

          {/* Dimensions & Volume Grid */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
              <Ruler className="w-3.5 h-3.5" />
              <span>ขนาดและปริมาตรเก็บกัก</span>
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <MetricBox label="ความกว้าง" value={formatNumber(water.width, 1)} unit="ม." />
              <MetricBox label="ความยาว" value={formatNumber(water.length, 1)} unit="ม." />
              <MetricBox label="ความลึก" value={formatNumber(water.depth, 1)} unit="ม." />
              <MetricBox
                label="ปริมาตรกักเก็บ"
                value={formatNumber(Math.round(water.volume))}
                unit="ลบ.ม."
                highlight
              />
            </div>
          </div>

          {/* Usage & Problem Cards */}
          <div className="grid grid-cols-1 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-xs font-semibold text-slate-500 mb-1">การใช้ประโยชน์</div>
              <div className="text-sm font-medium text-slate-800">
                {water.usage || "ไม่ระบุ"}
              </div>
              {water.usageDesc && (
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{water.usageDesc}</p>
              )}
            </div>

            {water.problem && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                <div className="text-xs font-semibold text-amber-800 mb-1 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>ปัญหาที่พบในพื้นที่</span>
                </div>
                <p className="text-sm text-amber-950 leading-relaxed">{water.problem}</p>
              </div>
            )}
          </div>

          {/* Extended Metadata from CK003-CK007 */}
          {loading ? (
            <div className="text-xs text-slate-400 py-2">กำลังโหลดข้อมูลเชิงลึกจากฐานข้อมูล...</div>
          ) : (
            active && (
              <>
                {(active.watershed ||
                  primaryStorage?.responsibleAgency ||
                  primaryStorage?.remediationPlan ||
                  primaryStorage?.benefitHouseholds ||
                  primaryStorage?.benefitRai) && (
                  <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Waves className="w-3.5 h-3.5" />
                      <span>ข้อมูลประกอบแบบสำรวจ (CK)</span>
                    </h3>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                      {active.watershed && (
                        <div>
                          <dt className="text-slate-400">ลุ่มน้ำหลัก / สาขา</dt>
                          <dd className="font-medium text-slate-800">
                            {active.watershed}
                            {active.subWatershed ? ` / ${active.subWatershed}` : ""}
                          </dd>
                        </div>
                      )}
                      {primaryStorage?.responsibleAgency && (
                        <div>
                          <dt className="text-slate-400">หน่วยงานรับผิดชอบ</dt>
                          <dd className="font-medium text-slate-800 flex items-center gap-1">
                            <Building2 className="w-3 h-3 text-slate-400" />
                            {primaryStorage.responsibleAgency}
                          </dd>
                        </div>
                      )}
                      {primaryStorage?.benefitHouseholds != null && primaryStorage.benefitHouseholds > 0 && (
                        <div>
                          <dt className="text-slate-400">ครัวเรือนรับประโยชน์</dt>
                          <dd className="font-semibold text-navy-900 tabular-nums">
                            {formatNumber(primaryStorage.benefitHouseholds)} ครัวเรือน
                          </dd>
                        </div>
                      )}
                      {primaryStorage?.benefitRai != null && primaryStorage.benefitRai > 0 && (
                        <div>
                          <dt className="text-slate-400">พื้นที่รับประโยชน์</dt>
                          <dd className="font-semibold text-navy-900 tabular-nums">
                            {formatNumber(primaryStorage.benefitRai, 1)} ไร่
                          </dd>
                        </div>
                      )}
                      {primaryStorage?.flowStatus && (
                        <div>
                          <dt className="text-slate-400">สถานะการไหลของน้ำ</dt>
                          <dd className="font-medium text-slate-800">
                            {primaryStorage.flowStatus}
                            {primaryStorage.flowPeriod ? ` (${primaryStorage.flowPeriod})` : ""}
                          </dd>
                        </div>
                      )}
                    </dl>
                    {primaryStorage?.remediationPlan && (
                      <div className="pt-2 border-t border-slate-100 text-xs">
                        <span className="text-slate-400 block mb-0.5">แนวทางปรับปรุงแก้ไข</span>
                        <span className="text-slate-800 font-medium">
                          {primaryStorage.remediationPlan}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Nearby Projects in Same Subdistrict */}
                {active.nearbyProjects.length > 0 && (
                  <div className="rounded-xl border border-slate-200 p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5 flex items-center gap-1.5">
                      <FolderKanban className="w-3.5 h-3.5" />
                      <span>โครงการในตำบลนี้ ({active.nearbyProjects.length})</span>
                    </h3>
                    <div className="space-y-2">
                      {active.nearbyProjects.map((p) => (
                        <div
                          key={p.id}
                          className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs"
                        >
                          <div className="font-semibold text-slate-800 leading-snug">
                            {p.projectName}
                          </div>
                          <div className="flex items-center justify-between text-slate-500 mt-1">
                            <span>ปีงบประมาณ {p.year || "-"}</span>
                            <span className="font-semibold text-hydro-700 tabular-nums">
                              {formatNumber(p.budget)} บาท
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )
          )}

          {/* Coordinates Footer */}
          {water.lat != null && water.lng != null && (
            <div className="text-[11px] text-slate-400 flex items-center justify-between pt-2 border-t border-slate-100 tabular-nums">
              <span>พิกัด GPS: {water.lat.toFixed(6)}, {water.lng.toFixed(6)}</span>
              {water.id && <span>รหัสฐานข้อมูล #{water.id}</span>}
            </div>
          )}
        </div>
      </aside>

      {/* Fullscreen Photo Lightbox */}
      {lightboxOpen && imgUrl && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/90 flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={imgUrl}
            alt={water.name}
            className="max-w-full max-h-[88vh] rounded-xl shadow-2xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 bg-slate-900/80 text-white px-4 py-2 rounded-full text-xs">
            {water.name} — ต.{water.subdistrict} อ.{water.district} จ.{water.province}
          </div>
        </div>
      )}
    </>
  );
}

function MetricBox({
  label,
  value,
  unit,
  highlight = false,
}: {
  label: string;
  value: string;
  unit: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl p-3 border ${
        highlight
          ? "bg-hydro-50 border-hydro-200"
          : "bg-slate-50 border-slate-200"
      }`}
    >
      <div className="text-[11px] text-slate-500">{label}</div>
      <div
        className={`text-sm font-bold tabular-nums mt-0.5 ${
          highlight ? "text-navy-900" : "text-slate-800"
        }`}
      >
        {value}
      </div>
      <div className="text-[10px] text-slate-400">{unit}</div>
    </div>
  );
}
