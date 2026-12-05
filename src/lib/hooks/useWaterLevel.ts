'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { CurrentReading } from '@/lib/hydrology/currentMonitoring';

// Estações prioritárias existentes (INEA + ANA + SGB)
export const PRIORITY_STATIONS = ['natividade-rj', 'porciuncula-rj', 'carangola-mg', 'itaperuna-rj', 'patrocinio-do-muriae-mg', 'cardoso-moreira-rj'] as const;

// Estações expandidas do arquivo local telemetria_detalhada_regiao.json
export const LOCAL_TELEMETRIA_STATIONS = [
  'natividade-rj',
  'porciuncula-rj',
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

  const fetchAll = useCallback(async () => {
    if (!mountedRef.current) return;
    setLoading(true);
    const newReadings: Record<string, CurrentReading[]> = {};
    const newErrors: Record<string, string> = {};
    const newSources: Record<string, { source: string; fetchedAt: string; observedAt?: string; anaCode: number; hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown' }> = {};

    await Promise.all(PRIORITY_STATIONS.map(async (slug) => {
      try {
        const response = await fetch(`/api/water-level/recent?station=${slug}&days=${days}`);
        const json: WaterLevelApiResponse = await response.json();

        if (!response.ok) {
          if (response.status === 503) {
            newReadings[slug] = [];
            newSources[slug] = {
              source: json.source || 'Indisponível',
              fetchedAt: json.fetchedAt,
              observedAt: json.observedAt,
              anaCode: json.anaCode,
              hydrologicalStatus: json.hydrologicalStatus,
            };
            return;
          }
          throw new Error(json.error || `HTTP ${response.status}`);
        }

        if (json.data && json.data.length > 0) {
          newReadings[slug] = enrichWithAgeAndTrend(json.data.map(toCurrentReading).sort((a, b) => a.time - b.time));
        } else {
          newReadings[slug] = [];
        }
        newSources[slug] = {
          source: json.source,
          fetchedAt: json.fetchedAt,
          observedAt: json.observedAt,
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
      const newReadings: Record<string, CurrentReading[]> = {};
      const newErrors: Record<string, string> = {};
      const newSources: Record<string, { source: string; fetchedAt: string; observedAt?: string; anaCode: number; hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown' }> = {};

      await Promise.all(PRIORITY_STATIONS.map(async (slug) => {
        try {
          const response = await fetch(`/api/water-level/recent?station=${slug}&days=${days}`);
          const json: WaterLevelApiResponse = await response.json();

          if (!response.ok) {
            if (response.status === 503) {
              if (cancelled) return;
              newReadings[slug] = [];
              newSources[slug] = {
                source: json.source || 'Indisponível',
                fetchedAt: json.fetchedAt,
                observedAt: json.observedAt,
                anaCode: json.anaCode,
                hydrologicalStatus: json.hydrologicalStatus,
              };
              return;
            }
            throw new Error(json.error || `HTTP ${response.status}`);
          }

          if (cancelled) return;

          if (json.data && json.data.length > 0) {
            newReadings[slug] = enrichWithAgeAndTrend(json.data.map(toCurrentReading).sort((a, b) => a.time - b.time));
          } else {
            newReadings[slug] = [];
          }
          newSources[slug] = {
            source: json.source,
            fetchedAt: json.fetchedAt,
            observedAt: json.observedAt,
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

  const fetchAll = useCallback(async () => {
    if (!mountedRef.current) return;
    setLoading(true);
    const newReadings: Record<string, CurrentReading[]> = {};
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
              observedAt: json.waterLevel?.observedAt,
              anaCode: json.anaCode,
              hydrologicalStatus: json.hydrologicalStatus,
            };
            return;
          }
          throw new Error(json.error || `HTTP ${response.status}`);
        }

        if (json.waterLevel?.data && json.waterLevel.data.length > 0) {
          newReadings[slug] = enrichWithAgeAndTrend(json.waterLevel.data.map(toCurrentReading).sort((a: CurrentReading, b: CurrentReading) => a.time - b.time));
        } else {
          newReadings[slug] = [];
        }
        newSources[slug] = {
          source: json.source,
          fetchedAt: json.fetchedAt,
          observedAt: json.waterLevel?.observedAt,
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
      const newReadings: Record<string, CurrentReading[]> = {};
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
                observedAt: json.waterLevel?.observedAt,
                anaCode: json.anaCode,
                hydrologicalStatus: json.hydrologicalStatus,
              };
              return;
            }
            throw new Error(json.error || `HTTP ${response.status}`);
          }

          if (cancelled) return;

          if (json.waterLevel?.data && json.waterLevel.data.length > 0) {
            newReadings[slug] = enrichWithAgeAndTrend(json.waterLevel.data.map(toCurrentReading).sort((a: CurrentReading, b: CurrentReading) => a.time - b.time));
          } else {
            newReadings[slug] = [];
          }
          newSources[slug] = {
            source: json.source,
            fetchedAt: json.fetchedAt,
            observedAt: json.waterLevel?.observedAt,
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