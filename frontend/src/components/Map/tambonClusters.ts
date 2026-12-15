import type * as GeoJSON from "geojson";
import maplibregl from "maplibre-gl";
import type { WaterSource } from "../../types/Water";
import { getWaterTypeColor } from "../../lib/format";

export function extendBoundsFromGeoJson(
  bounds: maplibregl.LngLatBounds,
  fc: GeoJSON.FeatureCollection | null | undefined,
): boolean {
  if (!fc || !fc.features || fc.features.length === 0) return false;
  let extended = false;

  const walkCoords = (coords: unknown) => {
    if (!Array.isArray(coords) || coords.length === 0) return;
    if (typeof coords[0] === "number" && typeof coords[1] === "number") {
      const lng = coords[0];
      const lat = coords[1];
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        bounds.extend([lng, lat]);
        extended = true;
      }
      return;
    }
    for (const child of coords) {
      walkCoords(child);
    }
  };

  for (const f of fc.features) {
    if (f.geometry && "coordinates" in f.geometry) {
      walkCoords(f.geometry.coordinates);
    }
  }
  return extended;
}

export function filterMatchingBoundaryFeatures(
  fc: GeoJSON.FeatureCollection | null | undefined,
  filter: { province?: string; district?: string; subdistrict?: string },
): GeoJSON.FeatureCollection | null {
  if (!fc || !fc.features || fc.features.length === 0) return null;
  const matched = fc.features.filter((f) => {
    const p = (f.properties || {}) as Record<string, unknown>;
    if (filter.province && String(p.province || "") !== filter.province) return false;
    if (filter.district && String(p.district || "") !== filter.district) return false;
    if (filter.subdistrict && String(p.subdistrict || "") !== filter.subdistrict) return false;
    return true;
  });
  return matched.length > 0 ? { type: "FeatureCollection", features: matched } : null;
}

export interface TambonClusterInfo {
  key: string;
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

export function buildTambonClusters(data: WaterSource[]): {
  clusters: TambonClusterInfo[];
  clusterGeoJson: GeoJSON.FeatureCollection;
  pointsGeoJson: GeoJSON.FeatureCollection;
} {
  const groups = new Map<
    string,
    {
      province: string;
      district: string;
      subdistrict: string;
      count: number;
      sumLng: number;
      sumLat: number;
      minLng: number;
      minLat: number;
      maxLng: number;
      maxLat: number;
    }
  >();

  const pointFeatures: GeoJSON.Feature[] = [];

  data.forEach((d, idx) => {
    if (d.lat == null || d.lng == null) return;
    const lat = Number(d.lat);
    const lng = Number(d.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    pointFeatures.push({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [lng, lat],
      },
      properties: {
        idx,
        id: d.id ?? idx,
        name: d.name || "",
        type: d.type || "",
        subdistrict: d.subdistrict || "",
        color: getWaterTypeColor(d.type),
      },
    });

    const key = `${d.province}|${d.district}|${d.subdistrict}`;
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        province: d.province,
        district: d.district,
        subdistrict: d.subdistrict,
        count: 1,
        sumLng: lng,
        sumLat: lat,
        minLng: lng,
        minLat: lat,
        maxLng: lng,
        maxLat: lat,
      });
    } else {
      existing.count += 1;
      existing.sumLng += lng;
      existing.sumLat += lat;
      if (lng < existing.minLng) existing.minLng = lng;
      if (lat < existing.minLat) existing.minLat = lat;
      if (lng > existing.maxLng) existing.maxLng = lng;
      if (lat > existing.maxLat) existing.maxLat = lat;
    }
  });

  const clusters: TambonClusterInfo[] = Array.from(groups.entries()).map(
    ([key, g]) => ({
      key,
      province: g.province,
      district: g.district,
      subdistrict: g.subdistrict,
      count: g.count,
      centerLng: g.sumLng / g.count,
      centerLat: g.sumLat / g.count,
      minLng: g.minLng,
      minLat: g.minLat,
      maxLng: g.maxLng,
      maxLat: g.maxLat,
    }),
  );

  const clusterGeoJson: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: clusters.map((c, clusterIdx) => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [c.centerLng, c.centerLat],
      },
      properties: {
        clusterIdx,
        key: c.key,
        subdistrict: c.subdistrict,
        district: c.district,
        province: c.province,
        count: c.count,
        label: `ต.${c.subdistrict}`,
      },
    })),
  };

  return {
    clusters,
    clusterGeoJson,
    pointsGeoJson: {
      type: "FeatureCollection",
      features: pointFeatures,
    },
  };
}
