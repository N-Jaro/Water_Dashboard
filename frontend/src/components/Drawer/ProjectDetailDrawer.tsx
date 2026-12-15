import { Link } from "react-router-dom";
import {
  X,
  MapPin,
  Calendar,
  Wallet,
  Building2,
  Handshake,
  Sparkles,
  Navigation,
  ExternalLink,
  FileText,
  Droplets,
  Target,
} from "lucide-react";
import type { ProjectItem } from "../../services/apiService";
import { formatCompactBudget, formatNumber } from "../../lib/format";

interface ProjectDetailDrawerProps {
  project: ProjectItem | null;
  onClose: () => void;
}

export default function ProjectDetailDrawer({
  project,
  onClose,
}: ProjectDetailDrawerProps) {
  if (!project) return null;

  const budgetFmt = formatCompactBudget(project.budget);

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <aside className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-lg bg-white shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              {project.year > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-navy-900 text-white">
                  <Calendar className="w-3 h-3" />
                  ปีงบประมาณ {project.year}
                </span>
              )}
              {project.strategy && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-hydro-50 text-hydro-700 border border-hydro-200">
                  <Target className="w-3 h-3" />
                  {project.strategy}
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-navy-900 leading-snug">
              {project.projectName}
            </h2>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>
                {project.villageNo ? `หมู่ ${project.villageNo} ` : ""}
                {project.villageName ? `${project.villageName} ` : ""}
                ต.{project.subdistrict} อ.{project.district} จ.{project.province}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Budget Hero */}
          <div className="rounded-xl bg-gradient-to-br from-navy-900 to-navy-800 text-white p-4 flex items-center justify-between">
            <div>
              <div className="text-xs text-sky-200 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5" />
                <span>งบประมาณโครงการ</span>
              </div>
              <div className="text-2xl font-bold tabular-nums mt-1">
                {formatNumber(project.budget)} <span className="text-sm font-normal text-sky-200">บาท</span>
              </div>
              {project.budget >= 1_000_000 && (
                <div className="text-xs text-sky-200 mt-0.5">
                  ({budgetFmt.short} {budgetFmt.unit})
                </div>
              )}
            </div>
            <div className="text-right text-xs text-sky-200">
              <div>รหัสโครงการ</div>
              <div className="text-base font-bold text-white tabular-nums">#{project.no || project.id}</div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            {project.lat != null && project.long != null && (
              <a
                href={`https://www.google.com/maps?q=${project.lat},${project.long}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-navy-900 text-white hover:bg-navy-800 transition"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>เปิดพิกัดใน Google Maps</span>
                <ExternalLink className="w-3 h-3 opacity-80" />
              </a>
            )}
            {project.subdistrictId && (
              <Link
                to={`/tambon/${project.subdistrictId}`}
                onClick={onClose}
                className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-hydro-50 text-hydro-700 border border-hydro-200 hover:bg-hydro-100 transition"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>ดูรายงาน ต.{project.subdistrict}</span>
              </Link>
            )}
          </div>

          {/* Detail */}
          {project.projectDetail && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="text-xs font-semibold text-slate-500 mb-1">รายละเอียดการดำเนินงาน</div>
              <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                {project.projectDetail}
              </p>
            </div>
          )}

          {/* Water Source & Benefit */}
          <div className="space-y-3">
            {project.waterSource && (
              <div className="rounded-xl border border-slate-200 p-3.5 flex items-start gap-3">
                <div className="p-2 rounded-lg bg-hydro-50 text-hydro-600 shrink-0">
                  <Droplets className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs text-slate-400">แหล่งน้ำที่เกี่ยวข้อง</div>
                  <div className="text-sm font-medium text-slate-800">{project.waterSource}</div>
                </div>
              </div>
            )}

            {project.benefit && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 flex items-start gap-3">
                <div className="p-2 rounded-lg bg-emerald-100 text-emerald-700 shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-emerald-800">ประโยชน์ที่คาดว่าจะได้รับ</div>
                  <div className="text-sm text-emerald-950 mt-0.5 leading-relaxed">{project.benefit}</div>
                </div>
              </div>
            )}
          </div>

          {/* Agencies */}
          <div className="rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <Building2 className="w-4 h-4 text-navy-900 mt-0.5 shrink-0" />
              <div>
                <div className="text-xs text-slate-400">หน่วยงานรับผิดชอบหลัก</div>
                <div className="text-sm font-semibold text-slate-800">
                  {project.responsibleAgency || "ไม่ระบุ"}
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3 pt-2.5 border-t border-slate-100">
              <Handshake className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
              <div>
                <div className="text-xs text-slate-400">หน่วยงานสนับสนุน</div>
                <div className="text-sm text-slate-700">
                  {project.supportingAgency || "-"}
                </div>
              </div>
            </div>
          </div>

          {project.lat != null && project.long != null && (
            <div className="text-[11px] text-slate-400 tabular-nums pt-2 border-t border-slate-100">
              พิกัด GPS: {project.lat.toFixed(6)}, {project.long.toFixed(6)}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
