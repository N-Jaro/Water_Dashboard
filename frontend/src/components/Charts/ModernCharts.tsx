import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  type ChartOptions,
} from "chart.js";
import ChartDataLabels from "chartjs-plugin-datalabels";
import { Bar, Doughnut } from "react-chartjs-2";
import {
  formatCompactBudget,
  formatCompactVolume,
  formatNumber,
  getProblemColor,
  getWaterTypeColor,
  shortStrategyName,
  STRATEGY_COLORS,
} from "../../lib/format";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  ChartDataLabels,
);

const FONT_FAMILY = '"IBM Plex Sans Thai", system-ui, sans-serif';

export function StorageBarChart({
  storageByType,
  activeType,
  onSelectType,
}: {
  storageByType: Record<string, number>;
  activeType?: string;
  onSelectType?: (type: string) => void;
}) {
  const entries = Object.entries(storageByType).filter(([, v]) => v > 0);
  if (entries.length === 0) {
    return <EmptyChartState message="ไม่มีข้อมูลปริมาณกักเก็บตามเงื่อนไขที่เลือก" />;
  }

  const labels = entries.map(([k]) => k);
  const values = entries.map(([, v]) => Math.round(v));

  const data = {
    labels,
    datasets: [
      {
        label: "ปริมาณกักเก็บ (ลบ.ม.)",
        data: values,
        backgroundColor: labels.map((l) =>
          activeType && activeType !== l ? "#CBD5E1" : getWaterTypeColor(l),
        ),
        borderRadius: 6,
        borderSkipped: false,
        maxBarThickness: 24,
      },
    ],
  };

  const options: ChartOptions<"bar"> = {
    indexAxis: "y",
    responsive: true,
    maintainAspectRatio: false,
    onClick: (_evt, elements) => {
      if (!onSelectType || elements.length === 0) return;
      const idx = elements[0].index;
      const clicked = labels[idx];
      onSelectType(activeType === clicked ? "" : clicked);
    },
    layout: { padding: { right: 72 } },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "#0B3954",
        titleFont: { family: FONT_FAMILY, size: 12 },
        bodyFont: { family: FONT_FAMILY, size: 12 },
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          label: (ctx) => ` ${formatNumber(Number(ctx.raw))} ลบ.ม.`,
        },
      },
      datalabels: {
        anchor: "end",
        align: "right",
        offset: 6,
        color: "#334155",
        font: { family: FONT_FAMILY, size: 11, weight: 600 },
        formatter: (val: number) => {
          const c = formatCompactVolume(val);
          return val >= 1_000_000 ? `${c.short} ล้าน` : formatNumber(val);
        },
      },
    },
    scales: {
      x: {
        display: false,
        grid: { display: false },
      },
      y: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          color: "#334155",
          font: { family: FONT_FAMILY, size: 12, weight: 500 },
        },
      },
    },
  };

  return (
    <div className="h-[290px] w-full cursor-pointer">
      <Bar data={data} options={options} />
    </div>
  );
}

export function WaterTypeDoughnutChart({
  countByType,
  activeType,
  onSelectType,
}: {
  countByType: Record<string, number>;
  activeType?: string;
  onSelectType?: (type: string) => void;
}) {
  const entries = Object.entries(countByType)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);

  if (entries.length === 0) {
    return <EmptyChartState message="ไม่มีข้อมูลประเภทแหล่งน้ำ" />;
  }

  const total = entries.reduce((sum, [, v]) => sum + v, 0);
  const labels = entries.map(([k]) => k);
  const values = entries.map(([, v]) => v);

  const data = {
    labels,
    datasets: [
      {
        data: values,
        backgroundColor: labels.map((l) =>
          activeType && activeType !== l ? "#E2E8F0" : getWaterTypeColor(l),
        ),
        borderWidth: 2,
        borderColor: "#FFFFFF",
        hoverOffset: 6,
      },
    ],
  };

  const options: ChartOptions<"doughnut"> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "64%",
    onClick: (_evt, elements) => {
      if (!onSelectType || elements.length === 0) return;
      const clicked = labels[elements[0].index];
      onSelectType(activeType === clicked ? "" : clicked);
    },
    plugins: {
      legend: { display: false },
      datalabels: { display: false },
      tooltip: {
        backgroundColor: "#0B3954",
        titleFont: { family: FONT_FAMILY, size: 12 },
        bodyFont: { family: FONT_FAMILY, size: 12 },
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          label: (ctx) => {
            const v = Number(ctx.raw);
            const pct = total > 0 ? ((v / total) * 100).toFixed(1) : "0";
            return ` ${formatNumber(v)} แห่ง (${pct}%)`;
          },
        },
      },
    },
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-[190px_1fr] gap-4 items-center h-full min-h-[260px]">
      <div className="relative h-[190px] w-[190px] mx-auto cursor-pointer">
        <Doughnut data={data} options={options} />
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-[11px] text-slate-400">ทั้งหมด</span>
          <span className="text-xl font-bold text-navy-900 tabular-nums">
            {formatNumber(total)}
          </span>
          <span className="text-[10px] text-slate-400">แห่ง</span>
        </div>
      </div>

      <div className="space-y-1.5 max-h-[250px] overflow-y-auto pr-1">
        {entries.map(([name, val]) => {
          const pct = total > 0 ? ((val / total) * 100).toFixed(1) : "0";
          const isSelected = activeType === name;
          return (
            <button
              key={name}
              type="button"
              onClick={() => onSelectType?.(isSelected ? "" : name)}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs transition text-left ${
                isSelected
                  ? "bg-hydro-50 ring-1 ring-hydro-400"
                  : "hover:bg-slate-50"
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: getWaterTypeColor(name) }}
                />
                <span className="text-slate-700 font-medium truncate">{name}</span>
              </span>
              <span className="tabular-nums text-slate-600 shrink-0">
                <strong className="text-slate-900">{formatNumber(val)}</strong>{" "}
                <span className="text-slate-400">({pct}%)</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ProblemBarChart({
  problemSummary,
}: {
  problemSummary: Record<string, number>;
}) {
  const entries = Object.entries(problemSummary);
  const total = entries.reduce((sum, [, v]) => sum + v, 0);
  if (total === 0) {
    return <EmptyChartState message="ไม่พบรายงานปัญหาด้านน้ำในพื้นที่นี้" />;
  }

  const labels = entries.map(([k]) => k);
  const values = entries.map(([, v]) => v);

  const data = {
    labels,
    datasets: [
      {
        label: "จำนวนพื้นที่ปัญหา (จุด)",
        data: values,
        backgroundColor: labels.map((l) => getProblemColor(l)),
        borderRadius: 6,
        borderSkipped: false,
        maxBarThickness: 28,
      },
    ],
  };

  const options: ChartOptions<"bar"> = {
    indexAxis: "y",
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { right: 56 } },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "#0B3954",
        titleFont: { family: FONT_FAMILY, size: 12 },
        bodyFont: { family: FONT_FAMILY, size: 12 },
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          label: (ctx) => ` ${formatNumber(Number(ctx.raw))} จุด`,
        },
      },
      datalabels: {
        anchor: "end",
        align: "right",
        offset: 6,
        color: "#334155",
        font: { family: FONT_FAMILY, size: 12, weight: 600 },
        formatter: (val: number) => `${formatNumber(val)} จุด`,
      },
    },
    scales: {
      x: { display: false, grid: { display: false } },
      y: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          color: "#334155",
          font: { family: FONT_FAMILY, size: 12, weight: 500 },
        },
      },
    },
  };

  return (
    <div className="h-[250px] w-full">
      <Bar data={data} options={options} />
    </div>
  );
}

const USAGE_PALETTE = [
  "#0B3954",
  "#0284C7",
  "#0D9488",
  "#4F46E5",
  "#D97706",
  "#64748B",
];

export function UtilizationDoughnutChart({
  utilization,
}: {
  utilization: Record<string, number>;
}) {
  const entries = Object.entries(utilization)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);

  if (entries.length === 0) {
    return <EmptyChartState message="ไม่มีข้อมูลการใช้ประโยชน์" />;
  }

  // Group long tail into "อื่นๆ" if more than 6 categories
  const top = entries.slice(0, 5);
  const restSum = entries.slice(5).reduce((s, [, v]) => s + v, 0);
  if (restSum > 0) top.push(["อื่นๆ", restSum]);

  const total = top.reduce((s, [, v]) => s + v, 0);
  const labels = top.map(([k]) => k);
  const values = top.map(([, v]) => v);

  const data = {
    labels,
    datasets: [
      {
        data: values,
        backgroundColor: labels.map((_, i) => USAGE_PALETTE[i % USAGE_PALETTE.length]),
        borderWidth: 2,
        borderColor: "#FFFFFF",
      },
    ],
  };

  const options: ChartOptions<"doughnut"> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "62%",
    plugins: {
      legend: { display: false },
      datalabels: { display: false },
      tooltip: {
        backgroundColor: "#0B3954",
        titleFont: { family: FONT_FAMILY, size: 12 },
        bodyFont: { family: FONT_FAMILY, size: 12 },
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          label: (ctx) => {
            const v = Number(ctx.raw);
            const pct = total > 0 ? ((v / total) * 100).toFixed(1) : "0";
            return ` ${formatNumber(v)} แห่ง (${pct}%)`;
          },
        },
      },
    },
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-[175px_1fr] gap-4 items-center min-h-[230px]">
      <div className="relative h-[175px] w-[175px] mx-auto">
        <Doughnut data={data} options={options} />
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-[11px] text-slate-400">ระบุการใช้งาน</span>
          <span className="text-lg font-bold text-navy-900 tabular-nums">
            {formatNumber(total)}
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        {top.map(([name, val], i) => {
          const pct = total > 0 ? ((val / total) * 100).toFixed(1) : "0";
          return (
            <div
              key={name}
              className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-lg bg-slate-50/70"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: USAGE_PALETTE[i % USAGE_PALETTE.length] }}
                />
                <span className="text-slate-700 truncate">{name}</span>
              </span>
              <span className="tabular-nums shrink-0 text-slate-600">
                <strong className="text-slate-900">{formatNumber(val)}</strong>{" "}
                <span className="text-slate-400">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function StrategyBreakdownChart({
  byStrategy,
  byStrategyBudget,
  metric,
  activeStrategy,
  onSelectStrategy,
}: {
  byStrategy: Record<string, number>;
  byStrategyBudget: Record<string, number>;
  metric: "count" | "budget";
  activeStrategy?: string;
  onSelectStrategy?: (strategy: string) => void;
}) {
  const source = metric === "budget" ? byStrategyBudget : byStrategy;
  const entries = Object.entries(source).filter(([, v]) => v > 0);
  if (entries.length === 0) {
    return <EmptyChartState message="ไม่มีข้อมูลโครงการตามยุทธศาสตร์" />;
  }

  const fullKeys = entries.map(([k]) => k);
  const labels = fullKeys.map((k) => {
    const short = shortStrategyName(k);
    return short.length > 30 ? `${short.slice(0, 30)}…` : short;
  });
  const values = entries.map(([, v]) => v);

  const data = {
    labels,
    datasets: [
      {
        data: values,
        backgroundColor: fullKeys.map((k, i) =>
          activeStrategy && activeStrategy !== k
            ? "#CBD5E1"
            : STRATEGY_COLORS[i % STRATEGY_COLORS.length],
        ),
        borderRadius: 6,
        borderSkipped: false,
        maxBarThickness: 28,
      },
    ],
  };

  const options: ChartOptions<"bar"> = {
    indexAxis: "y",
    responsive: true,
    maintainAspectRatio: false,
    layout: { padding: { right: 86 } },
    onClick: (_evt, elements) => {
      if (!onSelectStrategy || elements.length === 0) return;
      const clicked = fullKeys[elements[0].index];
      onSelectStrategy(activeStrategy === clicked ? "" : clicked);
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "#0B3954",
        titleFont: { family: FONT_FAMILY, size: 12 },
        bodyFont: { family: FONT_FAMILY, size: 12 },
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          title: (items) => fullKeys[items[0].dataIndex] || "",
          label: (ctx) =>
            metric === "budget"
              ? ` ${formatNumber(Number(ctx.raw))} บาท`
              : ` ${formatNumber(Number(ctx.raw))} โครงการ`,
        },
      },
      datalabels: {
        anchor: "end",
        align: "right",
        offset: 6,
        color: "#334155",
        font: { family: FONT_FAMILY, size: 11, weight: 600 },
        formatter: (val: number) =>
          metric === "budget"
            ? `${formatCompactBudget(val).short} ลบ.`
            : `${formatNumber(val)} โครงการ`,
      },
    },
    scales: {
      x: { display: false, grid: { display: false } },
      y: {
        grid: { display: false },
        border: { display: false },
        ticks: {
          color: "#334155",
          font: { family: FONT_FAMILY, size: 11.5, weight: 500 },
        },
      },
    },
  };

  return (
    <div className="h-[270px] w-full cursor-pointer">
      <Bar data={data} options={options} />
    </div>
  );
}

export function BudgetByYearChart({
  byYear,
  selectedYear,
  onSelectYear,
}: {
  byYear: Array<{ year: number; count: number; budget: number }>;
  selectedYear?: string;
  onSelectYear?: (year: string) => void;
}) {
  if (byYear.length === 0) {
    return <EmptyChartState message="ไม่มีข้อมูลแยกตามปีงบประมาณ" />;
  }

  const labels = byYear.map((y) => `พ.ศ. ${y.year}`);
  const values = byYear.map((y) => Math.round(y.budget / 1_000_000 * 100) / 100);

  const data = {
    labels,
    datasets: [
      {
        label: "งบประมาณ (ล้านบาท)",
        data: values,
        backgroundColor: byYear.map((y) =>
          selectedYear && selectedYear !== String(y.year) ? "#CBD5E1" : "#0284C7",
        ),
        borderRadius: 6,
        maxBarThickness: 42,
      },
    ],
  };

  const options: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    onClick: (_evt, elements) => {
      if (!onSelectYear || elements.length === 0) return;
      const yr = String(byYear[elements[0].index].year);
      onSelectYear(selectedYear === yr ? "" : yr);
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "#0B3954",
        titleFont: { family: FONT_FAMILY, size: 12 },
        bodyFont: { family: FONT_FAMILY, size: 12 },
        padding: 10,
        cornerRadius: 8,
        callbacks: {
          label: (ctx) => {
            const row = byYear[ctx.dataIndex];
            return [
              ` งบประมาณ: ${formatNumber(row.budget)} บาท`,
              ` จำนวน: ${formatNumber(row.count)} โครงการ`,
            ];
          },
        },
      },
      datalabels: {
        anchor: "end",
        align: "top",
        offset: 2,
        color: "#0B3954",
        font: { family: FONT_FAMILY, size: 11, weight: 600 },
        formatter: (val: number) => `${val.toLocaleString("th-TH")} ลบ.`,
      },
    },
    scales: {
      x: {
        grid: { display: false },
        border: { display: false },
        ticks: { color: "#475569", font: { family: FONT_FAMILY, size: 12 } },
      },
      y: {
        grid: { color: "#F1F5F9" },
        border: { display: false },
        ticks: {
          color: "#64748B",
          font: { family: FONT_FAMILY, size: 11 },
          callback: (v) => `${v} ลบ.`,
        },
      },
    },
  };

  return (
    <div className="h-[240px] w-full cursor-pointer">
      <Bar data={data} options={options} />
    </div>
  );
}

function EmptyChartState({ message }: { message: string }) {
  return (
    <div className="h-[220px] flex items-center justify-center text-sm text-slate-400">
      {message}
    </div>
  );
}
