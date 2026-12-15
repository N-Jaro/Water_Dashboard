import { useEffect, useState } from "react";
import { Modal } from "antd";
import BudgetYearFilter from "../components/FilterBar/BudgetYearFilter";
import Header from "../components/Header/Header";
import type { SelectedFilter } from "../types/Filter";
import StrategyChart from "../components/Charts/StrategyChart";
import strategyImg from "../assets/strategy.png";
import projectDetailImg from "../assets/project.png";
import ProjectTable from "../components/Table/ProjectTable";
import StrategyFilter from "../components/FilterBar/StrategyFilter";
import FilterBar from "../components/FilterBar/FilterBar";
import ProjectMap from "../components/Map/ProjectMap";
import {
  fetchProjectsForMap,
  fetchProjectsPage,
  fetchProjectsSummary,
  type FilterOptionsResponse,
  type ProjectItem,
  type ProjectSummaryResponse,
} from "../services/apiService";

interface WaterManagementProps {
  filter: SelectedFilter;
  setFilter: React.Dispatch<React.SetStateAction<SelectedFilter>>;
  filterOptions: FilterOptionsResponse;
}

const EMPTY_SUMMARY: ProjectSummaryResponse = {
  projectCount: 0,
  totalBudget: 0,
  byStrategy: {},
  years: [],
  strategies: [],
};

const WaterManagement = ({
  filter,
  setFilter,
  filterOptions,
}: WaterManagementProps) => {
  const [summary, setSummary] = useState<ProjectSummaryResponse>(EMPTY_SUMMARY);
  const [mapProjects, setMapProjects] = useState<ProjectItem[]>([]);
  const [tableProjects, setTableProjects] = useState<ProjectItem[]>([]);
  const [tableTotal, setTableTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(false);

  const [selectedYear, setSelectedYear] = useState("");
  const [searchText, setSearchText] = useState("");
  const [selectedStrategy, setSelectedStrategy] = useState("");
  const [selectedProject, setSelectedProject] = useState<ProjectItem | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Reset pagination when any filter changes
  useEffect(() => {
    setPage(1);
  }, [
    filter.province,
    filter.district,
    filter.subdistrict,
    selectedYear,
    selectedStrategy,
    searchText,
  ]);

  // Fetch summary & map pins
  useEffect(() => {
    const controller = new AbortController();
    const params = {
      province: filter.province,
      district: filter.district,
      subdistrict: filter.subdistrict,
      year: selectedYear,
      strategy: selectedStrategy,
      search: searchText,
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
        if (err.name !== "AbortError") {
          console.error("Failed to fetch projects summary/map:", err);
        }
      });

    return () => controller.abort();
  }, [
    filter.province,
    filter.district,
    filter.subdistrict,
    selectedYear,
    selectedStrategy,
    searchText,
  ]);

  // Fetch paginated table rows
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
        search: searchText,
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
        if (err.name !== "AbortError") {
          console.error("Failed to fetch projects table:", err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    filter.province,
    filter.district,
    filter.subdistrict,
    selectedYear,
    selectedStrategy,
    searchText,
    page,
    pageSize,
  ]);

  const handleOpenDetail = (record: ProjectItem) => {
    setSelectedProject(record);
    setIsModalOpen(true);
  };

  return (
    <div className="font-kanit bg-slate-100 w-full min-w-0 overflow-x-hidden min-h-screen pb-6">
      <Header filter={filter} />

      <FilterBar
        filter={filter}
        onFilterChange={setFilter}
        filterOptions={filterOptions}
        showWaterType={false}
      />

      <div className="flex flex-wrap justify-between items-start gap-4 px-5">
        {/* KPI */}
        <div className="flex flex-wrap gap-3">
          <div className="bg-gradient-to-br from-[#5196bc] to-[#024193] p-5 rounded-lg w-[300px] h-28 shadow-lg text-white">
            <p className="text-lg">โครงการทั้งหมด</p>
            <p className="font-bold text-[26px] flex justify-center">
              {summary.projectCount.toLocaleString()} โครงการ
            </p>
          </div>
          <div className="bg-gradient-to-br from-[#5196bc] to-[#024193] p-5 rounded-lg w-[300px] h-28 shadow-lg text-white">
            <p className="text-lg">งบประมาณ</p>
            <p className="font-bold text-[26px] flex justify-center">
              {summary.totalBudget.toLocaleString()} บาท
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-2">
          <BudgetYearFilter
            years={summary.years}
            selectedYear={selectedYear}
            onChange={setSelectedYear}
          />
          <StrategyFilter
            strategies={summary.strategies}
            selectedStrategy={selectedStrategy}
            onStrategyChange={setSelectedStrategy}
          />
        </div>
      </div>

      {/* Chart + Map */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 m-5">
        <div className="bg-white rounded-xl p-5 shadow-lg min-h-[320px]">
          <div className="flex items-center mb-4">
            <img src={strategyImg} alt="Strategy" className="w-8 h-8 ml-2" />
            <p className="font-bold text-2xl text-[#023e8a] ml-2">
              ยุทธศาสตร์การบริหารจัดการทรัพยากรน้ำ 5 ด้าน
            </p>
          </div>
          <StrategyChart byStrategy={summary.byStrategy} />
        </div>

        <div>
          <ProjectMap projects={mapProjects} filter={filter} />
        </div>
      </div>

      {/* Table + Modal */}
      <div>
        <ProjectTable
          projects={tableProjects}
          total={tableTotal}
          page={page}
          pageSize={pageSize}
          loading={loading}
          onPageChange={(p, s) => {
            setPage(p);
            setPageSize(s);
          }}
          searchText={searchText}
          onSearch={setSearchText}
          onOpenDetail={handleOpenDetail}
        />

        <Modal
          title={
            <div className="flex gap-2 mb-2 mt-2">
              <img
                src={projectDetailImg}
                alt="Project Detail"
                className="w-8 h-8 rounded-full shadow-xl"
              />
              <div className="font-bold text-2xl text-[#023e8a]">
                รายละเอียดโครงการ
              </div>
            </div>
          }
          width={550}
          open={isModalOpen}
          onCancel={() => setIsModalOpen(false)}
          footer={null}
          className="font-kanit"
        >
          {selectedProject && (
            <div>
              <hr className="text-neutral-400 mb-2 mt-2" />
              <p className="text-xl mt-1 font-semibold">
                {selectedProject.projectName}
              </p>
              <p className="mt-1">{selectedProject.projectDetail}</p>

              <div className="grid grid-cols-2 mt-2 mb-1">
                <p>หมู่ที่ : {selectedProject.villageNo}</p>
                <p>หมู่บ้าน : {selectedProject.villageName}</p>
              </div>

              <div>{selectedProject.strategy}</div>
              <div>ปีงบประมาณ : {selectedProject.year}</div>
              <div>
                งบประมาณ : {Number(selectedProject.budget || 0).toLocaleString()} บาท
              </div>

              <p>ประโยชน์ที่ได้รับ : {selectedProject.benefit}</p>
              <p>ดำเนินการ : {selectedProject.responsibleAgency}</p>
              <p>หน่วยงานที่สนับสนุน : {selectedProject.supportingAgency}</p>
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
};

export default WaterManagement;
