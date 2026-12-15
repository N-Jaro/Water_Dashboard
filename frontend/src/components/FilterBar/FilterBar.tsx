import type { FilterBarProps } from "../../types/Filter";
import type { FilterOptionsResponse } from "../../services/apiService";

interface NewFilterBarProps extends FilterBarProps {
  filterOptions: FilterOptionsResponse;
  showWaterType?: boolean;
}

function FilterBar({
  filter,
  onFilterChange,
  filterOptions,
  showWaterType = true,
}: NewFilterBarProps) {
  const updateFilter = (
    province: string,
    district: string,
    subdistrict: string,
    type: string,
  ) => {
    onFilterChange({
      province,
      district,
      subdistrict,
      type,
    });
  };

  const { provinces, districts, subdistricts, types } = filterOptions;

  return (
    <div
      className={`min-w-0 grid grid-cols-1 sm:grid-cols-2 ${
        showWaterType ? "lg:grid-cols-4" : "lg:grid-cols-3"
      } gap-3 font-kanit bg-gradient-to-r from-[#0077b6] to-[#00b4d8] rounded-xl mx-3 sm:mx-5 -mt-7 mb-5 px-4 py-4 relative z-10`}
    >
      {/* จังหวัด */}
      <select
        value={filter.province}
        onChange={(e) => updateFilter(e.target.value, "", "", "")}
        className="h-8 w-full min-w-0 rounded-lg bg-white p-1 border border-gray-300 focus:border-sky-600 focus:ring-2 focus:ring-blue-200 focus:outline-none"
      >
        <option value="">📍 ทุกจังหวัด</option>
        {provinces.map((province) => (
          <option key={province} value={province}>
            {province}
          </option>
        ))}
      </select>

      {/* อำเภอ */}
      <select
        value={filter.district}
        onChange={(e) => updateFilter(filter.province, e.target.value, "", "")}
        className="h-8 w-full min-w-0 rounded-lg bg-white p-1 border border-gray-300 focus:border-sky-600 focus:ring-2 focus:ring-blue-200 focus:outline-none"
      >
        <option value="">📍 ทุกอำเภอ</option>
        {districts.map((district) => (
          <option key={district} value={district}>
            {district}
          </option>
        ))}
      </select>

      {/* ตำบล */}
      <select
        value={filter.subdistrict}
        onChange={(e) =>
          updateFilter(filter.province, filter.district, e.target.value, "")
        }
        className="h-8 w-full min-w-0 rounded-lg bg-white p-1 border border-gray-300 focus:border-sky-600 focus:ring-2 focus:ring-blue-200 focus:outline-none"
      >
        <option value="">📍 ทุกตำบล</option>
        {subdistricts.map((subdistrict) => (
          <option key={subdistrict} value={subdistrict}>
            {subdistrict}
          </option>
        ))}
      </select>

      {/* ประเภทแหล่งน้ำ */}
      {showWaterType && (
        <select
          value={filter.type}
          onChange={(e) =>
            updateFilter(
              filter.province,
              filter.district,
              filter.subdistrict,
              e.target.value,
            )
          }
          className="h-8 w-full min-w-0 rounded-lg bg-white p-1 border border-gray-300 focus:border-sky-600 focus:ring-2 focus:ring-blue-200 focus:outline-none"
        >
          <option value="">💧 ประเภทแหล่งน้ำทั้งหมด</option>
          {types.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

export default FilterBar;
