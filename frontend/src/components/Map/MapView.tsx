import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { WaterSource } from "../../types/Water";
import "../Map/Map.css";
import MapLayer from "../../assets/layers.png";
import type { SelectedFilter } from "../../types/Filter";
import { getBoundariesGeoJsonUrl } from "../../services/apiService";
import { getBasemapStyle, type BasemapType } from "./basemaps";

interface MapViewProps {
  data: WaterSource[];
  filter: SelectedFilter;
  onMarkerClick?: (item: WaterSource) => void;
}

const SOURCE_ID = "water-sources-clustered";
const BOUNDARY_SOURCE_ID = "tambon-boundary";
const CLUSTER_LAYER_ID = "water-clusters";
const CLUSTER_COUNT_LAYER_ID = "water-cluster-count";
const POINT_LAYER_ID = "water-unclustered-point";
const MAP_VIEW_STORAGE_KEY = "water-dashboard-map-view";

function escapeHtml(text: unknown): string {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildFeatureCollection(items: WaterSource[]) {
  return {
    type: "FeatureCollection" as const,
    features: items
      .filter((item) => item.lat != null && item.lng != null)
      .map((item, idx) => ({
        type: "Feature" as const,
        geometry: {
          type: "Point" as const,
          coordinates: [item.lng as number, item.lat as number],
        },
        properties: {
          idx,
          ec5_uuid: item.ec5_uuid,
          name: item.name,
          type: item.type,
          volume: Number(item.volume || 0),
          province: item.province,
          district: item.district,
          subdistrict: item.subdistrict,
        },
      })),
  };
}

const MapView = ({ data, filter, onMarkerClick }: MapViewProps) => {
  const mapContainer = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleReadyRef = useRef(false);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const dataRef = useRef<WaterSource[]>(data);
  const onMarkerClickRef = useRef(onMarkerClick);
  const boundaryUrlRef = useRef<string>(getBoundariesGeoJsonUrl(filter));
  const [showBasemapMenu, setShowBasemapMenu] = useState(false);
  const [basemap, setBasemap] = useState<BasemapType>("Satellite");

  dataRef.current = data;
  onMarkerClickRef.current = onMarkerClick;

  const fitToPoints = (map: maplibregl.Map, items: WaterSource[]) => {
    if (items.length === 0) return;
    const bounds = new maplibregl.LngLatBounds();
    let hasPoint = false;

    for (const item of items) {
      if (item.lat == null || item.lng == null) continue;
      bounds.extend([item.lng, item.lat]);
      hasPoint = true;
    }

    if (hasPoint) {
      map.fitBounds(bounds, { padding: 80, maxZoom: 15 });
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
      id: "tambon-fill",
      type: "fill",
      source: BOUNDARY_SOURCE_ID,
      paint: { "fill-color": "#E60026", "fill-opacity": 0.1 },
    });

    map.addLayer({
      id: "tambon-outline",
      type: "line",
      source: BOUNDARY_SOURCE_ID,
      paint: { "line-color": "#FF2400", "line-width": 2.5 },
    });
  };

  const addOrUpdatePointLayers = (map: maplibregl.Map, items: WaterSource[]) => {
    const fc = buildFeatureCollection(items);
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

    // Clustered bubbles (GPU rendered — handles 10,000+ points at 60 FPS)
    map.addLayer({
      id: CLUSTER_LAYER_ID,
      type: "circle",
      source: SOURCE_ID,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": [
          "step",
          ["get", "point_count"],
          "#0096c7",
          20,
          "#0077b6",
          100,
          "#023e8a",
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

    // Individual unclustered water source pins
    map.addLayer({
      id: POINT_LAYER_ID,
      type: "circle",
      source: SOURCE_ID,
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-color": "#0077b6",
        "circle-radius": 7,
        "circle-stroke-width": 2,
        "circle-stroke-color": "#ffffff",
      },
    });

    // Cluster point count label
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
      console.warn("Cluster count label layer skipped:", err);
    }
  };

  const changeBasemap = (type: BasemapType) => {
    if (!mapRef.current) return;
    styleReadyRef.current = false;
    mapRef.current.setStyle(getBasemapStyle(type));
    setBasemap(type);
  };

  const getSavedMapView = () => {
    try {
      const saved = sessionStorage.getItem(MAP_VIEW_STORAGE_KEY);
      if (!saved) return null;
      return JSON.parse(saved) as { center: [number, number]; zoom: number };
    } catch {
      return null;
    }
  };

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;

    const savedView = getSavedMapView();
    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: getBasemapStyle("Satellite"),
      center: savedView?.center ?? [102.839, 16.441],
      zoom: savedView?.zoom ?? 7,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");
    map.addControl(new maplibregl.FullscreenControl(), "top-right");
    mapRef.current = map;

    map.on("moveend", () => {
      const center = map.getCenter();
      sessionStorage.setItem(
        MAP_VIEW_STORAGE_KEY,
        JSON.stringify({
          center: [center.lng, center.lat],
          zoom: map.getZoom(),
        }),
      );
    });

    const onStyleReady = () => {
      styleReadyRef.current = true;
      addOrUpdateBoundaryLayers(map, boundaryUrlRef.current);
      addOrUpdatePointLayers(map, dataRef.current);
      if (dataRef.current.length > 0) {
        fitToPoints(map, dataRef.current);
      }
    };

    map.on("style.load", onStyleReady);
    map.on("load", onStyleReady);

    // Click cluster -> smoothly zoom in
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
        // Ignore if cluster no longer exists
      }
    });

    // Click individual water source -> open single shared popup & sync PhotoViewer
    map.on("click", POINT_LAYER_ID, (e) => {
      const feature = e.features?.[0];
      if (!feature || feature.geometry.type !== "Point") return;
      const coords = feature.geometry.coordinates as [number, number];
      const props = feature.properties || {};

      const matched = dataRef.current.find(
        (item) => item.ec5_uuid === props.ec5_uuid,
      );

      if (popupRef.current) {
        popupRef.current.remove();
      }

      popupRef.current = new maplibregl.Popup({
        offset: 12,
        closeButton: true,
        closeOnClick: true,
      })
        .setLngLat(coords)
        .setHTML(`
          <div style="font-family: Kanit; min-width: 180px;">
            <h3 style="margin:0 0 8px; font-size:16px; font-weight: 600; color:#0077b6; line-height: 1.4;">
              ${escapeHtml(props.name)}
            </h3>
            <div style="font-size:12px; line-height:1.8;">
              <div>ประเภท : ${escapeHtml(props.type)}</div>
              <div>ปริมาณ : ${Number(props.volume || 0).toLocaleString()} ลบ.ม.</div>
              <div>จังหวัด : ${escapeHtml(props.province)}</div>
              <div>อำเภอ : ${escapeHtml(props.district)}</div>
              <div>ตำบล : ${escapeHtml(props.subdistrict)}</div>
            </div>
          </div>
        `)
        .addTo(map);

      if (matched) {
        onMarkerClickRef.current?.(matched);
      }
    });

    // Pointer cursor on hover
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

  // Update PostGIS boundary layer when geographic filter changes
  useEffect(() => {
    const url = getBoundariesGeoJsonUrl(filter);
    boundaryUrlRef.current = url;
    const map = mapRef.current;
    if (!map) return;

    if (styleReadyRef.current || map.getSource(BOUNDARY_SOURCE_ID)) {
      addOrUpdateBoundaryLayers(map, url);
    }
  }, [filter.province, filter.district, filter.subdistrict]);

  // Update WebGL clustered points layer when filtered data changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (styleReadyRef.current || map.getSource(SOURCE_ID)) {
      addOrUpdatePointLayers(map, data);
      if (data.length > 0) {
        fitToPoints(map, data);
      }
    }
  }, [filter.province, filter.district, filter.subdistrict, filter.type, data]);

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
          <div className="absolute left-12 top-0 bg-white rounded-lg p-4 w-32 shadow-lg">
            <label className="flex items-center gap-2 mb-2 cursor-pointer text-sm">
              <input
                type="radio"
                name="basemap"
                value="Satellite"
                checked={basemap === "Satellite"}
                onChange={() => changeBasemap("Satellite")}
              />
              <span>ดาวเทียม</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer text-sm">
              <input
                type="radio"
                name="basemap"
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
        className="w-full h-full min-w-0 rounded-xl overflow-hidden"
      />
    </div>
  );
};

export default MapView;
