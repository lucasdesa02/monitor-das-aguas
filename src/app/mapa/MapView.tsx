'use client';

import React from 'react';
import { MapContainer, TileLayer, Marker, Popup, ZoomControl } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { ExtendedStationMeta } from '@/lib/services/anaArcGis';
import L from 'leaflet';

delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: () => string })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

interface MapStation extends ExtendedStationMeta {
  matched: boolean;
  river?: string;
  municipality?: string;
  slug?: string;
}

interface MapViewProps {
  stations: MapStation[];
  center: [number, number];
}

export function MapView({ stations, center }: MapViewProps) {
  return (
    <div className="w-full h-[600px] relative">
      <MapContainer
        center={center}
        zoom={11}
        scrollWheelZoom={true}
        zoomControl={false}
        style={{ height: '600px', width: '100%', borderRadius: '0.75rem' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ZoomControl position="topright" />

        {stations
          .filter(s => s.latitude && s.longitude)
          .map(station => (
            <Marker
              key={station.code || station.slug}
              position={[station.latitude!, station.longitude!]}
              icon={L.divIcon({
                className: 'custom-marker',
                html: `<div class="marker-inner${station.matched ? '' : ' unmatched'}"></div>`,
                iconSize: [20, 20],
                iconAnchor: [10, 10],
              })}
            >
              <Popup>
                <div style={{ minWidth: '200px' }}>
                  <div style={{ fontWeight: '700', color: '#0f172a', marginBottom: '6px' }}>
                    {station.name || station.municipality || station.slug}
                  </div>
                  <div style={{ fontSize: '12px', color: '#475569', lineHeight: '1.8' }}>
                    <div><strong>Rio:</strong> {station.river || '—'}</div>
                    <div><strong>Município:</strong> {station.municipality || '—'} / {station.state || '—'}</div>
                    <div><strong>Código ANA:</strong> {station.code || '—'}</div>
                    <div><strong>Status:</strong> {station.matched ? '✅ Monitorada' : '⚠️ Sem dados ativos'}</div>
                  </div>
                </div>
              </Popup>
            </Marker>
          ))}
      </MapContainer>

      {/* Legenda */}
      <div className="absolute bottom-4 left-4 z-30 bg-white/95 backdrop-blur-sm rounded-lg shadow-lg border border-slate-200 px-4 py-3 flex flex-col gap-2">
        <span className="text-xs font-bold text-slate-600 uppercase tracking-wide">Estações ANA</span>
        <div className="flex items-center gap-2 text-xs text-slate-700">
          <span className="w-4 h-4 rounded-full bg-teal-500 border-2 border-white shadow block" />
          Com dados ativos
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-700">
          <span className="w-4 h-4 rounded-full bg-amber-400 border-2 border-white shadow block" />
          Sem dados ativos
        </div>
      </div>

      <style jsx>{`
        .custom-marker { background: transparent !important; border: none !important; }
        .marker-inner {
          width: 18px; height: 18px; border-radius: 50%;
          background: #0d9488;
          border: 2.5px solid white;
          box-shadow: 0 2px 6px rgba(0,0,0,0.25);
        }
        .marker-inner.unmatched { background: #f59e0b; }
        .leaflet-popup-content-wrapper { border-radius: 10px; box-shadow: 0 4px 16px rgba(0,0,0,0.12); }
        .leaflet-popup-content { margin: 10px 14px; line-height: 1.5; }
      `}</style>
    </div>
  );
}
