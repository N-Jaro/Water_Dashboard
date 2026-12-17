import { Minus, Plus, Check } from "lucide-react";

export interface WaterSurveyData {
  waterType: string;
  subType: string;
  width: string;
  length: string;
  depth: string;
  volume: string;
  // Well / Borehole / Pump fields (Epicollect5 exact)
  wellDiameterM: string;
  depthFromWaterM: string;
  pumpType: string;
  pumpTypeOther: string;
  pumpHorsepower: string;
  boreholeDiameterInch: string;
  wellDepthM: string;
  pumpingMonths: string[];
  pumpingDaysPerMonth: string;
  pumpingHoursPerDay: string;
  // Village waterworks / Hydraulic structure fields
  rawWaterOrigin: string;
  tankCapacityM3: string;
  benefitHouseholds: string;
  conditionStatus: string;
  // Common bottom fields (Epicollect5 Q30-Q32)
  usage: string;
  usageDesc: string;
  problem: string;
  problemOther: string;
}

export const SUBTYPE_OPTIONS: Record<string, string[]> = {
  "บ่อน้ำตื้น/บ่อตอก/บ่อวง": ["บ่อตื้น", "บ่อตอก", "บ่อวง"],
  "บ่อบาดาล/บ่อโยก": ["บ่อบาดาล", "บ่อโยก"],
  "หนอง/บึง/กุด": ["หนอง", "บึง", "กุด"],
  "อาคารชลศาสตร์": [
    "ฝาย",
    "ทำนบดิน",
    "ประตูระบายน้ำ (ปตร.)",
    "สถานีสูบน้ำไฟฟ้า",
    "สถานีสูบน้ำพลังงานแสงอาทิตย์",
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
  "ปั๊มแรงเหวี่ยง",
  "ปั๊มชัก",
  "ปั๊มมือโยก",
  "อื่นๆ",
];

export const RAW_WATER_ORIGINS = ["น้ำบาดาล", "น้ำผิวดิน", "น้ำบาดาลและน้ำผิวดิน"];

export const CONDITION_OPTIONS = ["ใช้งานได้ปกติ", "ชำรุดบางส่วน", "ชำรุดใช้งานไม่ได้"];

export const THAI_MONTHS = [
  "ตลอดทั้งปี",
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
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
  "น้ำเน่าเสีย",
  "วัชพืชปกคลุม",
  "น้ำเค็ม",
  "น้ำมีสี",
  "น้ำมีกลิ่น",
  "น้ำมีความขุ่น",
  "ระบบชำรุด",
  "วัชพืชอุดตัน",
  "อื่นๆ",
];

/**
 * Matches Epicollect5 branching: สถานีสูบน้ำไฟฟ้า and สถานีสูบน้ำพลังงานแสงอาทิตย์
 * jump straight from subtype -> usage -> problem -> photo -> GPS (skipping dimensions/well step).
 */
export function isPumpStationSubType(waterType: string, subType: string): boolean {
  return (
    waterType === "อาคารชลศาสตร์" &&
    (subType === "สถานีสูบน้ำไฟฟ้า" || subType === "สถานีสูบน้ำพลังงานแสงอาทิตย์")
  );
}

export function hasWaterSpecStep(waterType: string, subType: string): boolean {
  if (!waterType) return true;
  return !isPumpStationSubType(waterType, subType);
}

/**
 * Thumb-friendly Epicollect5-style numeric stepper (- [ value ] +) with direct decimal typing.
 */
export function StepperNumberInput({
  label,
  value,
  onChange,
  required = false,
  highlight = false,
  step = 1,
  min = 0,
  placeholder = "0",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  highlight?: boolean;
  step?: number;
  min?: number;
  placeholder?: string;
}) {
  const adjust = (delta: number) => {
    const cur = value === "" ? 0 : Number(value);
    if (!Number.isFinite(cur)) {
      onChange(String(Math.max(min, delta)));
      return;
    }
    const next = Math.max(min, Math.round((cur + delta) * 100) / 100);
    onChange(String(next));
  };

  return (
    <div>
      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
        {label} {required && <span className="text-rose-600">*</span>}
      </label>
      <div
        className={`flex items-stretch rounded-xl border overflow-hidden ${
          highlight
            ? "border-hydro-300 bg-hydro-50/40"
            : "border-slate-300 bg-white"
        }`}
      >
        <button
          type="button"
          onClick={() => adjust(-step)}
          className="w-11 shrink-0 flex items-center justify-center bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border-r border-slate-200 text-slate-700"
          aria-label={`ลด ${label}`}
        >
          <Minus className="w-4 h-4" />
        </button>
        <input
          type="number"
          step="any"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`w-full h-11 px-2 text-center text-sm tabular-nums bg-transparent focus:outline-none ${
            highlight ? "font-bold text-navy-900" : "font-medium text-slate-900"
          }`}
        />
        <button
          type="button"
          onClick={() => adjust(step)}
          className="w-11 shrink-0 flex items-center justify-center bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border-l border-slate-200 text-slate-700"
          aria-label={`เพิ่ม ${label}`}
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

/**
 * Step 2 for WATER_SOURCE: Dynamic type-specific specifications
 * (Dimensions W×L×D, Shallow Well, Borehole, Hydraulic Structure, or Village Waterworks)
 */
export function WaterTypeSpecStep({
  data,
  onChange,
  onDimensionChange,
}: {
  data: WaterSurveyData;
  onChange: (patch: Partial<WaterSurveyData>) => void;
  onDimensionChange: (field: "width" | "length" | "depth", value: string) => void;
}) {
  const wt = data.waterType;
  const isShallowWell = wt === "บ่อน้ำตื้น/บ่อตอก/บ่อวง";
  const isBorehole = wt === "บ่อบาดาล/บ่อโยก";
  const isHydraulic = wt === "อาคารชลศาสตร์";
  const isWaterworks = wt === "ระบบประปาหมู่บ้าน";
  const isWaterworksGroundwater =
    isWaterworks && (data.rawWaterOrigin === "" || data.rawWaterOrigin.includes("น้ำบาดาล"));

  const showDimensions = !isShallowWell && !isBorehole && !isWaterworks;
  const showPumpSchedule = isShallowWell || isBorehole || isWaterworksGroundwater;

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

  return (
    <div className="space-y-4">
      {/* A. Surface water & non-pump hydraulic structures: W × L × D + Volume */}
      {showDimensions && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 shadow-card">
          <div>
            <h2 className="text-sm font-bold text-navy-900">
              ขนาดของแหล่งน้ำ ({data.subType || wt})
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              กรอกกว้าง × ยาว × ลึก ระบบจะคำนวณปริมาตรกักเก็บ (ลบ.ม.) ให้อัตโนมัติ
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <StepperNumberInput
              label="ขนาดความกว้าง (เมตร)"
              value={data.width}
              onChange={(v) => onDimensionChange("width", v)}
            />
            <StepperNumberInput
              label="ขนาดความยาว (เมตร)"
              value={data.length}
              onChange={(v) => onDimensionChange("length", v)}
            />
            <StepperNumberInput
              label={isHydraulic ? "ขนาดความลึก / ความสูง (เมตร)" : "ขนาดความลึก (เมตร)"}
              value={data.depth}
              onChange={(v) => onDimensionChange("depth", v)}
            />
            <StepperNumberInput
              label="ปริมาตรเก็บกักโดยประมาณ (ลบ.ม.)"
              value={data.volume}
              onChange={(v) => onChange({ volume: v })}
              highlight
            />
          </div>

          {isHydraulic && (
            <div className="pt-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                สภาพการใช้งานอาคารชลศาสตร์
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CONDITION_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => onChange({ conditionStatus: c })}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border transition ${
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
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 shadow-card">
          <h2 className="text-sm font-bold text-navy-900">ข้อมูลระบบประปาหมู่บ้าน</h2>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              แหล่งน้ำต้นทุน <span className="text-rose-600">*</span>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {RAW_WATER_ORIGINS.map((origin) => (
                <button
                  key={origin}
                  type="button"
                  onClick={() => onChange({ rawWaterOrigin: origin })}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${
                    data.rawWaterOrigin === origin
                      ? "bg-hydro-600 text-white border-hydro-600"
                      : "bg-slate-50 text-slate-700 border-slate-200"
                  }`}
                >
                  {origin}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <StepperNumberInput
              label="ความจุหอถัง / ถังเก็บน้ำ (ลบ.ม.)"
              value={data.tankCapacityM3}
              onChange={(v) => onChange({ tankCapacityM3: v, volume: v })}
              highlight
            />
            <StepperNumberInput
              label="จำนวนครัวเรือนที่ได้รับประโยชน์"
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
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                    data.conditionStatus === c
                      ? "bg-navy-900 text-white border-navy-900"
                      : "bg-slate-50 text-slate-700 border-slate-200"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* C. Shallow Well specific fields (บ่อตื้น / บ่อตอก / บ่อวง) */}
      {isShallowWell && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
          <h2 className="text-sm font-bold text-navy-900">
            ขนาดบ่อน้ำ ({data.subType || "บ่อตื้น/บ่อตอก/บ่อวง"})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <StepperNumberInput
              label="เส้นผ่านศูนย์กลางบ่อ (เมตร)"
              value={data.wellDiameterM}
              onChange={(v) => onChange({ wellDiameterM: v })}
              step={0.5}
            />
            <StepperNumberInput
              label="ความลึกจากผิวน้ำ (เมตร)"
              value={data.depthFromWaterM}
              onChange={(v) => onChange({ depthFromWaterM: v })}
            />
          </div>
        </div>
      )}

      {/* D. Pump & Borehole Specs + Pumping Schedule (Epicollect5 exact) */}
      {showPumpSchedule && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 shadow-card">
          <h2 className="text-sm font-bold text-navy-900">
            ข้อมูลเครื่องสูบน้ำ ขนาดบ่อ และการใช้สูบน้ำ
          </h2>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              ชนิดของเครื่องสูบ
            </label>
            <div className="space-y-1.5">
              {PUMP_TYPES.map((pt) => {
                const active = data.pumpType === pt;
                return (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => onChange({ pumpType: pt })}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition ${
                      active
                        ? "bg-hydro-50 border-hydro-600 text-navy-900"
                        : "bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span>{pt}</span>
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        active ? "border-hydro-600 bg-hydro-600" : "border-slate-300 bg-white"
                      }`}
                    >
                      {active && <span className="w-2 h-2 rounded-full bg-white" />}
                    </span>
                  </button>
                );
              })}
            </div>
            {data.pumpType === "อื่นๆ" && (
              <input
                type="text"
                value={data.pumpTypeOther}
                onChange={(e) => onChange({ pumpTypeOther: e.target.value })}
                placeholder="ระบุชนิดเครื่องสูบเพิ่มเติม..."
                className="mt-2 w-full h-10 px-3 rounded-xl border border-slate-300 text-sm focus:border-hydro-600 focus:outline-none"
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <StepperNumberInput
              label="ขนาดเครื่องสูบ (แรงม้า)"
              value={data.pumpHorsepower}
              onChange={(v) => onChange({ pumpHorsepower: v })}
              step={0.5}
            />
            <StepperNumberInput
              label="ขนาดบ่อ (นิ้ว)"
              value={data.boreholeDiameterInch}
              onChange={(v) => onChange({ boreholeDiameterInch: v })}
              required={isShallowWell || isBorehole}
            />
            <StepperNumberInput
              label="ความลึกบ่อ (เมตร)"
              value={data.wellDepthM}
              onChange={(v) => onChange({ wellDepthM: v, depth: v })}
              required={isShallowWell || isBorehole}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              เดือนที่ใช้สูบน้ำ (เลือกได้มากกว่า 1 ข้อ){" "}
              {(isShallowWell || isBorehole) && <span className="text-rose-600">*</span>}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {THAI_MONTHS.map((m) => {
                const active = (data.pumpingMonths || []).includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleMonth(m)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                      active
                        ? "bg-navy-900 text-white border-navy-900"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {m}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <StepperNumberInput
              label="ใช้สูบน้ำเฉลี่ยเดือนละกี่วัน"
              value={data.pumpingDaysPerMonth}
              onChange={(v) => onChange({ pumpingDaysPerMonth: v })}
              required={isShallowWell || isBorehole}
            />
            <StepperNumberInput
              label="ใช้สูบน้ำเฉลี่ยวันละ (ชั่วโมง)"
              value={data.pumpingHoursPerDay}
              onChange={(v) => onChange({ pumpingHoursPerDay: v })}
              required={isShallowWell || isBorehole}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Step 3 for WATER_SOURCE (or Step 2 for Pumping Stations):
 * Usage + Usage Description + Exact 12-checkbox Problem Status
 */
export function WaterUsageProblemStep({
  data,
  onChange,
}: {
  data: WaterSurveyData;
  onChange: (patch: Partial<WaterSurveyData>) => void;
}) {
  const selectedProblems = (data.problem || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const toggleProblemChip = (chip: string) => {
    if (chip === "ไม่มีปัญหา") {
      onChange({
        problem: selectedProblems.includes("ไม่มีปัญหา") ? "" : "ไม่มีปัญหา",
        problemOther: "",
      });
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
      {/* ลักษณะการใช้ประโยชน์ */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
        <div>
          <h2 className="text-sm font-bold text-navy-900">
            ลักษณะการใช้ประโยชน์ <span className="text-rose-600">*</span>
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5">เลือก 1 ข้อที่ตรงกับการใช้งานหลัก</p>
        </div>

        <div className="space-y-1.5">
          {USAGE_OPTIONS.map((u) => {
            const active = data.usage === u;
            return (
              <button
                key={u}
                type="button"
                onClick={() => onChange({ usage: u })}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition ${
                  active
                    ? "bg-hydro-50 border-hydro-600 text-navy-900"
                    : "bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span>{u}</span>
                <span
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                    active ? "border-hydro-600 bg-hydro-600" : "border-slate-300 bg-white"
                  }`}
                >
                  {active && <span className="w-2 h-2 rounded-full bg-white" />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="pt-1">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            อธิบายลักษณะการใช้ประโยชน์ (เช่น ปลูกอ้อย ทำนา ใช้ในครัวเรือน)
          </label>
          <input
            type="text"
            value={data.usageDesc}
            onChange={(e) => onChange({ usageDesc: e.target.value })}
            placeholder="พิมพ์คำอธิบายเพิ่มเติม..."
            className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:border-hydro-600 focus:outline-none"
          />
        </div>
      </div>

      {/* สถานการณ์ปัญหาปัจจุบันที่พบ (12 checkboxes exact from Epicollect5) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
        <div>
          <h2 className="text-sm font-bold text-navy-900">
            สถานการณ์ปัญหาปัจจุบันที่พบ (เลือกได้มากกว่า 1 ข้อ){" "}
            <span className="text-rose-600">*</span>
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {PROBLEM_CHIPS.map((chip) => {
            const active = selectedProblems.includes(chip);
            const isNone = chip === "ไม่มีปัญหา";
            return (
              <button
                key={chip}
                type="button"
                onClick={() => toggleProblemChip(chip)}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition ${
                  active
                    ? isNone
                      ? "bg-emerald-50 border-emerald-500 text-emerald-900"
                      : "bg-amber-50 border-amber-500 text-amber-950"
                    : "bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span>{chip}</span>
                <span
                  className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 ${
                    active
                      ? isNone
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-amber-600 bg-amber-600 text-white"
                      : "border-slate-300 bg-white"
                  }`}
                >
                  {active && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </span>
              </button>
            );
          })}
        </div>

        {selectedProblems.includes("อื่นๆ") && (
          <input
            type="text"
            value={data.problemOther}
            onChange={(e) => onChange({ problemOther: e.target.value })}
            placeholder="ระบุสถานการณ์ปัญหาอื่นๆ เพิ่มเติม..."
            className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm focus:border-hydro-600 focus:outline-none"
          />
        )}
      </div>
    </div>
  );
}
