import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  BookOpen,
  Camera,
  Upload,
  MapPin,
  Droplets,
  AlertTriangle,
  FolderKanban,
  ClipboardList,
  PlusCircle,
  Database,
  LogOut,
  CheckCircle2,
  Clock,
  XCircle,
  RotateCcw,
  Send,
  Pencil,
  Search,
  Loader2,
  Smartphone,
  Trash2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  adminLogin,
  createFieldSubmission,
  fetchAdminMe,
  fetchFieldContext,
  fetchFieldPublished,
  fetchFieldSubmissions,
  fetchTambonsList,
  getAdminToken,
  setAdminToken,
  updateFieldSubmission,
  uploadFieldPhoto,
  type AdminUser,
  type FieldContextResponse,
  type FieldPublishedResponse,
  type FieldSubmissionItem,
  type TambonListItem,
} from "../services/apiService";
import { compressPhotoFile } from "../lib/imageCompress";
import GpsPinPicker from "../components/Map/GpsPinPicker";
import InstallAppPrompt from "../components/Field/InstallAppPrompt";
import {
  SUBTYPE_OPTIONS,
  WaterTypeSpecStep,
  WaterUsageProblemStep,
  hasWaterSpecStep,
} from "../components/Field/WaterTypeSurveyFields";
import {
  formatNumber,
  getWaterTypeColor,
  getWaterTypeShortLabel,
} from "../lib/format";

type FieldTab = "collect" | "submissions" | "published";
type EntityType = "WATER_SOURCE" | "WATER_PROBLEM" | "PROJECT";

const DRAFT_KEY = "water_field_draft_v2";

const EMPTY_FORM = {
  // Water source
  waterName: "",
  waterType: "",
  subType: "",
  mooNo: "",
  village: "",
  width: "",
  length: "",
  depth: "",
  volume: "",
  // Epicollect5 dynamic well / borehole / pump / waterworks fields
  wellDiameterM: "",
  depthFromWaterM: "",
  pumpType: "",
  pumpTypeOther: "",
  pumpHorsepower: "",
  boreholeDiameterInch: "",
  wellDepthM: "",
  pumpingMonths: [] as string[],
  pumpingDaysPerMonth: "",
  pumpingHoursPerDay: "",
  rawWaterOrigin: "",
  tankCapacityM3: "",
  benefitHouseholds: "",
  conditionStatus: "",
  usage: "",
  usageDesc: "",
  problem: "",
  problemOther: "",
  // Water problem
  category: "น้ำเพื่อการผลิต",
  desc: "",
  affectedHouseholds: "",
  affectedAreaRai: "",
  occurrencePeriod: "",
  // Project
  projectName: "",
  projectDetail: "",
  strategy: "",
  budgetYear: "2569",
  budgetAmount: "",
  expectedBenefit: "",
  responsibleAgency: "",
  supportingAgency: "",
  waterSourceName: "",
};

export default function FieldPortal() {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);

  const [ctx, setCtx] = useState<FieldContextResponse | null>(null);
  const [adminSelectedSubId, setAdminSelectedSubId] = useState<number | undefined>(undefined);
  const [allTambons, setAllTambons] = useState<TambonListItem[]>([]);
  const [ctxError, setCtxError] = useState<string | null>(null);

  const [tab, setTab] = useState<FieldTab>("collect");
  const [entityType, setEntityType] = useState<EntityType>("WATER_SOURCE");
  const [actionType, setActionType] = useState<"CREATE" | "UPDATE">("CREATE");
  const [targetRecordId, setTargetRecordId] = useState<number | null>(null);
  const [revisingSubmission, setRevisingSubmission] = useState<FieldSubmissionItem | null>(null);

  const [form, setForm] = useState(EMPTY_FORM);
  const [customVillageMode, setCustomVillageMode] = useState(false);
  const [wizardStep, setWizardStep] = useState(0);
  const [formStarted, setFormStarted] = useState(false);
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string>("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string>("");

  const [submissions, setSubmissions] = useState<FieldSubmissionItem[]>([]);
  const [subFilter, setSubFilter] = useState<string>("");
  const [published, setPublished] = useState<FieldPublishedResponse | null>(null);
  const [pubType, setPubType] = useState<EntityType>("WATER_SOURCE");
  const [pubSearch, setPubSearch] = useState("");
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const notify = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  // Restore saved local draft on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d.form) setForm({ ...EMPTY_FORM, ...d.form });
      if (d.entityType) setEntityType(d.entityType);
      if (d.lat != null) setLat(d.lat);
      if (d.lng != null) setLng(d.lng);
      if (d.photoPath) setPhotoPath(d.photoPath);
      if (d.photoUrl) setPhotoUrl(d.photoUrl);
    } catch {
      // ignore corrupted draft
    }
  }, []);

  // Auto-save local draft when collecting a new entry
  useEffect(() => {
    if (revisingSubmission || actionType === "UPDATE") return;
    const hasInput =
      form.waterName || form.desc || form.projectName || photoPath || lat != null;
    if (!hasInput) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({ entityType, form, lat, lng, photoPath, photoUrl }),
        );
        setDraftSavedAt(new Date().toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" }));
      } catch {
        // ignore storage quota
      }
    }, 500);
    return () => clearTimeout(t);
  }, [entityType, form, lat, lng, photoPath, photoUrl, revisingSubmission, actionType]);

  // Verify existing session
  useEffect(() => {
    const token = getAdminToken();
    if (!token) {
      setAuthChecked(true);
      return;
    }
    fetchAdminMe()
      .then((res) => setUser(res.user))
      .catch(() => setAdminToken(null))
      .finally(() => setAuthChecked(true));
  }, []);

  const loadContext = (subId?: number) => {
    setCtxError(null);
    fetchFieldContext(subId)
      .then((data) => {
        setCtx(data);
        if (!form.waterType && data.waterTypes.length > 0) {
          const firstType = data.waterTypes[0];
          setForm((prev) => ({
            ...prev,
            waterType: prev.waterType || firstType,
            subType: prev.subType || SUBTYPE_OPTIONS[prev.waterType || firstType]?.[0] || "",
            strategy: prev.strategy || data.strategies[0] || "",
          }));
        }
      })
      .catch((err) => setCtxError(err instanceof Error ? err.message : "โหลดข้อมูลตำบลไม่สำเร็จ"));
  };

  const loadSubmissions = (subId?: number) => {
    fetchFieldSubmissions({ subdistrictId: subId })
      .then((res) => setSubmissions(res.items))
      .catch(console.error);
  };

  const loadPublished = (subId?: number) => {
    fetchFieldPublished(subId).then(setPublished).catch(console.error);
  };

  useEffect(() => {
    if (!user) return;
    loadContext(adminSelectedSubId);
    loadSubmissions(adminSelectedSubId);
    loadPublished(adminSelectedSubId);
    if (user.role === "ADMIN" && allTambons.length === 0) {
      fetchTambonsList({}).then((res) => setAllTambons(res.items)).catch(console.error);
    }
  }, [user, adminSelectedSubId]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError(null);
    try {
      const res = await adminLogin(username, password);
      setAdminToken(res.token);
      setUser(res.user);
      setPassword("");
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "เข้าสู่ระบบไม่สำเร็จ");
    } finally {
      setLoginBusy(false);
    }
  };

  const resetForm = () => {
    const firstType = ctx?.waterTypes[0] || "";
    setForm({
      ...EMPTY_FORM,
      waterType: firstType,
      subType: SUBTYPE_OPTIONS[firstType]?.[0] || "",
      strategy: ctx?.strategies[0] || "",
    });
    setLat(null);
    setLng(null);
    setPhotoPath(null);
    setPhotoUrl("");
    setActionType("CREATE");
    setTargetRecordId(null);
    setRevisingSubmission(null);
    setCustomVillageMode(false);
    setWizardStep(0);
    setFormStarted(false);
    setDraftSavedAt("");
    localStorage.removeItem(DRAFT_KEY);
  };

  const handlePhotoSelected = async (rawFile: File | undefined) => {
    if (!rawFile) return;
    setPhotoBusy(true);
    try {
      const compressed = await compressPhotoFile(rawFile);
      const uploaded = await uploadFieldPhoto(compressed);
      setPhotoPath(uploaded.photoPath);
      setPhotoUrl(uploaded.photoUrl);
      notify("ok", "อัปโหลดภาพถ่ายเรียบร้อยแล้ว");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "อัปโหลดภาพไม่สำเร็จ");
    } finally {
      setPhotoBusy(false);
    }
  };

  // Auto-calculate volume when W × L × D change
  const updateDimension = (field: "width" | "length" | "depth", value: string) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      const w = Number(next.width);
      const l = Number(next.length);
      const d = Number(next.depth);
      if (w > 0 && l > 0 && d > 0) {
        next.volume = String(Math.round(w * l * d));
      }
      return next;
    });
  };

  const buildPayload = (): Record<string, unknown> => {
    if (entityType === "WATER_SOURCE") {
      const resolvedPumpType =
        form.pumpType === "อื่นๆ" && form.pumpTypeOther.trim()
          ? `อื่นๆ (${form.pumpTypeOther.trim()})`
          : form.pumpType.trim() || null;
      const resolvedProblem =
        form.problem.includes("อื่นๆ") && form.problemOther.trim()
          ? form.problem.replace("อื่นๆ", `อื่นๆ (${form.problemOther.trim()})`)
          : form.problem.trim();
      return {
        waterName: form.waterName.trim(),
        waterType: form.waterType,
        subType: form.subType.trim() || null,
        mooNo: form.mooNo ? Number(form.mooNo) : null,
        village: form.village.trim(),
        width: form.width ? Number(form.width) : null,
        length: form.length ? Number(form.length) : null,
        depth: form.depth ? Number(form.depth) : null,
        volume: form.volume ? Number(form.volume) : 0,
        wellDiameterM: form.wellDiameterM ? Number(form.wellDiameterM) : null,
        depthFromWaterM: form.depthFromWaterM ? Number(form.depthFromWaterM) : null,
        pumpType: resolvedPumpType,
        pumpHorsepower: form.pumpHorsepower ? Number(form.pumpHorsepower) : null,
        boreholeDiameterInch: form.boreholeDiameterInch ? Number(form.boreholeDiameterInch) : null,
        wellDepthM: form.wellDepthM ? Number(form.wellDepthM) : null,
        pumpingMonths: Array.isArray(form.pumpingMonths) ? form.pumpingMonths : [],
        pumpingDaysPerMonth: form.pumpingDaysPerMonth ? Number(form.pumpingDaysPerMonth) : null,
        pumpingHoursPerDay: form.pumpingHoursPerDay ? Number(form.pumpingHoursPerDay) : null,
        rawWaterOrigin: form.rawWaterOrigin.trim() || null,
        tankCapacityM3: form.tankCapacityM3 ? Number(form.tankCapacityM3) : null,
        benefitHouseholds: form.benefitHouseholds ? Number(form.benefitHouseholds) : null,
        conditionStatus: form.conditionStatus.trim() || null,
        usage: form.usage.trim(),
        usageDesc: form.usageDesc.trim(),
        problem: resolvedProblem,
      };
    }
    if (entityType === "WATER_PROBLEM") {
      return {
        category: form.category,
        desc: form.desc.trim(),
        mooNo: form.mooNo ? Number(form.mooNo) : null,
        village: form.village.trim(),
        affectedHouseholds: form.affectedHouseholds ? Number(form.affectedHouseholds) : 0,
        affectedAreaRai: form.affectedAreaRai ? Number(form.affectedAreaRai) : 0,
        occurrencePeriod: form.occurrencePeriod.trim(),
      };
    }
    return {
      projectName: form.projectName.trim(),
      projectDetail: form.projectDetail.trim(),
      strategy: form.strategy,
      budgetYear: form.budgetYear ? Number(form.budgetYear) : null,
      budgetAmount: form.budgetAmount ? Number(form.budgetAmount) : 0,
      expectedBenefit: form.expectedBenefit.trim(),
      responsibleAgency: form.responsibleAgency.trim(),
      supportingAgency: form.supportingAgency.trim(),
      villageNo: form.mooNo,
      villageName: form.village.trim(),
      waterSourceName: form.waterSourceName.trim(),
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLastStep) return;
    if (entityType === "WATER_SOURCE") {
      if (!form.waterName.trim()) {
        setWizardStep(0);
        notify("err", "กรุณาระบุชื่อแหล่งน้ำ");
        return;
      }
      if (!form.waterType) {
        setWizardStep(0);
        notify("err", "กรุณาเลือกประเภทแหล่งน้ำ");
        return;
      }
      if (!form.usage.trim()) {
        setWizardStep(hasWaterSpecStep(form.waterType, form.subType) ? 2 : 1);
        notify("err", "กรุณาเลือกลักษณะการใช้ประโยชน์");
        return;
      }
      if (!form.problem.trim()) {
        setWizardStep(hasWaterSpecStep(form.waterType, form.subType) ? 2 : 1);
        notify("err", "กรุณาเลือกสถานการณ์ปัญหาปัจจุบันอย่างน้อย 1 ข้อ");
        return;
      }
    }
    if (entityType === "WATER_PROBLEM" && !form.desc.trim()) {
      setWizardStep(0);
      notify("err", "กรุณาระบุรายละเอียดพื้นที่ประสบปัญหา");
      return;
    }
    if (entityType === "PROJECT" && !form.projectName.trim()) {
      setWizardStep(0);
      notify("err", "กรุณาระบุชื่อโครงการ");
      return;
    }
    if (lat == null || lng == null) {
      notify("err", "กรุณาปักหมุดหรือจับพิกัดตำแหน่ง GPS ก่อนส่งข้อมูล");
      return;
    }

    setSubmitBusy(true);
    try {
      const payload = buildPayload();
      if (revisingSubmission) {
        await updateFieldSubmission(revisingSubmission.id, {
          photoPath,
          lat,
          lng,
          payload,
          note: "แก้ไขตามคำแนะนำผู้ดูแลและส่งตรวจสอบใหม่",
        });
        notify("ok", "ส่งข้อมูลที่แก้ไขกลับให้ผู้ดูแลระบบตรวจสอบเรียบร้อยแล้ว");
      } else {
        await createFieldSubmission({
          entityType,
          actionType,
          targetRecordId,
          subdistrictId: ctx?.tambon.id,
          photoPath,
          lat,
          lng,
          payload,
        });
        notify("ok", "ส่งข้อมูลสำเร็จ! รอผู้ดูแลระบบตรวจสอบก่อนเผยแพร่");
      }
      resetForm();
      loadContext(adminSelectedSubId);
      loadSubmissions(adminSelectedSubId);
      setTab("submissions");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "ส่งข้อมูลไม่สำเร็จ");
    } finally {
      setSubmitBusy(false);
    }
  };

  const startRevision = (sub: FieldSubmissionItem) => {
    const p = sub.payload || {};
    setRevisingSubmission(sub);
    setEntityType(sub.entityType);
    setActionType(sub.actionType);
    setTargetRecordId(sub.targetRecordId);
    setLat(sub.lat);
    setLng(sub.lng);
    setPhotoPath(sub.photoPath);
    setPhotoUrl(sub.photoUrl);
    setForm({
      ...EMPTY_FORM,
      waterName: String(p.waterName || p.name || ""),
      waterType: String(p.waterType || p.type || ctx?.waterTypes[0] || ""),
      subType: String(p.subType || ""),
      mooNo: p.mooNo != null ? String(p.mooNo) : String(p.villageNo || ""),
      village: String(p.village || p.villageName || ""),
      width: p.width != null ? String(p.width) : "",
      length: p.length != null ? String(p.length) : "",
      depth: p.depth != null ? String(p.depth) : "",
      volume: p.volume != null ? String(p.volume) : "",
      wellDiameterM: p.wellDiameterM != null ? String(p.wellDiameterM) : "",
      depthFromWaterM: p.depthFromWaterM != null ? String(p.depthFromWaterM) : "",
      pumpType: String(p.pumpType || ""),
      pumpHorsepower: p.pumpHorsepower != null ? String(p.pumpHorsepower) : "",
      boreholeDiameterInch: p.boreholeDiameterInch != null ? String(p.boreholeDiameterInch) : "",
      wellDepthM: p.wellDepthM != null ? String(p.wellDepthM) : "",
      pumpingMonths: Array.isArray(p.pumpingMonths) ? p.pumpingMonths.map(String) : [],
      pumpingDaysPerMonth: p.pumpingDaysPerMonth != null ? String(p.pumpingDaysPerMonth) : "",
      pumpingHoursPerDay: p.pumpingHoursPerDay != null ? String(p.pumpingHoursPerDay) : "",
      rawWaterOrigin: String(p.rawWaterOrigin || ""),
      tankCapacityM3: p.tankCapacityM3 != null ? String(p.tankCapacityM3) : "",
      benefitHouseholds: p.benefitHouseholds != null ? String(p.benefitHouseholds) : "",
      conditionStatus: String(p.conditionStatus || ""),
      usage: String(p.usage || ""),
      usageDesc: String(p.usageDesc || ""),
      problem: String(p.problem || ""),
      category: String(p.category || "น้ำเพื่อการผลิต"),
      desc: String(p.desc || ""),
      affectedHouseholds: p.affectedHouseholds != null ? String(p.affectedHouseholds) : "",
      affectedAreaRai: p.affectedAreaRai != null ? String(p.affectedAreaRai) : "",
      occurrencePeriod: String(p.occurrencePeriod || ""),
      projectName: String(p.projectName || ""),
      projectDetail: String(p.projectDetail || ""),
      strategy: String(p.strategy || ctx?.strategies[0] || ""),
      budgetYear: p.budgetYear != null ? String(p.budgetYear) : "2569",
      budgetAmount: p.budgetAmount != null ? String(p.budgetAmount) : "",
      expectedBenefit: String(p.expectedBenefit || ""),
      responsibleAgency: String(p.responsibleAgency || ""),
      supportingAgency: String(p.supportingAgency || ""),
      waterSourceName: String(p.waterSourceName || ""),
    });
    setTab("collect");
    setWizardStep(0);
    setFormStarted(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const startEditPublishedWater = (w: FieldPublishedResponse["waterSources"][number]) => {
    setRevisingSubmission(null);
    setEntityType("WATER_SOURCE");
    setActionType("UPDATE");
    setTargetRecordId(w.id);
    setLat(w.lat);
    setLng(w.lng);
    setPhotoPath(null);
    setPhotoUrl(w.image || "");
    setForm({
      ...EMPTY_FORM,
      waterName: w.name,
      waterType: w.type || ctx?.waterTypes[0] || "",
      mooNo: w.mooNo != null ? String(w.mooNo) : "",
      village: w.village,
      width: w.width ? String(w.width) : "",
      length: w.length ? String(w.length) : "",
      depth: w.depth ? String(w.depth) : "",
      volume: w.volume ? String(w.volume) : "",
      usage: w.usage,
      usageDesc: w.usageDesc,
      problem: w.problem,
    });
    setTab("collect");
    setWizardStep(0);
    setFormStarted(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const startEditPublishedProblem = (p: FieldPublishedResponse["waterProblems"][number]) => {
    setRevisingSubmission(null);
    setEntityType("WATER_PROBLEM");
    setActionType("UPDATE");
    setTargetRecordId(p.id);
    setLat(p.lat);
    setLng(p.lng);
    setPhotoPath(null);
    setPhotoUrl("");
    setForm({
      ...EMPTY_FORM,
      category: p.category,
      desc: p.desc,
      mooNo: p.mooNo != null ? String(p.mooNo) : "",
      village: p.village,
      affectedHouseholds: String(p.affectedHouseholds || ""),
      affectedAreaRai: String(p.affectedAreaRai || ""),
      occurrencePeriod: p.occurrencePeriod,
    });
    setTab("collect");
    setWizardStep(0);
    setFormStarted(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const startEditPublishedProject = (p: FieldPublishedResponse["projects"][number]) => {
    setRevisingSubmission(null);
    setEntityType("PROJECT");
    setActionType("UPDATE");
    setTargetRecordId(p.id);
    setLat(p.lat);
    setLng(p.lng);
    setPhotoPath(null);
    setPhotoUrl("");
    setForm({
      ...EMPTY_FORM,
      projectName: p.projectName,
      projectDetail: p.projectDetail,
      strategy: p.strategy || ctx?.strategies[0] || "",
      budgetYear: p.budgetYear ? String(p.budgetYear) : "2569",
      budgetAmount: p.budgetAmount ? String(p.budgetAmount) : "",
      expectedBenefit: p.expectedBenefit,
      responsibleAgency: p.responsibleAgency,
      supportingAgency: p.supportingAgency,
      mooNo: p.villageNo,
      village: p.villageName,
      waterSourceName: p.waterSourceName,
    });
    setTab("collect");
    setWizardStep(0);
    setFormStarted(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (!authChecked) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center text-sm text-slate-400">
        กำลังตรวจสอบสิทธิ์เข้าใช้งาน...
      </div>
    );
  }

  // Mobile-friendly Login Gate
  if (!user) {
    return (
      <div className="min-h-[calc(100dvh-64px)] bg-slate-50 flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-elevated p-5 sm:p-7">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-hydro-600 text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-navy-900">เก็บข้อมูลภาคสนาม (Field App)</h1>
              <p className="text-xs text-slate-500">
                เข้าสู่ระบบด้วยบัญชีเจ้าหน้าที่ประจำตำบลเพื่อบันทึกข้อมูลพร้อม GPS และภาพถ่าย
              </p>
            </div>
          </div>

          {loginError && (
            <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 text-xs">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ชื่อผู้ใช้ (Username)
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="เช่น officer_bankham"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-base focus:border-hydro-600 focus:ring-2 focus:ring-hydro-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                รหัสผ่าน (Password / PIN)
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="กรอกรหัสผ่าน"
                className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-base focus:border-hydro-600 focus:ring-2 focus:ring-hydro-500/20 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full h-12 rounded-xl bg-navy-900 hover:bg-hydro-700 text-white font-semibold text-sm shadow-sm transition disabled:opacity-50"
            >
              {loginBusy ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบเก็บข้อมูลภาคสนาม"}
            </button>
            <div className="pt-1 space-y-2.5">
              <InstallAppPrompt variant="card" />
              <div className="text-center">
                <Link
                  to="/guide?role=officer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-hydro-700 hover:text-navy-900"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>อ่านคู่มือการใช้งานสำหรับเจ้าหน้าที่ภาคสนาม</span>
                </Link>
              </div>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const needsRevisionCount = ctx?.counts?.NEEDS_REVISION ?? 0;
  const visibleSubmissions = subFilter
    ? submissions.filter((s) => s.status === subFilter)
    : submissions;

  type WizardStepKey = "basic" | "specs" | "usage" | "media";
  const wizardSteps: Array<{ key: WizardStepKey; label: string }> =
    entityType === "WATER_SOURCE"
      ? hasWaterSpecStep(form.waterType, form.subType)
        ? [
            { key: "basic", label: "พื้นที่/ประเภท" },
            { key: "specs", label: "ขนาด/ข้อมูลบ่อ" },
            { key: "usage", label: "การใช้/ปัญหา" },
            { key: "media", label: "ภาพ/พิกัด" },
          ]
        : [
            { key: "basic", label: "พื้นที่/ประเภท" },
            { key: "usage", label: "การใช้/ปัญหา" },
            { key: "media", label: "ภาพ/พิกัด" },
          ]
      : [
          { key: "basic", label: "ข้อมูลหลัก" },
          { key: "media", label: "ภาพ/พิกัด" },
        ];

  const safeStepIdx = Math.min(wizardStep, wizardSteps.length - 1);
  const currentStepKey = wizardSteps[safeStepIdx]?.key ?? "basic";
  const isFirstStep = safeStepIdx === 0;
  const isLastStep = safeStepIdx === wizardSteps.length - 1;

  const validateStep = (stepKey: WizardStepKey): string | null => {
    if (stepKey === "basic") {
      if (entityType === "WATER_SOURCE") {
        if (!form.waterName.trim()) return "กรุณาระบุชื่อแหล่งน้ำ";
        if (!form.waterType) return "กรุณาเลือกประเภทแหล่งน้ำ";
        const subOpts = SUBTYPE_OPTIONS[form.waterType];
        if (subOpts && subOpts.length > 0 && !form.subType) {
          return `กรุณาเลือกลักษณะย่อยของ ${form.waterType}`;
        }
      } else if (entityType === "WATER_PROBLEM") {
        if (!form.desc.trim()) return "กรุณาระบุรายละเอียดพื้นที่และลักษณะปัญหา";
      } else if (entityType === "PROJECT") {
        if (!form.projectName.trim()) return "กรุณาระบุชื่อโครงการ";
      }
    }
    if (stepKey === "specs" && entityType === "WATER_SOURCE") {
      const isWell =
        form.waterType === "บ่อน้ำตื้น/บ่อตอก/บ่อวง" || form.waterType === "บ่อบาดาล/บ่อโยก";
      if (isWell) {
        if (!form.boreholeDiameterInch) return "กรุณาระบุขนาดบ่อ (นิ้ว)";
        if (!form.wellDepthM) return "กรุณาระบุความลึกบ่อ (เมตร)";
        if (!form.pumpingMonths || form.pumpingMonths.length === 0) {
          return "กรุณาเลือกเดือนที่ใช้สูบน้ำอย่างน้อย 1 ข้อ";
        }
        if (!form.pumpingDaysPerMonth) return "กรุณาระบุจำนวนวันที่ใช้สูบน้ำเฉลี่ยต่อเดือน";
        if (!form.pumpingHoursPerDay) return "กรุณาระบุจำนวนชั่วโมงที่ใช้สูบน้ำเฉลี่ยต่อวัน";
      }
    }
    if (stepKey === "usage" && entityType === "WATER_SOURCE") {
      if (!form.usage.trim()) return "กรุณาเลือกลักษณะการใช้ประโยชน์";
      if (!form.problem.trim()) return "กรุณาเลือกสถานการณ์ปัญหาปัจจุบันอย่างน้อย 1 ข้อ";
    }
    return null;
  };

  const goNextStep = () => {
    const err = validateStep(currentStepKey);
    if (err) {
      notify("err", err);
      return;
    }
    setWizardStep((s) => Math.min(s + 1, wizardSteps.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goPrevStep = () => {
    setWizardStep((s) => Math.max(0, s - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-24 sm:pb-12">
      {/* Locked Tambon Header Bar */}
      <div className="bg-navy-900 text-white">
        <div className="max-w-3xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] text-sky-200 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span>พื้นที่รับผิดชอบ (ล็อกตามสิทธิ์ตำบล)</span>
            </div>
            {ctx ? (
              <div className="text-base font-bold truncate">
                ต.{ctx.tambon.subdistrict} อ.{ctx.tambon.district} จ.{ctx.tambon.province}
              </div>
            ) : (
              <div className="text-sm text-sky-200">กำลังโหลดพื้นที่...</div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {user.role === "ADMIN" && allTambons.length > 0 && (
              <select
                value={adminSelectedSubId ?? ctx?.tambon.id ?? ""}
                onChange={(e) => setAdminSelectedSubId(Number(e.target.value))}
                className="h-8 px-2 rounded-lg bg-white/15 border border-white/20 text-xs text-white focus:outline-none"
              >
                {allTambons.map((t) => (
                  <option key={t.id} value={t.id} className="text-slate-900">
                    จ.{t.province} - ต.{t.subdistrict}
                  </option>
                ))}
              </select>
            )}
            <InstallAppPrompt variant="header" />
            <Link
              to="/guide?role=officer"
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium inline-flex items-center gap-1"
              title="คู่มือการใช้งาน"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">คู่มือ</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                setAdminToken(null);
                setUser(null);
              }}
              className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium inline-flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">ออก</span>
            </button>
          </div>
        </div>

        {/* Desktop Tabs */}
        <div className="hidden sm:block border-t border-white/10">
          <div className="max-w-3xl mx-auto px-4 flex gap-1">
            <TopTabBtn
              active={tab === "collect"}
              onClick={() => setTab("collect")}
              icon={<PlusCircle className="w-4 h-4" />}
              label={revisingSubmission ? "แก้ไขข้อมูลที่ส่งกลับ" : "เก็บข้อมูลใหม่"}
            />
            <TopTabBtn
              active={tab === "submissions"}
              onClick={() => setTab("submissions")}
              icon={<ClipboardList className="w-4 h-4" />}
              label="งานทีมตำบล"
              badge={needsRevisionCount > 0 ? needsRevisionCount : undefined}
            />
            <TopTabBtn
              active={tab === "published"}
              onClick={() => setTab("published")}
              icon={<Database className="w-4 h-4" />}
              label="ข้อมูลในตำบล"
            />
          </div>
        </div>
      </div>

      <main className="max-w-3xl mx-auto px-4 pt-4 space-y-4">
        {ctxError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 p-4 text-xs">
            {ctxError}
          </div>
        )}

        {toast && (
          <div
            className={`rounded-xl px-4 py-3 text-xs font-semibold border ${
              toast.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-700"
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* Urgent Needs-Revision Banner */}
        {needsRevisionCount > 0 && tab !== "submissions" && !revisingSubmission && (
          <button
            type="button"
            onClick={() => {
              setSubFilter("NEEDS_REVISION");
              setTab("submissions");
            }}
            className="w-full text-left rounded-xl bg-amber-50 border border-amber-300 p-3.5 flex items-center justify-between gap-3 shadow-sm hover:bg-amber-100/70 transition"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              <div className="text-xs">
                <div className="font-bold text-amber-900">
                  มี {needsRevisionCount} รายการที่ผู้ดูแลส่งกลับให้แก้ไข
                </div>
                <div className="text-amber-700">แตะเพื่อดูคำแนะนำและแก้ไขส่งใหม่</div>
              </div>
            </div>
            <span className="text-xs font-bold text-amber-800 shrink-0">ดูเลย →</span>
          </button>
        )}

        {/* ==================== TAB 1: COLLECT FORM ==================== */}
        {tab === "collect" && ctx && !formStarted && !revisingSubmission && actionType === "CREATE" && (
          <div className="space-y-3">
            <div className="px-1">
              <h2 className="text-base font-bold text-navy-900">เลือกข้อมูลที่ต้องการบันทึก</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                เลือก 1 รายการเพื่อเริ่มกรอกแบบฟอร์มทีละขั้นตอนสำหรับ ต.{ctx.tambon.subdistrict}
              </p>
            </div>

            {(
              [
                {
                  type: "WATER_SOURCE" as const,
                  title: "บันทึกข้อมูลแหล่งน้ำ",
                  desc: "สระน้ำ หนอง/บึง บ่อน้ำตื้น บ่อบาดาล อาคารชลศาสตร์ และประปาหมู่บ้าน",
                  stepsLabel: "3–4 ขั้นตอน",
                  icon: Droplets,
                  iconBg: "bg-hydro-50 text-hydro-600 border-hydro-200",
                },
                {
                  type: "WATER_PROBLEM" as const,
                  title: "แจ้งจุดปัญหาด้านน้ำ (CK002)",
                  desc: "พื้นที่น้ำแล้ง น้ำท่วม ขาดแคลนน้ำอุปโภคบริโภค หรือปัญหาน้ำเสีย",
                  stepsLabel: "2 ขั้นตอน",
                  icon: AlertTriangle,
                  iconBg: "bg-amber-50 text-amber-600 border-amber-200",
                },
                {
                  type: "PROJECT" as const,
                  title: "บันทึกโครงการในแผนน้ำ",
                  desc: "แผนงาน/โครงการบริหารจัดการน้ำ งบประมาณ และยุทธศาสตร์ 5 ด้าน",
                  stepsLabel: "2 ขั้นตอน",
                  icon: FolderKanban,
                  iconBg: "bg-indigo-50 text-indigo-600 border-indigo-200",
                },
              ] as const
            ).map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.type}
                  type="button"
                  onClick={() => {
                    setEntityType(card.type);
                    setWizardStep(0);
                    setFormStarted(true);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="w-full text-left bg-white hover:bg-sky-50/40 active:scale-[0.99] rounded-2xl border border-slate-200 hover:border-hydro-400 p-4 shadow-card flex items-center gap-3.5 transition"
                >
                  <div
                    className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${card.iconBg}`}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-navy-900">{card.title}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold shrink-0">
                        {card.stepsLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{card.desc}</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
                </button>
              );
            })}
          </div>
        )}

        {tab === "collect" && ctx && (formStarted || revisingSubmission || actionType === "UPDATE") && (
          <form onSubmit={handleSubmit} className="space-y-4 pb-8">
            {/* Revision or Update Banner */}
            {revisingSubmission && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    กำลังแก้ไขรายการ #{revisingSubmission.id} ตามคำแนะนำผู้ดูแล
                  </span>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-xs text-slate-500 hover:text-rose-600 underline"
                  >
                    ยกเลิก
                  </button>
                </div>
                {revisingSubmission.reviewNote && (
                  <div className="rounded-lg bg-white border border-amber-200 p-2.5 text-xs text-amber-950 font-medium">
                    💬 หมายเหตุจากแอดมิน: {revisingSubmission.reviewNote}
                  </div>
                )}
              </div>
            )}

            {actionType === "UPDATE" && !revisingSubmission && (
              <div className="rounded-xl bg-hydro-50 border border-hydro-200 p-3.5 flex items-center justify-between text-xs text-hydro-900">
                <span>
                  กำลังส่งคำขอ <strong>แก้ไขข้อมูลเดิม (#{targetRecordId})</strong> — รอแอดมินอนุมัติก่อนเผยแพร่
                </span>
                <button type="button" onClick={resetForm} className="text-hydro-700 font-semibold underline">
                  เริ่มใหม่
                </button>
              </div>
            )}

            {/* Prominent Connected Wizard Stepper (No horizontal scrollbar!) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (revisingSubmission || actionType === "UPDATE") {
                      resetForm();
                    } else {
                      setFormStarted(false);
                      setWizardStep(0);
                    }
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-navy-900"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>เปลี่ยนประเภท</span>
                </button>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    entityType === "WATER_SOURCE"
                      ? "bg-hydro-50 text-hydro-700 border border-hydro-200"
                      : entityType === "WATER_PROBLEM"
                        ? "bg-amber-50 text-amber-700 border border-amber-200"
                        : "bg-indigo-50 text-indigo-700 border border-indigo-200"
                  }`}
                >
                  {entityType === "WATER_SOURCE"
                    ? "บันทึกแหล่งน้ำ"
                    : entityType === "WATER_PROBLEM"
                      ? "แจ้งจุดปัญหา (CK002)"
                      : "บันทึกโครงการ"}
                </span>
              </div>

              {/* Connected Step Circles */}
              <div className="relative">
                <div className="absolute top-4 left-6 right-6 h-0.5 bg-slate-200" />
                <div
                  className="absolute top-4 left-6 h-0.5 bg-hydro-600 transition-all duration-300"
                  style={{
                    width:
                      wizardSteps.length > 1
                        ? `calc((100% - 3rem) * ${safeStepIdx / (wizardSteps.length - 1)})`
                        : "0%",
                  }}
                />
                <div
                  className="relative grid gap-1"
                  style={{ gridTemplateColumns: `repeat(${wizardSteps.length}, minmax(0, 1fr))` }}
                >
                  {wizardSteps.map((st, idx) => {
                    const active = idx === safeStepIdx;
                    const done = idx < safeStepIdx;
                    return (
                      <button
                        key={st.key}
                        type="button"
                        onClick={() => {
                          setWizardStep(idx);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                        className="flex flex-col items-center gap-1.5 focus:outline-none group"
                      >
                        <span
                          className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center border-2 transition shadow-xs ${
                            active
                              ? "bg-navy-900 border-navy-900 text-white ring-4 ring-navy-900/15 scale-105"
                              : done
                                ? "bg-emerald-600 border-emerald-600 text-white"
                                : "bg-white border-slate-300 text-slate-400 group-hover:border-hydro-400"
                          }`}
                        >
                          {done ? "✓" : idx + 1}
                        </span>
                        <span
                          className={`text-[11px] leading-tight text-center font-bold ${
                            active
                              ? "text-navy-900"
                              : done
                                ? "text-emerald-700"
                                : "text-slate-400"
                          }`}
                        >
                          {st.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* ==================== WIZARD STEP: BASIC ==================== */}
            {currentStepKey === "basic" && (
              <div className="space-y-4">
                {/* Village Dropdown (Pre-loaded for Officer's Tambon) */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
                  <h2 className="text-sm font-bold text-navy-900">
                    หมู่บ้านในตำบล{ctx.tambon.subdistrict}
                  </h2>
                  {ctx.villages.length > 0 ? (
                    <div className="space-y-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          เลือกหมู่บ้าน <span className="text-rose-600">*</span>
                        </label>
                        <select
                          value={
                            customVillageMode
                              ? "__custom__"
                              : ctx.villages.some(
                                    (v) =>
                                      String(v.mooNo) === form.mooNo && v.nameTh === form.village,
                                  )
                                ? `${form.mooNo}|${form.village}`
                                : ""
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === "__custom__") {
                              setCustomVillageMode(true);
                              return;
                            }
                            setCustomVillageMode(false);
                            if (!val) {
                              setForm((prev) => ({ ...prev, mooNo: "", village: "" }));
                              return;
                            }
                            const [mNo, ...rest] = val.split("|");
                            setForm((prev) => ({
                              ...prev,
                              mooNo: mNo,
                              village: rest.join("|"),
                            }));
                          }}
                          className="w-full h-11 px-3 rounded-xl border border-slate-300 bg-white text-sm text-slate-800 focus:border-hydro-600 focus:outline-none"
                        >
                          <option value="">
                            -- เลือกหมู่บ้านในตำบล{ctx.tambon.subdistrict} --
                          </option>
                          {ctx.villages.map((v) => (
                            <option key={v.id} value={`${v.mooNo}|${v.nameTh}`}>
                              หมู่ที่ {v.mooNo} {v.nameTh}
                            </option>
                          ))}
                          <option value="__custom__">+ อื่นๆ (พิมพ์ชื่อหมู่บ้านเอง)</option>
                        </select>
                      </div>

                      {customVillageMode && (
                        <div className="grid grid-cols-3 gap-2 pt-1">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              หมู่ที่
                            </label>
                            <input
                              type="number"
                              inputMode="numeric"
                              value={form.mooNo}
                              onChange={(e) => setForm({ ...form, mooNo: e.target.value })}
                              placeholder="เช่น 1"
                              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                            />
                          </div>
                          <div className="col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              ชื่อหมู่บ้าน
                            </label>
                            <input
                              type="text"
                              value={form.village}
                              onChange={(e) => setForm({ ...form, village: e.target.value })}
                              placeholder="เช่น บ้านหนองแสง"
                              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          หมู่ที่
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          value={form.mooNo}
                          onChange={(e) => setForm({ ...form, mooNo: e.target.value })}
                          placeholder="เช่น 1"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          ชื่อหมู่บ้าน
                        </label>
                        <input
                          type="text"
                          value={form.village}
                          onChange={(e) => setForm({ ...form, village: e.target.value })}
                          placeholder="เช่น บ้านหนองแสง"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Water Source Basic Info */}
                {entityType === "WATER_SOURCE" && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 shadow-card">
                    <h2 className="text-sm font-bold text-navy-900">ข้อมูลแหล่งน้ำ</h2>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ชื่อแหล่งน้ำ <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={form.waterName}
                        onChange={(e) => setForm({ ...form, waterName: e.target.value })}
                        placeholder="เช่น สระน้ำสาธารณะบ้านโคก, ฝายห้วยยาง"
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm focus:border-hydro-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-2">
                        ประเภทแหล่งน้ำ <span className="text-rose-600">*</span>
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {ctx.waterTypes.map((wt) => {
                          const active = form.waterType === wt;
                          return (
                            <button
                              key={wt}
                              type="button"
                              onClick={() => {
                                const defaultSub = SUBTYPE_OPTIONS[wt]?.[0] ?? "";
                                setForm((prev) => ({
                                  ...prev,
                                  waterType: wt,
                                  subType: defaultSub,
                                }));
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                                active
                                  ? "text-white border-transparent shadow-sm"
                                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                              }`}
                              style={active ? { backgroundColor: getWaterTypeColor(wt) } : undefined}
                            >
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor: active ? "#FFFFFF" : getWaterTypeColor(wt),
                                }}
                              />
                              <span>{getWaterTypeShortLabel(wt)}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Sub-type Radio List (Exact Epicollect5 choices) */}
                    {(SUBTYPE_OPTIONS[form.waterType]?.length ?? 0) > 0 && (
                      <div className="pt-1 space-y-2">
                        <label className="block text-xs font-semibold text-navy-900">
                          ลักษณะย่อย ({form.waterType}) <span className="text-rose-600">*</span>
                        </label>
                        <div className="space-y-1.5">
                          {SUBTYPE_OPTIONS[form.waterType].map((st) => {
                            const active = form.subType === st;
                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() => setForm((prev) => ({ ...prev, subType: st }))}
                                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition ${
                                  active
                                    ? "bg-hydro-50 border-hydro-600 text-navy-900"
                                    : "bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100"
                                }`}
                              >
                                <span>{st}</span>
                                <span
                                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                                    active
                                      ? "border-hydro-600 bg-hydro-600"
                                      : "border-slate-300 bg-white"
                                  }`}
                                >
                                  {active && <span className="w-2 h-2 rounded-full bg-white" />}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Water Problem Basic Info */}
                {entityType === "WATER_PROBLEM" && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 shadow-card">
                    <h2 className="text-sm font-bold text-navy-900">
                      ข้อมูลพื้นที่ประสบปัญหาด้านน้ำ (CK002)
                    </h2>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-2">
                        ประเภทปัญหา <span className="text-rose-600">*</span>
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {ctx.problemCategories.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setForm({ ...form, category: cat })}
                            className={`p-2.5 rounded-xl text-xs font-semibold border transition ${
                              form.category === cat
                                ? "bg-amber-600 text-white border-amber-600"
                                : "bg-slate-50 text-slate-700 border-slate-200"
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        รายละเอียดพื้นที่และลักษณะปัญหา <span className="text-rose-600">*</span>
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={form.desc}
                        onChange={(e) => setForm({ ...form, desc: e.target.value })}
                        placeholder="เช่น ขาดแคลนน้ำเพื่อการเกษตรในช่วงเดือน ก.พ.–เม.ย."
                        className="w-full p-3 rounded-xl border border-slate-300 text-sm focus:border-hydro-600 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <NumField
                        label="ครัวเรือนได้รับผลกระทบ"
                        value={form.affectedHouseholds}
                        onChange={(v) => setForm({ ...form, affectedHouseholds: v })}
                      />
                      <NumField
                        label="พื้นที่เกษตรกระทบ (ไร่)"
                        value={form.affectedAreaRai}
                        onChange={(v) => setForm({ ...form, affectedAreaRai: v })}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ช่วงเวลาที่เกิดปัญหา
                      </label>
                      <input
                        type="text"
                        value={form.occurrencePeriod}
                        onChange={(e) => setForm({ ...form, occurrencePeriod: e.target.value })}
                        placeholder="เช่น เดือน มี.ค. - พ.ค. ของทุกปี"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                  </div>
                )}

                {/* Project Basic Info */}
                {entityType === "PROJECT" && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 shadow-card">
                    <h2 className="text-sm font-bold text-navy-900">ข้อมูลโครงการในแผนน้ำ</h2>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ชื่อโครงการ <span className="text-rose-600">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={form.projectName}
                        onChange={(e) => setForm({ ...form, projectName: e.target.value })}
                        placeholder="เช่น โครงการขุดลอกหนองสาธารณะ..."
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        ยุทธศาสตร์
                      </label>
                      <select
                        value={form.strategy}
                        onChange={(e) => setForm({ ...form, strategy: e.target.value })}
                        className="w-full h-11 px-3 rounded-xl border border-slate-300 text-xs bg-white focus:border-hydro-600 focus:outline-none"
                      >
                        {ctx.strategies.map((s, idx) => (
                          <option key={s} value={s}>
                            {s.startsWith("ยุทธศาสตร์ที่") ? s : `ยุทธศาสตร์ที่ ${idx + 1} ${s}`}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <NumField
                        label="ปีงบประมาณ (พ.ศ.)"
                        value={form.budgetYear}
                        onChange={(v) => setForm({ ...form, budgetYear: v })}
                      />
                      <NumField
                        label="งบประมาณ (บาท)"
                        value={form.budgetAmount}
                        onChange={(v) => setForm({ ...form, budgetAmount: v })}
                        highlight
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        รายละเอียดและประโยชน์ที่ได้รับ
                      </label>
                      <textarea
                        rows={2}
                        value={form.projectDetail}
                        onChange={(e) => setForm({ ...form, projectDetail: e.target.value })}
                        placeholder="รายละเอียดการดำเนินงาน..."
                        className="w-full p-3 rounded-xl border border-slate-200 text-sm mb-2"
                      />
                      <input
                        type="text"
                        value={form.expectedBenefit}
                        onChange={(e) => setForm({ ...form, expectedBenefit: e.target.value })}
                        placeholder="ประโยชน์ที่คาดว่าจะได้รับ (เช่น 120 ครัวเรือน / 500 ไร่)"
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          หน่วยงานรับผิดชอบ
                        </label>
                        <input
                          type="text"
                          value={form.responsibleAgency}
                          onChange={(e) => setForm({ ...form, responsibleAgency: e.target.value })}
                          placeholder="เช่น อบต. / เทศบาล"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          แหล่งน้ำที่เกี่ยวข้อง
                        </label>
                        <input
                          type="text"
                          value={form.waterSourceName}
                          onChange={(e) => setForm({ ...form, waterSourceName: e.target.value })}
                          placeholder="ชื่อแหล่งน้ำ (ถ้ามี)"
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ==================== WIZARD STEP: SPECS (WATER_SOURCE) ==================== */}
            {currentStepKey === "specs" && entityType === "WATER_SOURCE" && (
              <WaterTypeSpecStep
                data={form}
                onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
                onDimensionChange={updateDimension}
              />
            )}

            {/* ==================== WIZARD STEP: USAGE & PROBLEM (WATER_SOURCE) ==================== */}
            {currentStepKey === "usage" && entityType === "WATER_SOURCE" && (
              <WaterUsageProblemStep
                data={form}
                onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
              />
            )}

            {/* ==================== WIZARD STEP: PHOTO & GPS (FINAL STEP) ==================== */}
            {currentStepKey === "media" && (
              <div className="space-y-4">
                {/* 1-Tap Camera / Photo Upload */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-navy-900">แนบรูปถ่ายสถานที่จริง</h2>
                    {photoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoPath(null);
                          setPhotoUrl("");
                        }}
                        className="text-xs text-rose-600 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        ลบรูป
                      </button>
                    )}
                  </div>

                  {photoUrl ? (
                    <div className="relative rounded-xl overflow-hidden border border-slate-200 aspect-[16/10] bg-slate-100">
                      <img
                        src={photoUrl}
                        alt="ภาพถ่ายภาคสนาม"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="h-24 rounded-xl border-2 border-dashed border-hydro-300 bg-hydro-50/50 hover:bg-hydro-50 flex flex-col items-center justify-center gap-1.5 cursor-pointer text-hydro-700 transition">
                        {photoBusy ? (
                          <Loader2 className="w-6 h-6 animate-spin" />
                        ) : (
                          <Camera className="w-6 h-6" />
                        )}
                        <span className="text-xs font-bold">ถ่ายรูปด้วยกล้อง</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => handlePhotoSelected(e.target.files?.[0])}
                        />
                      </label>

                      <label className="h-24 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 flex flex-col items-center justify-center gap-1.5 cursor-pointer text-slate-600 transition">
                        <Upload className="w-6 h-6" />
                        <span className="text-xs font-bold">เลือกจากคลังภาพ</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handlePhotoSelected(e.target.files?.[0])}
                        />
                      </label>
                    </div>
                  )}
                  <p className="text-[11px] text-slate-400">
                    ระบบย่อขนาดภาพอัตโนมัติบนมือถือเพื่อให้ส่งได้เร็วแม้สัญญาณ 4G อ่อน
                  </p>
                </div>

                {/* GPS & Interactive Tambon Pin Picker (Required) */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-card">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-navy-900">
                      แนบพิกัดตำแหน่ง GPS <span className="text-rose-600">*</span>
                    </h2>
                    {lat != null && lng != null ? (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                        ✓ ระบุพิกัดแล้ว
                      </span>
                    ) : (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold">
                        จำเป็นต้องระบุพิกัด
                      </span>
                    )}
                  </div>
                  <GpsPinPicker
                    lat={lat}
                    lng={lng}
                    boundary={ctx.boundary}
                    onChange={(nextLat, nextLng) => {
                      setLat(nextLat);
                      setLng(nextLng);
                    }}
                  />
                </div>

                {/* Draft status & reset */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="text-[11px] text-slate-400">
                    {draftSavedAt && !revisingSubmission && (
                      <span>บันทึกร่างอัตโนมัติเวลา {draftSavedAt}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-xs text-slate-500 hover:text-rose-600 inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    ล้างแบบฟอร์ม
                  </button>
                </div>
              </div>
            )}

            {/* Sticky Thumb-Zone Bottom Wizard Bar */}
            <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 px-4 py-3 shadow-[0_-4px_16px_rgba(15,23,42,0.08)]">
              <div className="max-w-3xl mx-auto space-y-2">
                {toast && toast.type === "err" && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 text-center">
                    {toast.text}
                  </div>
                )}
                <div className="flex items-center gap-2.5">
                  {!isFirstStep && (
                    <button
                      type="button"
                      onClick={goPrevStep}
                      className="h-12 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs inline-flex items-center gap-1 shrink-0 transition"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>ย้อนกลับ</span>
                    </button>
                  )}

                  {!isLastStep ? (
                    <button
                      key="wizard-next-btn"
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        goNextStep();
                      }}
                      className="flex-1 h-12 rounded-xl bg-navy-900 hover:bg-hydro-700 active:scale-[0.99] text-white font-bold text-sm shadow-sm inline-flex items-center justify-center gap-1.5 transition"
                    >
                      <span>ถัดไป</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      key="wizard-submit-btn"
                      type="submit"
                      disabled={submitBusy || photoBusy}
                      className="flex-1 h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white font-bold text-sm shadow-md inline-flex items-center justify-center gap-2 transition disabled:opacity-50"
                    >
                      {submitBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>
                        {revisingSubmission
                          ? "ส่งข้อมูลที่แก้ไขกลับให้แอดมิน"
                          : actionType === "UPDATE"
                            ? "ส่งคำขอแก้ไขข้อมูล"
                            : "ส่งข้อมูลให้ผู้ดูแลระบบตรวจสอบ"}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </form>
        )}

        {/* ==================== TAB 2: MY SUBMISSIONS ==================== */}
        {tab === "submissions" && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["", "ทั้งหมด"],
                  ["NEEDS_REVISION", "ต้องแก้ไข"],
                  ["PENDING_REVIEW", "รอตรวจสอบ"],
                  ["APPROVED", "เผยแพร่แล้ว"],
                  ["REJECTED", "ไม่ผ่าน"],
                ] as const
              ).map(([st, label]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSubFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                    subFilter === st
                      ? "bg-navy-900 text-white border-navy-900"
                      : "bg-white text-slate-600 border-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {visibleSubmissions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
                ยังไม่มีรายการส่งข้อมูลในหมวดนี้
              </div>
            ) : (
              visibleSubmissions.map((sub) => {
                const title =
                  sub.payload?.waterName ||
                  sub.payload?.projectName ||
                  sub.payload?.desc ||
                  `รายการ #${sub.id}`;
                return (
                  <div
                    key={sub.id}
                    className={`bg-white rounded-2xl border p-4 shadow-card space-y-3 ${
                      sub.status === "NEEDS_REVISION"
                        ? "border-amber-300 ring-1 ring-amber-200"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {sub.photoUrl && (
                          <img
                            src={sub.photoUrl}
                            alt=""
                            className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <StatusBadge status={sub.status} />
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
                              {sub.entityType === "WATER_SOURCE"
                                ? "แหล่งน้ำ"
                                : sub.entityType === "WATER_PROBLEM"
                                  ? "จุดปัญหา"
                                  : "โครงการ"}
                              {sub.actionType === "UPDATE" ? " (ขอแก้ไข)" : ""}
                            </span>
                          </div>
                          <div className="font-bold text-sm text-navy-900 break-words">
                            {title}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>ผู้ส่ง: <strong className="text-slate-600">{sub.submittedBy}</strong></span>
                            <span>•</span>
                            <span>{new Date(sub.updatedAt).toLocaleString("th-TH")}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {sub.reviewNote && (
                      <div
                        className={`rounded-xl p-3 text-xs ${
                          sub.status === "NEEDS_REVISION"
                            ? "bg-amber-50 border border-amber-200 text-amber-950"
                            : "bg-slate-50 border border-slate-200 text-slate-700"
                        }`}
                      >
                        <strong>หมายเหตุผู้ตรวจสอบ:</strong> {sub.reviewNote}
                      </div>
                    )}

                    {sub.status === "NEEDS_REVISION" && (
                      <button
                        type="button"
                        onClick={() => startRevision(sub)}
                        className="w-full h-10 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>แก้ไขและส่งตรวจสอบใหม่</span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* ==================== TAB 3: PUBLISHED DATA IN MY TAMBON ==================== */}
        {tab === "published" && published && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {(
                  [
                    ["WATER_SOURCE", `แหล่งน้ำ (${published.waterSources.length})`],
                    ["WATER_PROBLEM", `จุดปัญหา (${published.waterProblems.length})`],
                    ["PROJECT", `โครงการ (${published.projects.length})`],
                  ] as const
                ).map(([t, label]) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPubType(t)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                      pubType === t
                        ? "bg-navy-900 text-white border-navy-900"
                        : "bg-white text-slate-600 border-slate-200"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pubSearch}
                  onChange={(e) => setPubSearch(e.target.value)}
                  placeholder="ค้นหาในตำบลของฉัน..."
                  className="w-full h-9 pl-9 pr-3 rounded-xl bg-white border border-slate-200 text-xs"
                />
              </div>
            </div>

            {pubType === "WATER_SOURCE" && (
              <div className="space-y-2">
                {published.waterSources
                  .filter(
                    (w) =>
                      !pubSearch.trim() ||
                      w.name.toLowerCase().includes(pubSearch.toLowerCase()) ||
                      w.village.toLowerCase().includes(pubSearch.toLowerCase()),
                  )
                  .map((w) => (
                    <div
                      key={w.id}
                      className="bg-white rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {w.image ? (
                          <img
                            src={w.image}
                            alt=""
                            className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-slate-100 flex items-center justify-center text-slate-300 shrink-0">
                            <Droplets className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-navy-900 truncate">{w.name}</div>
                          <div className="text-xs text-slate-500">
                            {getWaterTypeShortLabel(w.type)} •{" "}
                            {w.mooNo ? `หมู่ ${w.mooNo} ` : ""}
                            {w.village} • {formatNumber(Math.round(w.volume))} ลบ.ม.
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => startEditPublishedWater(w)}
                        className="px-3 py-1.5 rounded-lg bg-hydro-50 text-hydro-700 border border-hydro-200 text-xs font-semibold shrink-0 hover:bg-hydro-100"
                      >
                        แจ้งแก้ไข
                      </button>
                    </div>
                  ))}
              </div>
            )}

            {pubType === "WATER_PROBLEM" && (
              <div className="space-y-2">
                {published.waterProblems
                  .filter(
                    (p) =>
                      !pubSearch.trim() ||
                      p.desc.toLowerCase().includes(pubSearch.toLowerCase()) ||
                      p.category.toLowerCase().includes(pubSearch.toLowerCase()),
                  )
                  .map((p) => (
                    <div
                      key={p.id}
                      className="bg-white rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-amber-700">{p.category}</div>
                        <div className="font-semibold text-sm text-navy-900">{p.desc || "-"}</div>
                        <div className="text-xs text-slate-500">
                          {p.mooNo ? `หมู่ ${p.mooNo} ` : ""}
                          {p.village} • กระทบ {formatNumber(p.affectedHouseholds)} ครัวเรือน
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => startEditPublishedProblem(p)}
                        className="px-3 py-1.5 rounded-lg bg-hydro-50 text-hydro-700 border border-hydro-200 text-xs font-semibold shrink-0"
                      >
                        แจ้งแก้ไข
                      </button>
                    </div>
                  ))}
              </div>
            )}

            {pubType === "PROJECT" && (
              <div className="space-y-2">
                {published.projects
                  .filter(
                    (p) =>
                      !pubSearch.trim() ||
                      p.projectName.toLowerCase().includes(pubSearch.toLowerCase()),
                  )
                  .map((p) => (
                    <div
                      key={p.id}
                      className="bg-white rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-navy-900">{p.projectName}</div>
                        <div className="text-xs text-slate-500">
                          ปีงบ {p.budgetYear || "-"} • {formatNumber(p.budgetAmount)} บาท
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => startEditPublishedProject(p)}
                        className="px-3 py-1.5 rounded-lg bg-hydro-50 text-hydro-700 border border-hydro-200 text-xs font-semibold shrink-0"
                      >
                        แจ้งแก้ไข
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Mobile Sticky Bottom Navigation (hidden while inside an active wizard form so the wizard's Prev/Next bar has full bottom space) */}
      {!(tab === "collect" && (formStarted || revisingSubmission || actionType === "UPDATE")) && (
        <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 grid grid-cols-3 shadow-lg">
          <BottomNavBtn
            active={tab === "collect"}
            onClick={() => setTab("collect")}
            icon={<PlusCircle className="w-5 h-5" />}
            label="เก็บข้อมูล"
          />
          <BottomNavBtn
            active={tab === "submissions"}
            onClick={() => setTab("submissions")}
            icon={<ClipboardList className="w-5 h-5" />}
            label="งานทีมตำบล"
            badge={needsRevisionCount > 0 ? needsRevisionCount : undefined}
          />
          <BottomNavBtn
            active={tab === "published"}
            onClick={() => setTab("published")}
            icon={<Database className="w-5 h-5" />}
            label="ข้อมูลตำบล"
          />
        </nav>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: FieldSubmissionItem["status"] }) {
  if (status === "APPROVED") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
        <CheckCircle2 className="w-3 h-3" />
        เผยแพร่แล้ว
      </span>
    );
  }
  if (status === "NEEDS_REVISION") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
        <AlertTriangle className="w-3 h-3" />
        ต้องแก้ไข
      </span>
    );
  }
  if (status === "REJECTED") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">
        <XCircle className="w-3 h-3" />
        ไม่ผ่าน
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-sky-100 text-sky-800">
      <Clock className="w-3 h-3" />
      รอตรวจสอบ
    </span>
  );
}

function NumField({
  label,
  value,
  onChange,
  highlight,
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
        className={`w-full h-10 px-3 rounded-xl border text-sm tabular-nums focus:outline-none ${
          highlight
            ? "bg-hydro-50 border-hydro-300 font-bold text-navy-900"
            : "bg-white border-slate-200"
        }`}
      />
    </div>
  );
}

function TopTabBtn({
  active,
  onClick,
  icon,
  label,
  badge,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  badge?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
        active
          ? "border-sky-300 text-white"
          : "border-transparent text-sky-200 hover:text-white"
      }`}
    >
      {icon}
      <span>{label}</span>
      {badge != null && (
        <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-navy-950 text-[10px] font-bold">
          {badge}
        </span>
      )}
    </button>
  );
}

function BottomNavBtn({
  active,
  onClick,
  icon,
  label,
  badge,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  badge?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative py-2.5 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition ${
        active ? "text-navy-900" : "text-slate-400"
      }`}
    >
      {icon}
      <span>{label}</span>
      {badge != null && (
        <span className="absolute top-1.5 right-[26%] w-4 h-4 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center">
          {badge}
        </span>
      )}
    </button>
  );
}
