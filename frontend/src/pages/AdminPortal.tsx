import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ShieldCheck,
  Upload,
  Droplets,
  FolderKanban,
  AlertTriangle,
  LogOut,
  Plus,
  Pencil,
  Trash2,
  Camera,
  CheckCircle2,
  FileSpreadsheet,
  Search,
  X,
  RefreshCw,
  ClipboardCheck,
  Users,
  Smartphone,
  BookOpen,
} from "lucide-react";
import ReviewQueueTab from "../components/Admin/ReviewQueueTab";
import UserManagementTab from "../components/Admin/UserManagementTab";
import {
  adminCreateProject,
  adminCreateWaterSource,
  adminDeleteProject,
  adminDeleteWaterSource,
  adminImportCkWorkbook,
  adminLogin,
  adminUpdateProject,
  adminUpdateWaterSource,
  adminUpdateCoords,
  adminUploadWaterSourcePhoto,
  fetchAdminDataQuality,
  fetchAdminMe,
  fetchAdminOverview,
  fetchProjectsPage,
  fetchWaterSourcesPage,
  getAdminToken,
  setAdminToken,
  type AdminOverviewResponse,
  type AdminUser,
  type DataQualityItem,
  type FilterOptionsResponse,
  type ImportCkResult,
  type ProjectItem,
} from "../services/apiService";
import type { WaterSource } from "../types/Water";
import { formatNumber } from "../lib/format";

interface AdminPortalProps {
  filterOptions: FilterOptionsResponse;
  onDataMutated?: () => void;
}

type AdminTab = "review" | "users" | "import" | "water" | "projects" | "quality";

export default function AdminPortal({
  filterOptions,
  onDataMutated,
}: AdminPortalProps) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>("review");
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Import state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importResult, setImportResult] = useState<ImportCkResult | null>(null);
  const [forceOverwrite, setForceOverwrite] = useState(false);

  // Water CRUD state
  const [wsSearch, setWsSearch] = useState("");
  const [wsItems, setWsItems] = useState<WaterSource[]>([]);
  const [wsTotal, setWsTotal] = useState(0);
  const [wsPage, setWsPage] = useState(1);
  const [editingWs, setEditingWs] = useState<Partial<WaterSource> | null>(null);

  // Project CRUD state
  const [prSearch, setPrSearch] = useState("");
  const [prItems, setPrItems] = useState<ProjectItem[]>([]);
  const [prTotal, setPrTotal] = useState(0);
  const [prPage, setPrPage] = useState(1);
  const [editingPr, setEditingPr] = useState<Partial<ProjectItem> | null>(null);

  // Data Quality state
  const [dqIssue, setDqIssue] = useState<"wrong_gps" | "missing_gps" | "failed_photo" | "no_photo">(
    "wrong_gps",
  );
  const [dqItems, setDqItems] = useState<DataQualityItem[]>([]);
  const [dqTotal, setDqTotal] = useState(0);
  const [editingCoordItem, setEditingCoordItem] = useState<DataQualityItem | null>(null);

  const notify = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  // Verify existing session token on mount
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

  const refreshOverview = () => {
    fetchAdminOverview()
      .then(setOverview)
      .catch((err) => console.error(err));
  };

  const refreshWaterList = () => {
    fetchWaterSourcesPage({ search: wsSearch, sortBy: "id", sortOrder: "desc" }, wsPage, 15)
      .then((res) => {
        setWsItems(res.items);
        setWsTotal(res.total);
      })
      .catch(console.error);
  };

  const refreshProjectList = () => {
    fetchProjectsPage({ search: prSearch, page: prPage, pageSize: 15, sortBy: "id", sortOrder: "desc" })
      .then((res) => {
        setPrItems(res.items);
        setPrTotal(res.total);
      })
      .catch(console.error);
  };

  const refreshQuality = () => {
    fetchAdminDataQuality(dqIssue, 1, 25)
      .then((res) => {
        setDqItems(res.items);
        setDqTotal(res.total);
      })
      .catch(console.error);
  };

  useEffect(() => {
    if (!user || user.role !== "ADMIN") return;
    refreshOverview();
  }, [user]);

  useEffect(() => {
    if (!user || tab !== "water") return;
    refreshWaterList();
  }, [user, tab, wsSearch, wsPage]);

  useEffect(() => {
    if (!user || tab !== "projects") return;
    refreshProjectList();
  }, [user, tab, prSearch, prPage]);

  useEffect(() => {
    if (!user || tab !== "quality") return;
    refreshQuality();
  }, [user, tab, dqIssue]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError(null);
    try {
      const res = await adminLogin(username, password);
      setAdminToken(res.token);
      setUser(res.user);
      setPassword("");
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : "เข้าสู่ระบบไม่สำเร็จ");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    setAdminToken(null);
    setUser(null);
  };

  const handleRunImport = async (mode: "dry-run" | "commit") => {
    if (!uploadFile) return;
    setImportBusy(true);
    try {
      const res = await adminImportCkWorkbook(uploadFile, mode, forceOverwrite);
      setImportResult(res);
      if (mode === "commit") {
        notify("ok", `นำเข้าข้อมูล ต.${res.subdistrict} สำเร็จเรียบร้อย`);
        refreshOverview();
        onDataMutated?.();
      } else {
        notify("ok", "ตรวจสอบไฟล์สำเร็จ (Dry-Run) กรุณาตรวจสอบสรุปด้านล่างก่อนยืนยันนำเข้า");
      }
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "นำเข้าไฟล์ไม่สำเร็จ");
    } finally {
      setImportBusy(false);
    }
  };

  const handlePhotoUpload = async (id: number, file: File) => {
    try {
      await adminUploadWaterSourcePhoto(id, file);
      notify("ok", "อัปโหลดรูปภาพและบันทึกในเซิร์ฟเวอร์เรียบร้อยแล้ว");
      refreshWaterList();
      refreshQuality();
      refreshOverview();
      onDataMutated?.();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "อัปโหลดรูปไม่สำเร็จ");
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center text-sm text-slate-400">
        กำลังตรวจสอบสิทธิ์ผู้ดูแลระบบ...
      </div>
    );
  }

  // Login Gate
  if (!user) {
    return (
      <div className="min-h-[calc(100dvh-64px)] bg-slate-50 flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-elevated p-5 sm:p-7">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-xl bg-navy-900 text-white flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-navy-900">ระบบจัดการข้อมูล (Admin Portal)</h1>
              <p className="text-xs text-slate-500">
                สำหรับเจ้าหน้าที่ทีมวิจัยและผู้ดูแลฐานข้อมูลแผนน้ำ
              </p>
            </div>
          </div>

          {loginError && (
            <div className="mb-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 px-3.5 py-2.5 text-xs">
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
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:border-hydro-600 focus:ring-2 focus:ring-hydro-500/20 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                รหัสผ่าน (Password)
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="กรอกรหัสผ่านผู้ดูแลระบบ"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm focus:border-hydro-600 focus:ring-2 focus:ring-hydro-500/20 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full h-10 rounded-lg bg-navy-900 hover:bg-navy-800 text-white font-semibold text-sm transition disabled:opacity-50"
            >
              {loginLoading ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบผู้ดูแล"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Admin Sub-header */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-[1500px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-navy-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-hydro-600" />
              <span>ศูนย์จัดการข้อมูลและนำเข้าไฟล์ (Admin Portal)</span>
            </h1>
            <p className="text-xs text-slate-500">
              เข้าสู่ระบบในนาม <strong>{user.displayName}</strong> ({user.username})
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/guide?role=admin"
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-semibold text-hydro-700 bg-hydro-50 hover:bg-hydro-100 border border-hydro-200 transition"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>คู่มือแอดมิน</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-rose-600 border border-slate-200 hover:border-rose-200 hover:bg-rose-50 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออกจากระบบ</span>
            </button>
          </div>
        </div>

        {user.role !== "ADMIN" && (
          <div className="max-w-[1500px] mx-auto px-4 sm:px-6 pb-5">
            <div className="rounded-xl bg-hydro-50 border border-hydro-200 p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="text-sm text-navy-900">
                บัญชีของคุณมีสิทธิ์เป็น <strong>เจ้าหน้าที่เก็บข้อมูลประจำตำบล (OFFICER)</strong> — กรุณาใช้งานหน้าเก็บข้อมูลภาคสนาม
              </div>
              <Link
                to="/field"
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-hydro-600 hover:bg-hydro-700 text-white text-xs font-bold"
              >
                <Smartphone className="w-4 h-4" />
                <span>ไปที่หน้าเก็บข้อมูลภาคสนาม (/field)</span>
              </Link>
            </div>
          </div>
        )}

        {/* Tabs */}
        {user.role === "ADMIN" && (
          <div className="max-w-[1500px] mx-auto px-4 sm:px-6 flex gap-1 overflow-x-auto">
            {(
              [
                ["review", "ตรวจสอบข้อมูลภาคสนาม", ClipboardCheck],
                ["users", "ผู้ใช้งานและสิทธิ์", Users],
                ["import", "นำเข้าไฟล์ Excel (CK)", Upload],
                ["water", "จัดการแหล่งน้ำ", Droplets],
                ["projects", "จัดการโครงการ", FolderKanban],
                ["quality", "คุณภาพข้อมูล", AlertTriangle],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition whitespace-nowrap ${
                  tab === id
                    ? "border-navy-900 text-navy-900"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
                {id === "review" && (overview?.stats.pendingSubmissionsCount ?? 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                    {overview?.stats.pendingSubmissionsCount}
                  </span>
                )}
                {id === "quality" && (overview?.stats.wrongGpsCount ?? 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                    {overview?.stats.wrongGpsCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {user.role === "ADMIN" && (
      <main className="max-w-[1500px] mx-auto px-4 sm:px-6 pt-5 space-y-5">
        {toast && (
          <div
            className={`rounded-xl px-4 py-3 text-xs font-medium border flex items-center justify-between ${
              toast.type === "ok"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-rose-50 border-rose-200 text-rose-700"
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Overview KPI Strip */}
        {overview && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <AdminMetric label="แหล่งน้ำในระบบ" value={formatNumber(overview.stats.totalWaterSources)} />
            <AdminMetric label="โครงการทั้งหมด" value={formatNumber(overview.stats.totalProjects)} />
            <AdminMetric
              label="รูปภาพเก็บในเซิร์ฟเวอร์แล้ว"
              value={formatNumber(overview.stats.syncedPhotoCount)}
              accent="text-emerald-700"
            />
            <AdminMetric
              label="รายการขาด GPS / รูปมีปัญหา"
              value={`${formatNumber(overview.stats.missingGpsCount)} / ${formatNumber(overview.stats.failedPhotoCount)}`}
              accent="text-amber-700"
            />
          </div>
        )}

        {/* TAB 0: REVIEW QUEUE */}
        {tab === "review" && (
          <ReviewQueueTab
            onNotify={notify}
            onChanged={() => {
              refreshOverview();
              onDataMutated?.();
            }}
          />
        )}

        {/* TAB 0.5: USER MANAGEMENT */}
        {tab === "users" && <UserManagementTab onNotify={notify} />}

        {/* TAB 1: EXCEL UPLOADER */}
        {tab === "import" && (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)] gap-5">
            <div className="bg-white rounded-xl border border-slate-200 shadow-card p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold text-navy-900 flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                  <span>นำเข้าไฟล์แบบสำรวจระดับตำบล (CK001–CK011 .xlsx)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  รองรับทั้งเทมเพลตแบบ 20 ชีต (Edit_Rawdata) และ 16 ชีต (Raw_data) โดยระบบจะตรวจสอบข้อมูลก่อนบันทึกจริงเสมอ
                </p>
              </div>

              <label className="block border-2 border-dashed border-slate-300 hover:border-hydro-500 rounded-xl p-8 text-center cursor-pointer bg-slate-50/70 transition">
                <Upload className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <div className="text-sm font-semibold text-slate-700">
                  {uploadFile ? uploadFile.name : "คลิกเพื่อเลือกไฟล์ Excel (.xlsx)"}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  ขนาดไฟล์สูงสุด 45 MB • ข้ามข้อมูลส่วนบุคคลใน CK001 อัตโนมัติ
                </div>
                <input
                  type="file"
                  accept=".xlsx"
                  className="hidden"
                  onChange={(e) => {
                    setUploadFile(e.target.files?.[0] ?? null);
                    setImportResult(null);
                  }}
                />
              </label>

              <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={forceOverwrite}
                  onChange={(e) => setForceOverwrite(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>เขียนทับรายการที่เคยแก้ไขด้วยมือ (Force Overwrite)</span>
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!uploadFile || importBusy}
                  onClick={() => handleRunImport("dry-run")}
                  className="h-10 px-4 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-navy-900 border border-slate-200 disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${importBusy ? "animate-spin" : ""}`} />
                  <span>1. ตรวจสอบข้อมูลก่อน (Dry-Run)</span>
                </button>
                <button
                  type="button"
                  disabled={!uploadFile || importBusy}
                  onClick={() => handleRunImport("commit")}
                  className="h-10 px-4 rounded-lg text-xs font-semibold bg-navy-900 hover:bg-hydro-700 text-white disabled:opacity-40 inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>2. ยืนยันนำเข้าสู่ฐานข้อมูล (Commit)</span>
                </button>
              </div>

              {importResult && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-navy-900">
                      ผลการประมวลผล [{importResult.mode}] — ต.{importResult.subdistrict} อ.
                      {importResult.district} จ.{importResult.province}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px]">
                      {importResult.templateVariant}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <MiniChip label="แหล่งน้ำ" value={importResult.parsed.waterSources} />
                    <MiniChip label="ปริมาตร CK" value={importResult.parsed.storageEntries} />
                    <MiniChip label="จุดปัญหา" value={importResult.parsed.problems} />
                    <MiniChip label="โครงการ" value={importResult.parsed.projects} />
                    <MiniChip label="หมู่บ้าน" value={importResult.parsed.villages} />
                  </div>

                  {importResult.issues.length > 0 && (
                    <div className="max-h-40 overflow-y-auto bg-white rounded-lg border border-amber-200 p-2.5 space-y-1">
                      <div className="font-semibold text-amber-800">
                        คำเตือน / ข้อสังเกต ({importResult.issues.length})
                      </div>
                      {importResult.issues.slice(0, 20).map((iss, idx) => (
                        <div key={idx} className="text-[11px] text-slate-600">
                          [{iss.sheetName}
                          {iss.rowNumber ? `#${iss.rowNumber}` : ""}] {iss.message}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Recent Import History */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-card p-5">
              <h3 className="text-sm font-bold text-navy-900 mb-3">
                ประวัติการนำเข้าข้อมูลล่าสุด (Import Batches)
              </h3>
              <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                {overview?.recentBatches.map((b) => (
                  <div
                    key={b.id}
                    className="p-3 rounded-lg border border-slate-100 bg-slate-50/70 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 truncate">
                        {b.fileName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                          b.status === "SUCCESS"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {b.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                      <span>
                        {b.subdistrict ? `ต.${b.subdistrict} จ.${b.province}` : b.sourceType}
                      </span>
                      <span>
                        {new Date(b.createdAt).toLocaleDateString("th-TH")}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: WATER SOURCES CRUD */}
        {tab === "water" && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={wsSearch}
                  onChange={(e) => {
                    setWsSearch(e.target.value);
                    setWsPage(1);
                  }}
                  placeholder="ค้นหาชื่อแหล่งน้ำ ตำบล..."
                  className="h-9 pl-9 pr-3 w-64 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  setEditingWs({
                    province: filterOptions.provinces[0] || "ขอนแก่น",
                    district: "",
                    subdistrict: "",
                    name: "",
                    type: filterOptions.types[0] || "สระน้ำ",
                    width: 0,
                    length: 0,
                    depth: 0,
                    volume: 0,
                    usage: "",
                    problem: "",
                    lat: null,
                    lng: null,
                  })
                }
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-navy-900 hover:bg-hydro-700 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                <span>เพิ่มแหล่งน้ำใหม่</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-2.5 text-left">ID</th>
                    <th className="px-4 py-2.5 text-left">ชื่อแหล่งน้ำ</th>
                    <th className="px-4 py-2.5 text-left">ประเภท</th>
                    <th className="px-4 py-2.5 text-left">พื้นที่</th>
                    <th className="px-4 py-2.5 text-right">ปริมาตร (ลบ.ม.)</th>
                    <th className="px-4 py-2.5 text-center">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {wsItems.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-slate-400 tabular-nums">#{w.id}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{w.name}</td>
                      <td className="px-4 py-2.5">{w.type}</td>
                      <td className="px-4 py-2.5 text-slate-600">
                        ต.{w.subdistrict} อ.{w.district} จ.{w.province}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                        {formatNumber(Math.round(w.volume))}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-center gap-1.5">
                          <label
                            title="อัปโหลดรูปภาพใหม่"
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-hydro-50 hover:text-hydro-700 cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f && w.id) handlePhotoUpload(w.id, f);
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => setEditingWs(w)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100"
                            title="แก้ไข"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!w.id || !confirm(`ต้องการลบแหล่งน้ำ "${w.name}" ใช่หรือไม่?`)) return;
                              await adminDeleteWaterSource(w.id);
                              notify("ok", "ลบแหล่งน้ำเรียบร้อยแล้ว");
                              refreshWaterList();
                              refreshOverview();
                              onDataMutated?.();
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 hover:text-rose-600"
                            title="ลบ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>ทั้งหมด {formatNumber(wsTotal)} รายการ</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={wsPage <= 1}
                  onClick={() => setWsPage((p) => p - 1)}
                  className="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40"
                >
                  ก่อนหน้า
                </button>
                <span className="py-1">หน้า {wsPage}</span>
                <button
                  type="button"
                  disabled={wsPage * 15 >= wsTotal}
                  onClick={() => setWsPage((p) => p + 1)}
                  className="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40"
                >
                  ถัดไป
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PROJECTS CRUD */}
        {tab === "projects" && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={prSearch}
                  onChange={(e) => {
                    setPrSearch(e.target.value);
                    setPrPage(1);
                  }}
                  placeholder="ค้นหาชื่อโครงการ หน่วยงาน..."
                  className="h-9 pl-9 pr-3 w-64 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                />
              </div>

              <button
                type="button"
                onClick={() =>
                  setEditingPr({
                    province: filterOptions.provinces[0] || "ขอนแก่น",
                    district: "",
                    subdistrict: "",
                    projectName: "",
                    projectDetail: "",
                    strategy: filterOptions.strategies[0] || "",
                    year: 2569,
                    budget: 0,
                    benefit: "",
                    responsibleAgency: "",
                    supportingAgency: "",
                    villageNo: "",
                    villageName: "",
                    lat: null,
                    long: null,
                  })
                }
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-navy-900 hover:bg-hydro-700 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                <span>เพิ่มโครงการใหม่</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-2.5 text-left">ID</th>
                    <th className="px-4 py-2.5 text-left">ชื่อโครงการ</th>
                    <th className="px-4 py-2.5 text-left">พื้นที่</th>
                    <th className="px-4 py-2.5 text-center">ปีงบ</th>
                    <th className="px-4 py-2.5 text-right">งบประมาณ (บาท)</th>
                    <th className="px-4 py-2.5 text-center">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {prItems.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 text-slate-400 tabular-nums">#{p.id}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900 max-w-md truncate">
                        {p.projectName}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        ต.{p.subdistrict} จ.{p.province}
                      </td>
                      <td className="px-4 py-2.5 text-center tabular-nums">{p.year || "-"}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-semibold">
                        {formatNumber(p.budget)}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingPr(p)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!confirm(`ต้องการลบโครงการ "${p.projectName}" ใช่หรือไม่?`)) return;
                              await adminDeleteProject(p.id);
                              notify("ok", "ลบโครงการเรียบร้อยแล้ว");
                              refreshProjectList();
                              refreshOverview();
                              onDataMutated?.();
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
              <span>ทั้งหมด {formatNumber(prTotal)} โครงการ</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={prPage <= 1}
                  onClick={() => setPrPage((p) => p - 1)}
                  className="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40"
                >
                  ก่อนหน้า
                </button>
                <span className="py-1">หน้า {prPage}</span>
                <button
                  type="button"
                  disabled={prPage * 15 >= prTotal}
                  onClick={() => setPrPage((p) => p + 1)}
                  className="px-2.5 py-1 rounded border border-slate-200 disabled:opacity-40"
                >
                  ถัดไป
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: DATA QUALITY MONITOR */}
        {tab === "quality" && (
          <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["wrong_gps", `พิกัดนอกเขตตำบล (> 5 กม.)`],
                    ["failed_photo", "ลิงก์รูปภาพผิดพลาด"],
                    ["missing_gps", "ไม่มีพิกัด GPS"],
                    ["no_photo", "ยังไม่มีรูปภาพ"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDqIssue(key)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                      dqIssue === key
                        ? "bg-navy-900 text-white border-navy-900"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <span>{label}</span>
                    {key === "wrong_gps" && (overview?.stats.wrongGpsCount ?? 0) > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          dqIssue === key
                            ? "bg-rose-500 text-white"
                            : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {overview?.stats.wrongGpsCount}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                พบ {formatNumber(dqTotal)} รายการ
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-4 py-2.5 text-left">ID</th>
                    <th className="px-4 py-2.5 text-left">ชื่อแหล่งน้ำ</th>
                    <th className="px-4 py-2.5 text-left">พื้นที่</th>
                    <th className="px-4 py-2.5 text-left">รายละเอียดปัญหาข้อมูล</th>
                    <th className="px-4 py-2.5 text-center">แก้ไขด่วน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dqItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-emerald-600 font-medium">
                        ไม่พบข้อมูลที่มีปัญหาในหมวดนี้
                      </td>
                    </tr>
                  ) : (
                    dqItems.map((item) => {
                      const rowKey = `${item.entityType ?? "water_source"}-${item.id}`;
                      const entityLabel =
                        item.entityType === "project"
                          ? "โครงการ"
                          : item.entityType === "water_problem"
                            ? "จุดปัญหา"
                            : "แหล่งน้ำ";
                      const entityBadgeClass =
                        item.entityType === "project"
                          ? "bg-violet-50 text-violet-700 border-violet-200"
                          : item.entityType === "water_problem"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-sky-50 text-sky-700 border-sky-200";
                      return (
                        <tr key={rowKey} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 text-slate-400 whitespace-nowrap">
                            {dqIssue === "wrong_gps" && (
                              <span
                                className={`inline-block mr-1.5 px-1.5 py-0.5 rounded border text-[10px] font-bold ${entityBadgeClass}`}
                              >
                                {entityLabel}
                              </span>
                            )}
                            #{item.id}
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-slate-900">
                            {item.name}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                            ต.{item.subdistrict} อ.{item.district} จ.{item.province}
                          </td>
                          <td className="px-4 py-2.5 text-amber-700 max-w-xs">
                            {dqIssue === "wrong_gps" ? (
                              <div className="space-y-0.5">
                                <div className="font-semibold text-rose-700">
                                  ห่างจากเขตตำบล {item.distanceKm?.toFixed(1)} กม.
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  {item.lat}, {item.lng}
                                </div>
                              </div>
                            ) : dqIssue === "failed_photo" ? (
                              <span className="truncate block">URL เดิมไม่ถูกต้อง: {item.originalImageUrl}</span>
                            ) : dqIssue === "missing_gps" ? (
                              "ยังไม่มีค่า Lat / Lng"
                            ) : (
                              "ยังไม่มีภาพถ่ายประกอบ"
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-center whitespace-nowrap">
                            <div className="inline-flex gap-1.5">
                              {dqIssue === "wrong_gps" ? (
                                <>
                                  {item.lat != null && item.lng != null && (
                                    <a
                                      href={`https://www.google.com/maps?q=${item.lat},${item.lng}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 font-semibold"
                                    >
                                      ดูแผนที่
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setEditingCoordItem(item)}
                                    className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold"
                                  >
                                    แก้ไขพิกัด
                                  </button>
                                </>
                              ) : (
                                <>
                                  <label className="px-2.5 py-1 rounded-lg bg-hydro-50 text-hydro-700 border border-hydro-200 hover:bg-hydro-100 cursor-pointer font-semibold">
                                    อัปโหลดรูป
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) handlePhotoUpload(item.id, f);
                                      }}
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => setEditingWs(item)}
                                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                                  >
                                    แก้ไขพิกัด/ข้อมูล
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
      )}

      {/* Water Source Edit/Create Modal */}
      {editingWs && (
        <WaterSourceFormModal
          initial={editingWs}
          types={filterOptions.types}
          onClose={() => setEditingWs(null)}
          onSaved={() => {
            setEditingWs(null);
            notify("ok", "บันทึกข้อมูลแหล่งน้ำเรียบร้อยแล้ว");
            refreshWaterList();
            refreshQuality();
            refreshOverview();
            onDataMutated?.();
          }}
          onError={(msg) => notify("err", msg)}
        />
      )}

      {/* Project Edit/Create Modal */}
      {editingPr && (
        <ProjectFormModal
          initial={editingPr}
          strategies={filterOptions.strategies}
          onClose={() => setEditingPr(null)}
          onSaved={() => {
            setEditingPr(null);
            notify("ok", "บันทึกข้อมูลโครงการเรียบร้อยแล้ว");
            refreshProjectList();
            refreshOverview();
            onDataMutated?.();
          }}
          onError={(msg) => notify("err", msg)}
        />
      )}

      {/* Quick GPS Correction Modal */}
      {editingCoordItem && (
        <CoordFixModal
          item={editingCoordItem}
          onClose={() => setEditingCoordItem(null)}
          onSaved={() => {
            setEditingCoordItem(null);
            notify("ok", "อัปเดตพิกัด GPS เรียบร้อยแล้ว");
            refreshQuality();
            refreshOverview();
            onDataMutated?.();
          }}
          onError={(msg) => notify("err", msg)}
        />
      )}
    </div>
  );
}

function CoordFixModal({
  item,
  onClose,
  onSaved,
  onError,
}: {
  item: DataQualityItem;
  onClose: () => void;
  onSaved: () => void;
  onError: (msg: string) => void;
}) {
  const [lat, setLat] = useState(item.lat != null ? String(item.lat) : "");
  const [lng, setLng] = useState(item.lng != null ? String(item.lng) : "");
  const [saving, setSaving] = useState(false);

  const entityType = item.entityType ?? "water_source";
  const entityLabel =
    entityType === "project"
      ? "โครงการ"
      : entityType === "water_problem"
        ? "จุดปัญหาด้านน้ำ"
        : "แหล่งน้ำ";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const latNum = lat.trim() === "" ? null : Number(lat);
      const lngNum = lng.trim() === "" ? null : Number(lng);
      await adminUpdateCoords(entityType, item.id, latNum, lngNum);
      onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : "บันทึกพิกัดไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-navy-900">
              แก้ไขพิกัด GPS ({entityLabel} #{item.id})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-[300px]">
              {item.name} • ต.{item.subdistrict} อ.{item.district} จ.{item.province}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {item.distanceKm != null && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              พิกัดปัจจุบันอยู่นอกเขต ต.{item.subdistrict} ประมาณ <strong>{item.distanceKm.toFixed(1)} กม.</strong>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ละติจูด (Latitude)
              </label>
              <input
                type="number"
                step="any"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                placeholder="เช่น 16.123456"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-hydro-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ลองจิจูด (Longitude)
              </label>
              <input
                type="number"
                step="any"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                placeholder="เช่น 102.456789"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-hydro-500"
              />
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            * ใช้ระบบพิกัดทศนิยม (Decimal Degrees) เช่น 15.9527, 102.4205 — หากปล่อยว่างทั้ง 2 ช่องจะล้างพิกัดที่ผิดออกชั่วคราว
          </p>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? "กำลังบันทึก..." : "บันทึกพิกัดใหม่"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AdminMetric({
  label,
  value,
  accent = "text-navy-900",
}: {
  label: string;
  value: string;
  accent?: string;
}) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-card">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`text-xl font-bold tabular-nums mt-1 ${accent}`}>{value}</div>
    </div>
  );
}

function MiniChip({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-white border border-slate-200 p-2 text-center">
      <div className="text-[10px] text-slate-400">{label}</div>
      <div className="text-sm font-bold text-navy-900 tabular-nums">{formatNumber(value)}</div>
    </div>
  );
}

function WaterSourceFormModal({
  initial,
  types,
  onClose,
  onSaved,
  onError,
}: {
  initial: Partial<WaterSource>;
  types: string[];
  onClose: () => void;
  onSaved: () => void;
  onError: (msg: string) => void;
}) {
  const [form, setForm] = useState({
    province: initial.province || "",
    district: initial.district || "",
    subdistrict: initial.subdistrict || "",
    mooNo: initial.moo ?? "",
    village: initial.village || "",
    waterName: initial.name || "",
    waterType: initial.type || types[0] || "สระน้ำ",
    width: initial.width ?? 0,
    length: initial.length ?? 0,
    depth: initial.depth ?? 0,
    volume: initial.volume ?? 0,
    usage: initial.usage || "",
    problem: initial.problem || "",
    lat: initial.lat ?? "",
    lng: initial.lng ?? "",
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        mooNo: form.mooNo === "" ? null : Number(form.mooNo),
        lat: form.lat === "" ? null : Number(form.lat),
        lng: form.lng === "" ? null : Number(form.lng),
      };
      if (initial.id) {
        await adminUpdateWaterSource(initial.id, payload);
      } else {
        await adminCreateWaterSource(payload);
      }
      onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-bold text-navy-900">
            {initial.id ? `แก้ไขข้อมูลแหล่งน้ำ #${initial.id}` : "เพิ่มแหล่งน้ำใหม่"}
          </h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="จังหวัด *" value={form.province} onChange={(v) => setForm({ ...form, province: v })} required />
            <Field label="อำเภอ *" value={form.district} onChange={(v) => setForm({ ...form, district: v })} required />
            <Field label="ตำบล *" value={form.subdistrict} onChange={(v) => setForm({ ...form, subdistrict: v })} required />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="ชื่อแหล่งน้ำ *" value={form.waterName} onChange={(v) => setForm({ ...form, waterName: v })} required />
            <div>
              <label className="block font-semibold text-slate-700 mb-1">ประเภทแหล่งน้ำ *</label>
              <select
                value={form.waterType}
                onChange={(e) => setForm({ ...form, waterType: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              >
                {types.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="กว้าง (ม.)" type="number" step="any" value={form.width} onChange={(v) => setForm({ ...form, width: Number(v) })} />
            <Field label="ยาว (ม.)" type="number" step="any" value={form.length} onChange={(v) => setForm({ ...form, length: Number(v) })} />
            <Field label="ลึก (ม.)" type="number" step="any" value={form.depth} onChange={(v) => setForm({ ...form, depth: Number(v) })} />
            <Field label="ปริมาตร (ลบ.ม.)" type="number" step="any" value={form.volume} onChange={(v) => setForm({ ...form, volume: Number(v) })} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="หมู่ที่" type="number" value={form.mooNo} onChange={(v) => setForm({ ...form, mooNo: v })} />
            <Field label="ชื่อหมู่บ้าน" value={form.village} onChange={(v) => setForm({ ...form, village: v })} />
            <Field label="ละติจูด (Lat)" type="number" step="any" value={form.lat} onChange={(v) => setForm({ ...form, lat: v })} />
            <Field label="ลองจิจูด (Lng)" type="number" step="any" value={form.lng} onChange={(v) => setForm({ ...form, lng: v })} />
          </div>

          <Field label="การใช้ประโยชน์" value={form.usage} onChange={(v) => setForm({ ...form, usage: v })} />
          <Field label="ปัญหาที่พบ" value={form.problem} onChange={(v) => setForm({ ...form, problem: v })} />

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={onClose} className="h-9 px-4 rounded-lg border border-slate-200 text-slate-600">
              ยกเลิก
            </button>
            <button type="submit" disabled={saving} className="h-9 px-5 rounded-lg bg-navy-900 text-white font-semibold disabled:opacity-50">
              {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ProjectFormModal({
  initial,
  strategies,
  onClose,
  onSaved,
  onError,
}: {
  initial: Partial<ProjectItem>;
  strategies: string[];
  onClose: () => void;
  onSaved: () => void;
  onError: (msg: string) => void;
}) {
  const [form, setForm] = useState({
    province: initial.province || "",
    district: initial.district || "",
    subdistrict: initial.subdistrict || "",
    projectName: initial.projectName || "",
    projectDetail: initial.projectDetail || "",
    strategy: initial.strategy || strategies[0] || "",
    budgetYear: initial.year ?? 2569,
    budgetAmount: initial.budget ?? 0,
    expectedBenefit: initial.benefit || "",
    responsibleAgency: initial.responsibleAgency || "",
    supportingAgency: initial.supportingAgency || "",
    villageNo: initial.villageNo || "",
    villageName: initial.villageName || "",
    lat: initial.lat ?? "",
    lng: initial.long ?? "",
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        budgetYear: form.budgetYear ? Number(form.budgetYear) : null,
        budgetAmount: Number(form.budgetAmount || 0),
        lat: form.lat === "" ? null : Number(form.lat),
        lng: form.lng === "" ? null : Number(form.lng),
      };
      if (initial.id) {
        await adminUpdateProject(initial.id, payload);
      } else {
        await adminCreateProject(payload);
      }
      onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : "บันทึกโครงการไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-base font-bold text-navy-900">
            {initial.id ? `แก้ไขโครงการ #${initial.id}` : "เพิ่มโครงการใหม่"}
          </h3>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="จังหวัด *" value={form.province} onChange={(v) => setForm({ ...form, province: v })} required />
            <Field label="อำเภอ *" value={form.district} onChange={(v) => setForm({ ...form, district: v })} required />
            <Field label="ตำบล *" value={form.subdistrict} onChange={(v) => setForm({ ...form, subdistrict: v })} required />
          </div>

          <Field label="ชื่อโครงการ *" value={form.projectName} onChange={(v) => setForm({ ...form, projectName: v })} required />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">ยุทธศาสตร์</label>
              <select
                value={form.strategy}
                onChange={(e) => setForm({ ...form, strategy: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-300"
              >
                <option value="">ไม่ระบุ</option>
                {strategies.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <Field label="ปีงบประมาณ (พ.ศ.)" type="number" value={form.budgetYear} onChange={(v) => setForm({ ...form, budgetYear: Number(v) })} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="งบประมาณ (บาท)" type="number" step="any" value={form.budgetAmount} onChange={(v) => setForm({ ...form, budgetAmount: Number(v) })} />
            <Field label="หน่วยงานรับผิดชอบ" value={form.responsibleAgency} onChange={(v) => setForm({ ...form, responsibleAgency: v })} />
            <Field label="หน่วยงานสนับสนุน" value={form.supportingAgency} onChange={(v) => setForm({ ...form, supportingAgency: v })} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="หมู่ที่" value={form.villageNo} onChange={(v) => setForm({ ...form, villageNo: v })} />
            <Field label="ชื่อหมู่บ้าน" value={form.villageName} onChange={(v) => setForm({ ...form, villageName: v })} />
            <Field label="ละติจูด (Lat)" type="number" step="any" value={form.lat} onChange={(v) => setForm({ ...form, lat: v })} />
            <Field label="ลองจิจูด (Lng)" type="number" step="any" value={form.lng} onChange={(v) => setForm({ ...form, lng: v })} />
          </div>

          <Field label="รายละเอียดโครงการ" value={form.projectDetail} onChange={(v) => setForm({ ...form, projectDetail: v })} />
          <Field label="ประโยชน์ที่ได้รับ" value={form.expectedBenefit} onChange={(v) => setForm({ ...form, expectedBenefit: v })} />

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={onClose} className="h-9 px-4 rounded-lg border border-slate-200 text-slate-600">
              ยกเลิก
            </button>
            <button type="submit" disabled={saving} className="h-9 px-5 rounded-lg bg-navy-900 text-white font-semibold disabled:opacity-50">
              {saving ? "กำลังบันทึก..." : "บันทึกโครงการ"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  step,
  required,
}: {
  label: string;
  value: string | number;
  onChange: (v: string) => void;
  type?: string;
  step?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="block font-semibold text-slate-700 mb-1">{label}</label>
      <input
        type={type}
        step={step}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-9 px-2.5 rounded-lg border border-slate-300 focus:border-hydro-600 focus:outline-none"
      />
    </div>
  );
}
