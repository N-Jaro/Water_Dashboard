import type * as GeoJSON from "geojson";
import type { SelectedFilter } from "../types/Filter";
import type { WaterSource } from "../types/Water";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api/v1";
const ADMIN_TOKEN_KEY = "water_dashboard_admin_token";

export function getAdminToken(): string | null {
  return localStorage.getItem(ADMIN_TOKEN_KEY);
}

export function setAdminToken(token: string | null): void {
  if (token) localStorage.setItem(ADMIN_TOKEN_KEY, token);
  else localStorage.removeItem(ADMIN_TOKEN_KEY);
}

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
  mappedWaterSources: number;
  totalStorage: number;
  totalProblems: number;
  totalAffectedHouseholds: number;
  totalAffectedRai: number;
  totalProjects: number;
  totalBudget: number;
  selectedSubdistrictId: number | null;
  storageByType: Record<string, number>;
  countByType: Record<string, number>;
  utilization: Record<string, number>;
  problemSummary: Record<string, number>;
}

export interface PaginatedWaterResponse {
  total: number;
  page: number;
  pageSize: number;
  items: WaterSource[];
}

export interface WaterSourceDetail extends WaterSource {
  subdistrictId: number;
  sourceCode: string;
  watershed: string;
  subWatershed: string;
  subType: string;
  imageSyncStatus: string;
  updatedAt: string;
  storageEntries: Array<{
    id: number;
    sourceSheet: string | null;
    workCategory: string | null;
    subType: string | null;
    responsibleAgency: string | null;
    conditionStatus: string | null;
    remediationPlan: string | null;
    mainWatershedName: string | null;
    subWatershedName: string | null;
    surfaceAreaRai: number | null;
    storageVolumeM3: number;
    officialStorageVolumeM3: number | null;
    flowStatus: string | null;
    flowPeriod: string | null;
    benefitRai: number | null;
    benefitHouseholds: number | null;
    benefitVillages: string | null;
    remarks: string | null;
  }>;
  nearbyProjects: Array<{
    id: number;
    projectName: string;
    strategy: string;
    year: number;
    budget: number;
    responsibleAgency: string;
  }>;
}

export interface ProjectItem {
  id: number;
  subdistrictId?: number;
  province: string;
  district: string;
  subdistrict: string;
  no: string;
  projectName: string;
  projectDetail: string;
  responsibleAgency: string;
  supportingAgency: string;
  budget: number;
  year: number;
  strategy: string;
  benefit: string;
  villageNo: string;
  villageName: string;
  waterSource: string;
  lat: number | null;
  long: number | null;
}

export interface ProjectSummaryResponse {
  projectCount: number;
  totalBudget: number;
  tambonCount: number;
  byStrategy: Record<string, number>;
  byStrategyBudget: Record<string, number>;
  byYear: Array<{ year: number; count: number; budget: number }>;
  byAgency: Array<{ agency: string; count: number; budget: number }>;
  years: string[];
  strategies: string[];
}

export interface PaginatedProjectsResponse {
  total: number;
  page: number;
  pageSize: number;
  items: ProjectItem[];
}

export interface WaterProblemPin {
  id: number;
  subdistrictId: number;
  category: string;
  desc: string;
  province: string;
  district: string;
  subdistrict: string;
  moo: number | null;
  village: string;
  affectedHouseholds: number;
  affectedAreaRai: number;
  occurrencePeriod: string;
  lat: number;
  lng: number;
}

export interface TambonListItem {
  id: number;
  subdistrict: string;
  district: string;
  province: string;
  areaSqkm: number;
  hasBoundary: boolean;
  sourceCount: number;
  totalStorage: number;
  problemCount: number;
  affectedHouseholds: number;
  projectCount: number;
  totalBudget: number;
  totalPopulation: number;
  totalHouseholds: number;
  totalAgriRai: number;
}

export interface TambonDetailResponse {
  tambon: {
    id: number;
    pcode: string | null;
    subdistrict: string;
    district: string;
    province: string;
    areaSqkm: number;
  };
  boundary: GeoJSON.FeatureCollection | null;
  summary: {
    sourceCount: number;
    totalStorage: number;
    problemCount: number;
    totalAffectedHouseholds: number;
    totalAffectedRai: number;
    projectCount: number;
    totalBudget: number;
    villageCount: number;
    totalHouseholds: number;
    totalPopulation: number;
    totalRiceRai: number;
    totalCassavaRai: number;
    totalRubberRai: number;
    facilityCount: number;
  };
  countByType: Record<string, number>;
  storageByType: Record<string, number>;
  problemSummary: Record<string, number>;
  byStrategy: Record<string, { count: number; budget: number }>;
  villages: Array<{
    mooNo: number;
    villageName: string;
    watershed: string;
    households: number;
    population: number;
    riceRai: number;
    cassavaRai: number;
    rubberRai: number;
    livestockTotal: number;
    waterSourceCount: number;
    waterVolumeM3: number;
    problemCount: number;
    projectCount: number;
    projectBudget: number;
  }>;
  waterSources: Array<WaterSource & { id: number }>;
  waterProblems: Array<{
    id: number;
    category: string;
    desc: string;
    moo: number | null;
    village: string;
    affectedHouseholds: number;
    affectedAreaRai: number;
    occurrencePeriod: string;
    lat: number | null;
    lng: number | null;
  }>;
  projects: ProjectItem[];
  facilities: Array<{
    id: number;
    name: string;
    facilityType: string;
    staffCount: number;
    mooNo: number | null;
    villageName: string;
  }>;
}

export interface AdminUser {
  id?: number;
  sub?: number;
  username: string;
  displayName: string;
  role: string;
  subdistrictId?: number | null;
  subdistrict?: string | null;
  district?: string | null;
  province?: string | null;
}

export interface AdminOverviewResponse {
  stats: {
    totalWaterSources: number;
    totalProjects: number;
    totalProblems: number;
    missingGpsCount: number;
    missingPhotoCount: number;
    failedPhotoCount: number;
    syncedPhotoCount: number;
    pendingSubmissionsCount?: number;
    wrongGpsCount?: number;
  };
  recentBatches: Array<{
    id: number;
    sourceType: string;
    fileName: string;
    mode: string;
    status: string;
    subdistrict: string;
    district: string;
    province: string;
    issueCount: number;
    stats: Record<string, unknown> | null;
    createdAt: string;
  }>;
}

export interface ImportCkResult {
  fileName: string;
  templateVariant: string;
  mode: "DRY-RUN" | "COMMIT";
  province: string;
  district: string;
  subdistrict: string;
  parsed: {
    waterSources: number;
    storageEntries: number;
    problems: number;
    projects: number;
    villages: number;
  };
  ckCounts: Record<string, number>;
  stats: Record<string, number>;
  batchId?: number;
  issues: Array<{
    sheetName: string;
    rowNumber?: number;
    severity: "WARNING" | "ERROR";
    fieldName?: string;
    rawValue?: string;
    message: string;
  }>;
}

function buildQuery(
  params: Record<string, string | number | undefined | null>,
): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      sp.set(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

async function fetchJson<T>(
  path: string,
  options?: RequestInit & { auth?: boolean },
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options?.headers as Record<string, string> | undefined),
  };
  if (options?.auth) {
    const token = getAdminToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });
  if (!res.ok) {
    let msg = `API error ${res.status}`;
    try {
      const errBody = await res.json();
      msg = errBody.message || errBody.error || msg;
    } catch {
      // ignore non-json error body
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

// ---------- Public Dashboard & GIS ----------

export async function fetchFilters(
  filter: Partial<SelectedFilter>,
  signal?: AbortSignal,
): Promise<FilterOptionsResponse> {
  const qs = buildQuery({
    province: filter.province,
    district: filter.district,
    subdistrict: filter.subdistrict,
  });
  return fetchJson<FilterOptionsResponse>(`/filters${qs}`, { signal });
}

export async function fetchDashboardSummary(
  filter: Partial<SelectedFilter>,
  signal?: AbortSignal,
): Promise<DashboardSummaryResponse> {
  const qs = buildQuery({
    province: filter.province,
    district: filter.district,
    subdistrict: filter.subdistrict,
    type: filter.type,
  });
  return fetchJson<DashboardSummaryResponse>(`/dashboard/summary${qs}`, {
    signal,
  });
}

export async function fetchWaterSourcesPage(
  filter: Partial<SelectedFilter> & {
    search?: string;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
  },
  page: number,
  pageSize: number,
  signal?: AbortSignal,
): Promise<PaginatedWaterResponse> {
  const qs = buildQuery({
    province: filter.province,
    district: filter.district,
    subdistrict: filter.subdistrict,
    type: filter.type,
    search: filter.search,
    sortBy: filter.sortBy,
    sortOrder: filter.sortOrder,
    page,
    pageSize,
  });
  return fetchJson<PaginatedWaterResponse>(`/water-sources${qs}`, { signal });
}

export async function fetchWaterSourceDetail(
  id: number,
  signal?: AbortSignal,
): Promise<WaterSourceDetail> {
  return fetchJson<WaterSourceDetail>(`/water-sources/${id}`, { signal });
}

export async function fetchWaterSourcesForMap(
  filter: Partial<SelectedFilter>,
  signal?: AbortSignal,
): Promise<WaterSource[]> {
  const qs = buildQuery({
    province: filter.province,
    district: filter.district,
    subdistrict: filter.subdistrict,
    type: filter.type,
  });
  const fc = await fetchJson<{
    features: Array<{ properties: WaterSource }>;
  }>(`/water-sources/geojson${qs}`, { signal });
  return fc.features.map((f) => f.properties);
}

export async function fetchWaterProblemsForMap(
  filter: Partial<SelectedFilter>,
  signal?: AbortSignal,
): Promise<WaterProblemPin[]> {
  const qs = buildQuery({
    province: filter.province,
    district: filter.district,
    subdistrict: filter.subdistrict,
  });
  const fc = await fetchJson<{
    features: Array<{ properties: WaterProblemPin }>;
  }>(`/water-problems/geojson${qs}`, { signal });
  return fc.features.map((f) => f.properties);
}

export function getBoundariesGeoJsonUrl(filter: Partial<SelectedFilter>): string {
  const qs = buildQuery({
    province: filter.province,
    district: filter.district,
    subdistrict: filter.subdistrict,
  });
  return `${API_BASE}/boundaries/geojson${qs}`;
}

export async function fetchBoundariesGeoJson(
  filter: Partial<SelectedFilter>,
  signal?: AbortSignal,
): Promise<GeoJSON.FeatureCollection> {
  const qs = buildQuery({
    province: filter.province,
    district: filter.district,
    subdistrict: filter.subdistrict,
  });
  return fetchJson<GeoJSON.FeatureCollection>(`/boundaries/geojson${qs}`, {
    signal,
  });
}

export async function fetchChoroplethBoundaries(
  filter: Partial<SelectedFilter>,
  signal?: AbortSignal,
): Promise<GeoJSON.FeatureCollection> {
  const qs = buildQuery({
    province: filter.province,
    district: filter.district,
    subdistrict: filter.subdistrict,
  });
  return fetchJson<GeoJSON.FeatureCollection>(`/boundaries/choropleth${qs}`, {
    signal,
  });
}

// ---------- Project Bank ----------

export async function fetchProjectsSummary(
  params: {
    province?: string;
    district?: string;
    subdistrict?: string;
    year?: string;
    strategy?: string;
    search?: string;
  },
  signal?: AbortSignal,
): Promise<ProjectSummaryResponse> {
  const qs = buildQuery(params);
  return fetchJson<ProjectSummaryResponse>(`/projects/summary${qs}`, { signal });
}

export async function fetchProjectsPage(
  params: {
    province?: string;
    district?: string;
    subdistrict?: string;
    year?: string;
    strategy?: string;
    search?: string;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
    page: number;
    pageSize: number;
  },
  signal?: AbortSignal,
): Promise<PaginatedProjectsResponse> {
  const qs = buildQuery(params);
  return fetchJson<PaginatedProjectsResponse>(`/projects${qs}`, { signal });
}

export async function fetchProjectsForMap(
  params: {
    province?: string;
    district?: string;
    subdistrict?: string;
    year?: string;
    strategy?: string;
    search?: string;
  },
  signal?: AbortSignal,
): Promise<ProjectItem[]> {
  const qs = buildQuery(params);
  const fc = await fetchJson<{
    features: Array<{ properties: ProjectItem }>;
  }>(`/projects/geojson${qs}`, { signal });
  return fc.features.map((f) => f.properties);
}

// ---------- Tambon Directory & Fact Sheet ----------

export async function fetchTambonsList(
  params: { province?: string; district?: string; search?: string },
  signal?: AbortSignal,
): Promise<{ total: number; items: TambonListItem[] }> {
  const qs = buildQuery(params);
  return fetchJson<{ total: number; items: TambonListItem[] }>(
    `/tambons${qs}`,
    { signal },
  );
}

export async function fetchTambonDetail(
  id: number,
  signal?: AbortSignal,
): Promise<TambonDetailResponse> {
  return fetchJson<TambonDetailResponse>(`/tambons/${id}`, { signal });
}

// ---------- Export URLs ----------

export function getWaterSourcesExportUrl(
  params: Partial<SelectedFilter> & { search?: string },
  format: "xlsx" | "csv" = "xlsx",
): string {
  const qs = buildQuery({
    province: params.province,
    district: params.district,
    subdistrict: params.subdistrict,
    type: params.type,
    search: params.search,
    format,
  });
  return `${API_BASE}/export/water-sources${qs}`;
}

export function getProjectsExportUrl(
  params: {
    province?: string;
    district?: string;
    subdistrict?: string;
    year?: string;
    strategy?: string;
    search?: string;
  },
  format: "xlsx" | "csv" = "xlsx",
): string {
  const qs = buildQuery({ ...params, format });
  return `${API_BASE}/export/projects${qs}`;
}

// ---------- Admin Portal APIs ----------

export async function adminLogin(
  username: string,
  password: string,
): Promise<{ token: string; user: AdminUser }> {
  return fetchJson("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
}

export async function fetchAdminMe(): Promise<{ user: AdminUser }> {
  return fetchJson("/auth/me", { auth: true });
}

export async function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  return fetchJson("/admin/overview", { auth: true });
}

export type DataQualityItem = WaterSource & {
  id: number;
  entityType?: "water_source" | "project" | "water_problem";
  distanceKm?: number;
  imageSyncStatus: string;
  originalImageUrl: string;
};

export async function fetchAdminDataQuality(
  issue: "wrong_gps" | "missing_gps" | "failed_photo" | "no_photo",
  page = 1,
  pageSize = 20,
): Promise<{
  total: number;
  page: number;
  pageSize: number;
  items: DataQualityItem[];
}> {
  const qs = buildQuery({ issue, page, pageSize });
  return fetchJson(`/admin/data-quality${qs}`, { auth: true });
}

export async function adminUpdateCoords(
  entityType: "water_source" | "project" | "water_problem",
  id: number,
  lat: number | null,
  lng: number | null,
): Promise<{ id: number; entityType: string; lat: number | null; lng: number | null; message: string }> {
  return fetchJson(`/admin/coords/${entityType}/${id}`, {
    method: "PATCH",
    auth: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lat, lng }),
  });
}

export async function adminCreateWaterSource(
  payload: Record<string, unknown>,
): Promise<{ id: number; message: string }> {
  return fetchJson("/admin/water-sources", {
    method: "POST",
    auth: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function adminUpdateWaterSource(
  id: number,
  payload: Record<string, unknown>,
): Promise<{ id: number; message: string }> {
  return fetchJson(`/admin/water-sources/${id}`, {
    method: "PATCH",
    auth: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function adminDeleteWaterSource(
  id: number,
): Promise<{ id: number; message: string }> {
  return fetchJson(`/admin/water-sources/${id}`, {
    method: "DELETE",
    auth: true,
  });
}

export async function adminUploadWaterSourcePhoto(
  id: number,
  file: File,
): Promise<{ id: number; image: string; message: string }> {
  const fd = new FormData();
  fd.append("file", file);
  return fetchJson(`/admin/water-sources/${id}/photo`, {
    method: "POST",
    auth: true,
    body: fd,
  });
}

export async function adminCreateProject(
  payload: Record<string, unknown>,
): Promise<{ id: number; message: string }> {
  return fetchJson("/admin/projects", {
    method: "POST",
    auth: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function adminUpdateProject(
  id: number,
  payload: Record<string, unknown>,
): Promise<{ id: number; message: string }> {
  return fetchJson(`/admin/projects/${id}`, {
    method: "PATCH",
    auth: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function adminDeleteProject(
  id: number,
): Promise<{ id: number; message: string }> {
  return fetchJson(`/admin/projects/${id}`, {
    method: "DELETE",
    auth: true,
  });
}

export async function adminImportCkWorkbook(
  file: File,
  mode: "dry-run" | "commit",
  force = false,
): Promise<ImportCkResult> {
  const fd = new FormData();
  fd.append("file", file);
  const qs = buildQuery({ mode, force: force ? "true" : "false" });
  return fetchJson(`/admin/import/ck${qs}`, {
    method: "POST",
    auth: true,
    body: fd,
  });
}

// ---------- Field Collection & Review Workflow APIs ----------

export interface FieldSubmissionItem {
  id: number;
  entityType: "WATER_SOURCE" | "WATER_PROBLEM" | "PROJECT";
  actionType: "CREATE" | "UPDATE";
  targetRecordId: number | null;
  subdistrictId: number;
  subdistrict: string;
  district: string;
  province: string;
  status: "PENDING_REVIEW" | "NEEDS_REVISION" | "APPROVED" | "REJECTED";
  payload: Record<string, any>;
  photoPath: string | null;
  photoUrl: string;
  lat: number | null;
  lng: number | null;
  gpsInsideTambon?: boolean | null;
  reviewNote: string;
  submittedBy: string;
  submittedByUsername?: string;
  reviewedBy: string;
  reviewedAt: string | null;
  publishedRecordId: number | null;
  createdAt: string;
  updatedAt: string;
  reviews: Array<{
    id: number;
    action: string;
    comment: string;
    reviewerName: string;
    reviewerRole: string;
    createdAt: string;
  }>;
}

export interface FieldContextResponse {
  user: AdminUser;
  tambon: {
    id: number;
    subdistrict: string;
    district: string;
    province: string;
  };
  boundary: GeoJSON.FeatureCollection | null;
  villages: Array<{ id: number; mooNo: number; nameTh: string }>;
  waterTypes: string[];
  problemCategories: string[];
  strategies: string[];
  counts: Record<string, number>;
}

export interface FieldPublishedResponse {
  waterSources: Array<{
    id: number;
    name: string;
    type: string;
    mooNo: number | null;
    village: string;
    width: number;
    length: number;
    depth: number;
    volume: number;
    usage: string;
    usageDesc: string;
    problem: string;
    lat: number | null;
    lng: number | null;
    image: string;
  }>;
  waterProblems: Array<{
    id: number;
    category: string;
    desc: string;
    mooNo: number | null;
    village: string;
    affectedHouseholds: number;
    affectedAreaRai: number;
    occurrencePeriod: string;
    lat: number | null;
    lng: number | null;
  }>;
  projects: Array<{
    id: number;
    projectName: string;
    projectDetail: string;
    strategy: string;
    budgetYear: number;
    budgetAmount: number;
    expectedBenefit: string;
    responsibleAgency: string;
    supportingAgency: string;
    villageNo: string;
    villageName: string;
    waterSourceName: string;
    lat: number | null;
    lng: number | null;
  }>;
}

export interface ManagedUserItem {
  id: number;
  username: string;
  displayName: string;
  role: "ADMIN" | "OFFICER";
  isActive: boolean;
  subdistrictId: number | null;
  subdistrict: string | null;
  district: string | null;
  province: string | null;
  submissionCount: number;
  createdAt: string;
}

export async function fetchFieldContext(
  subdistrictId?: number,
): Promise<FieldContextResponse> {
  const qs = buildQuery({ subdistrictId });
  return fetchJson(`/field/context${qs}`, { auth: true });
}

export async function uploadFieldPhoto(
  file: File,
): Promise<{ photoPath: string; photoUrl: string }> {
  const fd = new FormData();
  fd.append("file", file);
  return fetchJson("/field/photos", {
    method: "POST",
    auth: true,
    body: fd,
  });
}

export async function fetchFieldSubmissions(params?: {
  status?: string;
  subdistrictId?: number;
}): Promise<{ total: number; items: FieldSubmissionItem[] }> {
  const qs = buildQuery(params || {});
  return fetchJson(`/field/submissions${qs}`, { auth: true });
}

export async function createFieldSubmission(payload: {
  entityType: "WATER_SOURCE" | "WATER_PROBLEM" | "PROJECT";
  actionType: "CREATE" | "UPDATE";
  targetRecordId?: number | null;
  subdistrictId?: number;
  photoPath?: string | null;
  lat?: number | null;
  lng?: number | null;
  payload: Record<string, unknown>;
}): Promise<{ id: number; status: string; message: string }> {
  return fetchJson("/field/submissions", {
    method: "POST",
    auth: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function updateFieldSubmission(
  id: number,
  payload: {
    photoPath?: string | null;
    lat?: number | null;
    lng?: number | null;
    payload: Record<string, unknown>;
    note?: string;
  },
): Promise<{ id: number; status: string; message: string }> {
  return fetchJson(`/field/submissions/${id}`, {
    method: "PATCH",
    auth: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function fetchFieldPublished(
  subdistrictId?: number,
): Promise<FieldPublishedResponse> {
  const qs = buildQuery({ subdistrictId });
  return fetchJson(`/field/published${qs}`, { auth: true });
}

export async function fetchAdminSubmissions(params?: {
  status?: string;
  entityType?: string;
  subdistrictId?: number;
}): Promise<{ total: number; items: FieldSubmissionItem[] }> {
  const qs = buildQuery(params || {});
  return fetchJson(`/admin/submissions${qs}`, { auth: true });
}

export async function adminApproveSubmission(
  id: number,
  comment?: string,
): Promise<{ id: number; publishedRecordId: number; message: string }> {
  return fetchJson(`/admin/submissions/${id}/approve`, {
    method: "POST",
    auth: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ comment: comment || "" }),
  });
}

export async function adminReviseSubmission(
  id: number,
  comment: string,
): Promise<{ id: number; status: string; message: string }> {
  return fetchJson(`/admin/submissions/${id}/revise`, {
    method: "POST",
    auth: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ comment }),
  });
}

export async function adminRejectSubmission(
  id: number,
  comment?: string,
): Promise<{ id: number; status: string; message: string }> {
  return fetchJson(`/admin/submissions/${id}/reject`, {
    method: "POST",
    auth: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ comment: comment || "" }),
  });
}

export async function fetchAdminUsers(): Promise<{ items: ManagedUserItem[] }> {
  return fetchJson("/admin/users", { auth: true });
}

export async function adminCreateUser(payload: {
  username: string;
  displayName: string;
  password: string;
  role: "ADMIN" | "OFFICER";
  subdistrictId?: number | null;
}): Promise<{ id: number; message: string }> {
  return fetchJson("/admin/users", {
    method: "POST",
    auth: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function adminUpdateUser(
  id: number,
  payload: {
    displayName?: string;
    role?: "ADMIN" | "OFFICER";
    subdistrictId?: number | null;
    isActive?: boolean;
    password?: string;
  },
): Promise<{ id: number; message: string }> {
  return fetchJson(`/admin/users/${id}`, {
    method: "PATCH",
    auth: true,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export async function adminDeactivateUser(
  id: number,
): Promise<{ id: number; message: string }> {
  return fetchJson(`/admin/users/${id}`, {
    method: "DELETE",
    auth: true,
  });
}
