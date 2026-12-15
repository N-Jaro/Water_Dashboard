import { Chart as ChartJS, ArcElement, Tooltip, Legend } from "chart.js";
import ChartDataLabels from "chartjs-plugin-datalabels";
import { Doughnut } from "react-chartjs-2";

ChartJS.register(ArcElement, Tooltip, Legend, ChartDataLabels);

interface StrategyChartProps {
  byStrategy: Record<string, number>;
}

const StrategyChart = ({ byStrategy }: StrategyChartProps) => {
  const strategyNames = Object.keys(byStrategy).sort((a, b) => {
    const getNumber = (text: string) => {
      const match = text.match(/ยุทธศาสตร์.*?(\d+)/);
      return match ? Number(match[1]) : 999;
    };
    return getNumber(a) - getNumber(b);
  });

  const values = strategyNames.map((strategy) => byStrategy[strategy] || 0);

  const strategyColors = [
    "#4D96FF", // ยุทธศาสตร์ 1
    "#dc2626", // ยุทธศาสตร์ 2
    "#FFD93D", // ยุทธศาสตร์ 3
    "#16a34a", // ยุทธศาสตร์ 4
    "#FF922B", // ยุทธศาสตร์ 5
  ];

  const data = {
    labels: strategyNames,
    datasets: [
      {
        data: values,
        backgroundColor: strategyNames.map(
          (_, index) => strategyColors[index % strategyColors.length],
        ),
        borderColor: "#ffffff",
        borderWidth: 2,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          label: (context: any) => {
            const label = context.label || "";
            const value = context.raw || 0;
            return `${label}: ${value} โครงการ`;
          },
        },
      },
      datalabels: {
        color: "#ffffff",
        font: {
          family: "Kanit",
          size: 14,
          weight: "bold" as const,
        },
        formatter: (value: number) => value,
      },
    },
    cutout: "40%",
  };

  return (
    <div className="w-full h-[220px]">
      {strategyNames.length === 0 ? (
        <div className="flex items-center justify-center h-full text-gray-500">
          ไม่มีข้อมูลโครงการ
        </div>
      ) : (
        <div className="flex items-center h-full gap-4">
          <div className="w-[220px] h-[210px] shrink-0">
            <Doughnut data={data} options={options} />
          </div>

          <div className="flex flex-col gap-2 overflow-y-auto max-h-[210px]">
            {strategyNames.map((strategy, index) => (
              <div key={strategy} className="flex items-center gap-2">
                <span
                  className="w-[14px] h-[14px] rounded-[3px] shrink-0"
                  style={{
                    backgroundColor:
                      strategyColors[index % strategyColors.length],
                  }}
                />
                <span
                  className="text-[14px] leading-tight"
                  style={{ fontFamily: "Kanit" }}
                >
                  {strategy} ({byStrategy[strategy]})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default StrategyChart;
