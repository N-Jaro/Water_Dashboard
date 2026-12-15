import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Droplets,
  Waves,
  AlertTriangle,
  FolderKanban,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Image as ImageIcon,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
import GlobalFilterBar from "../components/FilterBar/GlobalFilterBar";
import OverviewMap from "../components/Map/OverviewMap";
import WaterSourcesTable from "../components/Table/WaterSourcesTable";
import WaterSourceDrawer from "../components/Drawer/WaterSourceDrawer";
import {
  StorageBarChart,
  WaterTypeDoughnutChart,
  ProblemBarChart,
  UtilizationDoughnutChart,
} from "../components/Charts/ModernCharts";
import type { SelectedFilter } from "../types/Filter";
import type { WaterSource } from "../types/Water";
import type {
  DashboardSummaryResponse,
  FilterOptionsResponse,
} from "../services/apiService";
import {
  formatCompactBudget,
  formatCompactVolume,
  formatNumber,
  getWaterTypeColor,
} from "../lib/format";

interface DashboardProps {
  filter: SelectedFilter;
  setFilter: (next: SelectedFilter) => void;
  filterOptions: FilterOptionsResponse;
  waterData: WaterSource[];
  kpi: DashboardSummaryResponse;
  selectedWater: WaterSource | null;
  setSelectedWater: (water: WaterSource | null) => void;
  loading?: boolean;
  error?: string | null;
}

export default function Dashboard({
  filter,
  setFilter,
  filterOptions,
  waterData,
  kpi,
  selectedWater,
  setSelectedWater,
  loading,
  error,
}: DashboardProps) {
  const [drawerWater, setDrawerWater] = useState<WaterSource | null>(null);
  const [focusWater, setFocusWater] = useState<WaterSource | null>(null);

  const storageFmt = formatCompactVolume(kpi.totalStorage);
  const budgetFmt = formatCompactBudget(kpi.totalBudget);
  const mappedPct =
    kpi.totalWaterSource > 0
      ? Math.round((kpi.mappedWaterSources / kpi.totalWaterSource) * 100)
      : 0;

  // Photo spotlight cycling
  const photoItems = waterData.filter((w) => w.image);
  const spotlight =
    selectedWater || (photoItems.length > 0 ? photoItems[0] : waterData[0] ?? null);
  const currentIdx = spotlight
    ? photoItems.findIndex((w) => w.id === spotlight.id)
    : -1;

  const stepPhoto = (delta: number) => {
    if (photoItems.length === 0) return;
    const base = currentIdx >= 0 ? currentIdx : 0;
    const nextIdx = (base + delta + photoItems.length) % photoItems.length;
    setSelectedWater(photoItems[nextIdx]);
    setFocusWater(photoItems[nextIdx]);
  };

  const handleSelectWater = (w: WaterSource) => {
    setSelectedWater(w);
    setFocusWater(w);
    setDrawerWater(w);
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-10">
      <GlobalFilterBar
        filter={filter}
        onFilterChange={setFilter}
        filterOptions={filterOptions}
        selectedSubdistrictId={kpi.selectedSubdistrictId}
      />

      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 text-sm">
            {error}
          </div>
        )}

        {/* 4 Crisp Civic-Tech KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            icon={<Droplets className="w-5 h-5 text-hydro-600" />}
            iconBg="bg-hydro-50"
            label="จำนวนแหล่งน้ำทั้งหมด"
            value={formatNumber(kpi.totalWaterSource)}
            unit="แห่ง"
            subtext={`มีพิกัดบนแผนที่ ${formatNumber(kpi.mappedWaterSources)} แห่ง (${mappedPct}%)`}
            loading={loading}
          />

          <KpiCard
            icon={<Waves className="w-5 h-5 text-teal-600" />}
            iconBg="bg-teal-50"
            label="ปริมาณการเก็บกักน้ำรวม"
            value={formatNumber(Math.round(kpi.totalStorage))}
            unit="ลบ.ม."
            subtext={
              kpi.totalStorage >= 1_000_000
                ? `ประมาณ ${storageFmt.short} ${storageFmt.unit}`
                : "คำนวณจากแบบสำรวจ CK003–CK005, CK007"
            }
            loading={loading}
          />

          <KpiCard
            icon={<AlertTriangle className="w-5 h-5 text-amber-600" />}
            iconBg="bg-amber-50"
            label="พื้นที่ประสบปัญหาด้านน้ำ"
            value={formatNumber(kpi.totalProblems)}
            unit="จุดปัญหา"
            subtext={
              kpi.totalAffectedHouseholds > 0
                ? `กระทบ ${formatNumber(kpi.totalAffectedHouseholds)} ครัวเรือน`
                : "ข้อมูลจากแบบสำรวจปัญหา CK002"
            }
            loading={loading}
          />

          <Link
            to="/water-management"
            className="block group focus:outline-none"
          >
            <KpiCard
              icon={<FolderKanban className="w-5 h-5 text-indigo-600" />}
              iconBg="bg-indigo-50"
              label="ธนาคารโครงการ & งบประมาณ"
              value={formatNumber(kpi.totalProjects)}
              unit="โครงการ"
              subtext={`งบรวม ${budgetFmt.short} ${budgetFmt.unit}`}
              actionHint="ดูโครงการ"
              loading={loading}
            />
          </Link>
        </section>

        {/* Hero Row: WebGL Map + Site Photo Spotlight */}
        <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(330px,0.55fr)] gap-4">
          {/* Map Card */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-card p-3 h-[420px] sm:h-[480px]">
            <OverviewMap
              data={waterData}
              filter={filter}
              focusWater={focusWater}
              onSelectWater={handleSelectWater}
            />
          </div>

          {/* Site Spotlight Card */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-card p-4 flex flex-col justify-between h-[420px] sm:h-[480px]">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-bold text-navy-900">
                  ภาพถ่ายและข้อมูลจุดสำรวจ
                </h2>
                <p className="text-[11px] text-slate-400">
                  คลิกหมุดบนแผนที่หรือแถวตารางเพื่อดูเชิงลึก
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => stepPhoto(-1)}
                  disabled={photoItems.length === 0}
                  className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  aria-label="ภาพก่อนหน้า"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => stepPhoto(1)}
                  disabled={photoItems.length === 0}
                  className="w-7 h-7 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  aria-label="ภาพถัดไป"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {spotlight ? (
              <div className="flex-1 flex flex-col justify-between pt-3 min-h-0">
                {/* Photo preview */}
                <div
                  onClick={() => setDrawerWater(spotlight)}
                  className="relative rounded-xl overflow-hidden bg-slate-100 border border-slate-200 flex-1 min-h-[180px] cursor-pointer group"
                >
                  {spotlight.image ? (
                    <img
                      src={spotlight.image}
                      alt={spotlight.name}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-1">
                      <ImageIcon className="w-8 h-8 stroke-[1.5]" />
                      <span className="text-xs">ไม่มีภาพถ่าย</span>
                    </div>
                  )}
                  <span
                    className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-white shadow-sm"
                    style={{ backgroundColor: getWaterTypeColor(spotlight.type) }}
                  >
                    {spotlight.type || "แหล่งน้ำ"}
                  </span>
                </div>

                {/* Metadata */}
                <div className="pt-3 space-y-2">
                  <div>
                    <h3 className="font-bold text-navy-900 text-sm line-clamp-1">
                      {spotlight.name}
                    </h3>
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5 line-clamp-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      ต.{spotlight.subdistrict} อ.{spotlight.district} จ.{spotlight.province}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                    <div>
                      <span className="text-slate-400 block text-[10px]">ปริมาตรเก็บกัก</span>
                      <span className="font-bold text-navy-900 tabular-nums">
                        {formatNumber(Math.round(spotlight.volume))} ลบ.ม.
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">ขนาด ก×ย×ล</span>
                      <span className="font-semibold text-slate-700 tabular-nums">
                        {formatNumber(spotlight.width, 0)}×{formatNumber(spotlight.length, 0)}×
                        {formatNumber(spotlight.depth, 1)} ม.
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setDrawerWater(spotlight)}
                    className="w-full h-9 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <span>เปิดรายละเอียดเชิงลึก & ขยายภาพ</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-slate-400">
                ไม่พบข้อมูลแหล่งน้ำในพื้นที่ที่เลือก
              </div>
            )}
          </div>
        </section>

        {/* Cross-Filtering Analytics Charts (2x2 Grid) */}
        <section className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.25fr)_minmax(340px,0.75fr)] gap-4">
          <ChartPanel
            title="ปริมาณกักเก็บน้ำแยกตามประเภทแหล่งน้ำ (ลบ.ม.)"
            subtitle="คลิกแท่งกราฟเพื่อกรองตามประเภทแหล่งน้ำ"
            badge={filter.type ? `กรอง: ${filter.type}` : undefined}
          >
            <StorageBarChart
              storageByType={kpi.storageByType}
              activeType={filter.type}
              onSelectType={(t) => setFilter({ ...filter, type: t })}
            />
          </ChartPanel>

          <ChartPanel
            title="สัดส่วนจำนวนแหล่งน้ำตามประเภท"
            subtitle="คลิกรายการเพื่อกรองพื้นที่และแผนที่"
          >
            <WaterTypeDoughnutChart
              countByType={kpi.countByType}
              activeType={filter.type}
              onSelectType={(t) => setFilter({ ...filter, type: t })}
            />
          </ChartPanel>
        </section>

        <section className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.25fr)_minmax(340px,0.75fr)] gap-4">
          <ChartPanel
            title="ปัญหาด้านน้ำในพื้นที่ (CK002)"
            subtitle="จำแนกตาม 4 ประเด็นปัญหาหลักระดับตำบล"
          >
            <ProblemBarChart problemSummary={kpi.problemSummary} />
          </ChartPanel>

          <ChartPanel
            title="การใช้ประโยชน์จากแหล่งน้ำ"
            subtitle="สัดส่วนการใช้น้ำเพื่ออุปโภคบริโภค การเกษตร และอื่นๆ"
          >
            <UtilizationDoughnutChart utilization={kpi.utilization} />
          </ChartPanel>
        </section>

        {/* Searchable, Sortable Table + Export */}
        <section>
          <WaterSourcesTable filter={filter} onSelectRow={handleSelectWater} />
        </section>
      </main>

      {/* Slide-over Water Source Detail Drawer */}
      <WaterSourceDrawer
        water={drawerWater}
        onClose={() => setDrawerWater(null)}
      />
    </div>
  );
}

function KpiCard({
  icon,
  iconBg,
  label,
  value,
  unit,
  subtext,
  actionHint,
  loading,
}: {
  icon: React.ReactNode;
  iconBg: string;
  label: string;
  value: string;
  unit: string;
  subtext: string;
  actionHint?: string;
  loading?: boolean;
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-card p-4 hover:border-slate-300 transition h-full flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500">{label}</span>
        <div className={`p-2 rounded-lg ${iconBg}`}>{icon}</div>
      </div>

      <div className="mt-2">
        {loading ? (
          <div className="h-8 w-28 bg-slate-100 rounded animate-pulse" />
        ) : (
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-2xl font-bold text-navy-900 tabular-nums tracking-tight">
              {value}
            </span>
            <span className="text-xs font-medium text-slate-500">{unit}</span>
          </div>
        )}
      </div>

      <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
        <span className="truncate">{subtext}</span>
        {actionHint && (
          <span className="text-hydro-700 font-semibold inline-flex items-center gap-0.5 shrink-0 group-hover:translate-x-0.5 transition">
            {actionHint}
            <ArrowUpRight className="w-3 h-3" />
          </span>
        )}
      </div>
    </div>
  );
}

function ChartPanel({
  title,
  subtitle,
  badge,
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-card p-5">
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-navy-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>}
        </div>
        {badge && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-hydro-50 text-hydro-700 border border-hydro-200 shrink-0">
            <Sparkles className="w-3 h-3" />
            {badge}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}
