import { useEffect, useState } from "react";
import {
  Search,
  Download,
  ArrowUpDown,
  MapPin,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  Eye,
} from "lucide-react";
import type { SelectedFilter } from "../../types/Filter";
import type { WaterSource } from "../../types/Water";
import {
  fetchWaterSourcesPage,
  getWaterSourcesExportUrl,
} from "../../services/apiService";
import {
  formatNumber,
  getWaterTypeColor,
  getWaterTypeShortLabel,
} from "../../lib/format";

interface WaterSourcesTableProps {
  filter: SelectedFilter;
  onSelectRow: (water: WaterSource) => void;
}

export default function WaterSourcesTable({
  filter,
  onSelectRow,
}: WaterSourcesTableProps) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sortBy, setSortBy] = useState<"id" | "volume" | "name" | "depth">("volume");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<WaterSource[]>([]);
  const [loading, setLoading] = useState(false);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 280);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [
    filter.province,
    filter.district,
    filter.subdistrict,
    filter.type,
    debouncedSearch,
    sortBy,
    sortOrder,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetchWaterSourcesPage(
      { ...filter, search: debouncedSearch, sortBy, sortOrder },
      page,
      pageSize,
      controller.signal,
    )
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
      })
      .catch((err) => {
        if (err.name !== "AbortError") console.error(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [
    filter.province,
    filter.district,
    filter.subdistrict,
    filter.type,
    debouncedSearch,
    sortBy,
    sortOrder,
    page,
    pageSize,
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const toggleSort = (col: "id" | "volume" | "name" | "depth") => {
    if (sortBy === col) {
      setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortOrder(col === "name" ? "asc" : "desc");
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
      {/* Toolbar */}
      <div className="p-4 sm:px-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-navy-900">
            ทะเบียนแหล่งน้ำทั้งหมด
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            พบข้อมูล {formatNumber(total)} แห่ง • คลิกแถวเพื่อดูรายละเอียดและภาพถ่าย
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อแหล่งน้ำ หมู่บ้าน ตำบล..."
              className="h-9 pl-9 pr-3 w-60 sm:w-72 rounded-lg bg-slate-50 border border-slate-200 text-sm focus:bg-white focus:border-hydro-600 focus:ring-2 focus:ring-hydro-500/20 focus:outline-none transition"
            />
          </div>

          {/* Export buttons */}
          <a
            href={getWaterSourcesExportUrl({ ...filter, search: debouncedSearch }, "xlsx")}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>ส่งออก Excel</span>
          </a>
          <a
            href={getWaterSourcesExportUrl({ ...filter, search: debouncedSearch }, "csv")}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition"
          >
            <span>CSV</span>
          </a>
        </div>
      </div>

      {/* Mobile Card List (< md) */}
      <div className="md:hidden divide-y divide-slate-100">
        {loading ? (
          <div className="px-4 py-10 text-center text-xs text-slate-400">
            กำลังโหลดข้อมูลจากฐานข้อมูล...
          </div>
        ) : items.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-slate-400">
            ไม่พบข้อมูลแหล่งน้ำตามเงื่อนไขที่เลือก
          </div>
        ) : (
          items.map((item) => (
            <button
              key={item.id ?? item.ec5_uuid}
              type="button"
              onClick={() => onSelectRow(item)}
              className="w-full text-left p-3.5 flex items-start gap-3 hover:bg-hydro-50/50 active:bg-hydro-50 transition"
            >
              {item.image ? (
                <img
                  src={item.image}
                  alt={item.name}
                  loading="lazy"
                  className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-300 shrink-0">
                  <ImageIcon className="w-5 h-5" />
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-sm text-navy-900 leading-snug line-clamp-1">
                    {item.name}
                  </div>
                  <span
                    className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold text-white whitespace-nowrap shrink-0"
                    style={{ backgroundColor: getWaterTypeColor(item.type) }}
                  >
                    {getWaterTypeShortLabel(item.type)}
                  </span>
                </div>

                <div className="text-xs text-slate-500 flex items-center gap-1 truncate">
                  <MapPin className="w-3 h-3 text-emerald-500 shrink-0" />
                  <span className="truncate">
                    ต.{item.subdistrict} อ.{item.district} จ.{item.province}
                    {item.moo ? ` • หมู่ ${item.moo}` : ""}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                  <span className="text-slate-400 tabular-nums">
                    {formatNumber(item.width, 0)}×{formatNumber(item.length, 0)}×
                    {formatNumber(item.depth, 1)} ม.
                  </span>
                  <span className="font-bold text-navy-900 tabular-nums">
                    {formatNumber(Math.round(item.volume))}{" "}
                    <span className="font-normal text-[11px] text-slate-500">ลบ.ม.</span>
                  </span>
                </div>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Desktop Table (>= md — unchanged on PC) */}
      <div className="hidden md:block overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-3 text-left w-14">ภาพ</th>
              <th className="px-4 py-3 text-left">
                <button
                  type="button"
                  onClick={() => toggleSort("name")}
                  className="inline-flex items-center gap-1 hover:text-navy-900"
                >
                  <span>ชื่อแหล่งน้ำ</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="px-4 py-3 text-left">ประเภท</th>
              <th className="px-4 py-3 text-left">พื้นที่ (ตำบล / อำเภอ / จังหวัด)</th>
              <th className="px-4 py-3 text-right">ขนาด ก×ย×ล (ม.)</th>
              <th className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort("volume")}
                  className="inline-flex items-center gap-1 hover:text-navy-900 ml-auto"
                >
                  <span>ปริมาตร (ลบ.ม.)</span>
                  <ArrowUpDown className="w-3 h-3" />
                </button>
              </th>
              <th className="px-4 py-3 text-center w-20">ดูข้อมูล</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 bg-white">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  กำลังโหลดข้อมูลจากฐานข้อมูล...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                  ไม่พบข้อมูลแหล่งน้ำตามเงื่อนไขที่เลือก
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr
                  key={item.id ?? item.ec5_uuid}
                  onClick={() => onSelectRow(item)}
                  className="hover:bg-hydro-50/50 cursor-pointer transition-colors group"
                >
                  <td className="px-4 py-2.5">
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        loading="lazy"
                        className="w-10 h-10 rounded-lg object-cover border border-slate-200"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-300">
                        <ImageIcon className="w-4 h-4" />
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900 group-hover:text-hydro-700 transition">
                      {item.name}
                    </div>
                    <div className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                      {item.moo ? `หมู่ ${item.moo}` : ""}
                      {item.village ? ` ${item.village}` : ""}
                      {item.lat != null && item.lng != null && (
                        <MapPin className="w-3 h-3 text-emerald-500 ml-1" />
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium text-white whitespace-nowrap"
                      style={{ backgroundColor: getWaterTypeColor(item.type) }}
                    >
                      {getWaterTypeShortLabel(item.type)}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 text-xs">
                    <div className="font-medium text-slate-800">ต.{item.subdistrict}</div>
                    <div>
                      อ.{item.district} จ.{item.province}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {formatNumber(item.width, 1)} × {formatNumber(item.length, 1)} ×{" "}
                    {formatNumber(item.depth, 1)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-semibold text-navy-900 tabular-nums whitespace-nowrap">
                    {formatNumber(Math.round(item.volume))}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectRow(item);
                      }}
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 group-hover:text-hydro-700 group-hover:bg-hydro-100 transition"
                      aria-label="ดูรายละเอียด"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
        <div className="tabular-nums">
          แสดง {total > 0 ? (page - 1) * pageSize + 1 : 0}–
          {Math.min(page * pageSize, total)} จาก {formatNumber(total)} รายการ
        </div>

        <div className="flex items-center gap-2">
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs"
          >
            {[10, 20, 50, 100].map((s) => (
              <option key={s} value={s}>
                {s} / หน้า
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>ก่อนหน้า</span>
          </button>

          <span className="px-2 tabular-nums font-medium">
            หน้า {page} / {totalPages}
          </span>

          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
          >
            <span>ถัดไป</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
