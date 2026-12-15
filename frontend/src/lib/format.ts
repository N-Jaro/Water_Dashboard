export function formatNumber(value: number | null | undefined, digits = 0): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "0";
  return num.toLocaleString("th-TH", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatCompactVolume(m3: number | null | undefined): {
  short: string;
  unit: string;
  exact: string;
} {
  const num = Math.round(Number(m3 ?? 0));
  const exact = `${num.toLocaleString("th-TH")} ลบ.ม.`;
  if (num >= 1_000_000_000) {
    return {
      short: (num / 1_000_000_000).toLocaleString("th-TH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      unit: "พันล้าน ลบ.ม.",
      exact,
    };
  }
  if (num >= 1_000_000) {
    return {
      short: (num / 1_000_000).toLocaleString("th-TH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      unit: "ล้าน ลบ.ม.",
      exact,
    };
  }
  return {
    short: num.toLocaleString("th-TH"),
    unit: "ลบ.ม.",
    exact,
  };
}

export function formatCompactBudget(baht: number | null | undefined): {
  short: string;
  unit: string;
  exact: string;
} {
  const num = Math.round(Number(baht ?? 0));
  const exact = `${num.toLocaleString("th-TH")} บาท`;
  if (num >= 1_000_000) {
    return {
      short: (num / 1_000_000).toLocaleString("th-TH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }),
      unit: "ล้านบาท",
      exact,
    };
  }
  return {
    short: num.toLocaleString("th-TH"),
    unit: "บาท",
    exact,
  };
}

export const WATER_TYPE_COLORS: Record<string, string> = {
  สระน้ำ: "#0284C7",
  หนองน้ำ: "#0D9488",
  ฝาย: "#2563EB",
  ลำห้วย: "#0891B2",
  ประปาหมู่บ้าน: "#4F46E5",
  บ่อบาดาล: "#7C3AED",
  อ่างเก็บน้ำ: "#0369A1",
  บึง: "#059669",
  แม่น้ำ: "#1D4ED8",
  คลอง: "#06B6D4",
  แก้มลิง: "#0284C7",
  ทำนบ: "#4338CA",
};

export const PROBLEM_COLORS: Record<string, string> = {
  น้ำอุปโภคบริโภค: "#D97706",
  น้ำเพื่อการผลิต: "#EA580C",
  น้ำท่วม: "#2563EB",
  น้ำเสีย: "#E11D48",
};

export const STRATEGY_COLORS: string[] = [
  "#0B3954",
  "#0284C7",
  "#0D9488",
  "#4F46E5",
  "#D97706",
  "#64748B",
];

export function getWaterTypeColor(type: string): string {
  return WATER_TYPE_COLORS[type] || "#0284C7";
}

export function getProblemColor(category: string): string {
  return PROBLEM_COLORS[category] || "#DC2626";
}

export function shortStrategyName(full: string): string {
  const match = full.match(/ยุทธศาสตร์ที่\s*\d+\s*[:：]?\s*(.+)/);
  if (match) return match[1].trim();
  return full;
}
