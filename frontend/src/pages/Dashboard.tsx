import FilterBar from "../components/FilterBar/FilterBar";
import Header from "../components/Header/Header";
import KPISection from "../components/KPI/KPISection";
import SummaryTable from "../components/Table/SummaryTable";
import type { SelectedFilter } from "../types/Filter";
import type { WaterSource } from "../types/Water";
import type {
  DashboardSummaryResponse,
  FilterOptionsResponse,
} from "../services/apiService";

export const tableColumns = [
  "ลำดับ",
  "ชื่อแหล่งน้ำ",
  "ประเภท",
  "จังหวัด",
  "อำเภอ",
  "ตำบล",
  "ความกว้าง (ม.)",
  "ความยาว (ม.)",
  "ความลึก (ม.)",
  "ปริมาตร (ลบ.ม.)",
];

interface DashboardProps {
  filter: SelectedFilter;
  setFilter: React.Dispatch<React.SetStateAction<SelectedFilter>>;
  filterOptions: FilterOptionsResponse;
  waterData: WaterSource[];
  kpi: DashboardSummaryResponse;
  selectedWater: WaterSource | null;
  setSelectedWater: React.Dispatch<React.SetStateAction<WaterSource | null>>;
  loading?: boolean;
  error?: string | null;
}

function Dashboard({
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
  return (
    <div className="bg-slate-100 w-full min-w-0 font-kanit overflow-x-hidden min-h-screen pb-6">
      <Header filter={filter} />

      <FilterBar
        filter={filter}
        onFilterChange={setFilter}
        filterOptions={filterOptions}
      />

      {error && (
        <div className="mx-5 mb-4 rounded-xl bg-red-50 border border-red-200 text-red-700 px-4 py-3 text-sm">
          {error}
        </div>
      )}

      {loading && (
        <div className="mx-5 mb-3 text-xs text-sky-700">
          กำลังโหลดข้อมูลจากฐานข้อมูล...
        </div>
      )}

      <KPISection
        waterData={waterData}
        filter={filter}
        kpi={kpi}
        selectedWater={selectedWater}
        setSelectedWater={setSelectedWater}
      />

      <SummaryTable columns={tableColumns} filter={filter} />
    </div>
  );
}

export default Dashboard;
