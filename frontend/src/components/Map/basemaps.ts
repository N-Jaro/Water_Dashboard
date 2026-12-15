import type { StyleSpecification } from "maplibre-gl";

export type BasemapType = "Satellite" | "Streets";
export type BasemapMode = "satellite" | "streets";

const MAPTILER_KEY = (import.meta.env.VITE_MAPTILER_KEY || "").trim();
const OPEN_GLYPHS_URL = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";

const FREE_SATELLITE_STYLE: StyleSpecification = {
  version: 8,
  glyphs: OPEN_GLYPHS_URL,
  sources: {
    "esri-satellite": {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      attribution: "Tiles &copy; Esri",
    },
    "esri-labels": {
      type: "raster",
      tiles: [
        "https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
    },
  },
  layers: [
    { id: "esri-satellite-layer", type: "raster", source: "esri-satellite" },
    { id: "esri-labels-layer", type: "raster", source: "esri-labels" },
  ],
};

const FREE_STREETS_STYLE: StyleSpecification = {
  version: 8,
  glyphs: OPEN_GLYPHS_URL,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "&copy; OpenStreetMap contributors",
    },
  },
  layers: [{ id: "osm-layer", type: "raster", source: "osm" }],
};

export function getBasemapStyle(
  type: BasemapType | BasemapMode,
): string | StyleSpecification {
  const isSatellite = type.toLowerCase() === "satellite";
  if (MAPTILER_KEY) {
    return isSatellite
      ? `https://api.maptiler.com/maps/hybrid/style.json?key=${MAPTILER_KEY}`
      : `https://api.maptiler.com/maps/streets-v2/style.json?key=${MAPTILER_KEY}`;
  }
  return isSatellite ? FREE_SATELLITE_STYLE : FREE_STREETS_STYLE;
}
