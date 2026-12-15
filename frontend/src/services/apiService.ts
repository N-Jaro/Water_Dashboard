import type { SelectedFilter } from "../types/Filter";
import type { WaterSource } from "../types/Water";

export interface FilterOptionsResponse {
  provinces: string[];
  districts: string[];
  subdistricts: string[];
  types: string[];
  years: string[];
  strategies: string[];
}

export interface DashboardSummaryResponse {
  totalWaterSource: number;
  totalStorage: number;
  storageByType: Record<string, number>;
  countByType: Record<string, number>;
  utilization: Record<string, number>;
  problemSummary: Record<string, number>;
}

export interface PaginatedResponse<T> {
  total: number;
  page: number;
  pageSize: number;
  items: T[];
}

export interface ProjectItem {
  id: number;
  province: string;
  district: string;
  subdistrict: string;
  no: number | string;
  projectName: string;
  projectDetail: string;
  responsibleAgency: string;
  supportingAgency: string;
  budget: number;
  year: number;
  strategy: string;
  benefit: string;
  villageNo: number | string;
  villageName: string;
  waterSource: string;
  lat: number | null;
  long: number | null;
}

export interface ProjectSummaryResponse {
  projectCount: number;
  totalBudget: number;
  byStrategy: Record<string, number>;
  years: string[];
  strategies: string[];
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") {
      qs.set(k, String(v));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`API ${res.status}: ${res.statusText}`);
  }
  return res.json() as Promise<T>;
}

export function fetchFilters(
  filter: Pick<SelectedFilter, "province" | "district" | "subdistrict">,
  signal?: AbortSignal,
) {
  return getJson<FilterOptionsResponse>(
    `/api/v1/filters${buildQuery({
      province: filter.province,
      district: filter.district,
      subdistrict: filter.subdistrict,
    })}`,
    signal,
  );
}

export function fetchDashboardSummary(filter: SelectedFilter, signal?: AbortSignal) {
  return getJson<DashboardSummaryResponse>(
    `/api/v1/dashboard/summary${buildQuery({
      province: filter.province,
      district: filter.district,
      subdistrict: filter.subdistrict,
      type: filter.type,
    })}`,
    signal,
  );
}

export function fetchWaterSourcesPage(
  filter: SelectedFilter,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
) {
  return getJson<PaginatedResponse<WaterSource>>(
    `/api/v1/water-sources${buildQuery({
      province: filter.province,
      district: filter.district,
      subdistrict: filter.subdistrict,
      type: filter.type,
      page,
      pageSize,
    })}`,
    signal,
  );
}

export async function fetchWaterSourcesForMap(
  filter: SelectedFilter,
  signal?: AbortSignal,
): Promise<WaterSource[]> {
  const fc = await getJson<{
    type: "FeatureCollection";
    features: Array<{ properties: WaterSource }>;
  }>(
    `/api/v1/water-sources/geojson${buildQuery({
      province: filter.province,
      district: filter.district,
      subdistrict: filter.subdistrict,
      type: filter.type,
    })}`,
    signal,
  );
  return fc.features.map((f) => f.properties);
}

export function getBoundariesGeoJsonUrl(filter: Pick<SelectedFilter, "province" | "district" | "subdistrict">) {
  return `/api/v1/boundaries/geojson${buildQuery({
    province: filter.province,
    district: filter.district,
    subdistrict: filter.subdistrict,
  })}`;
}

export function fetchProjectsSummary(
  params: {
    province: string;
    district: string;
    subdistrict: string;
    year: string;
    strategy: string;
    search: string;
  },
  signal?: AbortSignal,
) {
  return getJson<ProjectSummaryResponse>(`/api/v1/projects/summary${buildQuery(params)}`, signal);
}

export function fetchProjectsPage(
  params: {
    province: string;
    district: string;
    subdistrict: string;
    year: string;
    strategy: string;
    search: string;
    page: number;
    pageSize: number;
  },
  signal?: AbortSignal,
) {
  return getJson<PaginatedResponse<ProjectItem>>(`/api/v1/projects${buildQuery(params)}`, signal);
}

export async function fetchProjectsForMap(
  params: {
    province: string;
    district: string;
    subdistrict: string;
    year: string;
    strategy: string;
    search: string;
  },
  signal?: AbortSignal,
): Promise<ProjectItem[]> {
  const fc = await getJson<{
    type: "FeatureCollection";
    features: Array<{ properties: ProjectItem }>;
  }>(`/api/v1/projects/geojson${buildQuery(params)}`, signal);
  return fc.features.map((f) => f.properties);
}
