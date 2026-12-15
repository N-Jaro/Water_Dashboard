import { useEffect, useRef, useState } from "react";
import type * as GeoJSON from "geojson";
import { Link } from "react-router-dom";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Maximize2, Satellite, Map as MapIcon } from "lucide-react";
import type { WaterSource } from "../../types/Water";
import type { SelectedFilter } from "../../types/Filter";
import { fetchBoundariesGeoJson } from "../../services/apiService";
import { getBasemapStyle, type BasemapMode } from "./basemaps";
import { WATER_TYPE_COLORS } from "../../lib/format";

interface OverviewMapProps {
  data: WaterSource[];
  filter: SelectedFilter;
  focusWater?: WaterSource | null;
  onSelectWater: (water: WaterSource) => void;
}

const SOURCE_ID = "overview-water-sources";
const CLUSTER_LAYER = "overview-clusters";
const CLUSTER_COUNT_LAYER = "overview-cluster-count";
const POINT_LAYER = "overview-points";
const BOUNDARY_SOURCE = "overview-boundaries";
const BOUNDARY_FILL = "overview-boundary-fill";
const BOUNDARY_LINE = "overview-boundary-line";

function buildGeoJson(data: WaterSource[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: data
      .filter(
        (d) =>
          d.lat != null &&
          d.lng != null &&
          !Number.isNaN(Number(d.lat)) &&
          !Number.isNaN(Number(d.lng)),
      )
      .map((d, idx) => ({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [Number(d.lng), Number(d.lat)],
        },
        properties: {
          idx,
          id: d.id ?? idx,
          name: d.name || "",
          type: d.type || "",
          color: WATER_TYPE_COLORS[d.type] || "#0284C7",
        },
      })),
  };
}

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
  const onSelectRef = useRef(onSelectWater);
  const [basemap, setBasemap] = useState<BasemapMode>("satellite");
  const [boundaryData, setBoundaryData] = useState<GeoJSON.FeatureCollection | null>(null);

  dataRef.current = data;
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

  const applyLayers = (map: maplibregl.Map) => {
    if (!styleReadyRef.current) return;

    // 1. Tambon Boundaries
    if (boundaryData) {
      const existingBoundary = map.getSource(BOUNDARY_SOURCE) as
        | maplibregl.GeoJSONSource
        | undefined;
      if (existingBoundary) {
        existingBoundary.setData(boundaryData);
      } else {
        map.addSource(BOUNDARY_SOURCE, { type: "geojson", data: boundaryData });
        map.addLayer({
          id: BOUNDARY_FILL,
          type: "fill",
          source: BOUNDARY_SOURCE,
          paint: {
            "fill-color": "#0EA5E9",
            "fill-opacity": filter.subdistrict ? 0.14 : 0.06,
          },
        });
        map.addLayer({
          id: BOUNDARY_LINE,
          type: "line",
          source: BOUNDARY_SOURCE,
          paint: {
            "line-color": "#F59E0B",
            "line-width": filter.subdistrict ? 2.5 : 1.5,
          },
        });
      }
    }

    // 2. Clustered Water Sources
    const fc = buildGeoJson(dataRef.current);
    const existingSrc = map.getSource(SOURCE_ID) as
      | maplibregl.GeoJSONSource
      | undefined;

    if (existingSrc) {
      existingSrc.setData(fc);
    } else {
      map.addSource(SOURCE_ID, {
        type: "geojson",
        data: fc,
        cluster: true,
        clusterMaxZoom: 12,
        clusterRadius: 48,
      });

      map.addLayer({
        id: CLUSTER_LAYER,
        type: "circle",
        source: SOURCE_ID,
        filter: ["has", "point_count"],
        paint: {
          "circle-color": [
            "step",
            ["get", "point_count"],
            "#0284C7",
            30,
            "#0369A1",
            150,
            "#0B3954",
          ],
          "circle-radius": [
            "step",
            ["get", "point_count"],
            16,
            30,
            21,
            150,
            26,
          ],
          "circle-stroke-width": 2.5,
          "circle-stroke-color": "#FFFFFF",
        },
      });

      map.addLayer({
        id: CLUSTER_COUNT_LAYER,
        type: "symbol",
        source: SOURCE_ID,
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 12,
        },
        paint: { "text-color": "#FFFFFF" },
      });

      map.addLayer({
        id: POINT_LAYER,
        type: "circle",
        source: SOURCE_ID,
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": 6.5,
          "circle-stroke-width": 2,
          "circle-stroke-color": "#FFFFFF",
        },
      });
    }

    // Fit map bounds to active points/boundary
    const bounds = new maplibregl.LngLatBounds();
    let hasPoint = false;
    fc.features.forEach((f) => {
      if (f.geometry.type === "Point") {
        bounds.extend(f.geometry.coordinates as [number, number]);
        hasPoint = true;
      }
    });
    if (hasPoint) {
      map.fitBounds(bounds, { padding: 48, maxZoom: 13, duration: 500 });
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
      applyLayers(map);
    };

    map.on("style.load", onReady);
    map.on("load", onReady);

    map.on("click", CLUSTER_LAYER, async (e) => {
      const features = map.queryRenderedFeatures(e.point, {
        layers: [CLUSTER_LAYER],
      });
      const clusterId = features[0]?.properties?.cluster_id;
      if (clusterId == null) return;
      const src = map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource;
      const zoom = await src.getClusterExpansionZoom(clusterId);
      const geom = features[0].geometry;
      if (geom.type === "Point") {
        map.easeTo({ center: geom.coordinates as [number, number], zoom });
      }
    });

    map.on("click", POINT_LAYER, (e) => {
      const feature = e.features?.[0];
      if (!feature) return;
      const idx = Number(feature.properties?.idx);
      const item = dataRef.current[idx];
      if (item) onSelectRef.current(item);
    });

    for (const layerId of [CLUSTER_LAYER, POINT_LAYER]) {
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
      applyLayers(mapRef.current);
    }
  }, [data, boundaryData]);

  // Switch basemap cleanly
  const toggleBasemap = (next: BasemapMode) => {
    if (next === basemap || !mapRef.current) return;
    setBasemap(next);
    styleReadyRef.current = false;
    mapRef.current.setStyle(getBasemapStyle(next));
  };

  // Fly to focused water source when row clicked in table
  useEffect(() => {
    if (!mapRef.current || !focusWater?.lat || !focusWater?.lng) return;
    mapRef.current.flyTo({
      center: [Number(focusWater.lng), Number(focusWater.lat)],
      zoom: 15,
      duration: 700,
    });
  }, [focusWater?.id]);

  return (
    <div className="relative w-full h-full rounded-xl overflow-hidden bg-slate-200">
      <div ref={containerRef} className="w-full h-full" />

      {/* Top-Left Controls: Basemap + Fullscreen GIS link */}
      <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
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
          <span>เปิดแผนที่ GIS เต็มจอ</span>
        </Link>
      </div>

      {/* Bottom-Left Floating Legend */}
      <div className="absolute bottom-3 left-3 z-10 bg-white/95 backdrop-blur border border-slate-200 rounded-lg px-3 py-2 shadow-sm hidden sm:block">
        <div className="text-[10px] font-semibold text-slate-500 mb-1.5">สัญลักษณ์แผนที่</div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7] ring-1 ring-white" />
            สระน้ำ / อ่างเก็บน้ำ
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0D9488] ring-1 ring-white" />
            หนองน้ำ / บึง
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#4F46E5] ring-1 ring-white" />
            ประปา / บาดาล
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#F59E0B] inline-block" />
            ขอบเขตตำบล
          </span>
        </div>
      </div>
    </div>
  );
}
