'use client';

import { useState, useEffect, useCallback } from 'react';
import { FloodForecastResult } from '@/lib/services/floodForecastService';

interface UseFloodForecastState {
  data: FloodForecastResult | null;
  loading: boolean;
  error: string | null;
}

const cache = new Map<string, { data: FloodForecastResult; ts: number }>();
const CACHE_TTL = 30 * 60 * 1000; // 30 min

export function useFloodForecast(stationSlug: string): UseFloodForecastState & { refetch: () => void } {
  const [state, setState] = useState<UseFloodForecastState>({ data: null, loading: true, error: null });

  const fetch_ = useCallback(async () => {
    const cached = cache.get(stationSlug);
    if (cached && Date.now() - cached.ts < CACHE_TTL) {
      setState({ data: cached.data, loading: false, error: null });
      return;
    }

    setState(s => ({ ...s, loading: true, error: null }));
    try {
      const res = await fetch(`/api/flood-forecast?station=${encodeURIComponent(stationSlug)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: FloodForecastResult = await res.json();
      cache.set(stationSlug, { data, ts: Date.now() });
      setState({ data, loading: false, error: null });
    } catch (err) {
      setState(s => ({ ...s, loading: false, error: err instanceof Error ? err.message : 'Erro' }));
    }
  }, [stationSlug]);

  useEffect(() => { fetch_(); }, [fetch_]);

  return { ...state, refetch: fetch_ };
}

export function useAllFloodForecasts(slugs: string[]): {
  forecasts: Record<string, FloodForecastResult>;
  loading: boolean;
} {
  const [forecasts, setForecasts] = useState<Record<string, FloodForecastResult>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    Promise.allSettled(
      slugs.map(async (slug) => {
        const cached = cache.get(slug);
        if (cached && Date.now() - cached.ts < CACHE_TTL) return { slug, data: cached.data };
        const res = await fetch(`/api/flood-forecast?station=${encodeURIComponent(slug)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: FloodForecastResult = await res.json();
        cache.set(slug, { data, ts: Date.now() });
        return { slug, data };
      })
    ).then(results => {
      if (!active) return;
      const map: Record<string, FloodForecastResult> = {};
      results.forEach(r => {
        if (r.status === 'fulfilled') map[r.value.slug] = r.value.data;
      });
      setForecasts(map);
      setLoading(false);
    });

    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slugs.join(',')]);

  return { forecasts, loading };
}
