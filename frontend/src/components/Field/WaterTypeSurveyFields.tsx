import React from "react";

export interface WaterSurveyData {
  waterType: string;
  subType: string;
  width: string;
  length: string;
  depth: string;
  volume: string;
  // Well / Borehole / Pump fields (Epicollect5 Q18-Q26)
  wellDiameterM: string;
  depthFromWaterM: string;
  pumpType: string;
  pumpHorsepower: string;
  boreholeDiameterInch: string;
  wellDepthM: string;
  pumpingMonths: string[];
  pumpingDaysPerMonth: string;
  pumpingHoursPerDay: string;
  // Village waterworks / Hydraulic structure fields (Epicollect5 Q15-Q17)
  rawWaterOrigin: string;
  tankCapacityM3: string;
  benefitHouseholds: string;
  conditionStatus: string;
  // Common bottom fields (Epicollect5 Q30-Q32)
  usage: string;
  usageDesc: string;
  problem: string;
}

export const SUBTYPE_OPTIONS: Record<string, string[]> = {
  "บ่อน้ำตื้น/บ่อตอก/บ่อวง": ["บ่อน้ำตื้น", "บ่อตอก", "บ่อวง"],
  "บ่อบาดาล/บ่อโยก": ["บ่อบาดาล", "บ่อโยก"],
  "หนอง/บึง/กุด": ["หนอง", "บึง", "กุด"],
  "อาคารชลศาสตร์": [
    "ฝาย",
    "ประตูระบายน้ำ",
    "สถานีสูบน้ำไฟฟ้า",
    "ทำนบดิน",
    "ท่อระบายน้ำ",
    "คลองส่งน้ำ",
    "อื่นๆ",
  ],
  "สระน้ำ/บ่อน้ำ/แก้มลิง (มนุษย์สร้าง)": ["สระน้ำ", "บ่อน้ำ", "แก้มลิง"],
  "พรุ/ทะเลสาบ/บ่อน้ำ": ["พรุ", "ทะเลสาบ", "บ่อน้ำ"],
  "ลำห้วย/คลอง/ลำประโดง/ลำธาร/แม่น้ำ/เหมืองดิน": [
    "ลำห้วย",
    "คลอง",
    "ลำประโดง",
    "ลำธาร",
    "แม่น้ำ",
    "เหมืองดิน",
  ],
};

export const PUMP_TYPES = [
  "ปั๊มซับเมอร์ส",
  "ปั๊มมือโยก",
  "ปั๊มหอยโข่ง",
  "ปั๊มโซลาร์เซลล์",
  "ไม่มีเครื่องสูบ",
  "อื่นๆ",
];

export const RAW_WATER_ORIGINS = ["น้ำบาดาล", "น้ำผิวดิน", "น้ำบาดาลและน้ำผิวดิน"];

export const CONDITION_OPTIONS = ["ใช้งานได้ปกติ", "ชำรุดบางส่วน", "ชำรุดใช้งานไม่ได้"];

export const THAI_MONTHS = [
  "ตลอดทั้งปี",
  "ม.ค.",
  "ก.พ.",
  "มี.ค.",
  "เม.ย.",
  "พ.ค.",
  "มิ.ย.",
  "ก.ค.",
  "ส.ค.",
  "ก.ย.",
  "ต.ค.",
  "พ.ย.",
  "ธ.ค.",
];

export const USAGE_OPTIONS = [
  "การเกษตร",
  "อุปโภค บริโภค",
  "การเกษตร และอุปโภค บริโภค",
  "ไม่ได้ใช้ประโยชน์",
];

export const PROBLEM_CHIPS = [
  "ไม่มีปัญหา",
  "ปริมาณน้ำไม่เพียงพอ",
  "น้ำตื้นเขิน",
  "วัชพืชปกคลุม",
  "ระบบชำรุด",
  "น้ำเค็ม",
  "น้ำมีความขุ่น",
  "น้ำเน่าเสีย",
  "น้ำมีสี/มีกลิ่น",
];

interface Props {
  data: WaterSurveyData;
  onChange: (patch: Partial<WaterSurveyData>) => void;
  onDimensionChange: (field: "width" | "length" | "depth", value: string) => void;
}

export default function WaterTypeSurveyFields({
  data,
  onChange,
  onDimensionChange,
}: Props) {
  const wt = data.waterType;
  const subTypes = SUBTYPE_OPTIONS[wt] ?? [];

  const isShallowWell = wt === "บ่อน้ำตื้น/บ่อตอก/บ่อวง";
  const isBorehole = wt === "บ่อบาดาล/บ่อโยก";
  const isHydraulic = wt === "อาคารชลศาสตร์";
  const isWaterworks = wt === "ระบบประปาหมู่บ้าน";
  const isPumpStation = isHydraulic && data.subType === "สถานีสูบน้ำไฟฟ้า";
  const isWaterworksGroundwater =
    isWaterworks && (data.rawWaterOrigin === "" || data.rawWaterOrigin.includes("น้ำบาดาล"));

  const showDimensions =
    !isShallowWell && !isBorehole && !isWaterworks && !isPumpStation;
  const showPumpSchedule =
    isShallowWell || isBorehole || isPumpStation || isWaterworksGroundwater;

  const toggleMonth = (m: string) => {
    const cur = data.pumpingMonths || [];
    if (m === "ตลอดทั้งปี") {
      onChange({ pumpingMonths: cur.includes("ตลอดทั้งปี") ? [] : ["ตลอดทั้งปี"] });
      return;
    }
    const withoutAll = cur.filter((x) => x !== "ตลอดทั้งปี");
    const next = withoutAll.includes(m)
      ? withoutAll.filter((x) => x !== m)
      : [...withoutAll, m];
    onChange({ pumpingMonths: next });
  };

  const selectedProblems = (data.problem || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const toggleProblemChip = (chip: string) => {
    if (chip === "ไม่มีปัญหา") {
      onChange({ problem: selectedProblems.includes("ไม่มีปัญหา") ? "" : "ไม่มีปัญหา" });
      return;
    }
    const withoutNone = selectedProblems.filter((p) => p !== "ไม่มีปัญหา");
    const next = withoutNone.includes(chip)
      ? withoutNone.filter((p) => p !== chip)
      : [...withoutNone, chip];
    onChange({ problem: next.join(", ") });
  };

  return (
    <div className="space-y-4">
      {/* Sub-Type selector when waterType has sub-categories */}
      {subTypes.length > 0 && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
          <label className="block text-xs font-semibold text-navy-900">
            ลักษณะย่อยของ {wt}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {subTypes.map((st) => {
              const active = data.subType === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => onChange({ subType: st })}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                    active
                      ? "bg-navy-900 text-white border-navy-900"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {st}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* A. Surface water & non-pump hydraulic structures: W x L x D + Volume */}
      {showDimensions && (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              ขนาดและปริมาตรเก็บกัก (คำนวณปริมาตรอัตโนมัติ)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <FieldNum
                label="ความกว้าง (ม.)"
                value={data.width}
                onChange={(v) => onDimensionChange("width", v)}
              />
              <FieldNum
                label="ความยาว (ม.)"
                value={data.length}
                onChange={(v) => onDimensionChange("length", v)}
              />
              <FieldNum
                label={isHydraulic ? "ความลึก/สูง (ม.)" : "ความลึก (ม.)"}
                value={data.depth}
                onChange={(v) => onDimensionChange("depth", v)}
              />
              <FieldNum
                label="ปริมาตร (ลบ.ม.)"
                value={data.volume}
                onChange={(v) => onChange({ volume: v })}
                highlight
              />
            </div>
          </div>

          {isHydraulic && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                สภาพการใช้งานอาคารชลศาสตร์
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CONDITION_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChange({ conditionStatus: c })}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                      data.conditionStatus === c
                        ? "bg-hydro-600 text-white border-hydro-600"
                        : "bg-slate-50 text-slate-700 border-slate-200"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* B. Village Waterworks (ระบบประปาหมู่บ้าน) */}
      {isWaterworks && (
        <div className="rounded-xl bg-sky-50/60 border border-sky-200/80 p-3.5 space-y-3">
          <div className="text-xs font-bold text-navy-900">ข้อมูลระบบประปาหมู่บ้าน</div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              แหล่งน้ำต้นทุน
            </label>
            <div className="flex flex-wrap gap-1.5">
              {RAW_WATER_ORIGINS.map((origin) => (
                <button
                  key={origin}
                  type="button"
                  onClick={() => onChange({ rawWaterOrigin: origin })}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                    data.rawWaterOrigin === origin
                      ? "bg-hydro-600 text-white border-hydro-600"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  {origin}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <FieldNum
              label="ความจุหอถัง/ถังเก็บน้ำ (ลบ.ม.)"
              value={data.tankCapacityM3}
              onChange={(v) => onChange({ tankCapacityM3: v, volume: v })}
              highlight
            />
            <FieldNum
              label="ครัวเรือนที่ได้รับประโยชน์"
              value={data.benefitHouseholds}
              onChange={(v) => onChange({ benefitHouseholds: v })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              สภาพระบบประปา
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CONDITION_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onChange({ conditionStatus: c })}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                    data.conditionStatus === c
                      ? "bg-navy-900 text-white border-navy-900"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* C. Shallow Well specific fields (บ่อน้ำตื้น/บ่อตอก/บ่อวง) */}
      {isShallowWell && (
        <div className="rounded-xl bg-violet-50/60 border border-violet-200/80 p-3.5 space-y-3">
          <div className="text-xs font-bold text-navy-900">
            ขนาดบ่อน้ำตื้น / บ่อตอก / บ่อวง
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <FieldNum
              label="เส้นผ่านศูนย์กลางบ่อ (เมตร)"
              value={data.wellDiameterM}
              onChange={(v) => onChange({ wellDiameterM: v })}
            />
            <FieldNum
              label="ความลึกจากผิวน้ำ (เมตร)"
              value={data.depthFromWaterM}
              onChange={(v) => onChange({ depthFromWaterM: v })}
            />
          </div>
        </div>
      )}

      {/* D. Pump & Borehole Specs + Pumping Schedule (Shallow Well, Borehole, Pump Station, Groundwater Waterworks) */}
      {showPumpSchedule && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-3">
          <div className="text-xs font-bold text-navy-900">
            {isPumpStation
              ? "ข้อมูลเครื่องสูบน้ำและการสูบน้ำ (สถานีสูบน้ำไฟฟ้า)"
              : "ข้อมูลเครื่องสูบน้ำ ขนาดบ่อ และการใช้งานสูบน้ำ"}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              ชนิดเครื่องสูบ
            </label>
            <div className="flex flex-wrap gap-1.5">
              {PUMP_TYPES.map((pt) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => onChange({ pumpType: pt })}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
                    data.pumpType === pt
                      ? "bg-hydro-600 text-white border-hydro-600"
                      : "bg-white text-slate-700 border-slate-200"
                  }`}
                >
                  {pt}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <FieldNum
              label="ขนาดเครื่องสูบ (แรงม้า)"
              value={data.pumpHorsepower}
              onChange={(v) => onChange({ pumpHorsepower: v })}
            />
            {!isPumpStation && (
              <>
                <FieldNum
                  label="ขนาดบ่อ (นิ้ว)"
                  value={data.boreholeDiameterInch}
                  onChange={(v) => onChange({ boreholeDiameterInch: v })}
                />
                <FieldNum
                  label="ความลึกบ่อ (เมตร)"
                  value={data.wellDepthM}
                  onChange={(v) => onChange({ wellDepthM: v, depth: v })}
                />
              </>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              เดือนที่ใช้สูบน้ำ (เลือกได้มากกว่า 1 เดือน)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {THAI_MONTHS.map((m) => {
                const active = (data.pumpingMonths || []).includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleMonth(m)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                      active
                        ? "bg-navy-900 text-white border-navy-900"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <FieldNum
              label="ใช้สูบน้ำเฉลี่ยเดือนละ (วัน)"
              value={data.pumpingDaysPerMonth}
              onChange={(v) => onChange({ pumpingDaysPerMonth: v })}
            />
            <FieldNum
              label="ใช้สูบน้ำเฉลี่ยวันละ (ชั่วโมง)"
              value={data.pumpingHoursPerDay}
              onChange={(v) => onChange({ pumpingHoursPerDay: v })}
            />
          </div>

          {isPumpStation && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                สภาพการใช้งานสถานีสูบน้ำ
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CONDITION_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChange({ conditionStatus: c })}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                      data.conditionStatus === c
                        ? "bg-hydro-600 text-white border-hydro-600"
                        : "bg-white text-slate-700 border-slate-200"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* E. Common Bottom Questions (Exact Epicollect5 Order: Q30 -> Q31 -> Q32) */}
      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
          ลักษณะการใช้ประโยชน์
        </label>
        <div className="flex flex-wrap gap-1.5">
          {USAGE_OPTIONS.map((u) => (
            <button
              key={u}
              type="button"
              onClick={() => onChange({ usage: u })}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
                data.usage === u
                  ? "bg-hydro-600 text-white border-hydro-600"
                  : "bg-slate-50 text-slate-700 border-slate-200"
              }`}
            >
              {u}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          อธิบายลักษณะการใช้ประโยชน์
        </label>
        <input
          type="text"
          value={data.usageDesc}
          onChange={(e) => onChange({ usageDesc: e.target.value })}
          placeholder="เช่น ทำนาปลูกข้าว, ใช้ในครัวเรือน, สูบทำน้ำประปาหมู่บ้าน"
          className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm focus:border-hydro-600 focus:outline-none"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
          สถานการณ์ปัญหาปัจจุบัน (เลือกได้มากกว่า 1 ข้อ)
        </label>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {PROBLEM_CHIPS.map((chip) => {
            const active = selectedProblems.includes(chip);
            return (
              <button
                key={chip}
                type="button"
                onClick={() => toggleProblemChip(chip)}
                className={`px-2.5 py-1 rounded-xl text-xs font-medium border transition ${
                  active
                    ? chip === "ไม่มีปัญหา"
                      ? "bg-emerald-600 text-white border-emerald-600"
                      : "bg-amber-600 text-white border-amber-600"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {chip}
              </button>
            );
          })}
        </div>
        <textarea
          rows={2}
          value={data.problem}
          onChange={(e) => onChange({ problem: e.target.value })}
          placeholder="หรือพิมพ์รายละเอียดสถานการณ์ปัญหาเพิ่มเติม..."
          className="w-full p-3 rounded-xl border border-slate-200 text-sm focus:border-hydro-600 focus:outline-none"
        />
      </div>
    </div>
  );
}

function FieldNum({
  label,
  value,
  onChange,
  highlight = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  highlight?: boolean;
}) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{label}</label>
      <input
        type="number"
        step="any"
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="0"
        className={`w-full h-10 px-2.5 rounded-xl border text-sm tabular-nums focus:outline-none ${
          highlight
            ? "border-hydro-300 bg-hydro-50/40 font-bold text-navy-900 focus:border-hydro-600"
            : "border-slate-200 bg-white focus:border-hydro-600"
        }`}
      />
    </div>
  );
}
