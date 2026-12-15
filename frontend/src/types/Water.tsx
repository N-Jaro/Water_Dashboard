export interface WaterSource {
  id?: number;
  subdistrictId?: number;
  ec5_uuid: string;

  province: string;
  district: string;
  subdistrict: string;
  moo?: number | null;
  village?: string;

  name: string;
  type: string;
  subType?: string;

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
}
