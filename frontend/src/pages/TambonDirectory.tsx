import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  FileText,
  ArrowUpDown,
  MapPin,
  Droplets,
  AlertTriangle,
  FolderKanban,
  ArrowRight,
} from "lucide-react";
import type { SelectedFilter } from "../types/Filter";
import {
  fetchTambonsList,
  type FilterOptionsResponse,
  type TambonListItem,
} from "../services/apiService";
import {
  formatCompactBudget,
  formatCompactVolume,
  formatNumber,
} from "../lib/format";

interface TambonDirectoryProps {
  filter: SelectedFilter;
  setFilter: (next: SelectedFilter) => void;
  filterOptions: FilterOptionsResponse;
}

type SortKey = "totalStorage" | "sourceCount" | "problemCount" | "totalBudget" | "subdistrict";

export default function TambonDirectory({
  filter,
  setFilter,
  filterOptions,
}: TambonDirectoryProps) {
  const [items, setItems] = useState<TambonListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("totalStorage");
  const [sortAsc, setSortAsc] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetchTambonsList(
      {
        province: filter.province,
        district: filter.district,
      },
      controller.signal,
    )
      .then((res) => setItems(res.items))
      .catch((err) => {
        if (err.name !== "AbortError") console.error(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filter.province, filter.district]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? items.filter(
          (t) =>
            t.subdistrict.toLowerCase().includes(q) ||
            t.district.toLowerCase().includes(q) ||
            t.province.toLowerCase().includes(q),
        )
      : [...items];

    list.sort((a, b) => {
      if (sortBy === "subdistrict") {
        return sortAsc
          ? a.subdistrict.localeCompare(b.subdistrict, "th")
          : b.subdistrict.localeCompare(a.subdistrict, "th");
      }
      return sortAsc ? a[sortBy] - b[sortBy] : b[sortBy] - a[sortBy];
    });
    return list;
  }, [items, search, sortBy, sortAsc]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, t) => ({
        sources: acc.sources + t.sourceCount,
        storage: acc.storage + t.totalStorage,
        problems: acc.problems + t.problemCount,
        budget: acc.budget + t.totalBudget,
      }),
      { sources: 0, storage: 0, problems: 0, budget: 0 },
    );
  }, [filtered]);

  const handleSort = (key: SortKey) => {
    if (sortBy === key) setSortAsc((v) => !v);
    else {
      setSortBy(key);
      setSortAsc(key === "subdistrict");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      {/* Header Banner */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-navy-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-hydro-600" />
              <span>ข้อมูลเปรียบเทียบและรายงานสรุปรายตำบล (Tambon Fact Sheets)</span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              เปรียบเทียบศักยภาพการกักเก็บน้ำ ปัญหาด้านน้ำ และงบประมาณแผนน้ำรายตำบล พร้อมสั่งพิมพ์รายงานสรุป 1 หน้าสำหรับประชุม อปท.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filter.province}
              onChange={(e) =>
                setFilter({
                  province: e.target.value,
                  district: "",
                  subdistrict: "",
                  type: filter.type,
                })
              }
              className="h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium"
            >
              <option value="">ทุกจังหวัด</option>
              {filterOptions.provinces.map((p) => (
                <option key={p} value={p}>
                  จ.{p}
                </option>
              ))}
            </select>

            <select
              value={filter.district}
              onChange={(e) =>
                setFilter({
                  province: filter.province,
                  district: e.target.value,
                  subdistrict: "",
                  type: filter.type,
                })
              }
              className="h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium"
            >
              <option value="">ทุกอำเภอ</option>
              {filterOptions.districts.map((d) => (
                <option key={d} value={d}>
                  อ.{d}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อตำบล อำเภอ จังหวัด..."
                className="h-9 pl-9 pr-3 w-56 rounded-lg bg-slate-50 border border-slate-200 text-xs focus:bg-white focus:border-hydro-600 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* Quick Aggregate Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MiniStat
            icon={<MapPin className="w-4 h-4 text-navy-900" />}
            label="จำนวนตำบลในรายการ"
            value={`${formatNumber(filtered.length)} ตำบล`}
          />
          <MiniStat
            icon={<Droplets className="w-4 h-4 text-hydro-600" />}
            label="แหล่งน้ำรวม / ความจุรวม"
            value={`${formatNumber(totals.sources)} แห่ง (${formatCompactVolume(totals.storage).short} ${formatCompactVolume(totals.storage).unit})`}
          />
          <MiniStat
            icon={<AlertTriangle className="w-4 h-4 text-amber-600" />}
            label="จุดปัญหาด้านน้ำรวม"
            value={`${formatNumber(totals.problems)} จุด`}
          />
          <MiniStat
            icon={<FolderKanban className="w-4 h-4 text-indigo-600" />}
            label="งบประมาณโครงการรวม"
            value={`${formatCompactBudget(totals.budget).short} ${formatCompactBudget(totals.budget).unit}`}
          />
        </div>

        {/* Comparison Ranking Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
          {/* Mobile Card List (< md) */}
          <div className="md:hidden divide-y divide-slate-100">
            {loading ? (
              <div className="px-4 py-10 text-center text-xs text-slate-400">
                กำลังโหลดรายชื่อตำบล...
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-400">
                ไม่พบข้อมูลตำบลที่ค้นหา
              </div>
            ) : (
              filtered.map((t, idx) => (
                <Link
                  key={t.id}
                  to={`/tambon/${t.id}`}
                  className="block p-4 space-y-2 hover:bg-hydro-50/40 active:bg-hydro-50 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-navy-900">
                        {idx + 1}. ต.{t.subdistrict}
                      </div>
                      <div className="text-xs text-slate-500">
                        อ.{t.district} จ.{t.province}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-navy-900 text-white text-[11px] font-semibold shrink-0">
                      รายงาน <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-center text-[11px]">
                    <div className="rounded-lg bg-slate-50 p-1.5">
                      <div className="text-slate-400">แหล่งน้ำ</div>
                      <div className="font-bold text-navy-900 tabular-nums">
                        {formatNumber(t.sourceCount)} แห่ง
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-1.5">
                      <div className="text-slate-400">ความจุ</div>
                      <div className="font-bold text-navy-900 tabular-nums">
                        {formatCompactVolume(t.totalStorage).short}{" "}
                        <span className="font-normal text-[10px] text-slate-500">
                          {formatCompactVolume(t.totalStorage).unit}
                        </span>
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-1.5">
                      <div className="text-slate-400">ปัญหา / โครงการ</div>
                      <div className="font-bold text-amber-700 tabular-nums">
                        {formatNumber(t.problemCount)} / {formatNumber(t.projectCount)}
                      </div>
                    </div>
                  </div>
                </Link>
              ))
            )}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left w-12">#</th>
                  <th className="px-4 py-3 text-left">
                    <button
                      type="button"
                      onClick={() => handleSort("subdistrict")}
                      className="inline-flex items-center gap-1 hover:text-navy-900"
                    >
                      <span>ตำบล / อำเภอ / จังหวัด</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort("sourceCount")}
                      className="inline-flex items-center gap-1 hover:text-navy-900 ml-auto"
                    >
                      <span>แหล่งน้ำ (แห่ง)</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort("totalStorage")}
                      className="inline-flex items-center gap-1 hover:text-navy-900 ml-auto"
                    >
                      <span>ความจุกักเก็บ (ลบ.ม.)</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort("problemCount")}
                      className="inline-flex items-center gap-1 hover:text-navy-900 ml-auto"
                    >
                      <span>จุดปัญหา (จุด)</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort("totalBudget")}
                      className="inline-flex items-center gap-1 hover:text-navy-900 ml-auto"
                    >
                      <span>โครงการ / งบประมาณ</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-center">รายงานสรุป</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                      กำลังโหลดรายชื่อตำบล...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-slate-400">
                      ไม่พบข้อมูลตำบลที่ค้นหา
                    </td>
                  </tr>
                ) : (
                  filtered.map((t, idx) => (
                    <tr
                      key={t.id}
                      className="hover:bg-hydro-50/40 transition-colors"
                    >
                      <td className="px-4 py-3 text-xs text-slate-400 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-navy-900">ต.{t.subdistrict}</div>
                        <div className="text-xs text-slate-500">
                          อ.{t.district} จ.{t.province}
                          {t.totalPopulation > 0 && (
                            <span className="ml-2 text-slate-400">
                              • ประชากร {formatNumber(t.totalPopulation)} คน
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800 tabular-nums">
                        {formatNumber(t.sourceCount)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-navy-900 tabular-nums">
                        {formatNumber(Math.round(t.totalStorage))}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                            t.problemCount >= 15
                              ? "bg-rose-50 text-rose-700"
                              : t.problemCount > 0
                                ? "bg-amber-50 text-amber-700"
                                : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {formatNumber(t.problemCount)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <div className="font-semibold text-slate-800">
                          {formatNumber(t.projectCount)} โครงการ
                        </div>
                        <div className="text-xs text-hydro-700">
                          {formatCompactBudget(t.totalBudget).short}{" "}
                          {formatCompactBudget(t.totalBudget).unit}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Link
                          to={`/tambon/${t.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-navy-900 hover:bg-hydro-600 text-white transition"
                        >
                          <span>ดูรายงาน</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}

function MiniStat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex items-center gap-3 shadow-card">
      <div className="p-2 rounded-lg bg-slate-50 border border-slate-100 shrink-0">
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-[11px] text-slate-500 truncate">{label}</div>
        <div className="text-sm font-bold text-navy-900 tabular-nums truncate">
          {value}
        </div>
      </div>
    </div>
  );
}
