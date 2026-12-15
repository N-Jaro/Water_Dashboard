import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  ArrowLeft,
  Printer,
  Droplets,
  Waves,
  AlertTriangle,
  FolderKanban,
  Users,
  Sprout,
  MapPin,
  Download,
} from "lucide-react";
import {
  fetchTambonDetail,
  getProjectsExportUrl,
  getWaterSourcesExportUrl,
  type TambonDetailResponse,
} from "../services/apiService";
import { getBasemapStyle } from "../components/Map/basemaps";
import {
  ProblemBarChart,
  StorageBarChart,
} from "../components/Charts/ModernCharts";
import {
  formatCompactBudget,
  formatCompactVolume,
  formatNumber,
  getWaterTypeColor,
  shortStrategyName,
} from "../lib/format";

export default function TambonFactSheet() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<TambonDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchTambonDetail(Number(id), controller.signal)
      .then(setData)
      .catch((err) => {
        if (err.name !== "AbortError") {
          setError("ไม่พบข้อมูลตำบลที่ต้องการ");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id]);

  // Render combined Tambon Mini-Map (Boundary + Sources + Problems + Projects)
  useEffect(() => {
    if (!data || !mapContainerRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: getBasemapStyle("satellite"),
      center: [102.83, 16.43],
      zoom: 11,
      preserveDrawingBuffer: true, // allows crisp browser Print/PDF capture
    } as any);

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    map.on("load", () => {
      const bounds = new maplibregl.LngLatBounds();
      let hasBounds = false;

      if (data.boundary) {
        map.addSource("tb-boundary", { type: "geojson", data: data.boundary });
        map.addLayer({
          id: "tb-boundary-fill",
          type: "fill",
          source: "tb-boundary",
          paint: { "fill-color": "#0EA5E9", "fill-opacity": 0.14 },
        });
        map.addLayer({
          id: "tb-boundary-line",
          type: "line",
          source: "tb-boundary",
          paint: { "line-color": "#F59E0B", "line-width": 2.5 },
        });
        const extendGeom = (coords: any) => {
          if (typeof coords[0] === "number") {
            bounds.extend(coords as [number, number]);
            hasBounds = true;
          } else {
            coords.forEach(extendGeom);
          }
        };
        data.boundary.features.forEach((f: any) => {
          if (f.geometry && "coordinates" in f.geometry) extendGeom(f.geometry.coordinates);
        });
      }

      const wsFeatures = data.waterSources
        .filter((w) => w.lat != null && w.lng != null)
        .map((w) => {
          bounds.extend([Number(w.lng), Number(w.lat)]);
          hasBounds = true;
          return {
            type: "Feature" as const,
            geometry: { type: "Point" as const, coordinates: [Number(w.lng), Number(w.lat)] },
            properties: { color: getWaterTypeColor(w.type) },
          };
        });

      if (wsFeatures.length > 0) {
        map.addSource("tb-ws", {
          type: "geojson",
          data: { type: "FeatureCollection", features: wsFeatures },
        });
        map.addLayer({
          id: "tb-ws-pt",
          type: "circle",
          source: "tb-ws",
          paint: {
            "circle-color": ["get", "color"],
            "circle-radius": 6,
            "circle-stroke-width": 1.8,
            "circle-stroke-color": "#FFFFFF",
          },
        });
      }

      const probFeatures = data.waterProblems
        .filter((p) => p.lat != null && p.lng != null)
        .map((p) => ({
          type: "Feature" as const,
          geometry: { type: "Point" as const, coordinates: [Number(p.lng), Number(p.lat)] },
          properties: {},
        }));
      if (probFeatures.length > 0) {
        map.addSource("tb-prob", {
          type: "geojson",
          data: { type: "FeatureCollection", features: probFeatures },
        });
        map.addLayer({
          id: "tb-prob-pt",
          type: "circle",
          source: "tb-prob",
          paint: {
            "circle-color": "#EA580C",
            "circle-radius": 7,
            "circle-stroke-width": 2,
            "circle-stroke-color": "#FEF2F2",
          },
        });
      }

      const projFeatures = data.projects
        .filter((p) => p.lat != null && p.long != null)
        .map((p) => ({
          type: "Feature" as const,
          geometry: { type: "Point" as const, coordinates: [Number(p.long), Number(p.lat)] },
          properties: {},
        }));
      if (projFeatures.length > 0) {
        map.addSource("tb-proj", {
          type: "geojson",
          data: { type: "FeatureCollection", features: projFeatures },
        });
        map.addLayer({
          id: "tb-proj-pt",
          type: "circle",
          source: "tb-proj",
          paint: {
            "circle-color": "#4F46E5",
            "circle-radius": 7,
            "circle-stroke-width": 2,
            "circle-stroke-color": "#FFFFFF",
          },
        });
      }

      if (hasBounds) {
        map.fitBounds(bounds, { padding: 36, maxZoom: 13.5, duration: 0 });
      }
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [data]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        กำลังจัดทำรายงานสรุประดับตำบล...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3 p-6">
        <p className="text-slate-600">{error || "ไม่พบข้อมูลตำบล"}</p>
        <Link
          to="/tambon"
          className="px-4 py-2 rounded-lg bg-navy-900 text-white text-xs font-semibold"
        >
          กลับไปหน้ารายชื่อตำบล
        </Link>
      </div>
    );
  }

  const { tambon, summary } = data;
  const totalAgriRai =
    summary.totalRiceRai + summary.totalCassavaRai + summary.totalRubberRai;
  const stFmt = formatCompactVolume(summary.totalStorage);
  const bdFmt = formatCompactBudget(summary.totalBudget);
  const todayTh = new Date().toLocaleDateString("th-TH", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Action Toolbar (Hidden when printing) */}
      <div className="bg-white border-b border-slate-200 no-print">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/tambon"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-navy-900"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>กลับหน้ารายชื่อตำบล</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={getWaterSourcesExportUrl(
                {
                  province: tambon.province,
                  district: tambon.district,
                  subdistrict: tambon.subdistrict,
                },
                "xlsx",
              )}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>แหล่งน้ำ (.xlsx)</span>
            </a>
            <a
              href={getProjectsExportUrl(
                {
                  province: tambon.province,
                  district: tambon.district,
                  subdistrict: tambon.subdistrict,
                },
                "xlsx",
              )}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              <span>โครงการ (.xlsx)</span>
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-xs font-semibold bg-navy-900 hover:bg-navy-800 text-white shadow-sm transition"
            >
              <Printer className="w-4 h-4" />
              <span>พิมพ์รายงาน / บันทึก PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* Printable Report Canvas */}
      <article className="max-w-[1280px] mx-auto px-4 sm:px-6 pt-6 space-y-5">
        {/* Executive Title Header */}
        <header className="bg-white rounded-xl border border-slate-200 p-6 shadow-card print-break-avoid">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="text-xs font-semibold text-hydro-700 uppercase tracking-wider">
                รายงานสรุปสถานการณ์ทรัพยากรน้ำระดับตำบล (Tambon Water Fact Sheet)
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-navy-900 mt-1">
                ตำบล{tambon.subdistrict}
              </h1>
              <p className="text-sm text-slate-600 mt-0.5 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-slate-400" />
                <span>
                  อำเภอ{tambon.district} จังหวัด{tambon.province}
                  {tambon.areaSqkm > 0 && ` • พื้นที่ ${formatNumber(tambon.areaSqkm, 2)} ตร.กม.`}
                </span>
              </p>
            </div>
            <div className="text-right text-xs text-slate-500">
              <div>ระบบสารสนเทศเพื่อจัดทำแผนน้ำระดับตำบล</div>
              <div className="font-medium text-slate-700 mt-0.5">
                วันที่ออกรายงาน: {todayTh}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                ครอบคลุม {formatNumber(summary.villageCount)} หมู่บ้าน
              </div>
            </div>
          </div>

          {/* 6 KPI Summary Tiles */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 pt-4">
            <Tile
              icon={<Droplets className="w-4 h-4 text-hydro-600" />}
              label="แหล่งน้ำทั้งหมด"
              value={formatNumber(summary.sourceCount)}
              unit="แห่ง"
            />
            <Tile
              icon={<Waves className="w-4 h-4 text-teal-600" />}
              label="ความจุกักเก็บน้ำ"
              value={stFmt.short}
              unit={stFmt.unit}
              sub={stFmt.exact}
            />
            <Tile
              icon={<AlertTriangle className="w-4 h-4 text-amber-600" />}
              label="จุดปัญหาด้านน้ำ"
              value={formatNumber(summary.problemCount)}
              unit="จุด"
              sub={
                summary.totalAffectedHouseholds > 0
                  ? `${formatNumber(summary.totalAffectedHouseholds)} ครัวเรือน`
                  : undefined
              }
            />
            <Tile
              icon={<FolderKanban className="w-4 h-4 text-indigo-600" />}
              label="โครงการ / งบแผนน้ำ"
              value={`${formatNumber(summary.projectCount)} โครงการ`}
              unit={`${bdFmt.short} ${bdFmt.unit}`}
            />
            <Tile
              icon={<Users className="w-4 h-4 text-slate-600" />}
              label="ประชากร / ครัวเรือน"
              value={summary.totalPopulation > 0 ? formatNumber(summary.totalPopulation) : "-"}
              unit={summary.totalPopulation > 0 ? "คน" : ""}
              sub={
                summary.totalHouseholds > 0
                  ? `${formatNumber(summary.totalHouseholds)} ครัวเรือน`
                  : "ข้อมูล CK008"
              }
            />
            <Tile
              icon={<Sprout className="w-4 h-4 text-emerald-600" />}
              label="พื้นที่เกษตรหลัก"
              value={totalAgriRai > 0 ? formatNumber(Math.round(totalAgriRai)) : "-"}
              unit={totalAgriRai > 0 ? "ไร่" : ""}
              sub={
                summary.totalRiceRai > 0
                  ? `นาข้าว ${formatNumber(Math.round(summary.totalRiceRai))} ไร่`
                  : "ข้อมูล CK009"
              }
            />
          </div>
        </header>

        {/* Map + Charts Row */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 print-break-avoid">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-card">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-bold text-navy-900">
                แผนที่ขอบเขตตำบล แหล่งน้ำ ปัญหา และโครงการ
              </h2>
              <div className="flex items-center gap-3 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-hydro-600" />
                  แหล่งน้ำ
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-600" />
                  ปัญหา
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-600" />
                  โครงการ
                </span>
              </div>
            </div>
            <div
              ref={mapContainerRef}
              className="h-[320px] w-full rounded-lg overflow-hidden bg-slate-200"
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-card flex flex-col justify-between">
            <h2 className="text-sm font-bold text-navy-900 mb-2">
              ปริมาณกักเก็บน้ำแยกตามประเภท (ลบ.ม.)
            </h2>
            <StorageBarChart storageByType={data.storageByType} />
          </div>
        </section>

        {/* Problems + Strategy Summary */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 print-break-avoid">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-card">
            <h2 className="text-sm font-bold text-navy-900 mb-2">
              สรุปปัญหาด้านน้ำในตำบล (CK002)
            </h2>
            <ProblemBarChart problemSummary={data.problemSummary} />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-card">
            <h2 className="text-sm font-bold text-navy-900 mb-3">
              งบประมาณธนาคารโครงการแยกตามยุทธศาสตร์
            </h2>
            {Object.keys(data.byStrategy).length === 0 ? (
              <div className="text-xs text-slate-400 py-10 text-center">
                ยังไม่มีโครงการในธนาคารโครงการของตำบลนี้
              </div>
            ) : (
              <div className="space-y-2.5">
                {Object.entries(data.byStrategy).map(([name, stat]) => {
                  const pct =
                    summary.totalBudget > 0
                      ? (stat.budget / summary.totalBudget) * 100
                      : 0;
                  return (
                    <div key={name} className="text-xs">
                      <div className="flex justify-between gap-2 mb-1">
                        <span className="font-medium text-slate-700 truncate">
                          {shortStrategyName(name)}
                        </span>
                        <span className="tabular-nums text-slate-600 shrink-0">
                          <strong className="text-navy-900">
                            {formatNumber(stat.budget)}
                          </strong>{" "}
                          บาท ({stat.count} โครงการ)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-navy-900"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Village-by-Village Breakdown Matrix */}
        {data.villages.length > 0 && (
          <section className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden print-break-avoid">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h2 className="text-sm font-bold text-navy-900">
                ตารางข้อมูลรายหมู่บ้าน (หมู่ที่ 1–{data.villages.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-3 py-2.5 text-center">หมู่</th>
                    <th className="px-3 py-2.5 text-left">ชื่อหมู่บ้าน</th>
                    <th className="px-3 py-2.5 text-right">ครัวเรือน / ประชากร</th>
                    <th className="px-3 py-2.5 text-right">เกษตรกรรม (ไร่)</th>
                    <th className="px-3 py-2.5 text-right">แหล่งน้ำ (แห่ง)</th>
                    <th className="px-3 py-2.5 text-right">ความจุ (ลบ.ม.)</th>
                    <th className="px-3 py-2.5 text-right">จุดปัญหา</th>
                    <th className="px-3 py-2.5 text-right">โครงการ / งบ (บาท)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.villages.map((v) => {
                    const agri = Math.round(v.riceRai + v.cassavaRai + v.rubberRai);
                    return (
                      <tr key={v.mooNo} className="hover:bg-slate-50">
                        <td className="px-3 py-2 text-center font-semibold tabular-nums">
                          {v.mooNo}
                        </td>
                        <td className="px-3 py-2 font-medium text-slate-800">
                          {v.villageName}
                          {v.watershed && (
                            <span className="block text-[10px] text-slate-400">
                              ลุ่มน้ำ: {v.watershed}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                          {v.households > 0
                            ? `${formatNumber(v.households)} / ${formatNumber(v.population)}`
                            : "-"}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                          {agri > 0 ? formatNumber(agri) : "-"}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-semibold text-hydro-700">
                          {formatNumber(v.waterSourceCount)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-semibold text-navy-900">
                          {formatNumber(Math.round(v.waterVolumeM3))}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {v.problemCount > 0 ? (
                            <span className="text-amber-700 font-semibold">
                              {v.problemCount}
                            </span>
                          ) : (
                            <span className="text-slate-300">0</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {v.projectCount > 0
                            ? `${v.projectCount} (${formatNumber(v.projectBudget)})`
                            : "-"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Project Bank List for this Tambon */}
        {data.projects.length > 0 && (
          <section className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden print-break-avoid">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h2 className="text-sm font-bold text-navy-900">
                บัญชีโครงการบริหารจัดการน้ำ ต.{tambon.subdistrict} ({data.projects.length} โครงการ)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-3 py-2.5 text-left">#</th>
                    <th className="px-3 py-2.5 text-left">ชื่อโครงการ</th>
                    <th className="px-3 py-2.5 text-left">ยุทธศาสตร์</th>
                    <th className="px-3 py-2.5 text-center">ปีงบ</th>
                    <th className="px-3 py-2.5 text-right">งบประมาณ (บาท)</th>
                    <th className="px-3 py-2.5 text-left">หน่วยงานรับผิดชอบ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.projects.map((p, idx) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2 text-slate-400 tabular-nums">{idx + 1}</td>
                      <td className="px-3 py-2 font-medium text-slate-900">
                        {p.projectName}
                        {p.villageName && (
                          <span className="block text-[10px] text-slate-400">
                            หมู่ {p.villageNo} {p.villageName}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {shortStrategyName(p.strategy) || "-"}
                      </td>
                      <td className="px-3 py-2 text-center tabular-nums">{p.year || "-"}</td>
                      <td className="px-3 py-2 text-right font-bold text-navy-900 tabular-nums">
                        {formatNumber(p.budget)}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {p.responsibleAgency || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Water Problems Detail Table */}
        {data.waterProblems.length > 0 && (
          <section className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden print-break-avoid">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <h2 className="text-sm font-bold text-navy-900">
                รายการพื้นที่ประสบปัญหาด้านน้ำ ({data.waterProblems.length} จุด)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold">
                  <tr>
                    <th className="px-3 py-2.5 text-left">ประเภทปัญหา</th>
                    <th className="px-3 py-2.5 text-left">รายละเอียดพื้นที่ปัญหา</th>
                    <th className="px-3 py-2.5 text-left">หมู่บ้าน</th>
                    <th className="px-3 py-2.5 text-right">ครัวเรือนกระทบ</th>
                    <th className="px-3 py-2.5 text-right">พื้นที่กระทบ (ไร่)</th>
                    <th className="px-3 py-2.5 text-left">ช่วงเวลาเกิดปัญหา</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.waterProblems.slice(0, 40).map((wp) => (
                    <tr key={wp.id}>
                      <td className="px-3 py-2 font-semibold text-amber-800 whitespace-nowrap">
                        {wp.category}
                      </td>
                      <td className="px-3 py-2 text-slate-800">{wp.desc || "-"}</td>
                      <td className="px-3 py-2 text-slate-600 whitespace-nowrap">
                        {wp.moo ? `หมู่ ${wp.moo} ` : ""}
                        {wp.village}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatNumber(wp.affectedHouseholds)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {formatNumber(wp.affectedAreaRai, 1)}
                      </td>
                      <td className="px-3 py-2 text-slate-600">
                        {wp.occurrencePeriod || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </article>
    </div>
  );
}

function Tile({
  icon,
  label,
  value,
  unit,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  unit: string;
  sub?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
        <span className="truncate">{label}</span>
        {icon}
      </div>
      <div className="text-base font-bold text-navy-900 tabular-nums leading-tight">
        {value}{" "}
        {unit && <span className="text-[11px] font-normal text-slate-500">{unit}</span>}
      </div>
      {sub && <div className="text-[10px] text-slate-400 mt-0.5 truncate">{sub}</div>}
    </div>
  );
}
