import { useState, useEffect } from "react";
import { Pagination } from "antd";
import type { SelectedFilter } from "../../types/Filter";
import type { WaterSource } from "../../types/Water";
import { fetchWaterSourcesPage } from "../../services/apiService";

interface SummaryTableProps {
  columns: string[];
  filter: SelectedFilter;
}

const SummaryTable = ({ columns, filter }: SummaryTableProps) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<WaterSource[]>([]);
  const [loading, setLoading] = useState(false);

  // Reset to page 1 when filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [filter.province, filter.district, filter.subdistrict, filter.type]);

  // Fetch paginated rows from PostgreSQL backend API
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    fetchWaterSourcesPage(filter, currentPage, pageSize, controller.signal)
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          console.error("Failed to fetch water sources page:", err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [filter, currentPage, pageSize]);

  const rows = items.map((item, index) => [
    (currentPage - 1) * pageSize + index + 1,
    item.name,
    item.type,
    item.province,
    item.district,
    item.subdistrict,
    item.width,
    item.length,
    item.depth,
    Number(item.volume || 0).toLocaleString(),
  ]);

  return (
    <div className="rounded-xl border border-sky-100 bg-white shadow-md m-5 font-kanit">
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead className="bg-[#023e8a] text-white">
            <tr>
              {columns.map((column) => (
                <th key={column} className="px-4 py-3 text-center font-bold">
                  {column}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-8 text-center text-gray-500 text-sm"
                >
                  กำลังโหลดข้อมูล...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-8 text-center text-gray-400 text-sm"
                >
                  ไม่พบข้อมูลแหล่งน้ำตามเงื่อนไขที่เลือก
                </td>
              </tr>
            ) : (
              rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-b hover:bg-sky-50">
                  {row.map((cell, cellIndex) => (
                    <td
                      key={cellIndex}
                      className="px-4 py-3 text-center text-sm"
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex justify-center py-4">
        <Pagination
          current={currentPage}
          total={total}
          pageSize={pageSize}
          showSizeChanger
          pageSizeOptions={["10", "20", "50", "100"]}
          showTotal={(t, range) =>
            t > 0 ? `${range[0]}-${range[1]} จาก ${t} รายการ` : "0 รายการ"
          }
          onChange={(page, size) => {
            setCurrentPage(page);
            setPageSize(size);
          }}
        />
      </div>
    </div>
  );
};

export default SummaryTable;
