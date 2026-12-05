'use client';

import React, { useEffect, useState, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { matchToCatalog, ExtendedStationMeta, type AnaStationMeta } from '@/lib/services/anaArcGis';
import { PRELIMINARY_STATIONS } from '@/data/demo/stations';
import { MapPin } from 'lucide-react';

interface MapStation extends ExtendedStationMeta {
  matched: boolean;
  river?: string;
  municipality?: string;
}

const MapContainer = dynamic(() => import('./MapView').then(mod => mod.MapView), { ssr: false });

export default function MapaPage() {
  const [stations, setStations] = useState<MapStation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/ana/stations?basin=PARAÍBA&state=RIO DE JANEIRO&limit=50')
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error ?? 'Metadados da ANA indisponíveis');
        }
        const json = await res.json();
        const list: AnaStationMeta[] = json.stations ?? [];
        const catalog = PRELIMINARY_STATIONS.map(s => ({
          code: s.code,
          slug: s.slug,
          lat: s.latitude,
          lon: s.longitude,
          river: s.river,
          municipality: s.municipality,
          state: s.state,
        }));
        const matches = matchToCatalog(
          catalog.map(s => ({ code: s.code, slug: s.slug, lat: s.lat, lon: s.lon })),
          list
        );
        const enhanced = matches.map((m, i) => ({
          ...m,
          matched: !!m.originalSlug,
          river: catalog[i]?.river,
          municipality: catalog[i]?.municipality,
          state: catalog[i]?.state,
        }));
        setStations(enhanced);
        setLoading(false);
      })
      .catch(e => { if (active) { setError(String(e)); setLoading(false); } });
    return () => { active = false; };
  }, []);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="h-[500px] flex items-center justify-center bg-slate-50 rounded-xl text-slate-500 text-sm">
          Carregando estações…
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="h-[500px] flex items-center justify-center bg-red-50 text-red-700 rounded-xl border border-red-200 text-sm">
          Erro: {error}
        </div>
      </div>
    );
  }

  const matched = stations.filter(s => s.matched).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">

      {/* Cabeçalho */}
      <div className="space-y-1 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-2 text-teal-700 text-xs font-bold uppercase tracking-wider">
          <MapPin className="w-4 h-4" />
          <span>Geolocalização</span>
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
          Mapa da Bacia Hidrográfica
        </h1>
        <p className="text-slate-500 text-sm max-w-2xl">
          Localização das estações telemétricas da ANA na bacia do Rio Muriaé.
          Clique em um marcador para ver detalhes.
        </p>
      </div>

      {/* Contador de estações */}
      <div className="flex gap-4">
        <div className="bg-white rounded-xl border border-slate-200 px-5 py-3 flex items-center gap-3 shadow-sm">
          <span className="w-3 h-3 rounded-full bg-teal-500 block" />
          <span className="text-sm font-semibold text-slate-700">{matched} estações com dados ativos</span>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 px-5 py-3 flex items-center gap-3 shadow-sm">
          <span className="w-3 h-3 rounded-full bg-amber-400 block" />
          <span className="text-sm font-semibold text-slate-700">{stations.length - matched} sem dados ativos</span>
        </div>
      </div>

      {/* Mapa */}
      <Suspense fallback={
        <div className="h-[600px] flex items-center justify-center bg-slate-50 rounded-xl text-slate-500 text-sm">
          Carregando mapa…
        </div>
      }>
        <MapContainer
          stations={stations}
          center={[-21.0514, -41.9362]}
        />
      </Suspense>

      <p className="text-xs text-slate-400">
        Coordenadas WGS84 (EPSG:4326) · Base cartográfica: OpenStreetMap · Estações: ANA / SNIRH
      </p>
    </div>
  );
}
