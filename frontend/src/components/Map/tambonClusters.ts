import type * as GeoJSON from "geojson";
import type { WaterSource } from "../../types/Water";
import { getWaterTypeColor } from "../../lib/format";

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
