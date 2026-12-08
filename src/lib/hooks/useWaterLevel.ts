'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { CurrentReading } from '@/lib/hydrology/currentMonitoring';
import type { SaceSgbData } from '@/lib/services/saceSgbService';
import { SACE_STATIONS } from '@/lib/services/saceSgbService';

// ----------------------------------------------------------------
// Acumulação de histórico em localStorage
// Cada poll adiciona novos pontos em vez de substituir.
// Isso garante dados suficientes para projeção mesmo com fontes
// que retornam apenas 1 ponto por requisição (ex: SNIRH OWS).
// ----------------------------------------------------------------

const HISTORY_KEY_PREFIX = 'hydro_hist_v1_';
const HISTORY_MAX_MS = 48 * 3_600_000; // 48h

function loadHistory(slug: string): CurrentReading[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY_PREFIX + slug);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CurrentReading[];
    const cutoff = Date.now() - HISTORY_MAX_MS;
    return parsed.filter(r => r.time >= cutoff);
  } catch {
    return [];
  }
}

function mergeHistory(slug: string, fresh: CurrentReading[]): CurrentReading[] {
  if (typeof window === 'undefined') return fresh;
  const stored = loadHistory(slug);
  const cutoff = Date.now() - HISTORY_MAX_MS;
  const byTime = new Map<number, CurrentReading>();
  stored.forEach(r => byTime.set(r.time, r));
  fresh.forEach(r => byTime.set(r.time, r));
  const merged = Array.from(byTime.values())
    .filter(r => r.time >= cutoff)
    .sort((a, b) => a.time - b.time);
  try {
    localStorage.setItem(HISTORY_KEY_PREFIX + slug, JSON.stringify(merged));
  } catch {
    // quota excedida — ignora
  }
  return merged;
}

// Estações prioritárias existentes (INEA + ANA + SGB)
export const PRIORITY_STATIONS = ['natividade-rj', 'porciuncula-rj', 'divino-mg', 'carangola-mg', 'itaperuna-rj', 'patrocinio-do-muriae-mg', 'cardoso-moreira-rj'] as const;

// Estações expandidas do arquivo local telemetria_detalhada_regiao.json
export const LOCAL_TELEMETRIA_STATIONS = [
  'natividade-rj',
  'porciuncula-rj',
  'divino-mg',
  'carangola-mg',
  'itaperuna-rj',
  'patrocinio-do-muriae-mg',
  'tombos-mg-jusante',
  'cardoso-moreira-rj',
] as const;

// Todas as estações válidas (union type)
export type AllStationSlug = typeof PRIORITY_STATIONS[number] | typeof LOCAL_TELEMETRIA_STATIONS[number];

interface WaterLevelApiResponse {
  stationSlug: string;
  anaCode: number;
  source: string;
  hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown';
  period: { start: string; end: string };
  count: number;
  data: Array<{
    stationCode: string;
    observedAt: string;
    updatedAt: string;
    valueCm: number;
    quality: 'good' | 'suspect' | 'bad';
    provenance: 'official';
  }>;
  observedAt?: string; // Horário da medição (separado)
  fetchedAt: string;   // Horário da consulta
  note?: string;
  error?: string;
  hint?: string;
}

export interface RainfallApiResponse {
  stationSlug: string;
  stationCode: number;
  source: string;
  period: { start: string; end: string };
  count: number;
  data: Array<{
    stationCode: string;
    observedAt: string;
    updatedAt: string;
    valueMm: number;
    quality: 'good' | 'suspect' | 'bad';
    provenance: 'official';
  }>;
  observedAt?: string;
  fetchedAt: string;
  note?: string;
  error?: string;
  hint?: string;
}

export interface RainfallReading {
  time: number;
  value: number; // mm
  quality: 'good' | 'suspect' | 'missing';
  source: string;
  datum: string | null;
  published: boolean;
}

export interface ReadingWithAge extends CurrentReading {
  ageMs: number;
  trend?: 'rising' | 'falling' | 'stable';
}

// Nova interface para resposta unificada da telemetria local
interface TelemetriaApiResponse {
  stationSlug: string;
  anaCode: number;
  source: string;
  hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown';
  period: { start: string; end: string };
  count: number;
  // Nível do rio (cm)
  waterLevel: {
    data: Array<{
      stationCode: string;
      observedAt: string;
      updatedAt: string;
      valueCm: number;
      quality: 'good' | 'suspect' | 'bad';
      provenance: 'official';
    }>;
    observedAt?: string;
  } | null;
  // Chuva acumulada (mm) - última leitura
  rainfall: {
    data: Array<{
      stationCode: string;
      observedAt: string;
      updatedAt: string;
      valueMm: number;
      quality: 'good' | 'suspect' | 'bad';
      provenance: 'official';
    }>;
    observedAt?: string;
  } | null;
  // Vazão (m³/s) - última leitura
  flowRate: {
    data: Array<{
      stationCode: string;
      observedAt: string;
      updatedAt: string;
      valueM3s: number;
      quality: 'good' | 'suspect' | 'bad';
      provenance: 'official';
    }>;
    observedAt?: string;
  } | null;
  fetchedAt: string;
  note?: string;
  error?: string;
  hint?: string;
}

function toCurrentReading(apiData: WaterLevelApiResponse['data'][0]): CurrentReading {
  const time = new Date(apiData.observedAt).getTime();
  return {
    time,
    value: apiData.valueCm, // já em cm
    quality: apiData.quality === 'bad' ? 'missing' : apiData.quality,
    source: 'ANA HidroWebService',
    datum: 'Desconhecido (ANA)',
    published: true,
  };
}

function enrichWithAgeAndTrend(readings: CurrentReading[]): ReadingWithAge[] {
  const now = Date.now();
  const enriched: ReadingWithAge[] = readings.map(r => ({
    ...r,
    ageMs: now - r.time,
  }));

  // Compute trend from last 2 good readings
  const goodReadings = enriched.filter(r => r.quality === 'good' && r.value !== null);
  if (goodReadings.length >= 2) {
    const last = goodReadings[goodReadings.length - 1];
    const prev = goodReadings[goodReadings.length - 2];
    if (last.value !== null && prev.value !== null) {
      const delta = last.value - prev.value;
      last.trend = delta > 1 ? 'rising' : delta < -1 ? 'falling' : 'stable';
    }
  }
  return enriched;
}

export function useWaterLevel(stationSlug: string, days = 7) {
  const [readings, setReadings] = useState<CurrentReading[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sourceInfo, setSourceInfo] = useState<{
    source: string;
    fetchedAt: string;
    observedAt?: string;
    anaCode: number;
    hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown'
  } | null>(null);
  const mountedRef = useRef(true);

  const fetchData = useCallback(async () => {
    if (!mountedRef.current) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/water-level/recent?station=${stationSlug}&days=${days}`);
      const json: WaterLevelApiResponse = await response.json();

      if (!response.ok) {
        // Handle 503 specially - service unavailable, not an error to display
        if (response.status === 503) {
          if (mountedRef.current) {
            setReadings([]);
            setSourceInfo({
              source: json.source || 'Indisponível',
              fetchedAt: json.fetchedAt,
              observedAt: json.observedAt,
              anaCode: json.anaCode,
              hydrologicalStatus: json.hydrologicalStatus,
            });
            setError(null);
            setLoading(false);
          }
          return;
        }
        throw new Error(json.error || `HTTP ${response.status}`);
      }

      if (json.data && json.data.length > 0) {
        const converted = json.data.map(toCurrentReading).sort((a, b) => a.time - b.time);
        if (mountedRef.current) {
          setReadings(enrichWithAgeAndTrend(converted));
          setSourceInfo({
            source: json.source,
            fetchedAt: json.fetchedAt,
            observedAt: json.observedAt,
            anaCode: json.anaCode,
            hydrologicalStatus: json.hydrologicalStatus,
          });
        }
      } else {
        if (mountedRef.current) {
          setReadings([]);
          setSourceInfo({
            source: json.source,
            fetchedAt: json.fetchedAt,
            anaCode: json.anaCode,
            hydrologicalStatus: json.hydrologicalStatus,
          });
        }
      }
    } catch (err) {
      if (mountedRef.current) {
        const message = err instanceof Error ? err.message : 'Erro ao buscar dados';
        setError(message);
        setReadings([]);
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [stationSlug, days]);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    const doFetch = async () => {
      if (!mountedRef.current) return;
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/water-level/recent?station=${stationSlug}&days=${days}`);
        const json: WaterLevelApiResponse = await response.json();

        if (!response.ok) {
          if (response.status === 503) {
            if (mountedRef.current) {
              setReadings([]);
              setSourceInfo({
                source: json.source || 'Indisponível',
                fetchedAt: json.fetchedAt,
                anaCode: json.anaCode,
              });
              setError(null);
              setLoading(false);
            }
            return;
          }
          throw new Error(json.error || `HTTP ${response.status}`);
        }

        if (cancelled) return;

        if (json.data && json.data.length > 0) {
          const converted = json.data.map(toCurrentReading).sort((a, b) => a.time - b.time);
          if (mountedRef.current) {
            setReadings(enrichWithAgeAndTrend(converted));
            setSourceInfo({
              source: json.source,
              fetchedAt: json.fetchedAt,
              anaCode: json.anaCode,
            });
          }
        } else {
          if (mountedRef.current) {
            setReadings([]);
            setSourceInfo({
              source: json.source,
              fetchedAt: json.fetchedAt,
              anaCode: json.anaCode,
            });
          }
        }
      } catch (err) {
        if (cancelled) return;
        if (mountedRef.current) {
          const message = err instanceof Error ? err.message : 'Erro ao buscar dados';
          setError(message);
          setReadings([]);
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false);
        }
      }
    };

    doFetch();
    const interval = setInterval(doFetch, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [stationSlug, days]);

  return { readings, loading, error, sourceInfo, refetch: fetchData };
}

export function useAllPriorityWaterLevels(days = 7) {
  const [allReadings, setAllReadings] = useState<Record<string, CurrentReading[]>>({});
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sources, setSources] = useState<Record<string, { source: string; fetchedAt: string; observedAt?: string; anaCode: number; hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown' }>>({});
  const mountedRef = useRef(true);
  const pendingRef = useRef(0);

  const fetchOneStation = useCallback(async (slug: string) => {
    try {
      const response = await fetch(`/api/water-level/recent?station=${slug}&days=${days}`);
      const json: WaterLevelApiResponse = await response.json();

      if (!mountedRef.current) return;

      if (!response.ok) {
        if (response.status === 503) {
          setSources(prev => ({ ...prev, [slug]: {
            source: json.source || 'Indisponível',
            fetchedAt: json.fetchedAt,
            observedAt: json.observedAt,
            anaCode: json.anaCode,
            hydrologicalStatus: json.hydrologicalStatus,
          }}));
          return;
        }
        throw new Error(json.error || `HTTP ${response.status}`);
      }

      if (json.data && json.data.length > 0) {
        const fresh = json.data.map(toCurrentReading).sort((a, b) => a.time - b.time);
        // ANA retorna série histórica (muitos pontos) — acumula normalmente
        const merged = mergeHistory('priority_' + slug, fresh);
        setAllReadings(prev => ({ ...prev, [slug]: enrichWithAgeAndTrend(merged) }));
      }
      setSources(prev => ({ ...prev, [slug]: {
        source: json.source,
        fetchedAt: json.fetchedAt,
        observedAt: json.observedAt,
        anaCode: json.anaCode,
        hydrologicalStatus: json.hydrologicalStatus,
      }}));
    } catch (err) {
      if (!mountedRef.current) return;
      setErrors(prev => ({ ...prev, [slug]: err instanceof Error ? err.message : 'Erro desconhecido' }));
    } finally {
      if (mountedRef.current) {
        pendingRef.current -= 1;
        if (pendingRef.current === 0) setLoading(false);
      }
    }
  }, [days]);

  const fetchAll = useCallback(async () => {
    if (!mountedRef.current) return;
    setLoading(true);
    pendingRef.current = PRIORITY_STATIONS.length;
    PRIORITY_STATIONS.forEach(slug => fetchOneStation(slug));
  }, [fetchOneStation]);

  useEffect(() => {
    mountedRef.current = true;
    // Carrega histórico do localStorage após hidratação (client-only)
    const init: Record<string, CurrentReading[]> = {};
    PRIORITY_STATIONS.forEach(slug => {
      const stored = loadHistory('priority_' + slug);
      if (stored.length > 0) init[slug] = stored;
    });
    if (Object.keys(init).length > 0) setAllReadings(init);

    fetchAll();
    const interval = setInterval(fetchAll, 5 * 60 * 1000);
    return () => {
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [fetchAll]);

  return { readings: allReadings, loading, errors, sources, refetch: fetchAll };
}

// ============================================================
// HOOK PARA DADOS DO ARQUIVO LOCAL telemetria_detalhada_regiao.json
// ============================================================

export function useLocalTelemetryWaterLevel(stationSlug: string, days = 7) {
  const [readings, setReadings] = useState<CurrentReading[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sourceInfo, setSourceInfo] = useState<{
    source: string;
    fetchedAt: string;
    observedAt?: string;
    anaCode: number;
    hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown';
  } | null>(null);
  const mountedRef = useRef(true);

  const fetchData = useCallback(async () => {
    if (!mountedRef.current) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/telemetria-local?station=${stationSlug}&days=${days}`);
      const json: TelemetriaApiResponse = await response.json();

      if (!response.ok) {
        if (response.status === 503) {
          if (mountedRef.current) {
            setReadings([]);
            setSourceInfo({
              source: json.source || 'Indisponível',
              fetchedAt: json.fetchedAt,
              observedAt: json.waterLevel?.observedAt,
              anaCode: json.anaCode,
              hydrologicalStatus: json.hydrologicalStatus,
            });
            setError(null);
            setLoading(false);
          }
          return;
        }
        throw new Error(json.error || `HTTP ${response.status}`);
      }

      if (json.waterLevel?.data && json.waterLevel.data.length > 0) {
        const converted = json.waterLevel.data.map(toCurrentReading).sort((a: CurrentReading, b: CurrentReading) => a.time - b.time);
        if (mountedRef.current) {
          setReadings(enrichWithAgeAndTrend(converted));
          setSourceInfo({
            source: json.source,
            fetchedAt: json.fetchedAt,
            observedAt: json.waterLevel.observedAt,
            anaCode: json.anaCode,
            hydrologicalStatus: json.hydrologicalStatus,
          });
        }
      } else {
        if (mountedRef.current) {
          setReadings([]);
          setSourceInfo({
            source: json.source,
            fetchedAt: json.fetchedAt,
            anaCode: json.anaCode,
            hydrologicalStatus: json.hydrologicalStatus,
          });
        }
      }
    } catch (err) {
      if (mountedRef.current) {
        const message = err instanceof Error ? err.message : 'Erro ao buscar dados';
        setError(message);
        setReadings([]);
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [stationSlug, days]);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    const doFetch = async () => {
      if (!mountedRef.current) return;
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/telemetria-local?station=${stationSlug}&days=${days}`);
        const json: TelemetriaApiResponse = await response.json();

        if (!response.ok) {
          if (response.status === 503) {
            if (mountedRef.current) {
              setReadings([]);
              setSourceInfo({
                source: json.source || 'Indisponível',
                fetchedAt: json.fetchedAt,
                observedAt: json.waterLevel?.observedAt,
                anaCode: json.anaCode,
                hydrologicalStatus: json.hydrologicalStatus,
              });
              setError(null);
              setLoading(false);
            }
            return;
          }
          throw new Error(json.error || `HTTP ${response.status}`);
        }

        if (cancelled) return;

        if (json.waterLevel?.data && json.waterLevel.data.length > 0) {
          const converted = json.waterLevel.data.map(toCurrentReading).sort((a: CurrentReading, b: CurrentReading) => a.time - b.time);
          if (mountedRef.current) {
            setReadings(enrichWithAgeAndTrend(converted));
            setSourceInfo({
              source: json.source,
              fetchedAt: json.fetchedAt,
              observedAt: json.waterLevel.observedAt,
              anaCode: json.anaCode,
              hydrologicalStatus: json.hydrologicalStatus,
            });
          }
        } else {
          if (mountedRef.current) {
            setReadings([]);
            setSourceInfo({
              source: json.source,
              fetchedAt: json.fetchedAt,
              anaCode: json.anaCode,
              hydrologicalStatus: json.hydrologicalStatus,
            });
          }
        }
      } catch (err) {
        if (cancelled) return;
        if (mountedRef.current) {
          const message = err instanceof Error ? err.message : 'Erro ao buscar dados';
          setError(message);
          setReadings([]);
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false);
        }
      }
    };

    doFetch();
    const interval = setInterval(doFetch, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [stationSlug, days]);

  return { readings, loading, error, sourceInfo, refetch: fetchData };
}

export function useAllLocalTelemetryWaterLevels(days = 7) {
  const [allReadings, setAllReadings] = useState<Record<string, CurrentReading[]>>({});
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sources, setSources] = useState<Record<string, { source: string; fetchedAt: string; observedAt?: string; anaCode: number; hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown' }>>({});
  const mountedRef = useRef(true);
  const pendingRef = useRef(0);

  const fetchOneStation = useCallback(async (slug: string) => {
    try {
      const response = await fetch(`/api/telemetria-local?station=${slug}&days=${days}`);
      const json: TelemetriaApiResponse = await response.json();

      if (!mountedRef.current) return;

      if (!response.ok) {
        if (response.status === 503) {
          // Mantém histórico acumulado mesmo sem nova leitura
          setSources(prev => ({ ...prev, [slug]: {
            source: json.source || 'Indisponível',
            fetchedAt: json.fetchedAt,
            observedAt: json.waterLevel?.observedAt,
            anaCode: json.anaCode,
            hydrologicalStatus: json.hydrologicalStatus,
          }}));
          return;
        }
        throw new Error(json.error || `HTTP ${response.status}`);
      }

      if (json.waterLevel?.data && json.waterLevel.data.length > 0) {
        const fresh = json.waterLevel.data.map(toCurrentReading).sort((a: CurrentReading, b: CurrentReading) => a.time - b.time);
        // Acumula em vez de substituir — mantém histórico para projeção
        const merged = mergeHistory(slug, fresh);
        setAllReadings(prev => ({ ...prev, [slug]: enrichWithAgeAndTrend(merged) }));
      }
      setSources(prev => ({ ...prev, [slug]: {
        source: json.source,
        fetchedAt: json.fetchedAt,
        observedAt: json.waterLevel?.observedAt,
        anaCode: json.anaCode,
        hydrologicalStatus: json.hydrologicalStatus,
      }}));
    } catch (err) {
      if (!mountedRef.current) return;
      setErrors(prev => ({ ...prev, [slug]: err instanceof Error ? err.message : 'Erro desconhecido' }));
    } finally {
      if (mountedRef.current) {
        pendingRef.current -= 1;
        if (pendingRef.current === 0) setLoading(false);
      }
    }
  }, [days]);

  const fetchAll = useCallback(async () => {
    if (!mountedRef.current) return;
    setLoading(true);
    pendingRef.current = LOCAL_TELEMETRIA_STATIONS.length;
    LOCAL_TELEMETRIA_STATIONS.forEach(slug => fetchOneStation(slug));
  }, [fetchOneStation]);

  useEffect(() => {
    mountedRef.current = true;
    // Carrega histórico do localStorage após hidratação (client-only)
    const init: Record<string, CurrentReading[]> = {};
    LOCAL_TELEMETRIA_STATIONS.forEach(slug => {
      const stored = loadHistory(slug);
      if (stored.length > 0) init[slug] = stored;
    });
    if (Object.keys(init).length > 0) setAllReadings(init);

    fetchAll();
    const interval = setInterval(fetchAll, 5 * 60 * 1000);
    return () => {
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [fetchAll]);

  return { readings: allReadings, loading, errors, sources, refetch: fetchAll };
}

// ============================================================
// HOOK PARA CHUVA OBSERVADA DO ARQUIVO LOCAL telemetria_detalhada_regiao.json
// ============================================================

export interface ObservedRainfallReading {
  time: number;
  value: number; // mm
  quality: 'good' | 'suspect' | 'missing';
  source: string;
  datum: string | null;
  published: boolean;
}

interface TelemetriaRainfallDataItem {
  stationCode: string;
  observedAt: string;
  updatedAt: string;
  valueMm: number;
  quality: 'good' | 'suspect' | 'bad';
  provenance: 'official';
}

function toObservedRainfallReading(apiData: TelemetriaRainfallDataItem): ObservedRainfallReading {
  const time = new Date(apiData.observedAt).getTime();
  return {
    time,
    value: apiData.valueMm,
    quality: apiData.quality === 'bad' ? 'missing' : apiData.quality,
    source: 'SGB-CPRM (Telemetria Local)',
    datum: 'Pluviométrica Oficial',
    published: true,
  };
}

export function useLocalTelemetryRainfall(stationSlug: string, days = 7) {
  const [readings, setReadings] = useState<ObservedRainfallReading[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sourceInfo, setSourceInfo] = useState<{
    source: string;
    fetchedAt: string;
    observedAt?: string;
    anaCode: number;
    hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown';
  } | null>(null);
  const mountedRef = useRef(true);

  const fetchData = useCallback(async () => {
    if (!mountedRef.current) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/telemetria-local?station=${stationSlug}&days=${days}`);
      const json: TelemetriaApiResponse = await response.json();

      if (!response.ok) {
        if (response.status === 503) {
          if (mountedRef.current) {
            setReadings([]);
            setSourceInfo({
              source: json.source || 'Indisponível',
              fetchedAt: json.fetchedAt,
              observedAt: json.rainfall?.observedAt,
              anaCode: json.anaCode,
              hydrologicalStatus: json.hydrologicalStatus,
            });
            setError(null);
            setLoading(false);
          }
          return;
        }
        throw new Error(json.error || `HTTP ${response.status}`);
      }

      if (json.rainfall?.data && json.rainfall.data.length > 0) {
        const converted = json.rainfall.data.map(toObservedRainfallReading).sort((a: ObservedRainfallReading, b: ObservedRainfallReading) => a.time - b.time);
        if (mountedRef.current) {
          setReadings(converted);
          setSourceInfo({
            source: json.source,
            fetchedAt: json.fetchedAt,
            observedAt: json.rainfall.observedAt,
            anaCode: json.anaCode,
            hydrologicalStatus: json.hydrologicalStatus,
          });
        }
      } else {
        if (mountedRef.current) {
          setReadings([]);
          setSourceInfo({
            source: json.source,
            fetchedAt: json.fetchedAt,
            anaCode: json.anaCode,
            hydrologicalStatus: json.hydrologicalStatus,
          });
        }
      }
    } catch (err) {
      if (mountedRef.current) {
        const message = err instanceof Error ? err.message : 'Erro ao buscar dados';
        setError(message);
        setReadings([]);
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [stationSlug, days]);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    const doFetch = async () => {
      if (!mountedRef.current) return;
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/telemetria-local?station=${stationSlug}&days=${days}`);
        const json: TelemetriaApiResponse = await response.json();

        if (!response.ok) {
          if (response.status === 503) {
            if (mountedRef.current) {
              setReadings([]);
              setSourceInfo({
                source: json.source || 'Indisponível',
                fetchedAt: json.fetchedAt,
                observedAt: json.rainfall?.observedAt,
                anaCode: json.anaCode,
                hydrologicalStatus: json.hydrologicalStatus,
              });
              setError(null);
              setLoading(false);
            }
            return;
          }
          throw new Error(json.error || `HTTP ${response.status}`);
        }

        if (cancelled) return;

        if (json.rainfall?.data && json.rainfall.data.length > 0) {
          const converted = json.rainfall.data.map(toObservedRainfallReading).sort((a: ObservedRainfallReading, b: ObservedRainfallReading) => a.time - b.time);
          if (mountedRef.current) {
            setReadings(converted);
            setSourceInfo({
              source: json.source,
              fetchedAt: json.fetchedAt,
              observedAt: json.rainfall.observedAt,
              anaCode: json.anaCode,
              hydrologicalStatus: json.hydrologicalStatus,
            });
          }
        } else {
          if (mountedRef.current) {
            setReadings([]);
            setSourceInfo({
              source: json.source,
              fetchedAt: json.fetchedAt,
              anaCode: json.anaCode,
              hydrologicalStatus: json.hydrologicalStatus,
            });
          }
        }
      } catch (err) {
        if (cancelled) return;
        if (mountedRef.current) {
          const message = err instanceof Error ? err.message : 'Erro ao buscar dados';
          setError(message);
          setReadings([]);
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false);
        }
      }
    };

    doFetch();
    const interval = setInterval(doFetch, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [stationSlug, days]);

  return { readings, loading, error, sourceInfo, refetch: fetchData };
}

export function useAllLocalTelemetryRainfall(days = 7) {
  const [allReadings, setAllReadings] = useState<Record<string, ObservedRainfallReading[]>>({});
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sources, setSources] = useState<Record<string, { source: string; fetchedAt: string; observedAt?: string; anaCode: number; hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown' }>>({});
  const mountedRef = useRef(true);

  const fetchAll = useCallback(async () => {
    if (!mountedRef.current) return;
    setLoading(true);
    const newReadings: Record<string, ObservedRainfallReading[]> = {};
    const newErrors: Record<string, string> = {};
    const newSources: Record<string, { source: string; fetchedAt: string; observedAt?: string; anaCode: number; hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown' }> = {};

    await Promise.all(LOCAL_TELEMETRIA_STATIONS.map(async (slug) => {
      try {
        const response = await fetch(`/api/telemetria-local?station=${slug}&days=${days}`);
        const json: TelemetriaApiResponse = await response.json();

        if (!response.ok) {
          if (response.status === 503) {
            newReadings[slug] = [];
            newSources[slug] = {
              source: json.source || 'Indisponível',
              fetchedAt: json.fetchedAt,
              observedAt: json.rainfall?.observedAt,
              anaCode: json.anaCode,
              hydrologicalStatus: json.hydrologicalStatus,
            };
            return;
          }
          throw new Error(json.error || `HTTP ${response.status}`);
        }

        if (json.rainfall?.data && json.rainfall.data.length > 0) {
          newReadings[slug] = json.rainfall.data.map(toObservedRainfallReading).sort((a: ObservedRainfallReading, b: ObservedRainfallReading) => a.time - b.time);
        } else {
          newReadings[slug] = [];
        }
        newSources[slug] = {
          source: json.source,
          fetchedAt: json.fetchedAt,
          observedAt: json.rainfall?.observedAt,
          anaCode: json.anaCode,
          hydrologicalStatus: json.hydrologicalStatus,
        };
      } catch (err) {
        newErrors[slug] = err instanceof Error ? err.message : 'Erro desconhecido';
        newReadings[slug] = [];
      }
    }));

    if (mountedRef.current) {
      setAllReadings(newReadings);
      setErrors(newErrors);
      setSources(newSources);
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    const doFetchAll = async () => {
      if (!mountedRef.current) return;
      setLoading(true);
      const newReadings: Record<string, ObservedRainfallReading[]> = {};
      const newErrors: Record<string, string> = {};
      const newSources: Record<string, { source: string; fetchedAt: string; observedAt?: string; anaCode: number; hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown' }> = {};

      await Promise.all(LOCAL_TELEMETRIA_STATIONS.map(async (slug) => {
        try {
          const response = await fetch(`/api/telemetria-local?station=${slug}&days=${days}`);
          const json: TelemetriaApiResponse = await response.json();

          if (!response.ok) {
            if (response.status === 503) {
              if (cancelled) return;
              newReadings[slug] = [];
              newSources[slug] = {
                source: json.source || 'Indisponível',
                fetchedAt: json.fetchedAt,
                observedAt: json.rainfall?.observedAt,
                anaCode: json.anaCode,
                hydrologicalStatus: json.hydrologicalStatus,
              };
              return;
            }
            throw new Error(json.error || `HTTP ${response.status}`);
          }

          if (cancelled) return;

          if (json.rainfall?.data && json.rainfall.data.length > 0) {
            newReadings[slug] = json.rainfall.data.map(toObservedRainfallReading).sort((a: ObservedRainfallReading, b: ObservedRainfallReading) => a.time - b.time);
          } else {
            newReadings[slug] = [];
          }
          newSources[slug] = {
            source: json.source,
            fetchedAt: json.fetchedAt,
            observedAt: json.rainfall?.observedAt,
            anaCode: json.anaCode,
            hydrologicalStatus: json.hydrologicalStatus,
          };
        } catch (err) {
          if (cancelled) return;
          newErrors[slug] = err instanceof Error ? err.message : 'Erro desconhecido';
          newReadings[slug] = [];
        }
      }));

      if (mountedRef.current) {
        setAllReadings(newReadings);
        setErrors(newErrors);
        setSources(newSources);
        setLoading(false);
      }
    };

    doFetchAll();
    const interval = setInterval(doFetchAll, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [days]);

  return { readings: allReadings, loading, errors, sources, refetch: fetchAll };
}

// ============================================================
// HOOK PARA VAZÃO OBSERVADA DO ARQUIVO LOCAL telemetria_detalhada_regiao.json
// ============================================================

export interface ObservedFlowRateReading {
  time: number;
  value: number; // m³/s
  quality: 'good' | 'suspect' | 'missing';
  source: string;
  datum: string | null;
  published: boolean;
}

interface TelemetriaFlowRateDataItem {
  stationCode: string;
  observedAt: string;
  updatedAt: string;
  valueM3s: number;
  quality: 'good' | 'suspect' | 'bad';
  provenance: 'official';
}

function toObservedFlowRateReading(apiData: TelemetriaFlowRateDataItem): ObservedFlowRateReading {
  const time = new Date(apiData.observedAt).getTime();
  return {
    time,
    value: apiData.valueM3s,
    quality: apiData.quality === 'bad' ? 'missing' : apiData.quality,
    source: 'SGB-CPRM (Telemetria Local)',
    datum: 'Fluviométrica Oficial',
    published: true,
  };
}

export function useLocalTelemetryFlowRate(stationSlug: string, days = 7) {
  const [readings, setReadings] = useState<ObservedFlowRateReading[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sourceInfo, setSourceInfo] = useState<{
    source: string;
    fetchedAt: string;
    observedAt?: string;
    anaCode: number;
    hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown';
  } | null>(null);
  const mountedRef = useRef(true);

  const fetchData = useCallback(async () => {
    if (!mountedRef.current) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/telemetria-local?station=${stationSlug}&days=${days}`);
      const json: TelemetriaApiResponse = await response.json();

      if (!response.ok) {
        if (response.status === 503) {
          if (mountedRef.current) {
            setReadings([]);
            setSourceInfo({
              source: json.source || 'Indisponível',
              fetchedAt: json.fetchedAt,
              observedAt: json.flowRate?.observedAt,
              anaCode: json.anaCode,
              hydrologicalStatus: json.hydrologicalStatus,
            });
            setError(null);
            setLoading(false);
          }
          return;
        }
        throw new Error(json.error || `HTTP ${response.status}`);
      }

      if (json.flowRate?.data && json.flowRate.data.length > 0) {
        const converted = json.flowRate.data.map(toObservedFlowRateReading).sort((a: ObservedFlowRateReading, b: ObservedFlowRateReading) => a.time - b.time);
        if (mountedRef.current) {
          setReadings(converted);
          setSourceInfo({
            source: json.source,
            fetchedAt: json.fetchedAt,
            observedAt: json.flowRate.observedAt,
            anaCode: json.anaCode,
            hydrologicalStatus: json.hydrologicalStatus,
          });
        }
      } else {
        if (mountedRef.current) {
          setReadings([]);
          setSourceInfo({
            source: json.source,
            fetchedAt: json.fetchedAt,
            anaCode: json.anaCode,
            hydrologicalStatus: json.hydrologicalStatus,
          });
        }
      }
    } catch (err) {
      if (mountedRef.current) {
        const message = err instanceof Error ? err.message : 'Erro ao buscar dados';
        setError(message);
        setReadings([]);
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [stationSlug, days]);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    const doFetch = async () => {
      if (!mountedRef.current) return;
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/telemetria-local?station=${stationSlug}&days=${days}`);
        const json: TelemetriaApiResponse = await response.json();

        if (!response.ok) {
          if (response.status === 503) {
            if (mountedRef.current) {
              setReadings([]);
              setSourceInfo({
                source: json.source || 'Indisponível',
                fetchedAt: json.fetchedAt,
                observedAt: json.flowRate?.observedAt,
                anaCode: json.anaCode,
                hydrologicalStatus: json.hydrologicalStatus,
              });
              setError(null);
              setLoading(false);
            }
            return;
          }
          throw new Error(json.error || `HTTP ${response.status}`);
        }

        if (cancelled) return;

        if (json.flowRate?.data && json.flowRate.data.length > 0) {
          const converted = json.flowRate.data.map(toObservedFlowRateReading).sort((a: ObservedFlowRateReading, b: ObservedFlowRateReading) => a.time - b.time);
          if (mountedRef.current) {
            setReadings(converted);
            setSourceInfo({
              source: json.source,
              fetchedAt: json.fetchedAt,
              observedAt: json.flowRate.observedAt,
              anaCode: json.anaCode,
              hydrologicalStatus: json.hydrologicalStatus,
            });
          }
        } else {
          if (mountedRef.current) {
            setReadings([]);
            setSourceInfo({
              source: json.source,
              fetchedAt: json.fetchedAt,
              anaCode: json.anaCode,
              hydrologicalStatus: json.hydrologicalStatus,
            });
          }
        }
      } catch (err) {
        if (cancelled) return;
        if (mountedRef.current) {
          const message = err instanceof Error ? err.message : 'Erro ao buscar dados';
          setError(message);
          setReadings([]);
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false);
        }
      }
    };

    doFetch();
    const interval = setInterval(doFetch, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [stationSlug, days]);

  return { readings, loading, error, sourceInfo, refetch: fetchData };
}

export function useAllLocalTelemetryFlowRate(days = 7) {
  const [allReadings, setAllReadings] = useState<Record<string, ObservedFlowRateReading[]>>({});
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sources, setSources] = useState<Record<string, { source: string; fetchedAt: string; observedAt?: string; anaCode: number; hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown' }>>({});
  const mountedRef = useRef(true);

  const fetchAll = useCallback(async () => {
    if (!mountedRef.current) return;
    setLoading(true);
    const newReadings: Record<string, ObservedFlowRateReading[]> = {};
    const newErrors: Record<string, string> = {};
    const newSources: Record<string, { source: string; fetchedAt: string; observedAt?: string; anaCode: number; hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown' }> = {};

    await Promise.all(LOCAL_TELEMETRIA_STATIONS.map(async (slug) => {
      try {
        const response = await fetch(`/api/telemetria-local?station=${slug}&days=${days}`);
        const json: TelemetriaApiResponse = await response.json();

        if (!response.ok) {
          if (response.status === 503) {
            newReadings[slug] = [];
            newSources[slug] = {
              source: json.source || 'Indisponível',
              fetchedAt: json.fetchedAt,
              observedAt: json.flowRate?.observedAt,
              anaCode: json.anaCode,
              hydrologicalStatus: json.hydrologicalStatus,
            };
            return;
          }
          throw new Error(json.error || `HTTP ${response.status}`);
        }

        if (json.flowRate?.data && json.flowRate.data.length > 0) {
          newReadings[slug] = json.flowRate.data.map(toObservedFlowRateReading).sort((a: ObservedFlowRateReading, b: ObservedFlowRateReading) => a.time - b.time);
        } else {
          newReadings[slug] = [];
        }
        newSources[slug] = {
          source: json.source,
          fetchedAt: json.fetchedAt,
          observedAt: json.flowRate?.observedAt,
          anaCode: json.anaCode,
          hydrologicalStatus: json.hydrologicalStatus,
        };
      } catch (err) {
        newErrors[slug] = err instanceof Error ? err.message : 'Erro desconhecido';
        newReadings[slug] = [];
      }
    }));

    if (mountedRef.current) {
      setAllReadings(newReadings);
      setErrors(newErrors);
      setSources(newSources);
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    const doFetchAll = async () => {
      if (!mountedRef.current) return;
      setLoading(true);
      const newReadings: Record<string, ObservedFlowRateReading[]> = {};
      const newErrors: Record<string, string> = {};
      const newSources: Record<string, { source: string; fetchedAt: string; observedAt?: string; anaCode: number; hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown' }> = {};

      await Promise.all(LOCAL_TELEMETRIA_STATIONS.map(async (slug) => {
        try {
          const response = await fetch(`/api/telemetria-local?station=${slug}&days=${days}`);
          const json: TelemetriaApiResponse = await response.json();

          if (!response.ok) {
            if (response.status === 503) {
              if (cancelled) return;
              newReadings[slug] = [];
              newSources[slug] = {
                source: json.source || 'Indisponível',
                fetchedAt: json.fetchedAt,
                observedAt: json.flowRate?.observedAt,
                anaCode: json.anaCode,
                hydrologicalStatus: json.hydrologicalStatus,
              };
              return;
            }
            throw new Error(json.error || `HTTP ${response.status}`);
          }

          if (cancelled) return;

          if (json.flowRate?.data && json.flowRate.data.length > 0) {
            newReadings[slug] = json.flowRate.data.map(toObservedFlowRateReading).sort((a: ObservedFlowRateReading, b: ObservedFlowRateReading) => a.time - b.time);
          } else {
            newReadings[slug] = [];
          }
          newSources[slug] = {
            source: json.source,
            fetchedAt: json.fetchedAt,
            observedAt: json.flowRate?.observedAt,
            anaCode: json.anaCode,
            hydrologicalStatus: json.hydrologicalStatus,
          };
        } catch (err) {
          if (cancelled) return;
          newErrors[slug] = err instanceof Error ? err.message : 'Erro desconhecido';
          newReadings[slug] = [];
        }
      }));

      if (mountedRef.current) {
        setAllReadings(newReadings);
        setErrors(newErrors);
        setSources(newSources);
        setLoading(false);
      }
    };

    doFetchAll();
    const interval = setInterval(doFetchAll, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [days]);

  return { readings: allReadings, loading, errors, sources, refetch: fetchAll };
}

function toRainfallReading(apiData: RainfallApiResponse['data'][0]): RainfallReading {
  const time = new Date(apiData.observedAt).getTime();
  return {
    time,
    value: apiData.valueMm, // já em mm
    quality: apiData.quality === 'bad' ? 'missing' : apiData.quality,
    source: 'ANA HidroWebService',
    datum: 'Desconhecido (ANA)',
    published: true,
  };
}

export function useRainfall(stationSlug: string, days = 7) {
  const [readings, setReadings] = useState<RainfallReading[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sourceInfo, setSourceInfo] = useState<{
    source: string;
    fetchedAt: string;
    observedAt?: string;
    stationCode: number;
  } | null>(null);
  const mountedRef = useRef(true);

  const fetchData = useCallback(async () => {
    if (!mountedRef.current) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/rainfall/recent?station=${stationSlug}&days=${days}`);
      const json: RainfallApiResponse = await response.json();

      if (!response.ok) {
        if (response.status === 503) {
          if (mountedRef.current) {
            setReadings([]);
            setSourceInfo({
              source: json.source || 'Indisponível',
              fetchedAt: json.fetchedAt,
              observedAt: json.observedAt,
              stationCode: json.stationCode,
            });
            setError(null);
            setLoading(false);
          }
          return;
        }
        throw new Error(json.error || `HTTP ${response.status}`);
      }

      if (json.data && json.data.length > 0) {
        const converted = json.data.map(toRainfallReading).sort((a, b) => a.time - b.time);
        if (mountedRef.current) {
          setReadings(converted);
          setSourceInfo({
            source: json.source,
            fetchedAt: json.fetchedAt,
            observedAt: json.observedAt,
            stationCode: json.stationCode,
          });
        }
      } else {
        if (mountedRef.current) {
          setReadings([]);
          setSourceInfo({
            source: json.source,
            fetchedAt: json.fetchedAt,
            stationCode: json.stationCode,
          });
        }
      }
    } catch (err) {
      if (mountedRef.current) {
        const message = err instanceof Error ? err.message : 'Erro ao buscar dados';
        setError(message);
        setReadings([]);
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [stationSlug, days]);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    const doFetch = async () => {
      if (!mountedRef.current) return;
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/rainfall/recent?station=${stationSlug}&days=${days}`);
        const json: RainfallApiResponse = await response.json();

        if (!response.ok) {
          if (response.status === 503) {
            if (mountedRef.current) {
              setReadings([]);
              setSourceInfo({
                source: json.source || 'Indisponível',
                fetchedAt: json.fetchedAt,
                observedAt: json.observedAt,
                stationCode: json.stationCode,
              });
              setError(null);
              setLoading(false);
            }
            return;
          }
          throw new Error(json.error || `HTTP ${response.status}`);
        }

        if (cancelled) return;

        if (json.data && json.data.length > 0) {
          const converted = json.data.map(toRainfallReading).sort((a, b) => a.time - b.time);
          if (mountedRef.current) {
            setReadings(converted);
            setSourceInfo({
              source: json.source,
              fetchedAt: json.fetchedAt,
              observedAt: json.observedAt,
              stationCode: json.stationCode,
            });
          }
        } else {
          if (mountedRef.current) {
            setReadings([]);
            setSourceInfo({
              source: json.source,
              fetchedAt: json.fetchedAt,
              stationCode: json.stationCode,
            });
          }
        }
      } catch (err) {
        if (cancelled) return;
        if (mountedRef.current) {
          const message = err instanceof Error ? err.message : 'Erro ao buscar dados';
          setError(message);
          setReadings([]);
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false);
        }
      }
    };

    doFetch();
    const interval = setInterval(doFetch, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      mountedRef.current = false;
      clearInterval(interval);
    };
  }, [stationSlug, days]);

  return { readings, loading, error, sourceInfo, refetch: fetchData };
}
// ── SACE/SGB hooks ──────────────────────────────────────────────────────────

export const SACE_SLUGS = SACE_STATIONS.map(s => s.slug);

export function useSaceSgb(slug: string) {
  const [cache, setCache] = useState<Record<string, SaceSgbData>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!SACE_SLUGS.includes(slug)) return;
    let cancelled = false;

    const doFetch = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/sace-sgb?slug=${encodeURIComponent(slug)}`);
        if (!cancelled && res.ok) {
          const json: SaceSgbData = await res.json();
          setCache(prev => ({ ...prev, [slug]: json }));
          setError(null);
        } else if (!cancelled) {
          setError('Sem dados SACE');
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Erro SACE');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    doFetch();
    const id = setInterval(doFetch, 15 * 60 * 1000);
    return () => { cancelled = true; clearInterval(id); };
  }, [slug]);

  // data é null imediatamente quando slug não tem SACE — sem dados obsoletos de outra cidade
  const data = SACE_SLUGS.includes(slug) ? (cache[slug] ?? null) : null;
  return { data, loading, error };
}

export function useAllSaceSgb() {
  const [dataMap, setDataMap] = useState<Record<string, SaceSgbData>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const doFetch = async () => {
      setLoading(true);
      try {
        const results = await Promise.all(
          SACE_SLUGS.map(slug =>
            fetch(`/api/sace-sgb?slug=${encodeURIComponent(slug)}`)
              .then(r => r.ok ? r.json() as Promise<SaceSgbData> : null)
              .catch(() => null)
          )
        );
        if (!cancelled) {
          const map: Record<string, SaceSgbData> = {};
          SACE_SLUGS.forEach((slug, i) => { if (results[i]) map[slug] = results[i]!; });
          setDataMap(map);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    doFetch();
    const id = setInterval(doFetch, 15 * 60 * 1000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  return { dataMap, loading };
}
