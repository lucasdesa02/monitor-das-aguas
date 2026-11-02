'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { CurrentReading } from '@/lib/hydrology/currentMonitoring';

const PRIORITY_STATIONS = ['natividade-rj', 'porciuncula-rj', 'carangola-mg'] as const;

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

export interface ReadingWithAge extends CurrentReading {
  ageMs: number;
  trend?: 'rising' | 'falling' | 'stable';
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
﻿
