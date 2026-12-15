import { Link } from "react-router-dom";
import {
  MapPin,
  Droplets,
  RotateCcw,
  FileText,
  X,
  SlidersHorizontal,
} from "lucide-react";
import type { SelectedFilter } from "../../types/Filter";
import type { FilterOptionsResponse } from "../../services/apiService";

interface GlobalFilterBarProps {
  filter: SelectedFilter;
  onFilterChange: (next: SelectedFilter) => void;
  filterOptions: FilterOptionsResponse;
  showWaterType?: boolean;
  selectedSubdistrictId?: number | null;
  extraRight?: React.ReactNode;
}

export default function GlobalFilterBar({
  filter,
  onFilterChange,
  filterOptions,
  showWaterType = true,
  selectedSubdistrictId,
  extraRight,
}: GlobalFilterBarProps) {
  const { provinces, districts, subdistricts, types } = filterOptions;

  const hasActiveFilter = Boolean(
    filter.province || filter.district || filter.subdistrict || (showWaterType && filter.type),
  );

  const resetAll = () => {
    onFilterChange({ province: "", district: "", subdistrict: "", type: "" });
  };

  return (
    <div className="bg-white border-b border-slate-200 no-print">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="hidden xl:flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wide pr-1">
            <SlidersHorizontal className="w-3.5 h-3.5 text-hydro-600" />
            <span>ตัวกรองพื้นที่</span>
          </div>

          {/* Province */}
          <div className="relative flex-1 min-w-[155px] max-w-[220px]">
            <MapPin className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              aria-label="จังหวัด"
              value={filter.province}
              onChange={(e) =>
                onFilterChange({
                  province: e.target.value,
                  district: "",
                  subdistrict: "",
                  type: filter.type,
                })
              }
              className="w-full h-9 pl-8 pr-7 rounded-lg bg-slate-50 hover:bg-slate-100/80 border border-slate-200 text-sm text-slate-800 focus:bg-white focus:border-hydro-600 focus:ring-2 focus:ring-hydro-500/20 focus:outline-none transition"
            >
              <option value="">ทุกจังหวัด ({provinces.length})</option>
              {provinces.map((p) => (
                <option key={p} value={p}>
                  จ.{p}
                </option>
              ))}
            </select>
          </div>

          {/* District */}
          <div className="relative flex-1 min-w-[155px] max-w-[220px]">
            <select
              aria-label="อำเภอ"
              value={filter.district}
              onChange={(e) =>
                onFilterChange({
                  province: filter.province,
                  district: e.target.value,
                  subdistrict: "",
                  type: filter.type,
                })
              }
              className="w-full h-9 px-3 rounded-lg bg-slate-50 hover:bg-slate-100/80 border border-slate-200 text-sm text-slate-800 focus:bg-white focus:border-hydro-600 focus:ring-2 focus:ring-hydro-500/20 focus:outline-none transition"
            >
              <option value="">ทุกอำเภอ ({districts.length})</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  อ.{d}
                </option>
              ))}
            </select>
          </div>

          {/* Subdistrict */}
          <div className="relative flex-1 min-w-[155px] max-w-[220px]">
            <select
              aria-label="ตำบล"
              value={filter.subdistrict}
              onChange={(e) =>
                onFilterChange({
                  province: filter.province,
                  district: filter.district,
                  subdistrict: e.target.value,
                  type: filter.type,
                })
              }
              className="w-full h-9 px-3 rounded-lg bg-slate-50 hover:bg-slate-100/80 border border-slate-200 text-sm text-slate-800 focus:bg-white focus:border-hydro-600 focus:ring-2 focus:ring-hydro-500/20 focus:outline-none transition"
            >
              <option value="">ทุกตำบล ({subdistricts.length})</option>
              {subdistricts.map((s) => (
                <option key={s} value={s}>
                  ต.{s}
                </option>
              ))}
            </select>
          </div>

          {/* Water Type */}
          {showWaterType && (
            <div className="relative flex-1 min-w-[165px] max-w-[220px]">
              <Droplets className="w-3.5 h-3.5 text-hydro-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                aria-label="ประเภทแหล่งน้ำ"
                value={filter.type}
                onChange={(e) =>
                  onFilterChange({
                    ...filter,
                    type: e.target.value,
                  })
                }
                className="w-full h-9 pl-8 pr-3 rounded-lg bg-slate-50 hover:bg-slate-100/80 border border-slate-200 text-sm text-slate-800 focus:bg-white focus:border-hydro-600 focus:ring-2 focus:ring-hydro-500/20 focus:outline-none transition"
              >
                <option value="">ประเภทแหล่งน้ำทั้งหมด</option>
                {types.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Reset button */}
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium text-slate-600 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>ล้างตัวกรอง</span>
            </button>
          )}

          <div className="flex-1" />

          {/* Direct Tambon Fact Sheet button when a subdistrict is selected */}
          {selectedSubdistrictId && (
            <Link
              to={`/tambon/${selectedSubdistrictId}`}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-semibold bg-hydro-50 text-hydro-700 border border-hydro-200 hover:bg-hydro-600 hover:text-white transition"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>ดูรายงานสรุป ต.{filter.subdistrict}</span>
            </Link>
          )}

          {extraRight}
        </div>

        {/* Active Filter Chips */}
        {hasActiveFilter && (
          <div className="flex flex-wrap items-center gap-1.5 mt-2.5 pt-2 border-t border-slate-100">
            <span className="text-[11px] text-slate-400 mr-1">กำลังแสดงข้อมูล:</span>
            {filter.province && (
              <FilterChip
                label={`จ.${filter.province}`}
                onRemove={() =>
                  onFilterChange({
                    province: "",
                    district: "",
                    subdistrict: "",
                    type: filter.type,
                  })
                }
              />
            )}
            {filter.district && (
              <FilterChip
                label={`อ.${filter.district}`}
                onRemove={() =>
                  onFilterChange({
                    ...filter,
                    district: "",
                    subdistrict: "",
                  })
                }
              />
            )}
            {filter.subdistrict && (
              <FilterChip
                label={`ต.${filter.subdistrict}`}
                onRemove={() =>
                  onFilterChange({
                    ...filter,
                    subdistrict: "",
                  })
                }
              />
            )}
            {showWaterType && filter.type && (
              <FilterChip
                label={`ประเภท: ${filter.type}`}
                color="sky"
                onRemove={() => onFilterChange({ ...filter, type: "" })}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function FilterChip({
  label,
  onRemove,
  color = "navy",
}: {
  label: string;
  onRemove: () => void;
  color?: "navy" | "sky";
}) {
  const cls =
    color === "sky"
      ? "bg-hydro-50 text-hydro-700 border-hydro-200"
      : "bg-slate-100 text-navy-900 border-slate-200";
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${cls}`}
    >
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="hover:text-rose-600 transition"
        aria-label={`ลบตัวกรอง ${label}`}
      >
        <X className="w-3 h-3" />
      </button>
    </span>
  );
}
