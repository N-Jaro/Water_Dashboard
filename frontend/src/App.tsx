import { BrowserRouter, Routes, Route } from "react-router-dom";
import { useEffect, useState } from "react";
import "./App.css";
import Dashboard from "./pages/Dashboard";
import WaterManagement from "./pages/WaterManagement";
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
  totalStorage: 0,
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

function App() {
  const [filter, setFilter] = useState<SelectedFilter>({
    province: "",
    district: "",
    subdistrict: "",
    type: "",
  });

  const [filterOptions, setFilterOptions] = useState<FilterOptionsResponse>(EMPTY_FILTER_OPTIONS);
  const [kpi, setKpi] = useState<DashboardSummaryResponse>(EMPTY_KPI);
  const [waterData, setWaterData] = useState<WaterSource[]>([]);
  const [selectedWater, setSelectedWater] = useState<WaterSource | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load cascading filter options whenever geographic selection changes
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
        if (err.name !== "AbortError") {
          console.error("Failed to load filter options:", err);
        }
      });

    return () => controller.abort();
  }, [filter.province, filter.district, filter.subdistrict]);

  // Load KPI summary and map/photo water sources from backend API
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
        setSelectedWater(mapItems.length > 0 ? mapItems[0] : null);
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          console.error("Failed to load dashboard data:", err);
          setError("ไม่สามารถเชื่อมต่อฐานข้อมูลได้ กรุณาลองใหม่อีกครั้ง");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [filter]);

  return (
    <BrowserRouter>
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
          path="/water-management"
          element={
            <WaterManagement
              filter={filter}
              setFilter={setFilter}
              filterOptions={filterOptions}
            />
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
