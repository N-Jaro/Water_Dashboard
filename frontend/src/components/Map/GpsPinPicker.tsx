import { useEffect, useRef, useState } from "react";
import type * as GeoJSON from "geojson";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Crosshair, MapPin, Loader2 } from "lucide-react";
import { getBasemapStyle } from "./basemaps";
import { extendBoundsFromGeoJson } from "./tambonClusters";

interface GpsPinPickerProps {
  lat: number | null;
  lng: number | null;
  boundary: GeoJSON.FeatureCollection | null;
  onChange: (lat: number, lng: number) => void;
}

export default function GpsPinPicker({
  lat,
  lng,
  boundary,
  onChange,
}: GpsPinPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string>("");

  const placeMarker = (map: maplibregl.Map, nextLat: number, nextLng: number, fly = false) => {
    if (!markerRef.current) {
      const m = new maplibregl.Marker({ color: "#E11D48", draggable: true })
        .setLngLat([nextLng, nextLat])
        .addTo(map);
      m.on("dragend", () => {
        const pos = m.getLngLat();
        onChangeRef.current(
          Number(pos.lat.toFixed(6)),
          Number(pos.lng.toFixed(6)),
        );
      });
      markerRef.current = m;
    } else {
      markerRef.current.setLngLat([nextLng, nextLat]);
    }
    if (fly) {
      map.flyTo({ center: [nextLng, nextLat], zoom: Math.max(map.getZoom(), 15), duration: 500 });
    }
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: getBasemapStyle("satellite"),
      center: [lng ?? 102.83, lat ?? 16.43],
      zoom: lat && lng ? 14 : 11,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");

    map.on("load", () => {
      if (boundary) {
        map.addSource("picker-boundary", { type: "geojson", data: boundary });
        map.addLayer({
          id: "picker-boundary-fill",
          type: "fill",
          source: "picker-boundary",
          paint: { "fill-color": "#0EA5E9", "fill-opacity": 0.1 },
        });
        map.addLayer({
          id: "picker-boundary-line",
          type: "line",
          source: "picker-boundary",
          paint: { "line-color": "#F59E0B", "line-width": 2.2 },
        });
        if (lat == null || lng == null) {
          const b = new maplibregl.LngLatBounds();
          if (extendBoundsFromGeoJson(b, boundary)) {
            map.fitBounds(b, { padding: 28, maxZoom: 13, duration: 0 });
          }
        }
      }
      if (lat != null && lng != null) {
        placeMarker(map, lat, lng, false);
      }
    });

    map.on("click", (e) => {
      const nextLat = Number(e.lngLat.lat.toFixed(6));
      const nextLng = Number(e.lngLat.lng.toFixed(6));
      placeMarker(map, nextLat, nextLng, false);
      onChangeRef.current(nextLat, nextLng);
      setGpsStatus("ปักหมุดบนแผนที่แล้ว");
    });

    mapRef.current = map;
    return () => {
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [boundary]);

  useEffect(() => {
    if (mapRef.current && lat != null && lng != null) {
      placeMarker(mapRef.current, lat, lng, false);
    }
  }, [lat, lng]);

  const captureGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus("อุปกรณ์ไม่รองรับ GPS — กรุณาแตะปักหมุดบนแผนที่");
      return;
    }
    setGpsLoading(true);
    setGpsStatus("กำลังจับสัญญาณ GPS...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        const acc = Math.round(pos.coords.accuracy);
        onChange(nextLat, nextLng);
        if (mapRef.current) placeMarker(mapRef.current, nextLat, nextLng, true);
        setGpsStatus(`จับพิกัดสำเร็จ (คลาดเคลื่อน ±${acc} ม.)`);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === 1 && window.location.protocol !== "https:" && window.location.hostname !== "localhost") {
          setGpsStatus("เบราว์เซอร์ต้องใช้ HTTPS สำหรับ GPS อัตโนมัติ — แตะปักหมุดบนแผนที่ด้านล่างได้เลย");
        } else {
          setGpsStatus("ไม่สามารถจับ GPS ได้ — แตะปักหมุดบนแผนที่ด้านล่างแทนได้");
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={captureGps}
          disabled={gpsLoading}
          className="inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-hydro-600 hover:bg-hydro-700 active:scale-[0.99] text-white text-sm font-semibold shadow-sm transition disabled:opacity-60"
        >
          {gpsLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Crosshair className="w-4 h-4" />
          )}
          <span>ดึงพิกัด GPS ปัจจุบัน</span>
        </button>

        {lat != null && lng != null ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg tabular-nums">
            <MapPin className="w-3.5 h-3.5" />
            {lat.toFixed(5)}, {lng.toFixed(5)}
          </span>
        ) : (
          <span className="text-xs text-slate-400">ยังไม่ได้ระบุพิกัด</span>
        )}
      </div>

      {gpsStatus && <p className="text-[11px] text-slate-500">{gpsStatus}</p>}

      <div className="relative h-56 w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
        <div ref={containerRef} className="w-full h-full" />
        <div className="absolute bottom-2 left-2 bg-slate-900/75 text-white text-[10px] px-2.5 py-1 rounded-lg pointer-events-none">
          แตะบนแผนที่หรือลากหมุดสีแดงเพื่อปรับตำแหน่ง
        </div>
      </div>
    </div>
  );
}
