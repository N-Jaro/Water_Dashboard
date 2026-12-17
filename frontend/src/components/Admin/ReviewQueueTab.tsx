import { useEffect, useState } from "react";
import {
  CheckCircle2,
  RotateCcw,
  XCircle,
  MapPin,
  ExternalLink,
  AlertTriangle,
  Clock,
  Image as ImageIcon,
  User,
} from "lucide-react";
import {
  adminApproveSubmission,
  adminRejectSubmission,
  adminReviseSubmission,
  fetchAdminSubmissions,
  type FieldSubmissionItem,
} from "../../services/apiService";
import { formatNumber } from "../../lib/format";

const QUICK_REASONS = [
  "ภาพถ่ายไม่ชัดเจน กรุณาถ่ายภาพสถานที่จริงใหม่",
  "พิกัด GPS อยู่นอกเขตตำบล กรุณาตรวจสอบและปักหมุดใหม่",
  "ข้อมูลขนาด (กว้าง×ยาว×ลึก) หรือปริมาตรไม่ครบถ้วน",
  "ชื่อหรือประเภทแหล่งน้ำไม่สอดคล้องกับภาพถ่าย",
];

export default function ReviewQueueTab({
  onNotify,
  onChanged,
}: {
  onNotify: (type: "ok" | "err", text: string) => void;
  onChanged: () => void;
}) {
  const [statusFilter, setStatusFilter] = useState<string>("PENDING_REVIEW");
  const [items, setItems] = useState<FieldSubmissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<FieldSubmissionItem | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    fetchAdminSubmissions({ status: statusFilter })
      .then((res) => {
        setItems(res.items);
        setSelected((prev) =>
          prev ? res.items.find((x) => x.id === prev.id) ?? res.items[0] ?? null : res.items[0] ?? null,
        );
      })
      .catch((err) => onNotify("err", err instanceof Error ? err.message : "โหลดรายการไม่สำเร็จ"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const handleApprove = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await adminApproveSubmission(selected.id, note.trim());
      onNotify("ok", res.message);
      setNote("");
      load();
      onChanged();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "อนุมัติไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const handleRevise = async () => {
    if (!selected) return;
    if (!note.trim()) {
      onNotify("err", "กรุณาระบุหมายเหตุหรือเลือกเหตุผลที่ต้องการให้เจ้าหน้าที่แก้ไข");
      return;
    }
    setBusy(true);
    try {
      const res = await adminReviseSubmission(selected.id, note.trim());
      onNotify("ok", res.message);
      setNote("");
      load();
      onChanged();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "ส่งกลับแก้ไขไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!selected || !confirm("ยืนยันการปฏิเสธรายการนี้ใช่หรือไม่?")) return;
    setBusy(true);
    try {
      const res = await adminRejectSubmission(selected.id, note.trim() || "ข้อมูลซ้ำหรือไม่ถูกต้อง");
      onNotify("ok", res.message);
      setNote("");
      load();
      onChanged();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "ปฏิเสธไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Status Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["PENDING_REVIEW", "รอตรวจสอบ"],
            ["NEEDS_REVISION", "ส่งกลับแก้ไข"],
            ["APPROVED", "อนุมัติและเผยแพร่แล้ว"],
            ["REJECTED", "ไม่อนุมัติ"],
            ["ALL", "ทั้งหมด"],
          ] as const
        ).map(([st, label]) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition ${
              statusFilter === st
                ? "bg-navy-900 text-white border-navy-900"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(320px,0.85fr)_minmax(0,1.15fr)] gap-4">
        {/* Left List */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-navy-900">
            รายการข้อมูลจากเจ้าหน้าที่ ({items.length})
          </div>
          <div className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto">
            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">กำลังโหลด...</div>
            ) : items.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">
                ไม่มีรายการในสถานะนี้
              </div>
            ) : (
              items.map((item) => {
                const title =
                  item.payload?.waterName ||
                  item.payload?.projectName ||
                  item.payload?.desc ||
                  `รายการ #${item.id}`;
                const active = selected?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelected(item);
                      setNote("");
                    }}
                    className={`w-full text-left p-3.5 flex items-start gap-3 transition ${
                      active ? "bg-hydro-50/70" : "hover:bg-slate-50"
                    }`}
                  >
                    {item.photoUrl ? (
                      <img
                        src={item.photoUrl}
                        alt=""
                        className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center text-slate-300 shrink-0">
                        <ImageIcon className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {item.entityType === "WATER_SOURCE"
                            ? "แหล่งน้ำ"
                            : item.entityType === "WATER_PROBLEM"
                              ? "จุดปัญหา"
                              : "โครงการ"}
                        </span>
                        {item.actionType === "UPDATE" && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-hydro-100 text-hydro-800">
                            ขอแก้ไข
                          </span>
                        )}
                        {item.gpsInsideTambon === false && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                            GPS นอกตำบล
                          </span>
                        )}
                      </div>
                      <div className="font-bold text-xs text-navy-900 truncate">{title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        ต.{item.subdistrict} จ.{item.province} • โดย {item.submittedBy}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Inspection Panel */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-card p-5">
          {!selected ? (
            <div className="h-72 flex items-center justify-center text-xs text-slate-400">
              เลือกรายการทางด้านซ้ายเพื่อตรวจสอบและอนุมัติ
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <span className="text-xs font-bold text-navy-900">รายการ #{selected.id}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                      {selected.actionType === "UPDATE"
                        ? `ขอแก้ไขรายการเดิม #${selected.targetRecordId}`
                        : "ข้อมูลใหม่"}
                    </span>
                    {selected.gpsInsideTambon === true && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                        ✓ พิกัดอยู่ในเขตตำบล
                      </span>
                    )}
                    {selected.gpsInsideTambon === false && (
                      <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                        <AlertTriangle className="w-3 h-3" />
                        พิกัดอยู่นอกเขตตำบล!
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      ต.{selected.subdistrict} อ.{selected.district} จ.{selected.province}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3.5 h-3.5" />
                      {selected.submittedBy}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {new Date(selected.createdAt).toLocaleString("th-TH")}
                    </span>
                  </div>
                </div>

                {selected.lat != null && selected.lng != null && (
                  <a
                    href={`https://www.google.com/maps?q=${selected.lat},${selected.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-hydro-700 hover:underline"
                  >
                    <span>เปิดพิกัดใน Google Maps</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              {/* Photo */}
              {selected.photoUrl && (
                <div className="rounded-xl overflow-hidden border border-slate-200 max-h-64 bg-slate-100 flex items-center justify-center">
                  <img
                    src={selected.photoUrl}
                    alt="ภาพประกอบ"
                    className="w-full max-h-64 object-contain"
                  />
                </div>
              )}

              {/* Payload Details */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {Object.entries(selected.payload || {}).map(([k, v]) => {
                  if (
                    v === null ||
                    v === undefined ||
                    v === "" ||
                    (Array.isArray(v) && v.length === 0)
                  ) {
                    return null;
                  }
                  const LABELS: Record<string, string> = {
                    waterName: "ชื่อแหล่งน้ำ",
                    waterType: "ประเภทแหล่งน้ำ",
                    subType: "ลักษณะย่อย",
                    mooNo: "หมู่ที่",
                    village: "ชื่อหมู่บ้าน",
                    width: "ความกว้าง (ม.)",
                    length: "ความยาว (ม.)",
                    depth: "ความลึก (ม.)",
                    volume: "ปริมาตรกักเก็บ (ลบ.ม.)",
                    wellDiameterM: "เส้นผ่านศูนย์กลางบ่อ (ม.)",
                    depthFromWaterM: "ความลึกจากผิวน้ำ (ม.)",
                    pumpType: "ชนิดเครื่องสูบ",
                    pumpHorsepower: "ขนาดเครื่องสูบ (แรงม้า)",
                    boreholeDiameterInch: "ขนาดบ่อ (นิ้ว)",
                    wellDepthM: "ความลึกบ่อ (ม.)",
                    pumpingMonths: "เดือนที่ใช้สูบน้ำ",
                    pumpingDaysPerMonth: "สูบน้ำเฉลี่ย (วัน/เดือน)",
                    pumpingHoursPerDay: "สูบน้ำเฉลี่ย (ชม./วัน)",
                    rawWaterOrigin: "แหล่งน้ำต้นทุน",
                    tankCapacityM3: "ความจุหอถัง/ถังเก็บน้ำ (ลบ.ม.)",
                    benefitHouseholds: "ครัวเรือนที่ได้รับประโยชน์",
                    conditionStatus: "สภาพการใช้งาน",
                    usage: "ลักษณะการใช้ประโยชน์",
                    usageDesc: "อธิบายลักษณะการใช้ประโยชน์",
                    problem: "สถานการณ์ปัญหาปัจจุบัน",
                    category: "ประเภทปัญหา",
                    desc: "รายละเอียดพื้นที่และปัญหา",
                    affectedHouseholds: "ครัวเรือนที่ได้รับผลกระทบ",
                    affectedAreaRai: "พื้นที่ได้รับผลกระทบ (ไร่)",
                    occurrencePeriod: "ช่วงเวลาที่เกิดปัญหา",
                    projectName: "ชื่อโครงการ",
                    projectDetail: "รายละเอียดโครงการ",
                    strategy: "ยุทธศาสตร์",
                    budgetYear: "ปีงบประมาณ (พ.ศ.)",
                    budgetAmount: "งบประมาณ (บาท)",
                    expectedBenefit: "ประโยชน์ที่คาดว่าจะได้รับ",
                    responsibleAgency: "หน่วยงานรับผิดชอบ",
                    supportingAgency: "หน่วยงานสนับสนุน",
                    villageNo: "หมู่ที่",
                    villageName: "ชื่อหมู่บ้าน",
                    waterSourceName: "แหล่งน้ำที่เกี่ยวข้อง",
                  };
                  const displayVal = Array.isArray(v)
                    ? v.join(", ")
                    : typeof v === "number"
                      ? formatNumber(v)
                      : String(v);
                  return (
                    <div key={k}>
                      <div className="text-[10px] text-slate-500 font-medium">
                        {LABELS[k] || k}
                      </div>
                      <div className="font-semibold text-slate-800 break-words">
                        {displayVal}
                      </div>
                    </div>
                  );
                })}
                {selected.lat != null && selected.lng != null && (
                  <div>
                    <div className="text-[10px] text-slate-400">GPS</div>
                    <div className="font-semibold text-slate-800 tabular-nums">
                      {selected.lat.toFixed(6)}, {selected.lng.toFixed(6)}
                    </div>
                  </div>
                )}
              </div>

              {/* Action Controls for Pending / Needs Revision */}
              {selected.status !== "APPROVED" && selected.status !== "REJECTED" && (
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      หมายเหตุสำหรับเจ้าหน้าที่ (จำเป็นเมื่อกด "ส่งกลับแก้ไข")
                    </label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {QUICK_REASONS.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setNote(r)}
                          className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-50 hover:text-amber-900 border border-slate-200 transition"
                        >
                          + {r}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="พิมพ์คำแนะนำเพิ่มเติมหรือสิ่งที่ต้องการให้แก้ไข..."
                      className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:border-hydro-600 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleApprove}
                      className="flex-1 h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>อนุมัติและเผยแพร่ขึ้นระบบ</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleRevise}
                      className="h-10 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>ส่งกลับแก้ไข</span>
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleReject}
                      className="h-10 px-3.5 rounded-xl bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>ไม่อนุมัติ</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Audit History */}
              {selected.reviews.length > 0 && (
                <div className="pt-3 border-t border-slate-100">
                  <div className="text-[11px] font-bold text-slate-500 mb-2">ประวัติการตรวจสอบ</div>
                  <div className="space-y-1.5">
                    {selected.reviews.map((rev) => (
                      <div key={rev.id} className="text-[11px] text-slate-600 flex justify-between gap-2">
                        <span>
                          <strong>{rev.reviewerName}</strong> ({rev.action}): {rev.comment || "-"}
                        </span>
                        <span className="text-slate-400 shrink-0">
                          {new Date(rev.createdAt).toLocaleString("th-TH")}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
