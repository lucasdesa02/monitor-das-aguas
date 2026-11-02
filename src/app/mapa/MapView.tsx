'use client';

import React, { useEffect, useState, useMemo } from 'react';
import ReactDOMServer from 'react-dom/server';
import { MapContainer, TileLayer, Marker, Popup, ZoomControl, GeoJSON } from 'react-leaflet';
import type { GeoJsonObject } from 'geojson';
import 'leaflet/dist/leaflet.css';
import { ExtendedStationMeta } from '@/lib/services/anaArcGis';
import Link from 'next/link';
import { ExternalLink, Layers, ChevronDown, ChevronUp, Info, AlertTriangle, MapPin, Eye, EyeOff, Maximize, Minimize } from 'lucide-react';

import L from 'leaflet';
import type * as Leaflet from 'leaflet';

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

interface FloodFeature {
  type: 'Feature';
  properties: {
    classe: 'Alta' | 'Média' | 'Baixa';
    ano: number | null;
    fonte: string;
    executor: string | null;
    municipio: string;
    uf: string;
    processo: string;
    projeto: string;
    geometria: string;
  };
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
}

interface FloodGeoJSON {
  type: 'FeatureCollection';
  features: FloodFeature[];
}

interface MapViewProps {
  stations: MapStation[];
  center: [number, number];
}

// Flood Event Types (verified events & return-period scenarios)
interface FloodEventProperties {
  event_id: string;           // e.g., "1979_observed", "2013_observed", "2022_observed", "RP10", "RP50", "RP100"
  event_type: 'observed' | 'scenario';
  date?: string;              // ISO date for observed events (e.g., "1979-01-15")
  return_period?: number;     // Return period in years for scenarios (10, 50, 100)
  source_study: string;       // e.g., "SGB/CPRM 2023", "ANA 2022", "Hydraulic Model XYZ"
  methodology: string;        // e.g., "HEC-RAS 2D", "Hydrologic-Hydraulic Coupled", "Observed High Water Marks"
  peak_flow?: number;         // m³/s for scenarios
  water_level_max?: number;   // max water level (m) for observed
  verified: boolean;          // true for verified polygons
  notes?: string;
}

interface FloodEventFeature {
  type: 'Feature';
  properties: FloodEventProperties;
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
  };
}

interface FloodEventGeoJSON {
  type: 'FeatureCollection';
  features: FloodEventFeature[];
}

// Flood Event Layer Component (placeholder for verified flood polygons)
function FloodEventLayer({ 
  data, 
  visibleEvents,
  onEventToggle 
}: { 
  data: FloodEventGeoJSON | null; 
  visibleEvents: Set<string>;
  onEventToggle: (eventId: string) => void;
}) {
  if (!data) return null;

  return (
    <>
      {data.features.map(feature => {
        const eventId = feature.properties.event_id;
        const isVisible = visibleEvents.has(eventId);
        if (!isVisible) return null;

        const props = feature.properties;
        const isObserved = props.event_type === 'observed';
        const style = isObserved
          ? { color: '#dc2626', weight: 2, fillColor: '#ef4444', fillOpacity: 0.35 }
          : { color: '#7c2d12', weight: 2, fillColor: '#f97316', fillOpacity: 0.25 };

        return (
          <GeoJSON
            key={eventId}
            data={feature}
            style={() => style}
          >
            <Popup>
              <div style={{ minWidth: '240px' }}>
                <div style={{ fontWeight: '600', color: style.color, marginBottom: '8px' }}>
                  {props.event_id}
                </div>
                <div style={{ fontSize: '13px', color: '#475569', lineHeight: '1.8' }}>
                  <div>{isObserved ? `🌊 ${props.date?.split('-')[0] || 'Evento observado'}` : `📐 RP ${props.return_period} anos`}</div>
                  <div><strong>Fonte:</strong> {props.source_study}</div>
                  <div><strong>Metodologia:</strong> {props.methodology}</div>
                  {props.peak_flow && <div><strong>Vazão de Pico:</strong> {props.peak_flow.toLocaleString()} m³/s</div>}
                  {props.water_level_max && <div><strong>Nível Máx.:</strong> {props.water_level_max} m</div>}
                  <div><strong>Verificado:</strong> {props.verified ? '✅ Sim' : '❌ Não'}</div>
                  {props.notes && <div><strong>Obs.:</strong> {props.notes}</div>}
                </div>
              </div>
            </Popup>
          </GeoJSON>
        );
      })}
    </>
  );
}

// Blue color scheme for flood susceptibility classes
const CLASS_STYLES: Record<string, { color: string; fillColor: string; label: string; borderColor: string }> = {
  Alta: { 
    color: '#1e40af', 
    fillColor: '#3b82f6', 
    label: 'Alta', 
    borderColor: '#1e3a8a' 
  },
  Média: { 
    color: '#0369a1', 
    fillColor: '#0ea5e9', 
    label: 'Média', 
    borderColor: '#0284c7' 
  },
  Baixa: { 
    color: '#0284c7', 
    fillColor: '#38bdf8', 
    label: 'Baixa', 
    borderColor: '#06b6d4' 
  },
};

// Simplified Rio Carangola centerline through Natividade urban area
// Based on the flood polygon corridor (-41.97 to -41.90, -21.10 to -20.98)
const RIO_CARANGOLA_CENTERLINE = {
  type: 'Feature' as const,
  properties: {
    name: 'Rio Carangola (traçado hidrográfico aproximado)',
    type: 'hydrography'
  },
  geometry: {
    type: 'LineString' as const,
    coordinates: [
      [-41.965, -21.098],
      [-41.958, -21.085],
      [-41.951, -21.065],
      [-41.944, -21.050],
      [-41.937, -21.040],
      [-41.930, -21.030],
      [-41.923, -21.020],
      [-41.915, -21.010],
      [-41.908, -21.000],
    ] as const
  }
};

type ViewMode = 'carangola' | 'municipio';

function getStyle(feature: FloodFeature | import("geojson").Feature<import("geojson").Geometry, Record<string, unknown>> | undefined) {
  if (!feature) {
    return { color: "#0284c7", weight: 1.5, opacity: 0.9, fillColor: "#38bdf8", fillOpacity: 0.35 };
  }
  const classe = feature.properties.classe as "Alta" | "Média" | "Baixa";
  const style = CLASS_STYLES[classe] || CLASS_STYLES['Baixa'];
  return {
    color: style.borderColor,
    weight: 1.5,
    opacity: 0.9,
    fillColor: style.fillColor,
    fillOpacity: 0.4,
  };
}

function getHighlightStyle() {
  return {
    weight: 3,
    color: '#1f2937',
    fillOpacity: 0.5,
  };
}
function escapeHtml(text: string | number | null | undefined): string {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"')
    .replace(/'/g, '&#039;');
}


function formatPopupContent(props: FloodFeature['properties']) {
  const style = CLASS_STYLES[props.classe as keyof typeof CLASS_STYLES] || CLASS_STYLES['Baixa'];
  return (
    <div style={{ minWidth: '220px' }}>
      <div style={{ fontWeight: '600', color: style.color, marginBottom: '8px' }}>
        Susceptibilidade: {style.label}
      </div>
      <div style={{ fontSize: '13px', color: '#475569', lineHeight: '1.8' }}>
        <div><strong>Ano:</strong> {props.ano ?? '—'}</div>
        <div><strong>Fonte:</strong> {escapeHtml(props.fonte)}</div>
        <div><strong>Executor:</strong> {escapeHtml(props.executor ?? '—')}</div>
        <div><strong>Município:</strong> {escapeHtml(props.municipio)} / {escapeHtml(props.uf)}</div>
        <div><strong>Processo:</strong> {escapeHtml(props.processo)}</div>
        <div><strong>Projeto:</strong> {escapeHtml(props.projeto)}</div>
      </div>
    </div>
  );
}

export function MapView({ stations, center }: MapViewProps) {
  const [floodData, setFloodData] = useState<FloodGeoJSON | null>(null);
  const [loadingFlood, setLoadingFlood] = useState(true);
  const [floodError, setFloodError] = useState<string | null>(null);
  const [visibleClasses, setVisibleClasses] = useState<Set<string>>(new Set(['Alta', 'Média', 'Baixa']));
  const [showFloodLegend, setShowFloodLegend] = useState(true);
  const [showFloodInfo, setShowFloodInfo] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('municipio');

  // Flood Event Layer State
  const [floodEventData, setFloodEventData] = useState<FloodEventGeoJSON | null>(null);
  const [loadingFloodEvents, setLoadingFloodEvents] = useState(false);
  const [floodEventError, setFloodEventError] = useState<string | null>(null);
  const [visibleFloodEvents, setVisibleFloodEvents] = useState<Set<string>>(new Set());

  // Toast notification state
  const [toast, setToast] = useState<{ message: string; type: 'error' | 'warning' | 'info' } | null>(null);

  const showToast = (message: string, type: 'error' | 'warning' | 'info' = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 5000);
  };

  const toggleFloodEvent = (eventId: string) => {
    setVisibleFloodEvents(prev => {
      const next = new Set(prev);
      if (next.has(eventId)) next.delete(eventId);
      else next.add(eventId);
      return next;
    });
  };

  useEffect(() => {
    fetch('/flood_natividade.geojson')
      .then(res => {
        if (!res.ok) throw new Error('HTTP ' + res.status)
        return res.json()
      })
      .then(data => {
        if (!data || data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
          throw new Error('GeoJSON inválido')
        }
        setFloodData(data)
        setLoadingFlood(false)
      })
      .catch(err => {
        setFloodError(err.message)
        setLoadingFlood(false)
        showToast(`Erro ao carregar camada de suscetibilidade: ${err.message}`, 'error');
      })
  }, [])

  // Load flood event data (verified events & return-period scenarios)
  useEffect(() => {
    if (viewMode !== 'carangola') return;

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoadingFloodEvents(true);
    fetch('/flood_events_carangola.geojson')
      .then(res => {
        if (!res.ok) {
          if (res.status === 404) {
            throw new Error('Manchas de inundação do Rio Carangola ainda indisponíveis');
          }
          throw new Error('HTTP ' + res.status);
        }
        return res.json();
      })
      .then(data => {
        if (!data || data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
          throw new Error('GeoJSON de eventos inválido');
        }
        // Handle empty features array - show "indisponíveis" message
        if (data.features.length === 0) {
          setFloodEventError('Manchas de inundação do Rio Carangola ainda indisponíveis');
          setLoadingFloodEvents(false);
          showToast('Manchas de inundação do Rio Carangola ainda indisponíveis', 'info');
          return;
        }
        setFloodEventData(data);
        // Auto-enable all events by default
        const eventIds = data.features.map((f: FloodEventFeature) => f.properties.event_id);
        setVisibleFloodEvents(new Set(eventIds));
        setLoadingFloodEvents(false);
      })
      .catch(err => {
        setFloodEventError(err.message);
        setLoadingFloodEvents(false);
        showToast(`Camada de eventos de inundação não encontrada: ${err.message}`, 'warning');
      });
  }, [viewMode]);

  const filteredFeatures = useMemo(() => {
    if (!floodData) return []
    
    if (viewMode === 'municipio') {
      return floodData.features
    }
    
    // Mode 'carangola': filter to Rio Carangola corridor
    // Corridor bounds: lon -41.97 to -41.90, lat -21.10 to -20.98
    return floodData.features.filter(feature => {
      const coords = feature.geometry.coordinates
      let hasNear = false
      function check(c: unknown) {
        if (Array.isArray(c) && c.length >= 2 && typeof c[0] === 'number' && typeof c[1] === 'number') {
          if (c[0] >= -41.97 && c[0] <= -41.90 && c[1] >= -21.10 && c[1] <= -20.98) hasNear = true
        } else if (Array.isArray(c)) {
          c.forEach(check)
        }
      }
      check(coords)
      return hasNear
    })
  }, [floodData, viewMode])

  const visibleFeatures = useMemo(() => {
    return filteredFeatures.filter(f => visibleClasses.has(f.properties.classe))
  }, [filteredFeatures, visibleClasses])

  const toggleClass = (classe: string) => {
    setVisibleClasses(prev => {
      const next = new Set(prev)
      if (next.has(classe)) next.delete(classe)
      else next.add(classe)
      return next
    })
  }

  const allClasses = ['Alta', 'Média', 'Baixa'] as const

  const centerCarangola: [number, number] = [-21.0514, -41.9362]
  const centerMunicipio: [number, number] = [-21.0514, -41.9362]

  if (loadingFlood) {
    return (
      <div className="h-[500px] w-full flex items-center justify-center bg-slate-50 rounded-xl">
        Carregando camada de suscetibilidade SGB...
      </div>
    )
  }

  if (floodError) {
    return (
      <div className="h-[500px] w-full flex items-center justify-center bg-red-50 text-red-700 rounded-xl border border-red-200">
        Erro ao carregar camada SGB: {floodError}
      </div>
    )
  }

  const totalCount = filteredFeatures.length
  const classCounts = allClasses.map(c => ({
    classe: c,
    count: filteredFeatures.filter(f => f.properties.classe === c).length
  }))

  return (
    <div className="w-full h-[600px] relative">
      <MapContainer
        center={viewMode === 'carangola' ? centerCarangola : centerMunicipio}
        zoom={viewMode === 'carangola' ? 14 : 12}
        scrollWheelZoom={true}
        zoomControl={false}
        style={{ height: '600px', width: '100%', borderRadius: '0.75rem' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ZoomControl position="topright" />

        {/* Rio Carangola centerline - only in carangola mode */}
        {viewMode === 'carangola' && (
          <GeoJSON
            data={RIO_CARANGOLA_CENTERLINE}
            style={() => ({
              color: '#1e40af',
              weight: 3,
              opacity: 0.9,
              dashArray: '8, 4',
              lineCap: 'round',
            })}
          >
            <Popup>
              <div style={{ fontWeight: "600", color: "#1e40af" }}>
                Rio Carangola (traçado aproximado)
              </div>
              <div style={{ fontSize: "12px", color: "#6b7280", marginTop: "4px" }}>
                Traçado hidrográfico simplificado para referência visual.
                Não substitui dados oficiais de drenagem.
              </div>
            </Popup>
          </GeoJSON>
        )}
        
        {/* Flood Event Layers (verified events & return-period scenarios) - only in carangola mode */}
        {viewMode === 'carangola' && floodEventData && (
          <FloodEventLayer
            data={floodEventData}
            visibleEvents={visibleFloodEvents}
            onEventToggle={toggleFloodEvent}
          />
        )}
        
        {/* Flood susceptibility layer (SGB/CPRM - 688 polígonos) - only in municipio mode */}
        {viewMode === 'municipio' && (
          <GeoJSON
            data={{ type: 'FeatureCollection', features: visibleFeatures } as import('geojson').FeatureCollection}
            style={getStyle}
            onEachFeature={(feature, layer) => {
              layer.on('mouseover', (e: Leaflet.LeafletEvent) => {
                e.target.setStyle(getHighlightStyle())
                e.target.bringToFront()
              })
              layer.on('mouseout', (e: Leaflet.LeafletEvent) => {
                e.target.setStyle(getStyle(feature as FloodFeature))
              })
              // Bind popup to each feature
              layer.bindPopup(
                L.popup({ maxWidth: 300 }).setContent(
                  ReactDOMServer.renderToStaticMarkup(formatPopupContent(feature.properties))
                )
              );
            }}
          />
        )}
        
        {/* Stations */}
        {stations
          .filter(s => s.latitude && s.longitude)
          .map(station => (
            <Marker
              key={station.code || station.slug}
              position={[station.latitude!, station.longitude!]}
              icon={L.divIcon({
                className: 'custom-marker',
                html: `<div class="marker-inner ${station.matched ? '' : 'unmatched'}" style="background: ${station.matched ? '#0891b2' : '#f59e0b'}">${station.matched ? '●' : '○'}</div>`,
                iconSize: [24, 24],
                iconAnchor: [12, 12],
              })}
            >
              <Popup>
                <div style={{ minWidth: "200px" }}>
                  <div style={{ fontWeight: "600", color: "#0f172a" }}>
                    {station.name || station.slug}
                  </div>
                  <div style={{ fontSize: "12px", color: "#475569", margin: "4px 0" }}>
                    <strong>Código:</strong> {station.code || "—"}
                  </div>
                  <div style={{ fontSize: "12px", color: "#475569" }}>
                    <strong>Rio:</strong> {station.river || "—"}
                  </div>
                  <div style={{ fontSize: "12px", color: "#475569" }}>
                    <strong>Município:</strong> {station.municipality || "—"} / {station.state || "—"}
                  </div>
                  <div style={{ fontSize: "12px", color: "#475569" }}>
                    <strong>Status:</strong> {station.matched ? "Correspondência confirmada" : "Sem correspondência no catálogo local"}
                  </div>
                </div>
              </Popup>
            </Marker>
          ))}
      </MapContainer>

      {/* Control Panel - Top Right */}
      <div className="absolute top-4 right-4 z-40 flex flex-col gap-2">
        {/* View Mode Selector */}
        <div className="bg-white/95 backdrop-blur-sm rounded-lg shadow-lg border border-slate-200 p-2">
          <div className="flex items-center gap-2 mb-2">
            <Maximize className="w-4 h-4 text-teal-600" />
            <span className="text-sm font-semibold text-slate-900">Modo de Visualização</span>
          </div>
          <div className="flex gap-1 bg-slate-100 rounded-md p-1">
            <button
              onClick={() => setViewMode('carangola')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-all ${
                viewMode === 'carangola'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              Rio Carangola
            </button>
            <button
              onClick={() => setViewMode('municipio')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-all ${
                viewMode === 'municipio'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white'
              }`}
            >
              Município Completo
            </button>
          </div>
          <p className="text-xs text-slate-500 mt-1 text-center">
            {viewMode === 'carangola' ? 'Corredor urbano (~176 polígonos)' : 'Área municipal completa (688 polígonos)'}
          </p>
        </div>

        {/* Flood Legend Panel */}
        <div className="bg-white/95 backdrop-blur-sm rounded-lg shadow-lg border border-slate-200 w-72">
          <div className="p-3 border-b border-slate-200 flex items-center justify-between">
            <h4 className="font-semibold text-slate-900 flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-teal-600" />
              Áreas Suscetíveis a Inundação
            </h4>
            <button
              onClick={() => setShowFloodLegend(!showFloodLegend)}
              className="p-1 rounded hover:bg-slate-100 text-slate-500 transition"
              aria-label={showFloodLegend ? 'Ocultar legenda' : 'Mostrar legenda'}
            >
              {showFloodLegend ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          {showFloodLegend && (
            <div className="p-3 space-y-2">
              {allClasses.map(classe => {
                const style = CLASS_STYLES[classe];
                const isVisible = visibleClasses.has(classe);
                const count = floodData?.features.filter(f => f.properties.classe === classe).length || 0;
                return (
                  <label
                    key={classe}
                    className="flex items-center gap-2 cursor-pointer group"
                    style={{ opacity: isVisible ? 1 : 0.5 }}
                  >
                    <input
                      type="checkbox"
                      checked={isVisible}
                      onChange={() => toggleClass(classe)}
                      className="w-4 h-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span
                      className="w-5 h-5 rounded border flex-shrink-0"
                      style={{ backgroundColor: style.fillColor, borderColor: style.color }}
                    />
                    <span className="text-sm text-slate-700 font-medium">{style.label}</span>
                    <span className="ml-auto text-xs text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">{count}</span>
                  </label>
                );
              })}
              <div className="pt-2 border-t border-slate-200">
                <button
                  onClick={() => setShowFloodInfo(!showFloodInfo)}
                  className="w-full flex items-center justify-between text-xs text-teal-700 hover:underline font-medium"
                >
                  <span>Fonte e metadados</span>
                  <Info className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Flood Events Legend Panel - only in carangola mode */}
        {viewMode === 'carangola' && floodEventData && (
          <div className="bg-white/95 backdrop-blur-sm rounded-lg shadow-lg border border-slate-200 w-72">
            <div className="p-3 border-b border-slate-200 flex items-center justify-between">
              <h4 className="font-semibold text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                Inundações Verificadas & Cenários
              </h4>
              <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                {visibleFloodEvents.size} / {floodEventData.features.length} ativos
              </span>
            </div>
            <div className="p-3 space-y-2 max-h-60 overflow-y-auto">
              {floodEventData.features.map(feature => {
                const eventId = feature.properties.event_id;
                const isVisible = visibleFloodEvents.has(eventId);
                const props = feature.properties;
                const isObserved = props.event_type === 'observed';
                const style = isObserved
                  ? { color: '#dc2626', fillColor: '#ef4444' }
                  : { color: '#7c2d12', fillColor: '#f97316' };
                
                return (
                  <label
                    key={eventId}
                    className="flex items-center gap-2 cursor-pointer group"
                    style={{ opacity: isVisible ? 1 : 0.5 }}
                  >
                    <input
                      type="checkbox"
                      checked={isVisible}
                      onChange={() => toggleFloodEvent(eventId)}
                      className="w-4 h-4 rounded border-slate-300 text-red-600 focus:ring-red-500"
                    />
                    <span
                      className="w-5 h-5 rounded border flex-shrink-0"
                      style={{ 
                        backgroundColor: style.fillColor + '40', 
                        borderColor: style.color,
                        borderStyle: isObserved ? 'solid' : 'dashed'
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <span className="text-sm text-slate-700 font-medium truncate block">
                        {props.event_id}
                      </span>
                      <span className="text-xs text-slate-500">
                        {isObserved 
                          ? `🌊 ${props.date?.split('-')[0] || 'Evento observado'}`
                          : `📐 RP ${props.return_period} anos`}
                        {' | '}{props.source_study}
                      </span>
                    </div>
                  </label>
                );
              })}
              {(loadingFloodEvents || floodEventError) && (
                <div className="pt-2 border-t border-slate-200 text-xs text-slate-500">
                  {loadingFloodEvents && 'Carregando eventos de inundação...'}
                  {floodEventError && <span className="text-red-600">Erro: {floodEventError}</span>}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* View Mode Badge - Bottom Left */}
      <div className="absolute bottom-4 left-4 z-30">
        <div className={`px-3 py-1.5 rounded-full text-xs font-medium shadow-lg ${
          viewMode === 'carangola'
            ? 'bg-teal-600 text-white'
            : 'bg-slate-600 text-white'
        }`}>
          {viewMode === 'carangola' ? '🌊 Rio Carangola' : '🗺️ Município Completo'}
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg text-sm font-medium transition-all duration-300 animate-slide-in ${
            toast.type === 'error'
              ? 'bg-red-600 text-white'
              : toast.type === 'warning'
              ? 'bg-amber-600 text-white'
              : 'bg-teal-600 text-white'
          }`}
          role="alert"
        >
          {toast.message}
        </div>
      )}

      <style jsx>{`
        .custom-marker { background: transparent !important; border: none !important; }
        .marker-inner { width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 14px; border: 2px solid white; box-shadow: 0 2px 6px rgba(0,0,0,0.3); }
        .marker-inner.unmatched { border-color: #fbbf24; background: #fef3c7; }
        .leaflet-popup-content-wrapper { border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
        .leaflet-popup-content { margin: 8px 12px; line-height: 1.5; }
        @keyframes slide-in {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-slide-in { animation: slide-in 0.3s ease-out; }
      `}</style>
    </div>
  );
}
