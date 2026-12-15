import { Button, Input, Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import { EyeOutlined } from "@ant-design/icons";
import search from "../../assets/search.png";
import type { ProjectItem } from "../../services/apiService";

interface ProjectTableProps {
  projects: ProjectItem[];
  total: number;
  page: number;
  pageSize: number;
  loading?: boolean;
  onPageChange: (page: number, pageSize: number) => void;
  searchText: string;
  onSearch: (value: string) => void;
  onOpenDetail: (record: ProjectItem) => void;
}

function ProjectTable({
  projects,
  total,
  page,
  pageSize,
  loading,
  onPageChange,
  searchText,
  onSearch,
  onOpenDetail,
}: ProjectTableProps) {
  const headerClassName =
    "!bg-[#023e8a] !text-lg !text-white !font-bold !font-[Kanit]";

  const columns: ColumnsType<ProjectItem> = [
    {
      title: "ลำดับ",
      dataIndex: "no",
      key: "no",
      width: 60,
      align: "center",
      onHeaderCell: () => ({ className: headerClassName }),
    },
    {
      title: "ชื่อแผนงาน/โครงการ",
      dataIndex: "projectName",
      key: "projectName",
      width: 250,
      onHeaderCell: () => ({ className: headerClassName }),
    },
    {
      title: "หมู่",
      dataIndex: "villageNo",
      key: "villageNo",
      width: 60,
      align: "center",
      onHeaderCell: () => ({ className: headerClassName }),
    },
    {
      title: "หมู่บ้าน",
      dataIndex: "villageName",
      key: "villageName",
      width: 120,
      align: "center",
      onHeaderCell: () => ({ className: headerClassName }),
    },
    {
      title: "ยุทธศาสตร์",
      dataIndex: "strategy",
      key: "strategy",
      width: 180,
      onHeaderCell: () => ({ className: headerClassName }),
    },
    {
      title: "latitude",
      dataIndex: "lat",
      key: "lat",
      width: 90,
      align: "center",
      onHeaderCell: () => ({ className: headerClassName }),
    },
    {
      title: "longitude",
      dataIndex: "long",
      key: "long",
      width: 90,
      align: "center",
      onHeaderCell: () => ({ className: headerClassName }),
    },
    {
      title: "ปีดำเนินการ",
      dataIndex: "year",
      key: "year",
      width: 110,
      align: "center",
      onHeaderCell: () => ({ className: headerClassName }),
    },
    {
      title: "งบประมาณ",
      dataIndex: "budget",
      key: "budget",
      width: 110,
      align: "right",
      onHeaderCell: () => ({ className: headerClassName }),
      render: (value: number) => Number(value || 0).toLocaleString("th-TH"),
    },
    {
      title: "ประโยชน์ที่คาดว่าจะได้รับ",
      dataIndex: "benefit",
      key: "benefit",
      width: 220,
      onHeaderCell: () => ({ className: headerClassName }),
    },
    {
      title: "อปท.ดำเนินการ",
      dataIndex: "responsibleAgency",
      key: "responsibleAgency",
      width: 120,
      align: "center",
      onHeaderCell: () => ({ className: headerClassName }),
    },
    {
      title: "ขอรับการสนับสนุน",
      dataIndex: "supportingAgency",
      key: "supportingAgency",
      width: 140,
      align: "center",
      onHeaderCell: () => ({ className: headerClassName }),
    },
    {
      title: "รายละเอียด",
      key: "action",
      width: 110,
      align: "center",
      onHeaderCell: () => ({ className: headerClassName }),
      render: (_, record) => (
        <Button
          type="link"
          icon={<EyeOutlined />}
          onClick={(e) => {
            e.stopPropagation();
            onOpenDetail(record);
          }}
          className="!font-kanit"
        >
          ดูรายละเอียด
        </Button>
      ),
    },
  ];

  return (
    <div>
      <div className="flex flex-wrap justify-between items-center gap-3 m-5">
        <div className="flex items-center gap-2">
          <img src={search} alt="search" className="w-9 h-9" />
          <p className="font-bold text-2xl text-[#023e8a]">รายละเอียดโครงการ</p>
        </div>

        <div>
          <Input.Search
            placeholder="ค้นหาโครงการ / หมู่ที่ / หน่วยงาน"
            allowClear
            style={{ width: 300 }}
            value={searchText}
            onChange={(e) => onSearch(e.target.value)}
            className="w-full h-8 max-w-md [&_.ant-input]:font-[Kanit]"
          />
        </div>
      </div>

      <div className="ml-5 mr-5 mb-5 rounded-xl border border-sky-100 bg-white shadow-md">
        <Table
          loading={loading}
          className="
            [&_.ant-table]:font-[Kanit]
            [&_.ant-table-thead>tr>th]:font-[Kanit]
            [&_.ant-table-tbody>tr>td]:font-[Kanit]
            [&_.ant-pagination]:font-[Kanit]
            [&_.ant-pagination_*]:font-[Kanit]
            [&_.ant-table-tbody>tr>td]:whitespace-normal
            [&_.ant-table-tbody>tr>td]:break-words
            [&_.ant-pagination]:pr-5
          "
          columns={columns}
          dataSource={projects}
          rowKey={(record) => String(record.id)}
          scroll={{ x: "max-content" }}
          onRow={(record) => ({
            onClick: () => onOpenDetail(record),
            className: "cursor-pointer hover:bg-slate-50",
          })}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: ["10", "20", "50"],
            showTotal: (t) => `ทั้งหมด ${t} รายการ`,
            onChange: onPageChange,
          }}
        />
      </div>
    </div>
  );
}

export default ProjectTable;
