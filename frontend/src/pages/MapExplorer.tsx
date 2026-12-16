import { useEffect, useRef, useState } from "react";
import type * as GeoJSON from "geojson";
import { useNavigate } from "react-router-dom";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  Layers,
  Droplets,
  AlertTriangle,
  FolderKanban,
  Map as MapIcon,
  Satellite,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  SlidersHorizontal,
  ZoomOut,
} from "lucide-react";
import type { SelectedFilter } from "../types/Filter";
import type { WaterSource } from "../types/Water";
import {
  fetchChoroplethBoundaries,
  fetchProjectsForMap,
  fetchWaterProblemsForMap,
  type FilterOptionsResponse,
  type ProjectItem,
  type WaterProblemPin,
} from "../services/apiService";
import { getBasemapStyle, type BasemapMode } from "../components/Map/basemaps";
import {
  buildTambonClusters,
  extendBoundsFromGeoJson,
  filterMatchingBoundaryFeatures,
  type TambonClusterInfo,
} from "../components/Map/tambonClusters";
import WaterSourceDrawer from "../components/Drawer/WaterSourceDrawer";
import ProjectDetailDrawer from "../components/Drawer/ProjectDetailDrawer";
import {
  formatCompactBudget,
  formatCompactVolume,
  formatNumber,
  getProblemColor,
} from "../lib/format";

interface MapExplorerProps {
  filter: SelectedFilter;
  setFilter: (next: SelectedFilter) => void;
  filterOptions: FilterOptionsResponse;
  waterData: WaterSource[];
}

type ChoroplethMode = "outline" | "storage" | "problems" | "budget";

const CHORO_SRC = "gis-choropleth-src";
const CHORO_FILL = "gis-choropleth-fill";
const CHORO_LINE = "gis-choropleth-line";

const WS_CLUSTER_SRC = "gis-ws-cluster-src";
const WS_CLUSTER = "gis-ws-cluster";
const WS_CLUSTER_COUNT = "gis-ws-cluster-count";
const WS_CLUSTER_NAME = "gis-ws-cluster-name";
const WS_SRC = "gis-ws-src";
const WS_POINT = "gis-ws-point";
const GIS_CLUSTER_ZOOM = 11.2;

const PROB_SRC = "gis-prob-src";
const PROB_POINT = "gis-prob-point";

const PROJ_SRC = "gis-proj-src";
const PROJ_POINT = "gis-proj-point";

export default function MapExplorer({
  filter,
  setFilter,
  filterOptions,
  waterData,
}: MapExplorerProps) {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const styleReadyRef = useRef(false);

  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : true,
  );
  const [basemap, setBasemap] = useState<BasemapMode>("satellite");
  const [isZoomedIn, setIsZoomedIn] = useState(false);
  const [choroplethMode, setChoroplethMode] = useState<ChoroplethMode>("storage");
  const [showSources, setShowSources] = useState(true);
  const [showProblems, setShowProblems] = useState(true);
  const [showProjects, setShowProjects] = useState(false);

  const [boundaries, setBoundaries] = useState<GeoJSON.FeatureCollection | null>(null);
  const [problems, setProblems] = useState<WaterProblemPin[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);

  const [drawerWater, setDrawerWater] = useState<WaterSource | null>(null);
  const [drawerProject, setDrawerProject] = useState<ProjectItem | null>(null);

  const waterRef = useRef(waterData);
  const clustersRef = useRef<TambonClusterInfo[]>([]);
  const clusterGeoJsonRef = useRef<GeoJSON.FeatureCollection>({ type: "FeatureCollection", features: [] });
  const pointsGeoJsonRef = useRef<GeoJSON.FeatureCollection>({ type: "FeatureCollection", features: [] });
  const filterRef = useRef(filter);
  const problemsRef = useRef(problems);
  const projectsRef = useRef(projects);
  const boundariesRef = useRef(boundaries);
  const expandedByClickRef = useRef(false);
  const expandedBaseZoomRef = useRef(11.5);
  const isAutoZoomingRef = useRef(false);
  const autoZoomSeqRef = useRef(0);
  const lastClusterClickAtRef = useRef(0);
  const stateRef = useRef({ choroplethMode, showSources, showProblems, showProjects });

  const { clusters, clusterGeoJson, pointsGeoJson } = buildTambonClusters(waterData);

  waterRef.current = waterData;
  clustersRef.current = clusters;
  clusterGeoJsonRef.current = clusterGeoJson;
  pointsGeoJsonRef.current = pointsGeoJson;
  filterRef.current = filter;
  problemsRef.current = problems;
  projectsRef.current = projects;
  boundariesRef.current = boundaries;
  stateRef.current = { choroplethMode, showSources, showProblems, showProjects };

  // Fetch Choropleth boundaries, Problem pins, and Project pins
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetchChoroplethBoundaries(filter, controller.signal),
      fetchWaterProblemsForMap(filter, controller.signal),
      fetchProjectsForMap(
        {
          province: filter.province,
          district: filter.district,
          subdistrict: filter.subdistrict,
        },
        controller.signal,
      ),
    ])
      .then(([b, prob, proj]) => {
        setBoundaries(b);
        setProblems(prob);
        setProjects(proj);
      })
      .catch((err) => {
        if (err.name !== "AbortError") console.error(err);
      });
    return () => controller.abort();
  }, [filter.province, filter.district, filter.subdistrict]);

  const getChoroplethFillPaint = (mode: ChoroplethMode): any => {
    if (mode === "outline") return "#0EA5E9";
    if (mode === "storage") {
      return [
        "interpolate",
        ["linear"],
        ["get", "totalStorage"],
        0,
        "#E0F2FE",
        500_000,
        "#7DD3FC",
        5_000_000,
        "#0284C7",
        50_000_000,
        "#0B3954",
      ];
    }
    if (mode === "problems") {
      return [
        "interpolate",
        ["linear"],
        ["get", "problemCount"],
        0,
        "#FEF3C7",
        5,
        "#FBBF24",
        15,
        "#EA580C",
        30,
        "#BE123C",
      ];
    }
    // budget
    return [
      "interpolate",
      ["linear"],
      ["get", "totalBudget"],
      0,
      "#E0E7FF",
      2_000_000,
      "#818CF8",
      15_000_000,
      "#4F46E5",
      50_000_000,
      "#312E81",
    ];
  };

  const syncMapLayers = (map: maplibregl.Map, fit = false) => {
    if (!styleReadyRef.current) return;
    const { choroplethMode: mode, showSources: sWs, showProblems: sProb, showProjects: sProj } =
      stateRef.current;

    // 1. Choropleth Tambon Boundaries (ALWAYS kept underneath cluster & point layers)
    const bData = boundariesRef.current;
    if (bData) {
      const firstOverlayLayer = map.getLayer(WS_CLUSTER)
        ? WS_CLUSTER
        : map.getLayer(WS_POINT)
          ? WS_POINT
          : map.getLayer(PROB_POINT)
            ? PROB_POINT
            : map.getLayer(PROJ_POINT)
              ? PROJ_POINT
              : undefined;
      const src = map.getSource(CHORO_SRC) as maplibregl.GeoJSONSource | undefined;
      if (src) {
        src.setData(bData);
      } else {
        map.addSource(CHORO_SRC, { type: "geojson", data: bData });
        map.addLayer(
          {
            id: CHORO_FILL,
            type: "fill",
            source: CHORO_SRC,
            paint: {
              "fill-color": getChoroplethFillPaint(mode),
              "fill-opacity": mode === "outline" ? 0.08 : 0.45,
            },
          },
          firstOverlayLayer,
        );
        map.addLayer(
          {
            id: CHORO_LINE,
            type: "line",
            source: CHORO_SRC,
            paint: {
              "line-color": mode === "outline" ? "#F59E0B" : "#FFFFFF",
              "line-width": 1.6,
            },
          },
          firstOverlayLayer,
        );
      }
      if (firstOverlayLayer) {
        if (map.getLayer(CHORO_FILL)) map.moveLayer(CHORO_FILL, firstOverlayLayer);
        if (map.getLayer(CHORO_LINE)) map.moveLayer(CHORO_LINE, firstOverlayLayer);
      }
      if (map.getLayer(CHORO_FILL)) {
        map.setPaintProperty(CHORO_FILL, "fill-color", getChoroplethFillPaint(mode));
        map.setPaintProperty(
          CHORO_FILL,
          "fill-opacity",
          mode === "outline" ? 0.08 : 0.48,
        );
      }
      if (map.getLayer(CHORO_LINE)) {
        map.setPaintProperty(
          CHORO_LINE,
          "line-color",
          mode === "outline" ? "#F59E0B" : "#FFFFFF",
        );
      }
    }

    // 2. Per-Tambon Clusters + Individual Color-Coded Water Sources (1-click expand!)
    const cGeo = clusterGeoJsonRef.current;
    const pGeo = pointsGeoJsonRef.current;
    const cSrc = map.getSource(WS_CLUSTER_SRC) as maplibregl.GeoJSONSource | undefined;
    if (cSrc) {
      cSrc.setData(cGeo);
    } else {
      const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
      map.addSource(WS_CLUSTER_SRC, { type: "geojson", data: cGeo });
      map.addLayer({
        id: WS_CLUSTER,
        type: "circle",
        source: WS_CLUSTER_SRC,
        paint: {
          "circle-color": [
            "step",
            ["get", "count"],
            "#06B6D4",
            20,
            "#0284C7",
            50,
            "#4F46E5",
            90,
            "#D97706",
            150,
            "#E11D48",
          ],
          "circle-radius": isMobile
            ? ["interpolate", ["linear"], ["get", "count"], 1, 9, 30, 11.5, 80, 14, 200, 16.5]
            : ["interpolate", ["linear"], ["get", "count"], 1, 14, 30, 18, 80, 22, 200, 27],
          "circle-stroke-width": isMobile ? 1.5 : 2.5,
          "circle-stroke-color": "#FFFFFF",
        },
      });
      map.addLayer({
        id: WS_CLUSTER_COUNT,
        type: "symbol",
        source: WS_CLUSTER_SRC,
        layout: {
          "text-field": ["to-string", ["get", "count"]],
          "text-font": ["Noto Sans Bold"],
          "text-size": isMobile ? 9.5 : 12,
          "text-allow-overlap": true,
        },
        paint: { "text-color": "#FFFFFF" },
      });
      map.addLayer({
        id: WS_CLUSTER_NAME,
        type: "symbol",
        source: WS_CLUSTER_SRC,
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

    const wsSrc = map.getSource(WS_SRC) as maplibregl.GeoJSONSource | undefined;
    if (wsSrc) {
      wsSrc.setData(pGeo);
    } else {
      map.addSource(WS_SRC, {
        type: "geojson",
        data: pGeo,
      });
      map.addLayer({
        id: WS_POINT,
        type: "circle",
        source: WS_SRC,
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 6, 14, 8],
          "circle-stroke-width": 2,
          "circle-stroke-color": "#FFFFFF",
        },
      });
    }

    const singleTambon =
      Boolean(filterRef.current.subdistrict) || clustersRef.current.length <= 1;
    const showSeparated =
      singleTambon || expandedByClickRef.current || map.getZoom() >= GIS_CLUSTER_ZOOM;

    const clusterVis = sWs && !showSeparated ? "visible" : "none";
    const pointVis = sWs && showSeparated ? "visible" : "none";
    for (const id of [WS_CLUSTER, WS_CLUSTER_COUNT, WS_CLUSTER_NAME]) {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", clusterVis);
    }
    if (map.getLayer(WS_POINT)) {
      map.setLayoutProperty(WS_POINT, "visibility", pointVis);
    }

    // 3. Water Problems Layer
    const probFc: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: problemsRef.current.map((p, idx) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [Number(p.lng), Number(p.lat)] },
        properties: {
          idx,
          color: getProblemColor(p.category),
        },
      })),
    };
    const probSrc = map.getSource(PROB_SRC) as maplibregl.GeoJSONSource | undefined;
    if (probSrc) {
      probSrc.setData(probFc);
    } else {
      map.addSource(PROB_SRC, { type: "geojson", data: probFc });
      map.addLayer({
        id: PROB_POINT,
        type: "circle",
        source: PROB_SRC,
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": 7.5,
          "circle-stroke-width": 2.2,
          "circle-stroke-color": "#FEF2F2",
        },
      });
    }
    if (map.getLayer(PROB_POINT)) {
      map.setLayoutProperty(PROB_POINT, "visibility", sProb ? "visible" : "none");
    }

    // 4. Project Bank Layer
    const projFc: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: projectsRef.current
        .filter((p) => p.lat != null && p.long != null)
        .map((p, idx) => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: [Number(p.long), Number(p.lat)] },
          properties: { idx },
        })),
    };
    const projSrc = map.getSource(PROJ_SRC) as maplibregl.GeoJSONSource | undefined;
    if (projSrc) {
      projSrc.setData(projFc);
    } else {
      map.addSource(PROJ_SRC, { type: "geojson", data: projFc });
      map.addLayer({
        id: PROJ_POINT,
        type: "circle",
        source: PROJ_SRC,
        paint: {
          "circle-color": "#4F46E5",
          "circle-radius": 7.5,
          "circle-stroke-width": 2.2,
          "circle-stroke-color": "#FFFFFF",
        },
      });
    }
    if (map.getLayer(PROJ_POINT)) {
      map.setLayoutProperty(PROJ_POINT, "visibility", sProj ? "visible" : "none");
    }

    if (fit) {
      const f = filterRef.current;
      const bounds = new maplibregl.LngLatBounds();
      let hasBounds = false;
      const matchedBoundaries = filterMatchingBoundaryFeatures(boundariesRef.current, f);
      if (f.subdistrict || f.district || f.province) {
        hasBounds = extendBoundsFromGeoJson(bounds, matchedBoundaries);
      }
      if (!hasBounds) {
        hasBounds = extendBoundsFromGeoJson(bounds, pGeo);
      }
      if (!hasBounds) {
        hasBounds = extendBoundsFromGeoJson(bounds, boundariesRef.current);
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
        const mobile = typeof window !== "undefined" && window.innerWidth < 640;
        map.fitBounds(bounds, {
          padding: mobile
            ? { top: 96, bottom: 96, left: 32, right: 44 }
            : { top: 76, bottom: 104, left: 56, right: 64 },
          maxZoom,
          duration: 550,
        });
      }
    }
  };

  // Init MapLibre once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getBasemapStyle("satellite"),
      center: [102.83, 16.43],
      zoom: 7.5,
    });
    map.addControl(new maplibregl.NavigationControl(), "top-right");

    const onReady = () => {
      styleReadyRef.current = true;
      syncMapLayers(map, true);
    };
    map.on("style.load", onReady);
    map.on("load", onReady);
    map.on("zoom", () => {
      if (!styleReadyRef.current) return;
      const collapseZoom = Math.min(9.2, expandedBaseZoomRef.current - 0.6);
      if (!isAutoZoomingRef.current && expandedByClickRef.current && map.getZoom() < collapseZoom) {
        expandedByClickRef.current = false;
      }
      setIsZoomedIn(expandedByClickRef.current || map.getZoom() >= 9.5);
      const { showSources: sWs } = stateRef.current;
      const singleTambon =
        Boolean(filterRef.current.subdistrict) || clustersRef.current.length <= 1;
      const showSeparated =
        singleTambon || expandedByClickRef.current || map.getZoom() >= GIS_CLUSTER_ZOOM;
      for (const id of [WS_CLUSTER, WS_CLUSTER_COUNT, WS_CLUSTER_NAME]) {
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, "visibility", sWs && !showSeparated ? "visible" : "none");
        }
      }
      if (map.getLayer(WS_POINT)) {
        map.setLayoutProperty(WS_POINT, "visibility", sWs && showSeparated ? "visible" : "none");
      }
    });

    // 1-Click Tambon Cluster -> zoom straight to Tambon's PostGIS polygon & separate ALL markers
    const handleTambonClick = (e: maplibregl.MapLayerMouseEvent) => {
      const now = Date.now();
      if (now - lastClusterClickAtRef.current < 150) return;
      lastClusterClickAtRef.current = now;

      const feature = e.features?.[0];
      if (!feature) return;
      const cIdx = Number(feature.properties?.clusterIdx);
      const cluster = clustersRef.current[cIdx];
      if (!cluster) return;

      const seq = ++autoZoomSeqRef.current;
      expandedByClickRef.current = true;
      isAutoZoomingRef.current = true;
      setIsZoomedIn(true);
      map.once("moveend", () => {
        if (autoZoomSeqRef.current !== seq) return;
        expandedBaseZoomRef.current = map.getZoom();
        isAutoZoomingRef.current = false;
        syncMapLayers(map, false);
      });
      const mobile = typeof window !== "undefined" && window.innerWidth < 640;
      const pad = mobile
        ? { top: 96, bottom: 96, left: 32, right: 44 }
        : { top: 76, bottom: 104, left: 56, right: 64 };

      const polyBounds = new maplibregl.LngLatBounds();
      const matchedPoly = filterMatchingBoundaryFeatures(boundariesRef.current, {
        province: cluster.province,
        district: cluster.district,
        subdistrict: cluster.subdistrict,
      });
      if (extendBoundsFromGeoJson(polyBounds, matchedPoly)) {
        map.fitBounds(polyBounds, { padding: pad, maxZoom: 14.0, duration: 600 });
        syncMapLayers(map, false);
        return;
      }

      const isSingle =
        Math.abs(cluster.maxLng - cluster.minLng) < 0.0005 &&
        Math.abs(cluster.maxLat - cluster.minLat) < 0.0005;
      if (isSingle) {
        map.flyTo({ center: [cluster.centerLng, cluster.centerLat], zoom: 13.8, duration: 600 });
      } else {
        map.fitBounds(
          [
            [cluster.minLng, cluster.minLat],
            [cluster.maxLng, cluster.maxLat],
          ],
          { padding: pad, maxZoom: 14.0, duration: 600 },
        );
      }
      syncMapLayers(map, false);
    };
    map.on("click", WS_CLUSTER, handleTambonClick);
    map.on("click", WS_CLUSTER_COUNT, handleTambonClick);

    // Water source click -> open Drawer
    map.on("click", WS_POINT, (e) => {
      const idx = Number(e.features?.[0]?.properties?.idx);
      const item = waterRef.current[idx];
      if (item) setDrawerWater(item);
    });

    // Project click -> open Project Drawer
    map.on("click", PROJ_POINT, (e) => {
      const idx = Number(e.features?.[0]?.properties?.idx);
      const valid = projectsRef.current.filter((p) => p.lat != null && p.long != null);
      const item = valid[idx];
      if (item) setDrawerProject(item);
    });

    // Problem pin click -> Popup
    map.on("click", PROB_POINT, (e) => {
      const idx = Number(e.features?.[0]?.properties?.idx);
      const p = problemsRef.current[idx];
      if (!p) return;
      popupRef.current?.remove();
      popupRef.current = new maplibregl.Popup({ maxWidth: "300px" })
        .setLngLat([p.lng, p.lat])
        .setHTML(
          `<div class="text-xs space-y-1">
            <div class="inline-block px-2 py-0.5 rounded-full text-white font-semibold" style="background:${getProblemColor(p.category)}">${p.category}</div>
            <div class="font-bold text-slate-900 text-sm">${p.desc || "พื้นที่ประสบปัญหาด้านน้ำ"}</div>
            <div class="text-slate-500">ต.${p.subdistrict} อ.${p.district} จ.${p.province}</div>
            <div class="pt-1 border-t border-slate-100 text-slate-700">
              ครัวเรือนได้รับผลกระทบ: <strong>${formatNumber(p.affectedHouseholds)}</strong> ครัวเรือน<br/>
              พื้นที่ได้รับผลกระทบ: <strong>${formatNumber(p.affectedAreaRai, 1)}</strong> ไร่
            </div>
          </div>`,
        )
        .addTo(map);
    });

    // Polygon click (only if no point layer was clicked directly on top)
    map.on("click", CHORO_FILL, (e) => {
      const topPoints = map.queryRenderedFeatures(e.point, {
        layers: [WS_CLUSTER, WS_POINT, PROB_POINT, PROJ_POINT].filter((id) =>
          Boolean(map.getLayer(id)),
        ),
      });
      if (topPoints.length > 0) return;

      const props = e.features?.[0]?.properties;
      if (!props) return;
      const stFmt = formatCompactVolume(Number(props.totalStorage || 0));
      const bdFmt = formatCompactBudget(Number(props.totalBudget || 0));

      const container = document.createElement("div");
      container.className = "text-xs space-y-1.5";
      container.innerHTML = `
        <div class="font-bold text-sm text-[#0B3954]">ต.${props.subdistrict}</div>
        <div class="text-slate-500">อ.${props.district} จ.${props.province}</div>
        <div class="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-100">
          <div>แหล่งน้ำ: <strong>${formatNumber(Number(props.sourceCount))}</strong></div>
          <div>ปัญหา: <strong>${formatNumber(Number(props.problemCount))}</strong> จุด</div>
          <div>กักเก็บ: <strong>${stFmt.short}</strong> ${stFmt.unit}</div>
          <div>งบแผนน้ำ: <strong>${bdFmt.short}</strong> ${bdFmt.unit}</div>
        </div>
      `;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "เปิดรายงานสรุปตำบล →";
      btn.className =
        "w-full mt-2 py-1.5 px-3 rounded-lg bg-[#0B3954] text-white font-semibold hover:bg-[#104E70] cursor-pointer";
      btn.onclick = () => navigate(`/tambon/${props.id}`);
      container.appendChild(btn);

      popupRef.current?.remove();
      popupRef.current = new maplibregl.Popup({ maxWidth: "280px" })
        .setLngLat(e.lngLat)
        .setDOMContent(container)
        .addTo(map);
    });

    for (const id of [WS_CLUSTER, WS_POINT, PROB_POINT, PROJ_POINT, CHORO_FILL]) {
      map.on("mouseenter", id, () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", id, () => (map.getCanvas().style.cursor = ""));
    }

    mapRef.current = map;
    return () => {
      styleReadyRef.current = false;
      popupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (mapRef.current && styleReadyRef.current) {
      syncMapLayers(mapRef.current, true);
    }
  }, [waterData, boundaries, problems, projects]);

  useEffect(() => {
    if (mapRef.current && styleReadyRef.current) {
      syncMapLayers(mapRef.current, false);
    }
  }, [choroplethMode, showSources, showProblems, showProjects]);

  // Resize MapLibre canvas when desktop sidebar toggles
  useEffect(() => {
    const t = setTimeout(() => {
      mapRef.current?.resize();
    }, 220);
    return () => clearTimeout(t);
  }, [sidebarOpen]);

  const switchBasemap = (mode: BasemapMode) => {
    if (mode === basemap || !mapRef.current) return;
    setBasemap(mode);
    styleReadyRef.current = false;
    mapRef.current.setStyle(getBasemapStyle(mode));
  };

  const handleZoomOutOverview = () => {
    const map = mapRef.current;
    if (!map) return;
    expandedByClickRef.current = false;
    if (!filterRef.current.subdistrict && clustersRef.current.length > 1) {
      syncMapLayers(map, true);
    } else {
      map.easeTo({
        center: map.getCenter(),
        zoom: Math.min(map.getZoom() - 3, 8.2),
        duration: 550,
      });
      syncMapLayers(map, false);
    }
  };

  return (
    <div className="relative h-[calc(100dvh-64px)] w-full flex overflow-hidden bg-slate-100">
      {/* Mobile Backdrop when GIS sidebar is open */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 top-16 z-20 bg-slate-900/30 backdrop-blur-[1px]"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Collapsible Left GIS Sidebar (Overlay on mobile, docked on desktop) */}
      <aside
        className={`${sidebarOpen
          ? "w-80 max-w-[85vw] border-r translate-x-0"
          : "w-0 -translate-x-full lg:translate-x-0"
          } fixed lg:static top-16 bottom-0 left-0 bg-white border-slate-200 transition-all duration-200 overflow-hidden flex flex-col shrink-0 z-30 lg:z-20 shadow-2xl lg:shadow-none`}
      >
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-hydro-600" />
            <h1 className="text-sm font-bold text-navy-900">ชั้นข้อมูลแผนที่ GIS</h1>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="ซ่อนแถบควบคุม"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Geo Filter */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 flex items-center gap-1">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                ขอบเขตพื้นที่
              </span>
              {(filter.province || filter.district || filter.subdistrict || filter.type) && (
                <button
                  type="button"
                  onClick={() =>
                    setFilter({ province: "", district: "", subdistrict: "", type: "" })
                  }
                  className="text-[11px] text-rose-600 hover:underline inline-flex items-center gap-0.5"
                >
                  <RotateCcw className="w-3 h-3" />
                  ล้าง
                </button>
              )}
            </div>

            <select
              value={filter.province}
              onChange={(e) =>
                setFilter({
                  province: e.target.value,
                  district: "",
                  subdistrict: "",
                  type: filter.type,
                })
              }
              className="w-full h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
            >
              <option value="">ทุกจังหวัด</option>
              {filterOptions.provinces.map((p) => (
                <option key={p} value={p}>
                  จ.{p}
                </option>
              ))}
            </select>

            <select
              value={filter.district}
              onChange={(e) =>
                setFilter({
                  province: filter.province,
                  district: e.target.value,
                  subdistrict: "",
                  type: filter.type,
                })
              }
              className="w-full h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
            >
              <option value="">ทุกอำเภอ</option>
              {filterOptions.districts.map((d) => (
                <option key={d} value={d}>
                  อ.{d}
                </option>
              ))}
            </select>

            <select
              value={filter.subdistrict}
              onChange={(e) =>
                setFilter({
                  ...filter,
                  subdistrict: e.target.value,
                })
              }
              className="w-full h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
            >
              <option value="">ทุกตำบล</option>
              {filterOptions.subdistricts.map((s) => (
                <option key={s} value={s}>
                  ต.{s}
                </option>
              ))}
            </select>

            <select
              value={filter.type}
              onChange={(e) => setFilter({ ...filter, type: e.target.value })}
              className="w-full h-9 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
            >
              <option value="">ประเภทแหล่งน้ำทั้งหมด</option>
              {filterOptions.types.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {/* Point Layers */}
          <div className="space-y-2 pt-3 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-500">ชั้นข้อมูลจุดพิกัด</div>
            <LayerToggle
              checked={showSources}
              onChange={setShowSources}
              icon={<Droplets className="w-4 h-4 text-hydro-600" />}
              label="แหล่งน้ำทั้งหมด"
              count={waterData.length}
            />
            <LayerToggle
              checked={showProblems}
              onChange={setShowProblems}
              icon={<AlertTriangle className="w-4 h-4 text-amber-600" />}
              label="จุดปัญหาด้านน้ำ (CK002)"
              count={problems.length}
            />
            <LayerToggle
              checked={showProjects}
              onChange={setShowProjects}
              icon={<FolderKanban className="w-4 h-4 text-indigo-600" />}
              label="ธนาคารโครงการ"
              count={projects.length}
            />
          </div>

          {/* Choropleth Heatmap Mode */}
          <div className="space-y-2 pt-3 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-500">
              สีขอบเขตตำบล (Choropleth Heatmap)
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {(
                [
                  ["storage", "ปริมาณกักเก็บน้ำรวม (ลบ.ม.)", "bg-sky-600"],
                  ["problems", "ความหนาแน่นจุดปัญหาด้านน้ำ", "bg-orange-600"],
                  ["budget", "งบประมาณธนาคารโครงการ", "bg-indigo-600"],
                  ["outline", "แสดงเฉพาะเส้นขอบเขตตำบล", "bg-amber-400"],
                ] as const
              ).map(([mode, label, dot]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setChoroplethMode(mode)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border text-left transition ${choroplethMode === mode
                    ? "bg-navy-900 text-white border-navy-900"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${dot} shrink-0`} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Tip */}
          <div className="rounded-lg bg-hydro-50 border border-hydro-200 p-3 text-[11px] text-hydro-800 leading-relaxed">
            คลิกที่ <strong>พื้นที่ตำบล</strong> บนแผนที่เพื่อดูสถิติรวมและเปิดรายงานสรุป 1 หน้า หรือคลิกที่ <strong>หมุดจุดสำรวจ</strong> เพื่อดูภาพถ่ายและรายละเอียดเชิงลึก
          </div>
        </div>
      </aside>

      {/* Main Map Area */}
      <div className="relative flex-1 h-full">
        <div ref={containerRef} className="w-full h-full" />

        {/* Top-left floating bar */}
        <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white/95 backdrop-blur border border-slate-200 text-xs font-semibold text-navy-900 shadow-sm hover:bg-slate-50"
            >
              <PanelLeftOpen className="w-4 h-4" />
              <span>ชั้นข้อมูล</span>
            </button>
          )}

          <div className="inline-flex rounded-lg bg-white/95 backdrop-blur border border-slate-200 p-0.5 shadow-sm">
            <button
              type="button"
              onClick={() => switchBasemap("satellite")}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition ${basemap === "satellite"
                ? "bg-navy-900 text-white"
                : "text-slate-600 hover:text-navy-900"
                }`}
            >
              <Satellite className="w-3.5 h-3.5" />
              <span>ดาวเทียม</span>
            </button>
            <button
              type="button"
              onClick={() => switchBasemap("streets")}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition ${basemap === "streets"
                ? "bg-navy-900 text-white"
                : "text-slate-600 hover:text-navy-900"
                }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>แผนที่ถนน</span>
            </button>
          </div>

          {isZoomedIn && (
            <button
              type="button"
              onClick={handleZoomOutOverview}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-navy-900/95 hover:bg-navy-800 text-white text-xs font-semibold shadow-sm transition"
            >
              <ZoomOut className="w-3.5 h-3.5" />
              <span>ซูมออกภาพรวม</span>
            </button>
          )}
        </div>

        {/* Dynamic Bottom-Right Legend */}
        <div className="absolute bottom-4 right-4 z-10 bg-white/95 backdrop-blur border border-slate-200 rounded-xl p-3 shadow-md max-w-[260px]">
          <div className="text-[11px] font-bold text-navy-900 mb-2">
            คำอธิบายสัญลักษณ์
          </div>
          {choroplethMode !== "outline" && (
            <div className="mb-2.5">
              <div className="text-[10px] text-slate-500 mb-1">
                {choroplethMode === "storage"
                  ? "ปริมาณกักเก็บน้ำรายตำบล (น้อย → มาก)"
                  : choroplethMode === "problems"
                    ? "จำนวนจุดปัญหารายตำบล (น้อย → มาก)"
                    : "งบประมาณโครงการรายตำบล (น้อย → มาก)"}
              </div>
              <div
                className="h-2.5 rounded-full"
                style={{
                  background:
                    choroplethMode === "storage"
                      ? "linear-gradient(to right, #E0F2FE, #7DD3FC, #0284C7, #0B3954)"
                      : choroplethMode === "problems"
                        ? "linear-gradient(to right, #FEF3C7, #FBBF24, #EA580C, #BE123C)"
                        : "linear-gradient(to right, #E0E7FF, #818CF8, #4F46E5, #312E81)",
                }}
              />
            </div>
          )}
          <div className="space-y-1 text-[11px] text-slate-700">
            {showSources && (
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-hydro-600 ring-1 ring-white" />
                <span>แหล่งน้ำ ({formatNumber(waterData.length)} จุด)</span>
              </div>
            )}
            {showProblems && (
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-orange-600 ring-1 ring-white" />
                <span>จุดปัญหาด้านน้ำ ({formatNumber(problems.length)} จุด)</span>
              </div>
            )}
            {showProjects && (
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 ring-1 ring-white" />
                <span>โครงการในแผนน้ำ ({formatNumber(projects.length)} จุด)</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <WaterSourceDrawer water={drawerWater} onClose={() => setDrawerWater(null)} />
      <ProjectDetailDrawer project={drawerProject} onClose={() => setDrawerProject(null)} />
    </div>
  );
}

function LayerToggle({
  checked,
  onChange,
  icon,
  label,
  count,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  icon: React.ReactNode;
  label: string;
  count: number;
}) {
  return (
    <label className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-100/80 cursor-pointer transition">
      <span className="flex items-center gap-2 text-xs font-medium text-slate-800">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="rounded border-slate-300 text-hydro-600 focus:ring-hydro-500"
        />
        {icon}
        <span>{label}</span>
      </span>
      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
        {formatNumber(count)}
      </span>
    </label>
  );
}
