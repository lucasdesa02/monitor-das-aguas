'use client';

import React, { useEffect, useState, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { matchToCatalog, ExtendedStationMeta, type AnaStationMeta } from '@/lib/services/anaArcGis';
import { PRELIMINARY_STATIONS } from '@/data/demo/stations';
import { MapPin, Filter, ChevronDown, ChevronUp } from 'lucide-react';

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
  const [riverFilter, setRiverFilter] = useState<string>('all');
  const [municipalityFilter, setMunicipalityFilter] = useState<string>('all');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/ana/stations?basin=PARAÍBA&state=RIO DE JANEIRO&limit=50')
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error ?? 'Metadados da ANA indisponíveis no momento');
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
          state: s.state 
        }));
        const matches = matchToCatalog(
          catalog.map(s => ({ code: s.code, slug: s.slug, lat: s.lat, lon: s.lon })),
          list
        );
        const enhanced = matches.map((m, i) => {
          const cat = catalog[i];
          return {
            ...m,
            matched: !!m.originalSlug,
            river: cat?.river,
            municipality: cat?.municipality,
            state: cat?.state,
          };
        });
        setStations(enhanced);
        setLoading(false);
      })
      .catch(e => { if (active) { setError(String(e)); setLoading(false); } });
    return () => { active = false; };
  }, []);

  const rivers = [...new Set(stations.map(s => s.river).filter(Boolean))].sort();
  const municipalities = [...new Set(stations.map(s => s.municipality).filter(Boolean))].sort();

  const filteredStations = stations.filter(s => {
    const riverMatch = riverFilter === 'all' || s.river === riverFilter;
    const municipalityMatch = municipalityFilter === 'all' || s.municipality === municipalityFilter;
    return riverMatch && municipalityMatch && s.latitude && s.longitude;
  });

  if (loading) return <div className="max-w-7xl mx-auto px-4 py-8"><div className="h-[500px] flex items-center justify-center bg-slate-50 rounded-xl">Carregando estações da ANA...</div></div>;
  if (error) return <div className="max-w-7xl mx-auto px-4 py-8"><div className="h-[500px] flex items-center justify-center bg-red-50 text-red-700 rounded-xl border border-red-200">Erro: {error}</div></div>;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="space-y-2 border-b border-slate-200 pb-5">
        <div className="flex items-center space-x-2 text-teal-700 text-xs font-bold uppercase tracking-wider">
          <MapPin className="w-4 h-4" />
          <span>Geolocalização</span>
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
          Mapa da Bacia Hidrográfica
        </h1>
        <p className="text-slate-600 text-base max-w-3xl">
          Visualização geoespacial das estações e rios da bacia do Rio Muriaé.
        </p>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Estações Telemétricas — SNIRH/ANA</h2>
            <p className="text-sm text-slate-600">Dados geográficos oficiais • Coordenadas WGS84</p>
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className="flex items-center gap-2 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-sm font-medium hover:bg-slate-50"
          >
            <Filter className="w-4 h-4" />
            <span>Filtros</span>
            {showFilters ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {showFilters && (
          <div className="bg-white p-4 rounded-lg border border-slate-200 flex flex-wrap gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Rio</label>
              <select
                value={riverFilter}
                onChange={e => setRiverFilter(e.target.value)}
                className="border border-slate-300 rounded px-3 py-1.5 text-sm bg-white"
              >
                <option value="all">Todos</option>
                {rivers.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">Município</label>
              <select
                value={municipalityFilter}
                onChange={e => setMunicipalityFilter(e.target.value)}
                className="border border-slate-300 rounded px-3 py-1.5 text-sm bg-white"
              >
                <option value="all">Todos</option>
                {municipalities.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <p className="text-xs text-slate-500 mt-2">{filteredStations.length} de {stations.length} estações</p>
          </div>
        )}

        <Suspense fallback={<div className="h-[500px] flex items-center justify-center bg-slate-50 rounded-xl">Carregando mapa...</div>}>
          <MapContainer 
            stations={filteredStations}
            center={[-21.0514, -41.9362]}
          />
        </Suspense>

        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-900 space-y-2">
          <p className="font-semibold flex items-center gap-1"><MapPin className="w-4 h-4" /> Avisos Importantes</p>
          <ul className="list-disc list-inside space-y-1 text-xs">
            <li>Coordenadas em WGS84 (EPSG:4326) — datum geográfico, não referencial vertical de nível.</li>
            <li>Estações &apos;sem correspondência&apos; não estão associadas ao catálogo local — requer validação.</li>
            <li>Situação &apos;Operando/Parada&apos; refere-se ao cadastro ANA, não garante transmissão de dados em tempo real.</li>
            <li>Ausência de marcadores em alguns trechos não indica ausência de risco hidrológico.</li>
          </ul>
        </div>

        <style jsx>{`
          .custom-marker { background: transparent !important; border: none !important; }
          .marker-inner { width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 14px; border: 2px solid white; box-shadow: 0 2px 6px rgba(0,0,0,0.3); }
          .marker-inner.unmatched { border-color: #fbbf24; background: #fef3c7; }
        `}</style>
      </div>
    </div>
  );
}