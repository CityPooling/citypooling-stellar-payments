"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

const PIN = (color: string, glyph: string) => `
  <div style="display:flex;flex-direction:column;align-items:center;transform:translateY(-50%)">
    <div style="width:38px;height:38px;border-radius:50%;background:${color};border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;color:white">${glyph}</div>
    <div style="width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-top:10px solid ${color};margin-top:-2px"></div>
  </div>`;

const PLAY = '<svg width="16" height="16" viewBox="0 0 24 24" fill="white"><path d="M7 4v16l13-8z"/></svg>';
const FLAG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="white"><path d="M5 21V4h11l-1 4 4 0v9H9l1-4H7v8z"/></svg>';

export function RouteMap({ path, className = "" }: { path: [number, number][]; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let disposed = false;
    let map: import("leaflet").Map | undefined;

    void import("leaflet").then((L) => {
      if (disposed || !ref.current) return;
      map = L.map(ref.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: "© OpenStreetMap",
      }).addTo(map);

      const line = L.polyline(path, { color: "#3A87C5", weight: 5, opacity: 0.85 }).addTo(map);
      const icon = (html: string) => L.divIcon({ html, className: "", iconSize: [38, 48], iconAnchor: [19, 24] });
      L.marker(path[0], { icon: icon(PIN("#2D7FF9", PLAY)) }).addTo(map);
      L.marker(path[path.length - 1], { icon: icon(PIN("#2FBA9B", FLAG)) }).addTo(map);
      map.fitBounds(line.getBounds(), { padding: [40, 40] });
    });

    return () => {
      disposed = true;
      map?.remove();
    };
  }, [path]);

  return <div ref={ref} className={`z-0 bg-bg-green ${className}`} />;
}
