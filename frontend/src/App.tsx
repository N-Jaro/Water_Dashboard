import { useCallback, useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  useSearchParams,
} from "react-router-dom";
import AppHeader from "./components/Layout/AppHeader";
import Dashboard from "./pages/Dashboard";
import MapExplorer from "./pages/MapExplorer";
import WaterManagement from "./pages/WaterManagement";
import TambonDirectory from "./pages/TambonDirectory";
import TambonFactSheet from "./pages/TambonFactSheet";
import AdminPortal from "./pages/AdminPortal";
import FieldPortal from "./pages/FieldPortal";
import UserGuide from "./pages/UserGuide";
import type { SelectedFilter } from "./types/Filter";
import type { WaterSource } from "./types/Water";
import {
  fetchDashboardSummary,
  fetchFilters,
  fetchWaterSourcesForMap,
  type DashboardSummaryResponse,
  type FilterOptionsResponse,
} from "./services/apiService";

const EMPTY_KPI: DashboardSummaryResponse = {
  totalWaterSource: 0,
  mappedWaterSources: 0,
  totalStorage: 0,
  totalProblems: 0,
  totalAffectedHouseholds: 0,
  totalAffectedRai: 0,
  totalProjects: 0,
  totalBudget: 0,
  selectedSubdistrictId: null,
  storageByType: {},
  countByType: {},
  utilization: {},
  problemSummary: {
    น้ำอุปโภคบริโภค: 0,
    น้ำเพื่อการผลิต: 0,
    น้ำท่วม: 0,
    น้ำเสีย: 0,
  },
};

const EMPTY_FILTER_OPTIONS: FilterOptionsResponse = {
  provinces: [],
  districts: [],
  subdistricts: [],
  types: [],
  years: [],
  strategies: [],
};

function AppContent() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [reloadTick, setReloadTick] = useState(0);

  // URL-synced global geographic & water-type filter
  const filter: SelectedFilter = {
    province: searchParams.get("province") || "",
    district: searchParams.get("district") || "",
    subdistrict: searchParams.get("subdistrict") || "",
    type: searchParams.get("type") || "",
  };

  const setFilter = useCallback(
    (next: SelectedFilter) => {
      const sp = new URLSearchParams();
      if (next.province) sp.set("province", next.province);
      if (next.district) sp.set("district", next.district);
      if (next.subdistrict) sp.set("subdistrict", next.subdistrict);
      if (next.type) sp.set("type", next.type);
      setSearchParams(sp, { replace: true });
    },
    [setSearchParams],
  );

  const [filterOptions, setFilterOptions] =
    useState<FilterOptionsResponse>(EMPTY_FILTER_OPTIONS);
  const [kpi, setKpi] = useState<DashboardSummaryResponse>(EMPTY_KPI);
  const [waterData, setWaterData] = useState<WaterSource[]>([]);
  const [selectedWater, setSelectedWater] = useState<WaterSource | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load cascading filter options
  useEffect(() => {
    const controller = new AbortController();
    fetchFilters(
      {
        province: filter.province,
        district: filter.district,
        subdistrict: filter.subdistrict,
      },
      controller.signal,
    )
      .then(setFilterOptions)
      .catch((err) => {
        if (err.name !== "AbortError") console.error(err);
      });
    return () => controller.abort();
  }, [filter.province, filter.district, filter.subdistrict, reloadTick]);

  // Load dashboard summary & map water sources
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    Promise.all([
      fetchDashboardSummary(filter, controller.signal),
      fetchWaterSourcesForMap(filter, controller.signal),
    ])
      .then(([summary, mapItems]) => {
        setKpi(summary);
        setWaterData(mapItems);
        setSelectedWater((prev) =>
          prev && mapItems.some((m) => m.id === prev.id)
            ? prev
            : mapItems[0] ?? null,
        );
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          console.error(err);
          setError("ไม่สามารถเชื่อมต่อฐานข้อมูลได้ กรุณาลองใหม่อีกครั้ง");
        }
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
    reloadTick,
  ]);

  return (
    <div className="min-h-[100dvh] bg-slate-50 text-slate-900 overflow-x-hidden">
      <AppHeader />
      <Routes>
        <Route
          path="/"
          element={
            <Dashboard
              filter={filter}
              setFilter={setFilter}
              filterOptions={filterOptions}
              waterData={waterData}
              kpi={kpi}
              selectedWater={selectedWater}
              setSelectedWater={setSelectedWater}
              loading={loading}
              error={error}
            />
          }
        />
        <Route
          path="/map"
          element={
            <MapExplorer
              filter={filter}
              setFilter={setFilter}
              filterOptions={filterOptions}
              waterData={waterData}
            />
          }
        />
        <Route
          path="/water-management"
          element={
            <WaterManagement
              filter={filter}
              setFilter={setFilter}
              filterOptions={filterOptions}
            />
          }
        />
        <Route
          path="/projects"
          element={
            <WaterManagement
              filter={filter}
              setFilter={setFilter}
              filterOptions={filterOptions}
            />
          }
        />
        <Route
          path="/tambon"
          element={
            <TambonDirectory
              filter={filter}
              setFilter={setFilter}
              filterOptions={filterOptions}
            />
          }
        />
        <Route path="/tambon/:id" element={<TambonFactSheet />} />
        <Route path="/field" element={<FieldPortal />} />
        <Route path="/guide" element={<UserGuide />} />
        <Route
          path="/admin"
          element={
            <AdminPortal
              filterOptions={filterOptions}
              onDataMutated={() => setReloadTick((n) => n + 1)}
            />
          }
        />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}
