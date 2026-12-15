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

// Exact 10 Standard Water Types from PostgreSQL `water_types` table
export const WATER_TYPE_COLORS: Record<string, string> = {
  "บ่อน้ำตื้น/บ่อตอก/บ่อวง": "#8B5CF6", // Violet
  "บ่อบาดาล/บ่อโยก": "#4F46E5", // Indigo
  "หนอง/บึง/กุด": "#0D9488", // Teal
  อ่างเก็บน้ำ: "#0284C7", // Ocean Blue
  เขื่อน: "#1D4ED8", // Royal Blue
  อาคารชลศาสตร์: "#F59E0B", // Amber
  "สระน้ำ/บ่อน้ำ/แก้มลิง (มนุษย์สร้าง)": "#06B6D4", // Cyan
  "พรุ/ทะเลสาบ/บ่อน้ำ": "#10B981", // Emerald
  "ลำห้วย/คลอง/ลำประโดง/ลำธาร/แม่น้ำ/เหมืองดิน": "#E11D48", // Rose
  ระบบประปาหมู่บ้าน: "#16A34A", // Green
};

export const WATER_TYPE_SHORT_LABELS: Record<string, string> = {
  "บ่อน้ำตื้น/บ่อตอก/บ่อวง": "บ่อน้ำตื้น/บ่อวง",
  "บ่อบาดาล/บ่อโยก": "บ่อบาดาล",
  "หนอง/บึง/กุด": "หนอง/บึง/กุด",
  อ่างเก็บน้ำ: "อ่างเก็บน้ำ",
  เขื่อน: "เขื่อน",
  อาคารชลศาสตร์: "อาคารชลศาสตร์",
  "สระน้ำ/บ่อน้ำ/แก้มลิง (มนุษย์สร้าง)": "สระน้ำ/แก้มลิง",
  "พรุ/ทะเลสาบ/บ่อน้ำ": "พรุ/ทะเลสาบ",
  "ลำห้วย/คลอง/ลำประโดง/ลำธาร/แม่น้ำ/เหมืองดิน": "ลำห้วย/คลอง/แม่น้ำ",
  ระบบประปาหมู่บ้าน: "ประปาหมู่บ้าน",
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
  const t = (type || "").trim();
  if (!t) return "#64748B";
  if (WATER_TYPE_COLORS[t]) return WATER_TYPE_COLORS[t];
  // Fuzzy match for composite or raw legacy labels
  if (t.includes("ประปา")) return "#16A34A";
  if (t.includes("บาดาล") || t.includes("บ่อโยก")) return "#4F46E5";
  if (t.includes("บ่อน้ำตื้น") || t.includes("บ่อตอก") || t.includes("บ่อวง")) return "#8B5CF6";
  if (t.includes("อาคารชลศาสตร์") || t.includes("ฝาย") || t.includes("ประตูระบาย")) return "#F59E0B";
  if (t.includes("ลำห้วย") || t.includes("คลอง") || t.includes("แม่น้ำ") || t.includes("ลำธาร")) return "#E11D48";
  if (t.includes("หนอง") || t.includes("บึง") || t.includes("กุด")) return "#0D9488";
  if (t.includes("อ่างเก็บน้ำ")) return "#0284C7";
  if (t.includes("เขื่อน")) return "#1D4ED8";
  if (t.includes("พรุ") || t.includes("ทะเลสาบ")) return "#10B981";
  if (t.includes("สระ") || t.includes("แก้มลิง")) return "#06B6D4";
  return "#64748B";
}

export function getWaterTypeShortLabel(type: string): string {
  const t = (type || "").trim();
  return WATER_TYPE_SHORT_LABELS[t] || t || "อื่นๆ";
}

export function getProblemColor(category: string): string {
  return PROBLEM_COLORS[category] || "#DC2626";
}

export function getStrategyColor(strategy: string): string {
  const m = (strategy || "").match(/ยุทธศาสตร์(?:ที่)?\s*(\d+)/);
  if (m) {
    const n = Number(m[1]);
    if (n >= 1 && n <= STRATEGY_COLORS.length) return STRATEGY_COLORS[n - 1];
  }
  return "#64748B";
}

export function shortStrategyName(full: string): string {
  const match = full.match(/ยุทธศาสตร์ที่\s*\d+\s*[:：]?\s*(.+)/);
  if (match) return match[1].trim();
  return full;
}
