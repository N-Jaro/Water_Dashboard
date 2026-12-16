import { useEffect, useMemo, useRef, useState } from "react";
import type * as GeoJSON from "geojson";
import { Link } from "react-router-dom";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Maximize2, Satellite, Map as MapIcon, ZoomOut } from "lucide-react";
import type { WaterSource } from "../../types/Water";
import type { SelectedFilter } from "../../types/Filter";
import { fetchBoundariesGeoJson } from "../../services/apiService";
import { getBasemapStyle, type BasemapMode } from "./basemaps";
import {
  buildTambonClusters,
  extendBoundsFromGeoJson,
  filterMatchingBoundaryFeatures,
  type TambonClusterInfo,
} from "./tambonClusters";
import { getWaterTypeColor, getWaterTypeShortLabel } from "../../lib/format";

interface OverviewMapProps {
  data: WaterSource[];
  filter: SelectedFilter;
  focusWater?: WaterSource | null;
  onSelectWater: (water: WaterSource) => void;
}

const CLUSTER_ZOOM_THRESHOLD = 11.2;

const TAMBON_CLUSTER_SRC = "overview-tambon-clusters";
const TAMBON_CLUSTER_CIRCLE = "overview-tambon-circle";
const TAMBON_CLUSTER_COUNT = "overview-tambon-count";
const TAMBON_CLUSTER_NAME = "overview-tambon-name";

const POINTS_SRC = "overview-water-points";
const POINT_LAYER = "overview-points";

const BOUNDARY_SOURCE = "overview-boundaries";
const BOUNDARY_FILL = "overview-boundary-fill";
const BOUNDARY_LINE = "overview-boundary-line";

export default function OverviewMap({
  data,
  filter,
  focusWater,
  onSelectWater,
}: OverviewMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleReadyRef = useRef(false);
  const dataRef = useRef<WaterSource[]>([]);
  const clustersRef = useRef<TambonClusterInfo[]>([]);
  const clusterGeoJsonRef = useRef<GeoJSON.FeatureCollection>({ type: "FeatureCollection", features: [] });
  const pointsGeoJsonRef = useRef<GeoJSON.FeatureCollection>({ type: "FeatureCollection", features: [] });
  const boundaryDataRef = useRef<GeoJSON.FeatureCollection | null>(null);
  const filterRef = useRef(filter);
  const onSelectRef = useRef(onSelectWater);
  const expandedByClickRef = useRef(false);
  const expandedBaseZoomRef = useRef(11.5);
  const isAutoZoomingRef = useRef(false);
  const autoZoomSeqRef = useRef(0);
  const lastClusterClickAtRef = useRef(0);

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
      ? { top: 96, bottom: 76, left: 32, right: 44 }
      : { top: 72, bottom: 96, left: 48, right: 56 };
  };

  const { clusters, clusterGeoJson, pointsGeoJson } = useMemo(
    () => buildTambonClusters(data),
    [data],
  );

  // Build concise legend from water types actually present in current dataset
  const legendTypes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of data) {
      if (!d.type || d.lat == null || d.lng == null) continue;
      counts.set(d.type, (counts.get(d.type) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([type]) => ({
        type,
        short: getWaterTypeShortLabel(type),
        color: getWaterTypeColor(type),
      }));
  }, [data]);

  dataRef.current = data;
  clustersRef.current = clusters;
  clusterGeoJsonRef.current = clusterGeoJson;
  pointsGeoJsonRef.current = pointsGeoJson;
  boundaryDataRef.current = boundaryData;
  filterRef.current = filter;
  onSelectRef.current = onSelectWater;

  // Fetch dynamic PostGIS boundaries
  useEffect(() => {
    const controller = new AbortController();
    fetchBoundariesGeoJson(filter, controller.signal)
      .then(setBoundaryData)
      .catch((err) => {
        if (err.name !== "AbortError") console.error(err);
      });
    return () => controller.abort();
  }, [filter.province, filter.district, filter.subdistrict]);

  const updateClusterVisibility = (map: maplibregl.Map) => {
    if (!styleReadyRef.current) return;
    const collapseZoom = Math.min(9.2, expandedBaseZoomRef.current - 0.6);
    if (!isAutoZoomingRef.current && expandedByClickRef.current && map.getZoom() < collapseZoom) {
      expandedByClickRef.current = false;
    }
    const singleTambon =
      Boolean(filterRef.current.subdistrict) || clustersRef.current.length <= 1;
    const showPoints =
      singleTambon || expandedByClickRef.current || map.getZoom() >= CLUSTER_ZOOM_THRESHOLD;

    setIsSeparated(showPoints);
    setIsZoomedIn(expandedByClickRef.current || map.getZoom() >= 9.5);

    const clusterVis = showPoints ? "none" : "visible";
    const pointVis = showPoints ? "visible" : "none";

    for (const id of [TAMBON_CLUSTER_CIRCLE, TAMBON_CLUSTER_COUNT, TAMBON_CLUSTER_NAME]) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", clusterVis);
    }
    if (map.getLayer(POINT_LAYER)) {
      map.setLayoutProperty(POINT_LAYER, "visibility", pointVis);
    }
  };

  const fitAllData = (map: maplibregl.Map) => {
    const f = filterRef.current;
    const bounds = new maplibregl.LngLatBounds();
    // Prefer fitting to the selected Tambon/District PostGIS polygon when available,
    // falling back to water source points if no polygon exists
    let hasBounds = false;
    const matchedBoundaries = filterMatchingBoundaryFeatures(boundaryDataRef.current, f);
    if (f.subdistrict || f.district || f.province) {
      hasBounds = extendBoundsFromGeoJson(bounds, matchedBoundaries);
    }
    if (!hasBounds) {
      hasBounds = extendBoundsFromGeoJson(bounds, pointsGeoJsonRef.current);
    }
    if (!hasBounds) {
      hasBounds = extendBoundsFromGeoJson(bounds, boundaryDataRef.current);
    }

    if (hasBounds) {
      const isSingleTambon = Boolean(f.subdistrict) || clustersRef.current.length === 1;
      const maxZoom = isSingleTambon
        ? 13.5
        : f.district
          ? 12.0
          : f.province
            ? 10.5
            : 9.2;
      map.fitBounds(bounds, {
        padding: getMapPadding(),
        maxZoom,
        duration: 550,
      });
    }
  };

  const applyLayers = (map: maplibregl.Map, shouldFit = true) => {
    if (!styleReadyRef.current) return;

    // 1. Tambon Boundaries (ALWAYS kept underneath cluster & point layers)
    const bData = boundaryDataRef.current;
    if (bData) {
      const firstOverlayLayer = map.getLayer(TAMBON_CLUSTER_CIRCLE)
        ? TAMBON_CLUSTER_CIRCLE
        : map.getLayer(POINT_LAYER)
          ? POINT_LAYER
          : undefined;
      const existingBoundary = map.getSource(BOUNDARY_SOURCE) as
        | maplibregl.GeoJSONSource
        | undefined;
      if (existingBoundary) {
        existingBoundary.setData(bData);
      } else {
        map.addSource(BOUNDARY_SOURCE, { type: "geojson", data: bData });
        map.addLayer(
          {
            id: BOUNDARY_FILL,
            type: "fill",
            source: BOUNDARY_SOURCE,
            paint: {
              "fill-color": "#0EA5E9",
              "fill-opacity": 0.08,
            },
          },
          firstOverlayLayer,
        );
        map.addLayer(
          {
            id: BOUNDARY_LINE,
            type: "line",
            source: BOUNDARY_SOURCE,
            paint: {
              "line-color": "#F59E0B",
              "line-width": 1.6,
            },
          },
          firstOverlayLayer,
        );
      }
      if (firstOverlayLayer) {
        if (map.getLayer(BOUNDARY_FILL)) map.moveLayer(BOUNDARY_FILL, firstOverlayLayer);
        if (map.getLayer(BOUNDARY_LINE)) map.moveLayer(BOUNDARY_LINE, firstOverlayLayer);
      }
    }

    // 2. Per-Tambon Cluster Source & Layers (1 bubble per Tambon)
    const cGeo = clusterGeoJsonRef.current;
    const existingClusterSrc = map.getSource(TAMBON_CLUSTER_SRC) as
      | maplibregl.GeoJSONSource
      | undefined;
    if (existingClusterSrc) {
      existingClusterSrc.setData(cGeo);
    } else {
      map.addSource(TAMBON_CLUSTER_SRC, {
        type: "geojson",
        data: cGeo,
      });

      const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
      map.addLayer({
        id: TAMBON_CLUSTER_CIRCLE,
        type: "circle",
        source: TAMBON_CLUSTER_SRC,
        paint: {
          "circle-color": [
            "step",
            ["get", "count"],
            "#06B6D4", // 1-19
            20,
            "#0284C7", // 20-49
            50,
            "#4F46E5", // 50-89
            90,
            "#D97706", // 90-149
            150,
            "#E11D48", // 150+
          ],
          "circle-radius": isMobile
            ? ["interpolate", ["linear"], ["get", "count"], 1, 9, 30, 11.5, 80, 14, 200, 16.5]
            : ["interpolate", ["linear"], ["get", "count"], 1, 14, 30, 18, 80, 22, 200, 27],
          "circle-stroke-width": isMobile ? 1.5 : 2.5,
          "circle-stroke-color": "#FFFFFF",
          "circle-opacity": 0.94,
        },
      });

      map.addLayer({
        id: TAMBON_CLUSTER_COUNT,
        type: "symbol",
        source: TAMBON_CLUSTER_SRC,
        layout: {
          "text-field": ["to-string", ["get", "count"]],
          "text-font": ["Noto Sans Bold"],
          "text-size": isMobile ? 9.5 : 12,
          "text-allow-overlap": true,
        },
        paint: { "text-color": "#FFFFFF" },
      });

      map.addLayer({
        id: TAMBON_CLUSTER_NAME,
        type: "symbol",
        source: TAMBON_CLUSTER_SRC,
        minzoom: 8.2,
        layout: {
          "text-field": ["get", "label"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 11,
          "text-offset": [0, 1.9],
          "text-anchor": "top",
          "text-optional": true,
        },
        paint: {
          "text-color": "#FFFFFF",
          "text-halo-color": "#0B3954",
          "text-halo-width": 1.6,
        },
      });
    }

    // 3. Individual Color-Coded Water Sources (NO sub-clustering — all separate cleanly!)
    const pGeo = pointsGeoJsonRef.current;
    const existingPtSrc = map.getSource(POINTS_SRC) as
      | maplibregl.GeoJSONSource
      | undefined;
    if (existingPtSrc) {
      existingPtSrc.setData(pGeo);
    } else {
      map.addSource(POINTS_SRC, {
        type: "geojson",
        data: pGeo,
      });

      map.addLayer({
        id: POINT_LAYER,
        type: "circle",
        source: POINTS_SRC,
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            11,
            6,
            14,
            8,
          ],
          "circle-stroke-width": 2,
          "circle-stroke-color": "#FFFFFF",
        },
      });
    }

    updateClusterVisibility(map);

    if (shouldFit) {
      fitAllData(map);
    }
  };

  // Init map once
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
    map.on("zoom", () => updateClusterVisibility(map));

    // 1-CLICK TAMBON CLUSTER -> zoom straight into that Tambon's PostGIS polygon (immune to outlier GPS typos!) & separate ALL markers
    const handleTambonClick = (e: maplibregl.MapLayerMouseEvent) => {
      const now = Date.now();
      if (now - lastClusterClickAtRef.current < 150) return;
      lastClusterClickAtRef.current = now;

      const feature = e.features?.[0];
      if (!feature) return;
      const clusterIdx = Number(feature.properties?.clusterIdx);
      const cluster = clustersRef.current[clusterIdx];
      if (!cluster) return;

      const seq = ++autoZoomSeqRef.current;
      expandedByClickRef.current = true;
      isAutoZoomingRef.current = true;
      const finishAutoZoom = () => {
        if (autoZoomSeqRef.current !== seq) return;
        expandedBaseZoomRef.current = map.getZoom();
        isAutoZoomingRef.current = false;
        updateClusterVisibility(map);
      };
      map.once("moveend", finishAutoZoom);

      const polyBounds = new maplibregl.LngLatBounds();
      const matchedPoly = filterMatchingBoundaryFeatures(boundaryDataRef.current, {
        province: cluster.province,
        district: cluster.district,
        subdistrict: cluster.subdistrict,
      });
      if (extendBoundsFromGeoJson(polyBounds, matchedPoly)) {
        map.fitBounds(polyBounds, {
          padding: getMapPadding(),
          maxZoom: 14.0,
          duration: 600,
        });
        updateClusterVisibility(map);
        return;
      }

      const isSinglePoint =
        Math.abs(cluster.maxLng - cluster.minLng) < 0.0005 &&
        Math.abs(cluster.maxLat - cluster.minLat) < 0.0005;

      if (isSinglePoint) {
        map.flyTo({
          center: [cluster.centerLng, cluster.centerLat],
          zoom: 13.8,
          duration: 600,
        });
      } else {
        map.fitBounds(
          [
            [cluster.minLng, cluster.minLat],
            [cluster.maxLng, cluster.maxLat],
          ],
          { padding: getMapPadding(), maxZoom: 14.0, duration: 600 },
        );
      }
      updateClusterVisibility(map);
    };

    map.on("click", TAMBON_CLUSTER_CIRCLE, handleTambonClick);
    map.on("click", TAMBON_CLUSTER_COUNT, handleTambonClick);

    // Individual marker click -> open Detail Drawer
    map.on("click", POINT_LAYER, (e) => {
      const feature = e.features?.[0];
      if (!feature) return;
      const idx = Number(feature.properties?.idx);
      const item = dataRef.current[idx];
      if (item) onSelectRef.current(item);
    });

    for (const layerId of [TAMBON_CLUSTER_CIRCLE, TAMBON_CLUSTER_COUNT, POINT_LAYER]) {
      map.on("mouseenter", layerId, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", layerId, () => {
        map.getCanvas().style.cursor = "";
      });
    }

    mapRef.current = map;
    return () => {
      styleReadyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Re-apply data/boundaries when updated
  useEffect(() => {
    if (mapRef.current && styleReadyRef.current) {
      applyLayers(mapRef.current, true);
    }
  }, [clusterGeoJson, pointsGeoJson, boundaryData]);

  // Switch basemap cleanly
  const toggleBasemap = (next: BasemapMode) => {
    if (next === basemap || !mapRef.current) return;
    setBasemap(next);
    styleReadyRef.current = false;
    mapRef.current.setStyle(getBasemapStyle(next));
  };

  // Fly to focused water source when row clicked in table (also separates markers immediately)
  useEffect(() => {
    if (!mapRef.current || !focusWater?.lat || !focusWater?.lng) return;
    mapRef.current.flyTo({
      center: [Number(focusWater.lng), Number(focusWater.lat)],
      zoom: 14.5,
      duration: 650,
    });
  }, [focusWater?.id]);

  const handleZoomOutOverview = () => {
    const map = mapRef.current;
    if (!map) return;
    expandedByClickRef.current = false;
    if (!filterRef.current.subdistrict && clustersRef.current.length > 1) {
      fitAllData(map);
    } else {
      map.easeTo({
        center: map.getCenter(),
        zoom: Math.min(map.getZoom() - 3, 8.2),
        duration: 550,
      });
    }
    updateClusterVisibility(map);
  };

  return (
    <div className="relative w-full h-full rounded-xl overflow-hidden bg-slate-200">
      <div ref={containerRef} className="w-full h-full" />

      {/* Top-Left Controls */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg bg-white/95 backdrop-blur border border-slate-200 p-0.5 shadow-sm">
          <button
            type="button"
            onClick={() => toggleBasemap("satellite")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition ${
              basemap === "satellite"
                ? "bg-navy-900 text-white"
                : "text-slate-600 hover:text-navy-900"
            }`}
          >
            <Satellite className="w-3.5 h-3.5" />
            <span>ดาวเทียม</span>
          </button>
          <button
            type="button"
            onClick={() => toggleBasemap("streets")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition ${
              basemap === "streets"
                ? "bg-navy-900 text-white"
                : "text-slate-600 hover:text-navy-900"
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
            onClick={handleZoomOutOverview}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-navy-900/95 hover:bg-navy-800 text-white text-xs font-semibold shadow-sm transition"
          >
            <ZoomOut className="w-3.5 h-3.5" />
            <span>ซูมออกภาพรวม</span>
          </button>
        )}
      </div>

      {/* Bottom-Left Dynamic Legend (collapsible on mobile so markers are never blocked) */}
      <div className="absolute bottom-3 left-3 z-10 max-w-[92%] sm:max-w-[540px]">
        {!isSeparated ? (
          <div className="bg-white/95 backdrop-blur border border-slate-200 rounded-lg px-3 py-1.5 shadow-sm text-[10px] sm:text-[11px] text-slate-700 space-y-1">
            <div className="font-semibold text-navy-900">
              กลุ่มรายตำบล ({clusters.length}) • แตะเพื่อซูมแยกหมุด
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 tabular-nums">
              {[
                ["#06B6D4", "1–19"],
                ["#0284C7", "20–49"],
                ["#4F46E5", "50–89"],
                ["#D97706", "90–149"],
                ["#E11D48", "150+"],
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
            สัญลักษณ์แผนที่ ({legendTypes.length})
          </button>
        ) : (
          <div className="bg-white/95 backdrop-blur border border-slate-200 rounded-lg px-3 py-2 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-1">
              <span className="text-[10px] font-semibold text-slate-500">
                สัญลักษณ์ประเภทแหล่งน้ำ
              </span>
              <button
                type="button"
                onClick={() => setLegendOpen(false)}
                className="text-[10px] font-semibold text-slate-400 hover:text-navy-900"
              >
                ซ่อน
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-700">
              {legendTypes.map((lt) => (
                <span key={lt.type} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full ring-1 ring-white shrink-0"
                    style={{ backgroundColor: lt.color }}
                  />
                  <span>{lt.short}</span>
                </span>
              ))}
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-[#F59E0B] inline-block" />
                ขอบเขตตำบล
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
