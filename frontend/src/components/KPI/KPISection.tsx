import Chart from "../Charts/ChartCard";
import DoughnutChart from "../Charts/DoughnutChart";
import HorizontalBarChart from "../Charts/HorizontalBarChart";
import MapView from "../Map/MapView";
import type { WaterSource } from "../../types/Water";
import PhotoViewer from "../PhotoViewer/PhotoViewer";
import type { SelectedFilter } from "../../types/Filter";

interface KPISectionProps {
  waterData: WaterSource[];
  filter: SelectedFilter;
  kpi: {
    utilization: Record<string, number>;
    totalWaterSource: number;
    totalStorage: number;
    storageByType: Record<string, number>;
    countByType: Record<string, number>;
    problemSummary: Record<string, number>;
  };
  selectedWater: WaterSource | null;
  setSelectedWater: (water: WaterSource) => void;
}

function KPISection({
  waterData,
  filter,
  kpi,
  selectedWater,
  setSelectedWater,
}: KPISectionProps) {
  const storageLabels = Object.keys(kpi.storageByType || {});
  const storageValues = Object.values(kpi.storageByType || {});

  const countLabels = Object.keys(kpi.countByType || {});
  const countValues = Object.values(kpi.countByType || {});

  const utilizationLabels = Object.keys(kpi.utilization || {});
  const utilizationValues = Object.values(kpi.utilization || {});

  const problemLabels = Object.keys(kpi.problemSummary || {});
  const problemValues = Object.values(kpi.problemSummary || {});

  return (
    <div className="font-kanit px-3 sm:px-5 w-full max-w-full overflow-x-hidden">
      {/* ================= TOP SECTION ================= */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.75fr)]">
        {/* Map */}
        <div className="rounded-xl shadow-lg overflow-hidden h-[320px] sm:h-[420px] lg:h-[490px] w-full max-w-full">
          <MapView
            data={waterData}
            filter={filter}
            onMarkerClick={setSelectedWater}
          />
        </div>

        {/* Right side */}
        <div className="flex flex-col gap-5 w-full min-w-0">
          {/* KPI */}
          <div className="flex flex-col gap-2 sm:flex-row w-full">
            <div className="bg-gradient-to-br from-[#0077b6] to-[#023e8a] flex-1 min-w-0 h-28 flex items-center justify-center flex-col text-white rounded-xl shadow-lg font-bold px-2 text-center">
              <span className="text-base sm:text-lg lg:text-lg">
                จำนวนแหล่งน้ำทั้งหมด (แห่ง)
              </span>

              <p className="text-xl sm:text-2xl">
                {kpi.totalWaterSource.toLocaleString()}
              </p>
            </div>

            <div className="bg-gradient-to-br from-[#00b4d8] to-[#0077b6] flex-1 min-w-0 h-28 flex items-center justify-center flex-col text-white rounded-xl shadow-lg font-bold px-2 text-center">
              <span className="text-base sm:text-lg lg:text-lg">
                ปริมาณการเก็บกักน้ำรวม (ลบ.ม.)
              </span>

              <p className="text-xl sm:text-2xl">
                {Math.round(kpi.totalStorage).toLocaleString()}
              </p>
            </div>
          </div>

          {/* รูปภาพ */}
          <div className="bg-white w-full h-[380px] sm:h-[400px] md:h-[360px] p-5 flex flex-col text-[#023e8a] rounded-xl shadow-lg">
            <span className="text-base sm:text-lg md:text-xl font-bold">
              📸 ภาพถ่ายแหล่งน้ำ (นำเสนอทีละภาพ)
            </span>

            <PhotoViewer
              selectedWater={selectedWater}
              waterData={waterData}
              setSelectedWater={setSelectedWater}
            />
          </div>
        </div>
      </div>

      {/* ================= CHART ROW 1 ================= */}
      <div className="grid grid-cols-1 gap-5 mt-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
        <div className="bg-white w-full h-[360px] sm:h-[350px] p-4 sm:p-5 text-[#023e8a] rounded-xl shadow-lg">
          <Chart
            title="💧 ปริมาณกักเก็บน้ำแยกตามประเภทแหล่งน้ำ (ลบ.ม.)"
            subtitle=""
          >
            <HorizontalBarChart labels={storageLabels} values={storageValues} />
          </Chart>
        </div>

        <div className="bg-white w-full min-w-0 h-[320px] sm:h-[350px] p-5 rounded-xl shadow-lg text-[#023e8a]">
          <Chart title="🌊 สัดส่วนประเภทแหล่งน้ำตามประเภท" subtitle="">
            <DoughnutChart label={countLabels} values={countValues} />
          </Chart>
        </div>
      </div>

      {/* ================= CHART ROW 2 ================= */}
      <div className="grid grid-cols-1 gap-5 mt-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
        <div className="bg-white w-full h-[320px] sm:h-[350px] p-5 text-[#023e8a] rounded-xl shadow-lg">
          <Chart title="🚨 ปัญหาด้านน้ำในพื้นที่" subtitle="">
            <HorizontalBarChart
              labels={problemLabels}
              values={problemValues}
              chartType="problem"
            />
          </Chart>
        </div>

        <div className="bg-white w-full min-w-0 h-[320px] sm:h-[350px] p-5 rounded-xl shadow-lg text-[#023e8a]">
          <Chart title="🎯 การใช้ประโยชน์แหล่งน้ำ" subtitle="">
            <DoughnutChart
              label={utilizationLabels}
              values={utilizationValues}
            />
          </Chart>
        </div>
      </div>
    </div>
  );
}

export default KPISection;
