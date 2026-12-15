import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import MapLayer from "../../assets/layers.png";
import type { SelectedFilter } from "../../types/Filter";
import { getBoundariesGeoJsonUrl, type ProjectItem } from "../../services/apiService";
import { getBasemapStyle, type BasemapType } from "./basemaps";

interface ProjectMapProps {
  projects: ProjectItem[];
  filter?: SelectedFilter;
}

const SOURCE_ID = "projects-clustered";
const BOUNDARY_SOURCE_ID = "project-tambon-boundary";
const CLUSTER_LAYER_ID = "project-clusters";
const CLUSTER_COUNT_LAYER_ID = "project-cluster-count";
const POINT_LAYER_ID = "project-unclustered-point";

function escapeHtml(text: unknown): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildFeatureCollection(projects: ProjectItem[]) {
  return {
    type: "FeatureCollection" as const,
    features: projects
      .filter(
        (p) =>
          p.lat != null &&
          p.long != null &&
          !Number.isNaN(Number(p.lat)) &&
          !Number.isNaN(Number(p.long)),
      )
      .map((p) => ({
        type: "Feature" as const,
        geometry: {
          type: "Point" as const,
          coordinates: [Number(p.long), Number(p.lat)],
        },
        properties: {
          id: p.id,
          projectName: p.projectName || "ไม่ระบุชื่อโครงการ",
          strategy: p.strategy || "-",
          year: p.year || "-",
          province: p.province || "-",
          district: p.district || "-",
          subdistrict: p.subdistrict || "-",
          villageNo: p.villageNo || "-",
          villageName: p.villageName || "-",
          budget: Number(p.budget || 0),
          responsibleAgency: p.responsibleAgency || "-",
        },
      })),
  };
}

const ProjectMap = ({ projects, filter }: ProjectMapProps) => {
  const mapContainer = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleReadyRef = useRef(false);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const projectsRef = useRef<ProjectItem[]>(projects);
  const boundaryUrlRef = useRef<string>(
    getBoundariesGeoJsonUrl(filter ?? { province: "", district: "", subdistrict: "" }),
  );

  projectsRef.current = projects;

  const [showBasemapMenu, setShowBasemapMenu] = useState(false);
  const [basemap, setBasemap] = useState<BasemapType>("Satellite");

  const fitToProjects = (map: maplibregl.Map, projectData: ProjectItem[]) => {
    if (projectData.length === 0) return;
    const bounds = new maplibregl.LngLatBounds();
    let hasPoint = false;

    for (const project of projectData) {
      if (project.lat == null || project.long == null) continue;
      const lat = Number(project.lat);
      const lng = Number(project.long);
      if (Number.isNaN(lat) || Number.isNaN(lng)) continue;
      bounds.extend([lng, lat]);
      hasPoint = true;
    }

    if (hasPoint) {
      map.fitBounds(bounds, { padding: 50, maxZoom: 15 });
    }
  };

  const addOrUpdateBoundaryLayers = (map: maplibregl.Map, url: string) => {
    const existing = map.getSource(BOUNDARY_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (existing) {
      existing.setData(url);
      return;
    }

    map.addSource(BOUNDARY_SOURCE_ID, {
      type: "geojson",
      data: url,
    });

    map.addLayer({
      id: "project-tambon-fill",
      type: "fill",
      source: BOUNDARY_SOURCE_ID,
      paint: { "fill-color": "#E60026", "fill-opacity": 0.1 },
    });

    map.addLayer({
      id: "project-tambon-outline",
      type: "line",
      source: BOUNDARY_SOURCE_ID,
      paint: { "line-color": "#FF2400", "line-width": 2.5 },
    });
  };

  const addOrUpdateProjectLayers = (map: maplibregl.Map, projectData: ProjectItem[]) => {
    const fc = buildFeatureCollection(projectData);
    const existing = map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (existing) {
      existing.setData(fc);
      return;
    }

    map.addSource(SOURCE_ID, {
      type: "geojson",
      data: fc,
      cluster: true,
      clusterMaxZoom: 13,
      clusterRadius: 48,
    });

    map.addLayer({
      id: CLUSTER_LAYER_ID,
      type: "circle",
      source: SOURCE_ID,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": [
          "step",
          ["get", "point_count"],
          "#f87171",
          20,
          "#ef4444",
          100,
          "#b91c1c",
        ],
        "circle-radius": [
          "step",
          ["get", "point_count"],
          17,
          20,
          22,
          100,
          28,
        ],
        "circle-stroke-width": 2,
        "circle-stroke-color": "#ffffff",
      },
    });

    map.addLayer({
      id: POINT_LAYER_ID,
      type: "circle",
      source: SOURCE_ID,
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-color": "#e63946",
        "circle-radius": 7,
        "circle-stroke-width": 2,
        "circle-stroke-color": "#ffffff",
      },
    });

    try {
      map.addLayer({
        id: CLUSTER_COUNT_LAYER_ID,
        type: "symbol",
        source: SOURCE_ID,
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 12,
        },
        paint: {
          "text-color": "#ffffff",
        },
      });
    } catch (err) {
      console.warn("Project cluster count label layer skipped:", err);
    }
  };

  const changeBasemap = (type: BasemapType) => {
    if (!mapRef.current) return;
    styleReadyRef.current = false;
    mapRef.current.setStyle(getBasemapStyle(type));
    setBasemap(type);
  };

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: getBasemapStyle("Satellite"),
      center: [102.839, 16.441],
      zoom: 7,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");
    map.addControl(new maplibregl.FullscreenControl(), "top-right");
    mapRef.current = map;

    const onStyleReady = () => {
      styleReadyRef.current = true;
      addOrUpdateBoundaryLayers(map, boundaryUrlRef.current);
      addOrUpdateProjectLayers(map, projectsRef.current);
      if (projectsRef.current.length > 0) {
        fitToProjects(map, projectsRef.current);
      }
    };

    map.on("style.load", onStyleReady);
    map.on("load", onStyleReady);

    map.on("click", CLUSTER_LAYER_ID, async (e) => {
      const features = map.queryRenderedFeatures(e.point, { layers: [CLUSTER_LAYER_ID] });
      const feature = features[0];
      if (!feature || feature.geometry.type !== "Point") return;
      const clusterId = feature.properties?.cluster_id;
      const source = map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (!source || clusterId == null) return;

      try {
        const zoom = await source.getClusterExpansionZoom(Number(clusterId));
        map.easeTo({
          center: feature.geometry.coordinates as [number, number],
          zoom: Math.min(zoom + 0.5, 16),
        });
      } catch {
        // Ignore stale cluster click
      }
    });

    map.on("click", POINT_LAYER_ID, (e) => {
      const feature = e.features?.[0];
      if (!feature || feature.geometry.type !== "Point") return;
      const coords = feature.geometry.coordinates as [number, number];
      const p = feature.properties || {};

      if (popupRef.current) {
        popupRef.current.remove();
      }

      popupRef.current = new maplibregl.Popup({
        offset: 12,
        closeButton: true,
        closeOnClick: true,
        maxWidth: "600px",
        className: "project-popup",
      })
        .setLngLat(coords)
        .setHTML(`
          <div style="font-family: Kanit, sans-serif;">
            <h3 style="margin: 0 0 8px; font-size: 16px; font-weight: 600; color: #0077b6; line-height: 1.4;">
              ${escapeHtml(p.projectName)}
            </h3>
            <div style="font-size: 14px; line-height: 1.8;">
              <div>ยุทธศาสตร์ : ${escapeHtml(p.strategy)}</div>
              <div>ปีงบประมาณ : ${escapeHtml(p.year)}</div>
              <div>จังหวัด : ${escapeHtml(p.province)}</div>
              <div>อำเภอ : ${escapeHtml(p.district)}</div>
              <div>ตำบล : ${escapeHtml(p.subdistrict)}</div>
              <div>หมู่ที่ : ${escapeHtml(p.villageNo)}</div>
              <div>หมู่บ้าน : ${escapeHtml(p.villageName)}</div>
              <div>งบประมาณ : ${Number(p.budget || 0).toLocaleString()} บาท</div>
              <div>หน่วยงาน : ${escapeHtml(p.responsibleAgency)}</div>
            </div>
          </div>
        `)
        .addTo(map);
    });

    const setPointer = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const clearPointer = () => {
      map.getCanvas().style.cursor = "";
    };
    map.on("mouseenter", CLUSTER_LAYER_ID, setPointer);
    map.on("mouseleave", CLUSTER_LAYER_ID, clearPointer);
    map.on("mouseenter", POINT_LAYER_ID, setPointer);
    map.on("mouseleave", POINT_LAYER_ID, clearPointer);

    return () => {
      styleReadyRef.current = false;
      popupRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const url = getBoundariesGeoJsonUrl(
      filter ?? { province: "", district: "", subdistrict: "" },
    );
    boundaryUrlRef.current = url;
    const map = mapRef.current;
    if (!map) return;

    if (styleReadyRef.current || map.getSource(BOUNDARY_SOURCE_ID)) {
      addOrUpdateBoundaryLayers(map, url);
    }
  }, [filter?.province, filter?.district, filter?.subdistrict]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (styleReadyRef.current || map.getSource(SOURCE_ID)) {
      addOrUpdateProjectLayers(map, projects);
      if (projects.length > 0) {
        fitToProjects(map, projects);
      }
    }
  }, [projects]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handleResize = () => requestAnimationFrame(() => map.resize());
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return (
    <div className="relative w-full h-full min-w-0">
      <div className="absolute top-[10px] left-3 z-20">
        <button
          onClick={() => setShowBasemapMenu(!showBasemapMenu)}
          className="bg-white p-2 rounded-lg shadow-lg hover:bg-gray-100 transition"
        >
          <img src={MapLayer} className="w-6 h-6" alt="Layers" />
        </button>

        {showBasemapMenu && (
          <div className="absolute left-12 top-0 bg-white rounded-lg shadow-lg p-4 w-32">
            <label className="flex items-center gap-2 mb-2 cursor-pointer text-sm">
              <input
                type="radio"
                name="project-basemap"
                value="Satellite"
                checked={basemap === "Satellite"}
                onChange={() => changeBasemap("Satellite")}
              />
              <span>ดาวเทียม</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-sm">
              <input
                type="radio"
                name="project-basemap"
                value="Streets"
                checked={basemap === "Streets"}
                onChange={() => changeBasemap("Streets")}
              />
              <span>ถนน</span>
            </label>
          </div>
        )}
      </div>

      <div
        ref={mapContainer}
        className="w-full h-[360px] lg:h-[400px] min-w-0 rounded-xl shadow-lg overflow-hidden"
      />
    </div>
  );
};

export default ProjectMap;
