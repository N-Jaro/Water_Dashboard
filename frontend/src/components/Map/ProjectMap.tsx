import { useEffect, useMemo, useRef, useState } from "react";
import type * as GeoJSON from "geojson";
import { Link } from "react-router-dom";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Maximize2, Satellite, Map as MapIcon, ZoomOut } from "lucide-react";
import type { SelectedFilter } from "../../types/Filter";
import { fetchBoundariesGeoJson, type ProjectItem } from "../../services/apiService";
import { getBasemapStyle, type BasemapMode } from "./basemaps";
import {
  extendBoundsFromGeoJson,
  filterMatchingBoundaryFeatures,
} from "./tambonClusters";
import { getStrategyColor, shortStrategyName } from "../../lib/format";

interface ProjectMapProps {
  projects: ProjectItem[];
  filter: SelectedFilter;
  onSelectProject?: (project: ProjectItem) => void;
}

interface ProjectCluster {
  province: string;
  district: string;
  subdistrict: string;
  count: number;
  centerLng: number;
  centerLat: number;
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

const CLUSTER_ZOOM_THRESHOLD = 11.2;

const CLUSTER_SRC = "pm-tambon-clusters";
const CLUSTER_CIRCLE = "pm-tambon-circle";
const CLUSTER_COUNT = "pm-tambon-count";
const CLUSTER_NAME = "pm-tambon-name";
const POINTS_SRC = "pm-points";
const POINT_LAYER = "pm-point";
const BOUNDARY_SRC = "pm-boundaries";
const BOUNDARY_FILL = "pm-boundary-fill";
const BOUNDARY_LINE = "pm-boundary-line";

function buildProjectClusters(projects: ProjectItem[]) {
  const groups = new Map<string, ProjectCluster & { sumLng: number; sumLat: number }>();
  const pointFeatures: GeoJSON.Feature[] = [];

  projects.forEach((p, idx) => {
    if (p.lat == null || p.long == null) return;
    const lat = Number(p.lat);
    const lng = Number(p.long);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    pointFeatures.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [lng, lat] },
      properties: { idx, color: getStrategyColor(p.strategy) },
    });

    const key = `${p.province}|${p.district}|${p.subdistrict}`;
    const g = groups.get(key);
    if (!g) {
      groups.set(key, {
        province: p.province,
        district: p.district,
        subdistrict: p.subdistrict,
        count: 1,
        sumLng: lng,
        sumLat: lat,
        centerLng: lng,
        centerLat: lat,
        minLng: lng,
        minLat: lat,
        maxLng: lng,
        maxLat: lat,
      });
    } else {
      g.count += 1;
      g.sumLng += lng;
      g.sumLat += lat;
      g.minLng = Math.min(g.minLng, lng);
      g.minLat = Math.min(g.minLat, lat);
      g.maxLng = Math.max(g.maxLng, lng);
      g.maxLat = Math.max(g.maxLat, lat);
    }
  });

  const clusters: ProjectCluster[] = Array.from(groups.values()).map((g) => ({
    ...g,
    centerLng: g.sumLng / g.count,
    centerLat: g.sumLat / g.count,
  }));

  const clusterGeoJson: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: clusters.map((c, clusterIdx) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [c.centerLng, c.centerLat] },
      properties: { clusterIdx, count: c.count, label: `ต.${c.subdistrict}` },
    })),
  };

  return {
    clusters,
    clusterGeoJson,
    pointsGeoJson: { type: "FeatureCollection", features: pointFeatures } as GeoJSON.FeatureCollection,
  };
}

export default function ProjectMap({ projects, filter, onSelectProject }: ProjectMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleReadyRef = useRef(false);

  const [basemap, setBasemap] = useState<BasemapMode>("satellite");
  const [boundaryData, setBoundaryData] = useState<GeoJSON.FeatureCollection | null>(null);
  const [isSeparated, setIsSeparated] = useState(false);
  const [isZoomedIn, setIsZoomedIn] = useState(false);
  const [legendOpen, setLegendOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 640 : true,
  );

  const getMapPadding = () => {
    const mobile = typeof window !== "undefined" && window.innerWidth < 640;
    return mobile
      ? { top: 96, bottom: 72, left: 32, right: 44 }
      : { top: 72, bottom: 92, left: 48, right: 56 };
  };

  const { clusters, clusterGeoJson, pointsGeoJson } = useMemo(
    () => buildProjectClusters(projects),
    [projects],
  );

  const legendStrategies = useMemo(() => {
    const seen = new Map<string, number>();
    for (const p of projects) {
      if (!p.strategy || p.lat == null || p.long == null) continue;
      seen.set(p.strategy, (seen.get(p.strategy) || 0) + 1);
    }
    return Array.from(seen.keys())
      .sort((a, b) => a.localeCompare(b, "th"))
      .map((s) => ({ s, short: shortStrategyName(s), color: getStrategyColor(s) }));
  }, [projects]);

  const projectsRef = useRef(projects);
  const clustersRef = useRef(clusters);
  const clusterGeoRef = useRef(clusterGeoJson);
  const pointsGeoRef = useRef(pointsGeoJson);
  const boundaryRef = useRef(boundaryData);
  const filterRef = useRef(filter);
  const onSelectRef = useRef(onSelectProject);
  const expandedByClickRef = useRef(false);
  const expandedBaseZoomRef = useRef(11.5);
  const isAutoZoomingRef = useRef(false);
  const autoZoomSeqRef = useRef(0);
  const lastClusterClickAtRef = useRef(0);

  projectsRef.current = projects;
  clustersRef.current = clusters;
  clusterGeoRef.current = clusterGeoJson;
  pointsGeoRef.current = pointsGeoJson;
  boundaryRef.current = boundaryData;
  filterRef.current = filter;
  onSelectRef.current = onSelectProject;

  useEffect(() => {
    const controller = new AbortController();
    fetchBoundariesGeoJson(filter, controller.signal)
      .then(setBoundaryData)
      .catch((err) => {
        if (err.name !== "AbortError") console.error(err);
      });
    return () => controller.abort();
  }, [filter.province, filter.district, filter.subdistrict]);

  const updateVisibility = (map: maplibregl.Map) => {
    if (!styleReadyRef.current) return;
    const collapseZoom = Math.min(9.2, expandedBaseZoomRef.current - 0.6);
    if (!isAutoZoomingRef.current && expandedByClickRef.current && map.getZoom() < collapseZoom) {
      expandedByClickRef.current = false;
    }
    const single = Boolean(filterRef.current.subdistrict) || clustersRef.current.length <= 1;
    const showPoints =
      single || expandedByClickRef.current || map.getZoom() >= CLUSTER_ZOOM_THRESHOLD;
    setIsSeparated(showPoints);
    setIsZoomedIn(expandedByClickRef.current || map.getZoom() >= 9.5);
    for (const id of [CLUSTER_CIRCLE, CLUSTER_COUNT, CLUSTER_NAME]) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", showPoints ? "none" : "visible");
    }
    if (map.getLayer(POINT_LAYER)) {
      map.setLayoutProperty(POINT_LAYER, "visibility", showPoints ? "visible" : "none");
    }
  };

  const fitAllData = (map: maplibregl.Map) => {
    const f = filterRef.current;
    const bounds = new maplibregl.LngLatBounds();
    let has = false;
    if (f.subdistrict || f.district || f.province) {
      has = extendBoundsFromGeoJson(bounds, filterMatchingBoundaryFeatures(boundaryRef.current, f));
    }
    if (!has) has = extendBoundsFromGeoJson(bounds, pointsGeoRef.current);
    if (!has) has = extendBoundsFromGeoJson(bounds, boundaryRef.current);
    if (!has) return;
    const single = Boolean(f.subdistrict) || clustersRef.current.length === 1;
    const maxZoom = single ? 13.5 : f.district ? 12 : f.province ? 10.5 : 9.2;
    map.fitBounds(bounds, { padding: getMapPadding(), maxZoom, duration: 550 });
  };

  const applyLayers = (map: maplibregl.Map, shouldFit: boolean) => {
    if (!styleReadyRef.current) return;

    // Clusters + points first so boundaries can be inserted beneath them
    const cSrc = map.getSource(CLUSTER_SRC) as maplibregl.GeoJSONSource | undefined;
    if (cSrc) {
      cSrc.setData(clusterGeoRef.current);
    } else {
      const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
      map.addSource(CLUSTER_SRC, { type: "geojson", data: clusterGeoRef.current });
      map.addLayer({
        id: CLUSTER_CIRCLE,
        type: "circle",
        source: CLUSTER_SRC,
        paint: {
          "circle-color": [
            "step",
            ["get", "count"],
            "#38BDF8",
            5,
            "#0284C7",
            10,
            "#4F46E5",
            20,
            "#D97706",
            35,
            "#E11D48",
          ],
          "circle-radius": isMobile
            ? ["interpolate", ["linear"], ["get", "count"], 1, 9, 10, 11.5, 25, 14, 50, 16]
            : ["interpolate", ["linear"], ["get", "count"], 1, 13, 10, 17, 25, 21, 50, 25],
          "circle-stroke-width": isMobile ? 1.5 : 2.5,
          "circle-stroke-color": "#FFFFFF",
          "circle-opacity": 0.94,
        },
      });
      map.addLayer({
        id: CLUSTER_COUNT,
        type: "symbol",
        source: CLUSTER_SRC,
        layout: {
          "text-field": ["to-string", ["get", "count"]],
          "text-font": ["Noto Sans Bold"],
          "text-size": isMobile ? 9.5 : 12,
          "text-allow-overlap": true,
        },
        paint: { "text-color": "#FFFFFF" },
      });
      map.addLayer({
        id: CLUSTER_NAME,
        type: "symbol",
        source: CLUSTER_SRC,
        minzoom: 8.2,
        layout: {
          "text-field": ["get", "label"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 11,
          "text-offset": [0, 1.9],
          "text-anchor": "top",
          "text-optional": true,
        },
        paint: { "text-color": "#FFFFFF", "text-halo-color": "#312E81", "text-halo-width": 1.6 },
      });
    }

    const pSrc = map.getSource(POINTS_SRC) as maplibregl.GeoJSONSource | undefined;
    if (pSrc) {
      pSrc.setData(pointsGeoRef.current);
    } else {
      map.addSource(POINTS_SRC, { type: "geojson", data: pointsGeoRef.current });
      map.addLayer({
        id: POINT_LAYER,
        type: "circle",
        source: POINTS_SRC,
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 6.5, 14, 8.5],
          "circle-stroke-width": 2,
          "circle-stroke-color": "#FFFFFF",
        },
      });
    }

    const bData = boundaryRef.current;
    if (bData) {
      const bSrc = map.getSource(BOUNDARY_SRC) as maplibregl.GeoJSONSource | undefined;
      if (bSrc) {
        bSrc.setData(bData);
      } else {
        map.addSource(BOUNDARY_SRC, { type: "geojson", data: bData });
        map.addLayer(
          {
            id: BOUNDARY_FILL,
            type: "fill",
            source: BOUNDARY_SRC,
            paint: { "fill-color": "#0EA5E9", "fill-opacity": 0.08 },
          },
          CLUSTER_CIRCLE,
        );
        map.addLayer(
          {
            id: BOUNDARY_LINE,
            type: "line",
            source: BOUNDARY_SRC,
            paint: { "line-color": "#F59E0B", "line-width": 1.6 },
          },
          CLUSTER_CIRCLE,
        );
      }
      map.moveLayer(BOUNDARY_FILL, CLUSTER_CIRCLE);
      map.moveLayer(BOUNDARY_LINE, CLUSTER_CIRCLE);
    }

    updateVisibility(map);
    if (shouldFit) fitAllData(map);
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getBasemapStyle("satellite"),
      center: [102.83, 16.43],
      zoom: 7.5,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    const onReady = () => {
      styleReadyRef.current = true;
      applyLayers(map, true);
    };
    map.on("style.load", onReady);
    map.on("load", onReady);
    map.on("zoom", () => updateVisibility(map));

    const handleClusterClick = (e: maplibregl.MapLayerMouseEvent) => {
      const now = Date.now();
      if (now - lastClusterClickAtRef.current < 150) return;
      lastClusterClickAtRef.current = now;

      const idx = Number(e.features?.[0]?.properties?.clusterIdx);
      const c = clustersRef.current[idx];
      if (!c) return;

      // Prefer fitting to the Tambon's exact PostGIS polygon with full directional buffer padding (no forced zoom override!)
      const seq = ++autoZoomSeqRef.current;
      expandedByClickRef.current = true;
      isAutoZoomingRef.current = true;
      map.once("moveend", () => {
        if (autoZoomSeqRef.current !== seq) return;
        expandedBaseZoomRef.current = map.getZoom();
        isAutoZoomingRef.current = false;
        updateVisibility(map);
      });
      const polyBounds = new maplibregl.LngLatBounds();
      const matchedPoly = filterMatchingBoundaryFeatures(boundaryRef.current, {
        province: c.province,
        district: c.district,
        subdistrict: c.subdistrict,
      });
      if (extendBoundsFromGeoJson(polyBounds, matchedPoly)) {
        map.fitBounds(polyBounds, {
          padding: getMapPadding(),
          maxZoom: 14.0,
          duration: 600,
        });
        updateVisibility(map);
        return;
      }

      const isSingle =
        Math.abs(c.maxLng - c.minLng) < 0.0005 && Math.abs(c.maxLat - c.minLat) < 0.0005;
      if (isSingle) {
        map.flyTo({ center: [c.centerLng, c.centerLat], zoom: 13.8, duration: 600 });
        updateVisibility(map);
        return;
      }
      map.fitBounds(
        [
          [c.minLng, c.minLat],
          [c.maxLng, c.maxLat],
        ],
        { padding: getMapPadding(), maxZoom: 14.0, duration: 600 },
      );
      updateVisibility(map);
    };
    map.on("click", CLUSTER_CIRCLE, handleClusterClick);
    map.on("click", CLUSTER_COUNT, handleClusterClick);

    map.on("click", POINT_LAYER, (e) => {
      const idx = Number(e.features?.[0]?.properties?.idx);
      const item = projectsRef.current[idx];
      if (item) onSelectRef.current?.(item);
    });

    for (const id of [CLUSTER_CIRCLE, CLUSTER_COUNT, POINT_LAYER]) {
      map.on("mouseenter", id, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", id, () => (map.getCanvas().style.cursor = ""));
    }

    mapRef.current = map;
    return () => {
      styleReadyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapRef.current && styleReadyRef.current) applyLayers(mapRef.current, true);
  }, [clusterGeoJson, pointsGeoJson, boundaryData]);

  const toggleBasemap = (next: BasemapMode) => {
    if (next === basemap || !mapRef.current) return;
    setBasemap(next);
    styleReadyRef.current = false;
    mapRef.current.setStyle(getBasemapStyle(next));
  };

  const handleZoomOut = () => {
    const map = mapRef.current;
    if (!map) return;
    expandedByClickRef.current = false;
    if (!filterRef.current.subdistrict && clustersRef.current.length > 1) {
      fitAllData(map);
    } else {
      map.easeTo({ center: map.getCenter(), zoom: Math.min(map.getZoom() - 3, 8.2), duration: 550 });
    }
    updateVisibility(map);
  };

  return (
    <div className="relative w-full h-full rounded-xl overflow-hidden bg-slate-200">
      <div ref={containerRef} className="w-full h-full" />

      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg bg-white/95 backdrop-blur border border-slate-200 p-0.5 shadow-sm">
          <button
            type="button"
            onClick={() => toggleBasemap("satellite")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition ${
              basemap === "satellite" ? "bg-navy-900 text-white" : "text-slate-600 hover:text-navy-900"
            }`}
          >
            <Satellite className="w-3.5 h-3.5" />
            <span>ดาวเทียม</span>
          </button>
          <button
            type="button"
            onClick={() => toggleBasemap("streets")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition ${
              basemap === "streets" ? "bg-navy-900 text-white" : "text-slate-600 hover:text-navy-900"
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span>แผนที่ถนน</span>
          </button>
        </div>

        <Link
          to="/map"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/95 backdrop-blur border border-slate-200 text-xs font-semibold text-navy-900 hover:bg-navy-900 hover:text-white shadow-sm transition"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>แผนที่ GIS เต็มจอ</span>
        </Link>

        {isZoomedIn && (
          <button
            type="button"
            onClick={handleZoomOut}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-navy-900/95 hover:bg-navy-800 text-white text-xs font-semibold shadow-sm transition"
          >
            <ZoomOut className="w-3.5 h-3.5" />
            <span>ซูมออกภาพรวม</span>
          </button>
        )}
      </div>

      <div className="absolute bottom-3 left-3 z-10 max-w-[92%]">
        {!isSeparated ? (
          <div className="bg-white/95 backdrop-blur border border-slate-200 rounded-lg px-3 py-1.5 shadow-sm text-[10px] sm:text-[11px] text-slate-700 space-y-1">
            <div className="font-semibold text-navy-900">
              กลุ่มโครงการรายตำบล ({clusters.length}) • แตะเพื่อซูมแยกหมุด
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
              {[
                ["#38BDF8", "1–4"],
                ["#0284C7", "5–9"],
                ["#4F46E5", "10–19"],
                ["#D97706", "20–34"],
                ["#E11D48", "35+"],
              ].map(([hex, lbl]) => (
                <span key={lbl} className="inline-flex items-center gap-1">
                  <span
                    className="w-2.5 h-2.5 rounded-full ring-1 ring-white shrink-0"
                    style={{ backgroundColor: hex }}
                  />
                  <span>{lbl}</span>
                </span>
              ))}
            </div>
          </div>
        ) : !legendOpen ? (
          <button
            type="button"
            onClick={() => setLegendOpen(true)}
            className="bg-white/95 backdrop-blur border border-slate-200 rounded-lg px-3 py-1.5 shadow-sm text-[11px] font-semibold text-navy-900 hover:bg-slate-50"
          >
            สัญลักษณ์ยุทธศาสตร์ ({legendStrategies.length})
          </button>
        ) : (
          <div className="bg-white/95 backdrop-blur border border-slate-200 rounded-lg px-3 py-2 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-1">
              <span className="text-[10px] font-semibold text-slate-500">สีตามยุทธศาสตร์</span>
              <button
                type="button"
                onClick={() => setLegendOpen(false)}
                className="text-[10px] font-semibold text-slate-400 hover:text-navy-900"
              >
                ซ่อน
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-700">
              {legendStrategies.map((ls) => (
                <span key={ls.s} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full ring-1 ring-white shrink-0"
                    style={{ backgroundColor: ls.color }}
                  />
                  <span className="max-w-[160px] truncate">{ls.short}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
