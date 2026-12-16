import { useEffect, useState } from "react";
import {
  FolderKanban,
  Wallet,
  Calculator,
  MapPin,
  Search,
  Download,
  Calendar,
  Target,
  Building2,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
} from "lucide-react";
import GlobalFilterBar from "../components/FilterBar/GlobalFilterBar";
import ProjectMap from "../components/Map/ProjectMap";
import ProjectDetailDrawer from "../components/Drawer/ProjectDetailDrawer";
import {
  StrategyBreakdownChart,
  BudgetByYearChart,
} from "../components/Charts/ModernCharts";
import type { SelectedFilter } from "../types/Filter";
import {
  fetchProjectsForMap,
  fetchProjectsPage,
  fetchProjectsSummary,
  getProjectsExportUrl,
  type FilterOptionsResponse,
  type ProjectItem,
  type ProjectSummaryResponse,
} from "../services/apiService";
import {
  formatCompactBudget,
  formatNumber,
  shortStrategyName,
} from "../lib/format";

interface WaterManagementProps {
  filter: SelectedFilter;
  setFilter: (next: SelectedFilter) => void;
  filterOptions: FilterOptionsResponse;
}

const EMPTY_SUMMARY: ProjectSummaryResponse = {
  projectCount: 0,
  totalBudget: 0,
  tambonCount: 0,
  byStrategy: {},
  byStrategyBudget: {},
  byYear: [],
  byAgency: [],
  years: [],
  strategies: [],
};

export default function WaterManagement({
  filter,
  setFilter,
  filterOptions,
}: WaterManagementProps) {
  const [summary, setSummary] = useState<ProjectSummaryResponse>(EMPTY_SUMMARY);
  const [mapProjects, setMapProjects] = useState<ProjectItem[]>([]);
  const [tableProjects, setTableProjects] = useState<ProjectItem[]>([]);
  const [tableTotal, setTableTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [sortBy, setSortBy] = useState<"year" | "budget" | "name">("budget");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [loading, setLoading] = useState(false);

  const [selectedYear, setSelectedYear] = useState("");
  const [selectedStrategy, setSelectedStrategy] = useState("");
  const [searchText, setSearchText] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [strategyMetric, setStrategyMetric] = useState<"count" | "budget">("count");
  const [drawerProject, setDrawerProject] = useState<ProjectItem | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchText.trim()), 280);
    return () => clearTimeout(t);
  }, [searchText]);

  useEffect(() => {
    setPage(1);
  }, [
    filter.province,
    filter.district,
    filter.subdistrict,
    selectedYear,
    selectedStrategy,
    debouncedSearch,
    sortBy,
    sortOrder,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    const params = {
      province: filter.province,
      district: filter.district,
      subdistrict: filter.subdistrict,
      year: selectedYear,
      strategy: selectedStrategy,
      search: debouncedSearch,
    };
    Promise.all([
      fetchProjectsSummary(params, controller.signal),
      fetchProjectsForMap(params, controller.signal),
    ])
      .then(([sum, mapItems]) => {
        setSummary(sum);
        setMapProjects(mapItems);
      })
      .catch((err) => {
        if (err.name !== "AbortError") console.error(err);
      });
    return () => controller.abort();
  }, [
    filter.province,
    filter.district,
    filter.subdistrict,
    selectedYear,
    selectedStrategy,
    debouncedSearch,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetchProjectsPage(
      {
        province: filter.province,
        district: filter.district,
        subdistrict: filter.subdistrict,
        year: selectedYear,
        strategy: selectedStrategy,
        search: debouncedSearch,
        sortBy,
        sortOrder,
        page,
        pageSize,
      },
      controller.signal,
    )
      .then((res) => {
        setTableProjects(res.items);
        setTableTotal(res.total);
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
    selectedYear,
    selectedStrategy,
    debouncedSearch,
    sortBy,
    sortOrder,
    page,
    pageSize,
  ]);

  const budgetFmt = formatCompactBudget(summary.totalBudget);
  const avgBudget =
    summary.projectCount > 0 ? summary.totalBudget / summary.projectCount : 0;
  const avgFmt = formatCompactBudget(avgBudget);
  const totalPages = Math.max(1, Math.ceil(tableTotal / pageSize));

  const toggleSort = (col: "year" | "budget" | "name") => {
    if (sortBy === col) setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    else {
      setSortBy(col);
      setSortOrder(col === "name" ? "asc" : "desc");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      <GlobalFilterBar
        filter={filter}
        onFilterChange={setFilter}
        filterOptions={filterOptions}
        showWaterType={false}
        extraRight={
          <div className="flex flex-wrap items-center gap-2">
            {/* Year Filter */}
            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="h-9 pl-8 pr-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 focus:bg-white focus:border-hydro-600 focus:outline-none"
              >
                <option value="">ทุกปีงบประมาณ</option>
                {summary.years.map((y) => (
                  <option key={y} value={y}>
                    ปีงบ {y}
                  </option>
                ))}
              </select>
            </div>

            {/* Strategy Filter */}
            <div className="relative">
              <Target className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={selectedStrategy}
                onChange={(e) => setSelectedStrategy(e.target.value)}
                className="h-9 pl-8 pr-3 max-w-[230px] rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 focus:bg-white focus:border-hydro-600 focus:outline-none"
              >
                <option value="">ทุกยุทธศาสตร์</option>
                {summary.strategies.map((s) => (
                  <option key={s} value={s}>
                    {shortStrategyName(s)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        }
      />

      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {/* 4 KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            icon={<FolderKanban className="w-5 h-5 text-navy-900" />}
            iconBg="bg-slate-100"
            label="โครงการทั้งหมดในแผนน้ำ"
            value={formatNumber(summary.projectCount)}
            unit="โครงการ"
            subtext={`มีพิกัดบนแผนที่ ${formatNumber(mapProjects.length)} โครงการ`}
          />
          <StatCard
            icon={<Wallet className="w-5 h-5 text-hydro-600" />}
            iconBg="bg-hydro-50"
            label="งบประมาณรวมทั้งหมด"
            value={budgetFmt.short}
            unit={budgetFmt.unit}
            subtext={budgetFmt.exact}
          />
          <StatCard
            icon={<Calculator className="w-5 h-5 text-teal-600" />}
            iconBg="bg-teal-50"
            label="งบประมาณเฉลี่ยต่อโครงการ"
            value={avgFmt.short}
            unit={avgFmt.unit}
            subtext={avgFmt.exact}
          />
          <StatCard
            icon={<MapPin className="w-5 h-5 text-indigo-600" />}
            iconBg="bg-indigo-50"
            label="พื้นที่ตำบลที่มีโครงการ"
            value={formatNumber(summary.tambonCount)}
            unit="ตำบล"
            subtext="ครอบคลุมแผนปฏิบัติการระดับพื้นที่"
          />
        </section>

        {/* Row 1: Strategy Chart + Project Map */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-navy-900">
                  ยุทธศาสตร์การบริหารจัดการทรัพยากรน้ำ 5 ด้าน
                </h2>
                <p className="text-xs text-slate-400">
                  คลิกแท่งกราฟเพื่อกรองโครงการตามยุทธศาสตร์
                </p>
              </div>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setStrategyMetric("count")}
                  className={`px-2.5 py-1 rounded-md transition ${
                    strategyMetric === "count"
                      ? "bg-white text-navy-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  จำนวนโครงการ
                </button>
                <button
                  type="button"
                  onClick={() => setStrategyMetric("budget")}
                  className={`px-2.5 py-1 rounded-md transition ${
                    strategyMetric === "budget"
                      ? "bg-white text-navy-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  งบประมาณ
                </button>
              </div>
            </div>
            <StrategyBreakdownChart
              byStrategy={summary.byStrategy}
              byStrategyBudget={summary.byStrategyBudget}
              metric={strategyMetric}
              activeStrategy={selectedStrategy}
              onSelectStrategy={setSelectedStrategy}
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-card p-3 h-[380px]">
            <ProjectMap
              projects={mapProjects}
              filter={filter}
              onSelectProject={setDrawerProject}
            />
          </div>
        </section>

        {/* Row 2: Budget by Year + Top Agencies */}
        <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)] gap-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-card p-5">
            <div className="mb-4">
              <h3 className="text-base font-bold text-navy-900">
                แผนงบประมาณแยกตามปีงบประมาณ
              </h3>
              <p className="text-xs text-slate-400">
                คลิกแท่งกราฟเพื่อกรองข้อมูลตามปีงบประมาณ (พ.ศ.)
              </p>
            </div>
            <BudgetByYearChart
              byYear={summary.byYear}
              selectedYear={selectedYear}
              onSelectYear={setSelectedYear}
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-card p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  หน่วยงานรับผิดชอบหลัก (Top Agencies)
                </h3>
                <p className="text-xs text-slate-400">เรียงตามมูลค่างบประมาณรวม</p>
              </div>
              <Building2 className="w-4 h-4 text-slate-400" />
            </div>

            <div className="space-y-2.5 max-h-[245px] overflow-y-auto pr-1">
              {summary.byAgency.length === 0 ? (
                <div className="text-xs text-slate-400 py-8 text-center">
                  ไม่มีข้อมูลหน่วยงาน
                </div>
              ) : (
                summary.byAgency.map((ag, idx) => {
                  const pct =
                    summary.totalBudget > 0
                      ? Math.min(100, (ag.budget / summary.totalBudget) * 100)
                      : 0;
                  return (
                    <div key={`${ag.agency}-${idx}`} className="text-xs">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-medium text-slate-700 truncate">
                          {idx + 1}. {ag.agency}
                        </span>
                        <span className="tabular-nums text-slate-500 shrink-0">
                          <strong className="text-navy-900">
                            {formatCompactBudget(ag.budget).short}{" "}
                            {formatCompactBudget(ag.budget).unit}
                          </strong>{" "}
                          ({ag.count})
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-hydro-600"
                          style={{ width: `${Math.max(3, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* Project Bank Table */}
        <section className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
          <div className="p-4 sm:px-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-navy-900">
                บัญชีธนาคารโครงการบริหารจัดการน้ำ
              </h3>
              <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                พบ {formatNumber(tableTotal)} โครงการ • คลิกแถวเพื่อดูรายละเอียดโครงการ
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="ค้นหาชื่อโครงการ หมู่บ้าน หน่วยงาน..."
                  className="h-9 pl-9 pr-3 w-60 sm:w-72 rounded-lg bg-slate-50 border border-slate-200 text-sm focus:bg-white focus:border-hydro-600 focus:outline-none"
                />
              </div>

              <a
                href={getProjectsExportUrl(
                  {
                    province: filter.province,
                    district: filter.district,
                    subdistrict: filter.subdistrict,
                    year: selectedYear,
                    strategy: selectedStrategy,
                    search: debouncedSearch,
                  },
                  "xlsx",
                )}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ส่งออก Excel</span>
              </a>
              <a
                href={getProjectsExportUrl(
                  {
                    province: filter.province,
                    district: filter.district,
                    subdistrict: filter.subdistrict,
                    year: selectedYear,
                    strategy: selectedStrategy,
                    search: debouncedSearch,
                  },
                  "csv",
                )}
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
                กำลังโหลดข้อมูลโครงการ...
              </div>
            ) : tableProjects.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-400">
                ไม่พบโครงการตามเงื่อนไขที่เลือก
              </div>
            ) : (
              tableProjects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setDrawerProject(p)}
                  className="w-full text-left p-4 space-y-1.5 hover:bg-hydro-50/50 active:bg-hydro-50 transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-navy-900 truncate max-w-[72%]">
                      {p.strategy ? shortStrategyName(p.strategy) : "ไม่ระบุยุทธศาสตร์"}
                    </span>
                    <span className="text-xs font-bold text-slate-500 tabular-nums shrink-0">
                      ปีงบ {p.year || "-"}
                    </span>
                  </div>
                  <div className="font-bold text-sm text-navy-900 leading-snug">
                    {p.projectName}
                  </div>
                  <div className="text-xs text-slate-500">
                    ต.{p.subdistrict} อ.{p.district} จ.{p.province}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                    <span className="text-slate-400 truncate max-w-[55%]">
                      {p.responsibleAgency || "-"}
                    </span>
                    <span className="font-bold text-navy-900 tabular-nums shrink-0">
                      {formatNumber(p.budget)}{" "}
                      <span className="font-normal text-[11px] text-slate-500">บาท</span>
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Desktop Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left">
                    <button
                      type="button"
                      onClick={() => toggleSort("name")}
                      className="inline-flex items-center gap-1 hover:text-navy-900"
                    >
                      <span>ชื่อโครงการ</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-left">พื้นที่ดำเนินการ</th>
                  <th className="px-4 py-3 text-left">ยุทธศาสตร์</th>
                  <th className="px-4 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => toggleSort("year")}
                      className="inline-flex items-center gap-1 hover:text-navy-900"
                    >
                      <span>ปีงบ</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort("budget")}
                      className="inline-flex items-center gap-1 hover:text-navy-900 ml-auto"
                    >
                      <span>งบประมาณ (บาท)</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3 text-left">หน่วยงานรับผิดชอบ</th>
                  <th className="px-4 py-3 text-center w-16">ดู</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      กำลังโหลดข้อมูลโครงการ...
                    </td>
                  </tr>
                ) : tableProjects.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      ไม่พบโครงการตามเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  tableProjects.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => setDrawerProject(p)}
                      className="hover:bg-hydro-50/50 cursor-pointer transition-colors group"
                    >
                      <td className="px-4 py-3 max-w-sm">
                        <div className="font-semibold text-slate-900 group-hover:text-hydro-700 leading-snug">
                          {p.projectName}
                        </div>
                        {p.waterSource && (
                          <div className="text-xs text-slate-400 mt-0.5 truncate">
                            แหล่งน้ำ: {p.waterSource}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        <div className="font-medium text-slate-800">ต.{p.subdistrict}</div>
                        <div>
                          อ.{p.district} จ.{p.province}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {p.strategy ? (
                          <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-100 text-navy-900 font-medium max-w-[200px] truncate">
                            {shortStrategyName(p.strategy)}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center text-xs font-semibold tabular-nums text-slate-700">
                        {p.year || "-"}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-navy-900 tabular-nums whitespace-nowrap">
                        {formatNumber(p.budget)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 max-w-[180px] truncate">
                        {p.responsibleAgency || "-"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDrawerProject(p);
                          }}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-400 group-hover:text-hydro-700 group-hover:bg-hydro-100 transition"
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

          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="tabular-nums">
              แสดง {tableTotal > 0 ? (page - 1) * pageSize + 1 : 0}–
              {Math.min(page * pageSize, tableTotal)} จาก {formatNumber(tableTotal)} โครงการ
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
        </section>
      </main>

      <ProjectDetailDrawer
        project={drawerProject}
        onClose={() => setDrawerProject(null)}
      />
    </div>
  );
}

function StatCard({
  icon,
  iconBg,
  label,
  value,
  unit,
  subtext,
}: {
  icon: React.ReactNode;
  iconBg: string;
  label: string;
  value: string;
  unit: string;
  subtext: string;
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-card p-4 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500">{label}</span>
        <div className={`p-2 rounded-lg ${iconBg}`}>{icon}</div>
      </div>
      <div className="mt-2 flex items-baseline gap-1.5 flex-wrap">
        <span className="text-2xl font-bold text-navy-900 tabular-nums">{value}</span>
        <span className="text-xs font-medium text-slate-500">{unit}</span>
      </div>
      <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500 truncate">
        {subtext}
      </div>
    </div>
  );
}
