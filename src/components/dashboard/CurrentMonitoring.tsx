'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine
} from 'recharts';
import {
  CURRENT_STATIONS,
  publicWindow,
  variation,
  withGaps,
  CurrentReading
} from '@/lib/hydrology/currentMonitoring';
import {
  useAllPriorityWaterLevels,
  useAllLocalTelemetryWaterLevels,
  useAllLocalTelemetryRainfall,
  useAllLocalTelemetryFlowRate,
  useAllSaceSgb
} from '@/lib/hooks/useWaterLevel';
import { useNow } from '@/lib/hooks/useNow';
import { getThresholds } from '@/lib/hydrology/riverThresholds';
import { computeFloodProjection } from '@/lib/hydrology/floodProjection';
import { getOpenMeteoForecast } from '@/lib/services/openMeteoService';
import { useAllFloodForecasts } from '@/lib/hooks/useFloodForecast';
import { computeFloodRisk } from '@/lib/services/floodForecastService';
import {
  Waves,
  Droplets,
  Gauge,
  MapPin,
  AlertTriangle,
  CheckCircle,
  Clock,
  AlertCircle,
  RefreshCw,
  BarChart2,
  TrendingUp,
  TrendingDown,
  Minus
} from 'lucide-react';

interface MunicipalityCardInfo {
  slug: string;
  name: string;
  state: string;
  river: string;
  url: string;
  sourceDefault: string;
  anaCode?: string;
  isCamera?: boolean;
}

interface CameraReading {
  level_m: number | null;
  timestamp: string | null;
  confidence?: string;
  error?: string;
  last_checked?: string | null;
  history?: Array<{ level_m: number; timestamp: string; confidence: string }>;
}

const MUNICIPALITIES_CONFIG: MunicipalityCardInfo[] = [
  { slug: 'natividade-rj', name: 'Natividade', state: 'RJ', river: 'Rio Carangola', url: 'https://alertadecheias.inea.rj.gov.br/', sourceDefault: 'INEA', anaCode: '58934500' },
  { slug: 'orizania-mg', name: 'Orizânia', state: 'MG', river: 'Rio Carangola', url: 'https://www.youtube.com/watch?v=69yVnUoXeLE', sourceDefault: 'Defesa Civil de Orizânia', isCamera: true },
  { slug: 'divino-mg', name: 'Divino', state: 'MG', river: 'Rio Carangola', url: 'https://snirh.gov.br', sourceDefault: 'ANA', anaCode: '58924000' },
  { slug: 'carangola-mg', name: 'Carangola', state: 'MG', river: 'Rio Carangola', url: 'https://snirh.gov.br', sourceDefault: 'ANA', anaCode: '58930000' },
  { slug: 'tombos-mg-jusante', name: 'Tombos', state: 'MG', river: 'Rio Carangola', url: 'https://snirh.gov.br', sourceDefault: 'ANA', anaCode: '58933000' },
  { slug: 'porciuncula-rj', name: 'Porciúncula', state: 'RJ', river: 'Rio Carangola', url: 'https://snirh.gov.br', sourceDefault: 'ANA', anaCode: '58934000' },
  { slug: 'itaperuna-rj', name: 'Itaperuna', state: 'RJ', river: 'Rio Muriaé', url: 'https://alertadecheias.inea.rj.gov.br/', sourceDefault: 'INEA', anaCode: '58940000' },
  { slug: 'patrocinio-do-muriae-mg', name: 'Patrocínio do Muriaé', state: 'MG', river: 'Rio Muriaé', url: 'https://snirh.gov.br', sourceDefault: 'ANA', anaCode: '58920000' },
  { slug: 'cardoso-moreira-rj', name: 'Cardoso Moreira', state: 'RJ', river: 'Rio Muriaé', url: 'https://snirh.gov.br', sourceDefault: 'ANA', anaCode: '58960000' },
];

const STATION_TO_METEO_KEY: Record<string, string> = {
  'natividade-rj': 'natividade',
  'porciuncula-rj': 'porciuncula',
  'divino-mg': 'divino',
  'carangola-mg': 'carangola',
  'tombos-mg-jusante': 'tombos',
  'itaperuna-rj': 'itaperuna',
  'patrocinio-do-muriae-mg': 'patrocinio-do-muriae',
  'cardoso-moreira-rj': 'cardoso-moreira',
  'orizania-mg':        'orizania',
};

export function CurrentMonitoring() {
  const [selectedSlug, setSelectedSlug] = useState<string>('natividade-rj');
  const [period, setPeriod] = useState<string>('168');
  const [from, setFrom] = useState<string>('');
  const [until, setUntil] = useState<string>('');
  const [weatherForecasts, setWeatherForecasts] = useState<Record<string, Awaited<ReturnType<typeof getOpenMeteoForecast>>>>({});
  const [cameraReadings, setCameraReadings] = useState<Record<string, CameraReading>>({});
  const [cameraHistory, setCameraHistory] = useState<Record<string, CurrentReading[]>>({});
  const now = useNow();
  const mountedRef = useRef<boolean>(true);

  // Previsão de vazão GloFAS (Open-Meteo Flood API)
  const allSlugs = MUNICIPALITIES_CONFIG.map(m => m.slug);
  const { forecasts: floodForecasts, loading: floodLoading } = useAllFloodForecasts(allSlugs);

  // 1. Dados telemétricos prioritários (INEA + ANA + SGB)
  const {
    readings: priorityReadings,
    loading: priorityLoading,
    errors: priorityErrors,
    sources: prioritySources,
    refetch: refetchPriority
  } = useAllPriorityWaterLevels(7);

  // 2. Dados locais estáticos e expandidos (Nível, Chuva, Vazão)
  const {
    readings: localReadings,
    loading: localLoading,
    errors: localErrors,
    sources: localSources,
    refetch: refetchLocal
  } = useAllLocalTelemetryWaterLevels(7);

  const {
    readings: localRainfallReadings,
    loading: localRainfallLoading,
    refetch: refetchRainfall
  } = useAllLocalTelemetryRainfall(7);

  const {
    readings: localFlowRateReadings,
    loading: localFlowRateLoading,
    refetch: refetchFlowRate
  } = useAllLocalTelemetryFlowRate(7);

  // Dados SACE/SGB — fallback de nível para 5 estações do Rio Muriaé
  const { dataMap: saceDataMap } = useAllSaceSgb();

  // Combinar leituras de nível para gráficos e status
  const combinedReadings = useMemo(() => {
    const combined: Record<string, CurrentReading[]> = {};
    Object.entries(priorityReadings).forEach(([slug, readings]) => {
      combined[slug] = readings;
    });
    Object.entries(localReadings).forEach(([slug, readings]) => {
      if (!combined[slug]?.length) {
        combined[slug] = readings;
      }
    });
    Object.entries(cameraHistory).forEach(([slug, readings]) => {
      if (!combined[slug]?.length) {
        combined[slug] = readings;
      }
    });
    // SACE/SGB: substitui quando está vazio OU quando SACE tem dado mais recente
    Object.entries(saceDataMap).forEach(([slug, saceData]) => {
      if (saceData.levelHistory.length === 0) return;
      const saceReadings: CurrentReading[] = saceData.levelHistory.map(r => ({
        time: r.time,
        value: r.valueCm,
        quality: 'good' as const,
        source: 'SACE/SGB',
        datum: null,
        published: true,
      }));
      const latestSace = Math.max(...saceData.levelHistory.map(r => r.time));
      const latestExisting = combined[slug]?.length
        ? Math.max(...combined[slug].map(r => r.time))
        : 0;
      if (!combined[slug]?.length || latestSace > latestExisting) {
        combined[slug] = saceReadings;
      }
    });
    return combined;
  }, [priorityReadings, localReadings, cameraHistory, saceDataMap]);

  const sources = useMemo(() => {
    const merged = { ...prioritySources };
    Object.entries(localSources).forEach(([slug, source]) => {
      if (localReadings[slug]?.length > 0 || !merged[slug]) {
        merged[slug] = source;
      }
    });
    // SACE/SGB sobrescreve a fonte quando tem dado mais recente
    Object.entries(saceDataMap).forEach(([slug, saceData]) => {
      if (!saceData.lastUpdated) return;
      const saceTime = new Date(saceData.lastUpdated).getTime();
      const existingTime = merged[slug]?.observedAt
        ? new Date(merged[slug].observedAt!).getTime()
        : 0;
      if (!merged[slug] || saceTime > existingTime) {
        merged[slug] = {
          source: 'SACE/SGB',
          observedAt: saceData.lastUpdated,
          fetchedAt: new Date().toISOString(),
          anaCode: saceData.station.pm,
        };
      }
    });
    return merged;
  }, [prioritySources, localSources, localReadings, saceDataMap]);
  const errors = useMemo(() => {
    const merged = { ...priorityErrors };
    Object.entries(localErrors).forEach(([slug, error]) => {
      if (!localReadings[slug]?.length && !priorityReadings[slug]?.length) {
        merged[slug] = error;
      }
    });
    return merged;
  }, [priorityErrors, localErrors, localReadings, priorityReadings]);
  const loading = priorityLoading || localLoading || localRainfallLoading || localFlowRateLoading;

  // Carregar previsões Open-Meteo para cidades
  useEffect(() => {
    mountedRef.current = true;
    let active = true;

    const fetchForecasts = async () => {
      const results: Record<string, Awaited<ReturnType<typeof getOpenMeteoForecast>>> = {};
      await Promise.all(
        Object.entries(STATION_TO_METEO_KEY).map(async ([stationSlug, meteoKey]) => {
          try {
            const data = await getOpenMeteoForecast(meteoKey);
            if (active && data) results[stationSlug] = data;
          } catch {
            // Silencioso em caso de erro na previsão
          }
        })
      );
      if (active && mountedRef.current) {
        setWeatherForecasts(results);
      }
    };

    fetchForecasts();

    return () => {
      active = false;
      mountedRef.current = false;
    };
  }, []);

  // Buscar nível da câmera de Orizânia (latest + histórico)
  useEffect(() => {
    const fetchCamera = async () => {
      try {
        const res = await fetch('/api/orizania-level');
        if (!res.ok) return;
        const data: CameraReading = await res.json();
        setCameraReadings(prev => ({ ...prev, 'orizania-mg': data }));
        if (data.history && data.history.length > 0) {
          const readings: CurrentReading[] = data.history
            .filter(e => e.level_m != null && e.timestamp)
            .map(e => ({
              time: new Date(e.timestamp).getTime(),
              value: Math.round(e.level_m * 100),
              quality: 'good' as const,
              source: 'camera-youtube',
              datum: null,
              published: true,
            }))
            .sort((a, b) => a.time - b.time);
          setCameraHistory(prev => ({ ...prev, 'orizania-mg': readings }));
        }
      } catch {
        // silencioso
      }
    };
    fetchCamera();
    const interval = setInterval(fetchCamera, 15 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const refetchAll = () => {
    refetchPriority();
    refetchLocal();
    refetchRainfall();
    refetchFlowRate();
  };

  const getDataAgeInfo = (observedAt?: string) => {
    if (!observedAt || !now) return null;
    const observedTime = new Date(observedAt).getTime();
    const ageMinutes = Math.floor((now - observedTime) / 60000);
    if (ageMinutes < 0) return null;

    if (ageMinutes > 720) {
      return { ageMinutes, badge: 'critical', label: 'Sem leitura recente', color: 'bg-red-100 text-red-800 border-red-300' };
    }
    if (ageMinutes > 180) {
      return { ageMinutes, badge: 'warning', label: 'Dados atrasados', color: 'bg-yellow-100 text-yellow-800 border-yellow-300' };
    }
    return { ageMinutes, badge: null, label: null, color: null };
  };

  const formatObservedTime = (isoString?: string) => {
    if (!isoString) return { time: '—', date: '—' };
    const date = new Date(isoString);
    return {
      time: date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      date: date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    };
  };

  // Mapa de cotas de referência para todas as estações (usado na projeção upstream)
  const allThresholds = useMemo(() =>
    Object.fromEntries(
      MUNICIPALITIES_CONFIG.map(m => [m.slug, getThresholds(m.slug)])
    ),
  []);

  // Preparação dos dados para a série do gráfico
  const currentStation = CURRENT_STATIONS.find(s => s.slug === selectedSlug) || CURRENT_STATIONS[0];
  const stationThresholds = getThresholds(selectedSlug);

  const start = period === 'custom' ? Date.parse(from + 'Z') : now - Number(period) * 3600000;
  const end = period === 'custom' ? Date.parse(until + 'Z') : now;
  const invalid = !Number.isFinite(start) || !Number.isFinite(end) || start >= end || end > now || end - start > 7 * 86400000;
  const stationSeriesRows = invalid ? [] : publicWindow(combinedReadings[selectedSlug] || [], start, end);
  const chartData = withGaps(stationSeriesRows, null);

  const formatTickTime = (t: number) =>
    new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  return (
    <section id="monitoramento" aria-labelledby="monitor-title" className="space-y-6">
      {/* Cabeçalho da Seção Unificada */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 id="monitor-title" className="text-2xl sm:text-3xl font-extrabold text-slate-900 flex items-center gap-2">
            <MapPin className="w-7 h-7 text-teal-600" />
            Situação por Município — Monitoramento Hidrológico
          </h2>
          <p className="text-slate-600 text-sm mt-1">
            Níveis atuais dos rios, cotas oficiais de referência (Atenção, Alerta e Inundação), precipitação acumulada e série histórica.
          </p>
        </div>
        <button
          onClick={refetchAll}
          disabled={loading}
          className="self-start sm:self-auto min-h-11 px-4 py-2 border rounded-lg bg-teal-600 text-white font-medium hover:bg-teal-700 disabled:opacity-50 flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Atualizando...' : 'Atualizar Dados'}
        </button>
      </div>

      {/* Grid de Cards Unificados por Município */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {MUNICIPALITIES_CONFIG.map((mun) => {
          const isCamera = !!mun.isCamera;
          const cameraData = isCamera ? (cameraReadings[mun.slug] ?? null) : null;

          const stationReadings = combinedReadings[mun.slug] || [];
          const latestReading = stationReadings[stationReadings.length - 1];
          const sourceInfo = sources[mun.slug];
          const err = isCamera ? null : errors[mun.slug];

          // Para câmera: timestamp da última leitura válida; last_checked como fallback
          const observedAtStr = isCamera
            ? (cameraData?.timestamp ?? cameraData?.last_checked ?? undefined)
            : sourceInfo?.observedAt;
          const dataAge = getDataAgeInfo(observedAtStr);
          const formattedObs = formatObservedTime(observedAtStr);

          // Cotas de referência
          const thresholds = getThresholds(mun.slug);

          // Chuva observada — últimas 24h
          const observedRainfall = localRainfallReadings[mun.slug];
          const latestRainfall = observedRainfall?.[observedRainfall.length - 1];
          const forecast = weatherForecasts[mun.slug];

          // ERA5 passado: soma das horas dos últimos 86 400 s do Open-Meteo
          const era5Past24h = forecast
            ? Math.round(
                forecast.hourly
                  .filter(h => h.timestamp <= now && h.timestamp >= now - 86_400_000)
                  .reduce((s, h) => s + h.precipitation, 0) * 10
              ) / 10
            : null;

          let rain24h: number | null = null;
          let rainSourceLabel = '—';

          if (latestRainfall && latestRainfall.value !== null) {
            rain24h = latestRainfall.value;
            rainSourceLabel = 'Observada (SGB)';
          } else if (era5Past24h !== null) {
            rain24h = era5Past24h;
            rainSourceLabel = 'Observada (ERA5)';
          }

          const rain5d: number | null = forecast?.accumulated.next120h ?? null;

          // Vazão observada
          const observedFlow = localFlowRateReadings[mun.slug];
          const latestFlow = isCamera ? undefined : observedFlow?.[observedFlow.length - 1];

          // Previsão GloFAS
          const floodForecast = floodForecasts[mun.slug] ?? null;

          // Nível atual em metros e centímetros
          const currentLevelCm = isCamera ? null : (latestReading?.value ?? null);
          const currentLevelM = isCamera
            ? (cameraData?.level_m ?? null)
            : (currentLevelCm !== null ? currentLevelCm / 100 : null);

          // Avaliação do status em relação às cotas
          let statusBadge = { label: 'Normal', color: 'bg-emerald-100 text-emerald-800 border-emerald-300', icon: CheckCircle };
          let distanceToFloodM: number | null = null;

          if (currentLevelM !== null && thresholds) {
            distanceToFloodM = thresholds.flood - currentLevelM;
            if (currentLevelM >= thresholds.flood) {
              statusBadge = { label: 'Inundação', color: 'bg-red-100 text-red-800 border-red-300', icon: AlertTriangle };
            } else if (currentLevelM >= thresholds.alert) {
              statusBadge = { label: 'Alerta', color: 'bg-orange-100 text-orange-800 border-orange-300', icon: AlertTriangle };
            } else if (currentLevelM >= thresholds.attention) {
              statusBadge = { label: 'Atenção', color: 'bg-amber-100 text-amber-800 border-amber-300', icon: AlertCircle };
            }
          }

          // Variação e tendência 1h
          const var1h = stationReadings.length > 1 ? variation(stationReadings, 1, null) : null;

          // Projeção de transbordo
          const projection = thresholds && now
            ? computeFloodProjection(mun.slug, stationReadings, thresholds, now, combinedReadings, allThresholds)
            : null;

          // Cálculo do Gauge visual de cota
          const maxScaleM = thresholds ? Math.max(thresholds.flood * 1.15, (currentLevelM || 0) * 1.1) : 6.0;
          const currentPercent = currentLevelM ? Math.min(100, Math.max(0, (currentLevelM / maxScaleM) * 100)) : 0;
          const attentionPercent = thresholds ? (thresholds.attention / maxScaleM) * 100 : 0;
          const alertPercent = thresholds ? (thresholds.alert / maxScaleM) * 100 : 0;
          const floodPercent = thresholds ? (thresholds.flood / maxScaleM) * 100 : 0;

          return (
            <article
              key={mun.slug}
              className={`rounded-2xl border bg-white p-5 space-y-4 shadow-xs transition-all hover:shadow-md ${
                selectedSlug === mun.slug ? 'ring-2 ring-teal-600 border-teal-600' : 'border-slate-200'
              }`}
            >
              {/* Topo: Município, Rio e Status */}
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="min-w-0 overflow-hidden">
                  <h3 className="text-xl font-bold text-slate-900">{mun.name}/{mun.state}</h3>
                  <p className="text-xs text-slate-600 flex items-center gap-1 mt-0.5 whitespace-nowrap overflow-hidden">
                    <Waves className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span className="shrink-0">{mun.river}</span>
                    <span className="text-slate-400 shrink-0">•</span>
                    <span className="text-slate-500 font-medium truncate">
                      {isCamera ? mun.sourceDefault : (sourceInfo?.source || mun.sourceDefault)}
                    </span>
                  </p>
                </div>
                <div className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${statusBadge.color}`}>
                  <statusBadge.icon className="w-3.5 h-3.5" />
                  <span>{statusBadge.label}</span>
                </div>
              </div>

              {/* Informação de data e idade da medição */}
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  {observedAtStr
                    ? `${isCamera ? (cameraData?.timestamp ? 'Câmera lida' : 'Verificada') : 'Medido'} às ${formattedObs.time} (${formattedObs.date})`
                    : (isCamera ? 'Aguardando câmera' : 'Aguardando telemetria')}
                  {observedAtStr && now > 0 && (() => {
                    const totalSec = Math.floor((now - new Date(observedAtStr).getTime()) / 1000);
                    if (totalSec <= 0) return null;
                    const s = totalSec % 60;
                    const totalMin = Math.floor(totalSec / 60);
                    const m = totalMin % 60;
                    const totalH = Math.floor(totalMin / 60);
                    const h = totalH % 24;
                    const d = Math.floor(totalH / 24);
                    const str = d > 0
                      ? `${d}d ${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
                      : h > 0
                      ? `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
                      : `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
                    return ` (há ${str})`;
                  })()}
                </span>
                {dataAge?.badge && (
                  <span className={`px-2 py-0.5 rounded text-[11px] font-semibold border whitespace-nowrap shrink-0 ${dataAge.color}`}>
                    {dataAge.label}
                  </span>
                )}
              </div>

              {/* Grid de Métricas Principais: Nível | Chuva | Vazão */}
              <div className="grid grid-cols-3 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                {/* Nível do Rio */}
                <div className="text-center">
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 block">Nível do Rio</span>
                  {loading ? (
                    <span className="text-lg font-bold text-slate-400 animate-pulse">...</span>
                  ) : err ? (
                    <span className="text-sm font-semibold text-red-600">Erro</span>
                  ) : currentLevelM !== null ? (
                    <>
                      <p className="text-xl sm:text-2xl font-black text-slate-900">{currentLevelM.toFixed(2)} m</p>
                      <p className="text-[11px] text-slate-500">{currentLevelCm?.toFixed(0)} cm</p>
                    </>
                  ) : (
                    <span className="text-sm font-medium text-slate-400">Sem leitura</span>
                  )}
                </div>

                {/* Chuva */}
                <div className="text-center border-x border-slate-200 px-1">
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 flex items-center justify-center gap-1">
                    <Droplets className="w-3 h-3 text-blue-500" /> Chuva 24h
                  </span>
                  {rain24h !== null ? (
                    <>
                      <p className="whitespace-nowrap font-black text-blue-900 tabular-nums leading-tight">
                        <span className="text-xl sm:text-2xl">
                          {rain24h >= 100 ? rain24h.toFixed(0) : rain24h.toFixed(1)}
                        </span>
                        <span className="text-xs font-semibold text-blue-400"> mm</span>
                      </p>
                      <p className="text-[10px] text-slate-500 truncate" title={rainSourceLabel}>{rainSourceLabel}</p>
                      {forecast && (forecast.accumulated.next24h ?? 0) > 0 && (
                        <p className="text-[10px] text-sky-500 font-semibold whitespace-nowrap">
                          ↑{(forecast.accumulated.next24h ?? 0).toFixed(0)} mm prev.
                        </p>
                      )}
                    </>
                  ) : (
                    <span className="text-sm font-medium text-slate-400">—</span>
                  )}
                </div>

                {/* Vazão */}
                <div className="text-center">
                  <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 flex items-center justify-center gap-1">
                    <Gauge className="w-3 h-3 text-amber-500" /> Vazão
                  </span>
                  {latestFlow?.value !== undefined && latestFlow.value !== null ? (
                    <>
                      <p className="text-xl sm:text-2xl font-black text-amber-900">{latestFlow.value.toFixed(1)}</p>
                      <p className="text-[11px] text-slate-500">m³/s</p>
                    </>
                  ) : (
                    <span className="text-sm font-medium text-slate-400">—</span>
                  )}
                </div>
              </div>

              {/* COTAS OFICIAIS DE REFERÊNCIA - Exibidas em cada card */}
              <div className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1">
                    <Waves className="w-3.5 h-3.5 text-teal-700" /> Cotas Oficiais de Referência
                  </span>
                  {distanceToFloodM !== null && (
                    <span className={`text-xs font-semibold ${distanceToFloodM > 0 ? 'text-teal-700' : 'text-red-700'}`}>
                      {distanceToFloodM > 0
                        ? `Faltam ${distanceToFloodM.toFixed(2)}m p/ transbordar`
                        : `+${Math.abs(distanceToFloodM).toFixed(2)}m acima da cota`}
                    </span>
                  )}
                </div>

                {thresholds ? (
                  <>
                    {/* Barra Visual de Nível d'Água (Gauge Bar) */}
                    <div className="relative w-full bg-slate-200 h-3.5 rounded-full overflow-hidden border border-slate-300">
                      {/* Marcador de preenchimento atual */}
                      <div
                        className={`h-full transition-all duration-500 ${
                          currentLevelM && currentLevelM >= thresholds.flood
                            ? 'bg-red-600'
                            : currentLevelM && currentLevelM >= thresholds.alert
                            ? 'bg-orange-500'
                            : currentLevelM && currentLevelM >= thresholds.attention
                            ? 'bg-amber-400'
                            : 'bg-teal-500'
                        }`}
                        style={{ width: `${currentPercent}%` }}
                      />
                      {/* Marcadores de cota na barra */}
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-blue-700"
                        style={{ left: `${attentionPercent}%` }}
                        title={`Cota de Atenção: ${thresholds.attention.toFixed(2)}m`}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-amber-700"
                        style={{ left: `${alertPercent}%` }}
                        title={`Cota de Alerta: ${thresholds.alert.toFixed(2)}m`}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-red-700"
                        style={{ left: `${floodPercent}%` }}
                        title={`Cota de Inundação: ${thresholds.flood.toFixed(2)}m`}
                      />
                    </div>

                    {/* Valores de Atenção, Alerta e Inundação */}
                    <div className="grid grid-cols-3 gap-1.5 text-center pt-0.5">
                      <div className="bg-blue-50/90 border border-blue-200 rounded-md py-1 px-0.5">
                        <span className="text-[10px] text-blue-700 block font-semibold uppercase">Atenção</span>
                        <span className="text-xs sm:text-sm font-bold text-blue-900">{thresholds.attention.toFixed(2)} m</span>
                      </div>
                      <div className="bg-amber-50/90 border border-amber-200 rounded-md py-1 px-0.5">
                        <span className="text-[10px] text-amber-700 block font-semibold uppercase">Alerta</span>
                        <span className="text-xs sm:text-sm font-bold text-amber-900">{thresholds.alert.toFixed(2)} m</span>
                      </div>
                      <div className="bg-rose-50/90 border border-rose-200 rounded-md py-1 px-0.5">
                        <span className="text-[10px] text-rose-700 block font-semibold uppercase">Inundação</span>
                        <span className="text-xs sm:text-sm font-bold text-rose-900">{thresholds.flood.toFixed(2)} m</span>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-500 text-center py-1">Cotas sob levantamento topográfico.</p>
                )}
              </div>

              {/* Tendência em 1h */}
              <div className="flex items-center justify-between text-xs text-slate-600 px-1">
                <span className="flex items-center gap-1 font-medium">
                  {var1h ? (
                    <>
                      {var1h.trend === 'Subida' ? (
                        <TrendingUp className="w-3.5 h-3.5 text-red-600" />
                      ) : var1h.trend === 'Descida' ? (
                        <TrendingDown className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Minus className="w-3.5 h-3.5 text-slate-500" />
                      )}
                      <span>Variação 1h: {var1h.delta > 0 ? `+${var1h.delta.toFixed(1)}` : var1h.delta.toFixed(1)} cm</span>
                      <span className="text-slate-400">({var1h.trend})</span>
                    </>
                  ) : (
                    <span className="text-slate-500">Variação 1h: estável ou aguardando leitura</span>
                  )}
                </span>
                {!isCamera && mun.anaCode && <span className="text-[11px] text-slate-500">Cód. {mun.anaCode}</span>}
                {isCamera && (
                  <a
                    href="https://www.youtube.com/watch?v=69yVnUoXeLE"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-red-600 hover:text-red-700 font-medium flex items-center gap-0.5"
                  >
                    ▶ Ver câmera ao vivo ↗
                  </a>
                )}
              </div>

              {/* Aviso de calibração pendente para câmera */}
              {isCamera && cameraData?.error === 'not_detected' && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-800 space-y-1">
                  <p className="font-semibold">🔧 Calibração pendente</p>
                  <p>O sistema ainda não conseguiu detectar o nível na câmera. Configure as variáveis <code>RULER_SCAN_X</code>, <code>RULER_Y_MAX</code> e <code>RULER_Y_MIN</code> no repositório GitHub após inspecionar o frame capturado.</p>
                </div>
              )}

              {/* Dinâmica do Nível */}
              {projection && (() => {
                const { trend, isAboveFlood, willFlood, hoursToFlood, estimatedFloodAt,
                        hoursToNormal, estimatedNormalAt, ratePerHour, stateStartedAt,
                        method, confidence, basedOnReadings, windowHours, upstreamWarning } = projection;

                // Duração do estado atual (atualiza com now)
                const stateDurationMs = stateStartedAt && now ? now - stateStartedAt : null;
                const fmtDuration = (ms: number): string => {
                  const totalSec = Math.floor(ms / 1000);
                  const s = totalSec % 60;
                  const totalMin = Math.floor(totalSec / 60);
                  const m = totalMin % 60;
                  const totalH = Math.floor(totalMin / 60);
                  const h = totalH % 24;
                  const d = Math.floor(totalH / 24);
                  if (d > 0) return `${d}d ${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
                  if (h > 0) return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
                  return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
                };
                const fmtTime = (ts: number) =>
                  `${new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })} de ${new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })}`;
                const fmtHours = (h: number) =>
                  h < 1 ? `~${Math.round(h * 60)} min` : `~${h.toFixed(1)}h`;

                // Cor do painel
                const panelColor =
                  isAboveFlood && trend === 'rising'   ? 'bg-red-50 border-red-300' :
                  isAboveFlood                          ? 'bg-orange-50 border-orange-200' :
                  willFlood && (hoursToFlood ?? 99) <= 12 ? 'bg-red-50 border-red-200' :
                  willFlood                             ? 'bg-orange-50 border-orange-200' :
                  upstreamWarning                       ? 'bg-amber-50 border-amber-200' :
                  trend === 'falling'                   ? 'bg-sky-50 border-sky-200' :
                  trend === 'stable'                    ? 'bg-emerald-50 border-emerald-200' :
                  'bg-slate-50 border-slate-200';

                return (
                  <div className={`rounded-xl px-3.5 py-2.5 border text-xs space-y-1 ${panelColor}`}>
                    <div className="flex items-center gap-1.5 font-bold text-slate-700 uppercase tracking-wide text-[10px]">
                      <TrendingUp className="w-3 h-3" />
                      Dinâmica do Nível
                      {confidence === 'low' && method !== 'none' && (
                        <span className="font-normal text-slate-400">(estimativa preliminar)</span>
                      )}
                    </div>

                    {/* ── Acima da cota + subindo ── */}
                    {isAboveFlood && trend === 'rising' && (
                      <div className="space-y-0.5">
                        <p className="font-bold text-red-700">🔴 ACIMA DA COTA · ainda subindo</p>
                        <p className="text-red-600">
                          +{ratePerHour!.toFixed(1)} cm/h
                          {stateDurationMs && <span className="ml-1 font-mono text-red-500"> há {fmtDuration(stateDurationMs)}</span>}
                        </p>
                      </div>
                    )}

                    {/* ── Acima da cota + descendo ── */}
                    {isAboveFlood && trend === 'falling' && (
                      <div className="space-y-0.5">
                        <p className="font-bold text-orange-700">🟠 ACIMA DA COTA · descendo</p>
                        <p className="text-orange-600">
                          {ratePerHour!.toFixed(1)} cm/h
                          {hoursToNormal !== null && estimatedNormalAt !== null && (
                            <span className="ml-1">· normaliza em {fmtHours(hoursToNormal)} (≈{fmtTime(estimatedNormalAt)})</span>
                          )}
                          {stateDurationMs && <span className="ml-1 font-mono text-orange-500"> há {fmtDuration(stateDurationMs)}</span>}
                        </p>
                      </div>
                    )}

                    {/* ── Acima da cota + estável ── */}
                    {isAboveFlood && trend === 'stable' && (
                      <div className="space-y-0.5">
                        <p className="font-bold text-orange-700">🟡 ACIMA DA COTA · estável</p>
                        <p className="text-orange-600">
                          ±{Math.abs(ratePerHour ?? 0).toFixed(1)} cm/h
                          {stateDurationMs && <span className="ml-1 font-mono"> há {fmtDuration(stateDurationMs)}</span>}
                        </p>
                      </div>
                    )}

                    {/* ── Subindo, pode transbordar ── */}
                    {!isAboveFlood && willFlood && hoursToFlood !== null && hoursToFlood > 0 && (
                      <div className="space-y-0.5">
                        <p className={`font-semibold ${hoursToFlood <= 6 ? 'text-red-700' : hoursToFlood <= 24 ? 'text-orange-700' : 'text-amber-700'}`}>
                          ⬆ Subindo · pode transbordar em <strong>{fmtHours(hoursToFlood)}</strong>
                          {estimatedFloodAt && <span className="ml-1 font-normal text-slate-600">(≈{fmtTime(estimatedFloodAt)})</span>}
                        </p>
                        <p className={hoursToFlood <= 6 ? 'text-red-500' : 'text-orange-500'}>
                          +{ratePerHour!.toFixed(1)} cm/h
                          {stateDurationMs && <span className="ml-1 font-mono"> subindo há {fmtDuration(stateDurationMs)}</span>}
                        </p>
                      </div>
                    )}

                    {/* ── Subindo, sem risco imediato (> 48h) ── */}
                    {!isAboveFlood && trend === 'rising' && !willFlood && (
                      <p className="text-amber-700 font-medium">
                        ⬆ Subindo: +{ratePerHour!.toFixed(1)} cm/h
                        {stateDurationMs && <span className="ml-1 font-mono text-amber-500"> há {fmtDuration(stateDurationMs)}</span>}
                        <span className="ml-1 text-slate-500 font-normal">· sem risco nas próximas 48h</span>
                      </p>
                    )}

                    {/* ── Descendo ── */}
                    {!isAboveFlood && trend === 'falling' && (
                      <p className="text-sky-700 font-medium">
                        ⬇ Descendo: {ratePerHour!.toFixed(1)} cm/h
                        {stateDurationMs && <span className="ml-1 font-mono text-sky-500"> há {fmtDuration(stateDurationMs)}</span>}
                        {hoursToNormal !== null && estimatedNormalAt !== null && (
                          <span className="ml-1 text-slate-500 font-normal">· normaliza em {fmtHours(hoursToNormal)} (≈{fmtTime(estimatedNormalAt)})</span>
                        )}
                      </p>
                    )}

                    {/* ── Estável ── */}
                    {!isAboveFlood && trend === 'stable' && (
                      <p className="text-emerald-700 font-medium">
                        → Estável
                        {ratePerHour !== null && <span className="text-emerald-600"> ±{Math.abs(ratePerHour).toFixed(1)} cm/h</span>}
                        {stateDurationMs && <span className="ml-1 font-mono text-emerald-500"> há {fmtDuration(stateDurationMs)}</span>}
                      </p>
                    )}

                    {/* ── Dados insuficientes ── */}
                    {method === 'none' && !upstreamWarning && (
                      <p className="text-slate-400">
                        — Acumulando histórico
                        {stationReadings.length > 0
                          ? ` (${stationReadings.length} leitura${stationReadings.length > 1 ? 's' : ''} — aguardando próximo ciclo SNIRH)`
                          : ' — aguardando primeira leitura'}
                      </p>
                    )}

                    {/* ── Aviso upstream ── */}
                    {upstreamWarning && (
                      <p className={`font-medium ${isAboveFlood || willFlood ? 'text-red-600' : 'text-amber-700'}`}>
                        🌊 Onda de <strong>{upstreamWarning.label}</strong> chegando em ~{upstreamWarning.travelHours}h
                        <span className="ml-1 font-normal text-slate-500">
                          (upstream: +{upstreamWarning.ratePerHour.toFixed(1)} cm/h · {upstreamWarning.currentLevelM.toFixed(2)}m · {(upstreamWarning.floodFraction * 100).toFixed(0)}% da cota)
                        </span>
                      </p>
                    )}

                    {/* Rodapé com metadados */}
                    {basedOnReadings > 0 && (
                      <p className="text-[10px] text-slate-400 pt-0.5 border-t border-slate-100">
                        {basedOnReadings} leitura{basedOnReadings !== 1 ? 's' : ''} ·{' '}
                        {method === 'linear' ? 'extrapolação linear' : method === 'upstream' ? 'propagação upstream' : '—'}
                        {windowHours != null && windowHours > 6 && ` · janela ${windowHours.toFixed(0)}h`}
                        {upstreamWarning && ' + aviso upstream'}
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Probabilidade de Cheia — GloFAS + Open-Meteo cruzados */}
              {(() => {
                if (floodLoading && !floodForecast) {
                  return (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-500 animate-pulse">
                      Calculando probabilidade de cheia…
                    </div>
                  );
                }

                const risk = computeFloodRisk(
                  floodForecast,
                  rain5d,
                  currentLevelM,
                  thresholds
                );

                const future5 = floodForecast?.days.filter(d => !d.isPast).slice(0, 5) ?? [];
                const maxDischarge = Math.max(...future5.map(d => d.discharge ?? 0), 0.01);

                const panelBg =
                  risk.level === 'high'   ? 'bg-red-50 border-red-200' :
                  risk.level === 'medium' ? 'bg-amber-50 border-amber-200' :
                                            'bg-emerald-50 border-emerald-200';

                return (
                  <div className={`rounded-xl px-3.5 py-3 border text-xs space-y-2.5 ${panelBg}`}>
                    {/* Cabeçalho com badge de risco */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-700 uppercase tracking-wide text-[10px]">
                        Probabilidade de Cheia — Próximos 5 Dias
                      </span>
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${risk.color}`}>
                        {risk.label}
                      </span>
                    </div>

                    {/* Motivo em linguagem acessível */}
                    <p className="text-slate-700 font-medium leading-snug">{risk.reason}</p>

                    {/* Sparkline tendência 5 dias */}
                    {future5.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-[10px] text-slate-500 uppercase tracking-wide">Tendência do rio (próximos 5 dias)</span>
                        <div className="flex items-end gap-0.5 h-9">
                          {future5.map((d, i) => {
                            const val = d.discharge ?? 0;
                            const pct = Math.min(100, (val / maxDischarge) * 100);
                            const isToday = i === 0;
                            const barColor =
                              risk.level === 'high' && val >= maxDischarge * 0.9 ? 'bg-red-400' :
                              risk.level === 'medium' ? 'bg-amber-400' :
                              isToday ? 'bg-teal-500' : 'bg-teal-300';
                            return (
                              <div
                                key={d.date}
                                className="flex-1 flex flex-col items-center gap-0.5"
                                title={`${new Date(d.date + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}: ${val.toFixed(1)} m³/s`}
                              >
                                <div className="w-full flex items-end h-7">
                                  <div className={`w-full rounded-t-sm ${barColor}`} style={{ height: `${Math.max(8, pct)}%` }} />
                                </div>
                                <span className="text-[9px] text-slate-400 leading-none">
                                  {new Date(d.date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'narrow' })}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <p className="text-[10px] text-slate-400 pt-0.5 border-t border-slate-100/60">
                      GloFAS v4 (Copernicus) + Open-Meteo · estimativa automática — não substitui alertas da Defesa Civil
                    </p>
                  </div>
                );
              })()}

              {/* Botões de Ação do Card */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                <button
                  onClick={() => {
                    setSelectedSlug(mun.slug);
                    document.getElementById('current-chart')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 text-teal-800 hover:bg-teal-100 font-semibold transition-colors cursor-pointer"
                >
                  <BarChart2 className="w-3.5 h-3.5" />
                  Ver Gráfico
                </button>
                <a
                  href={mun.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-600 hover:text-teal-700 inline-flex items-center gap-0.5 underline font-medium text-xs"
                >
                  Fonte ↗
                </a>
              </div>
            </article>
          );
        })}
      </div>

      {/* SESSÃO DO GRÁFICO INTERATIVO COM COTAS DE REFERÊNCIA */}
      <div id="current-chart" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 space-y-5 scroll-mt-20 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
              <BarChart2 className="w-6 h-6 text-teal-600" />
              Série Temporal e Histórico — {currentStation.city}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Visualização contínua com linhas de cota (Atenção, Alerta e Inundação) e marcação de consistência.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="text-xs font-semibold text-slate-700 flex flex-col sm:flex-row sm:items-center gap-1">
              <span>Município:</span>
              <select
                className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                value={selectedSlug}
                onChange={(e) => setSelectedSlug(e.target.value)}
              >
                {MUNICIPALITIES_CONFIG.map((m) => (
                  <option key={m.slug} value={m.slug}>
                    {m.name}/{m.state} — {m.river}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-slate-700 flex flex-col sm:flex-row sm:items-center gap-1">
              <span>Período:</span>
              <select
                className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              >
                <option value="6">6 horas</option>
                <option value="12">12 horas</option>
                <option value="24">24 horas</option>
                <option value="168">7 dias</option>
                <option value="custom">Personalizado (até 7 dias)</option>
              </select>
            </label>
          </div>
        </div>

        {period === 'custom' && (
          <div className="flex flex-wrap gap-4 p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs">
            <label className="flex items-center gap-2">
              <span className="font-medium">Início UTC:</span>
              <input
                className="border rounded p-1.5 bg-white"
                type="datetime-local"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="font-medium">Fim UTC:</span>
              <input
                className="border rounded p-1.5 bg-white"
                type="datetime-local"
                value={until}
                onChange={(e) => setUntil(e.target.value)}
              />
            </label>
          </div>
        )}

        {invalid ? (
          <div className="p-6 text-center text-sm text-amber-800 bg-amber-50 rounded-xl border border-amber-200">
            Selecione um intervalo válido no passado de no máximo 7 dias.
          </div>
        ) : !stationSeriesRows.length ? (
          <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-10 text-center space-y-2">
            <Clock className="w-8 h-8 text-slate-400 mx-auto mb-1" />
            <strong className="text-base text-slate-800 block">Sem medições no período selecionado</strong>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Nenhuma observação pública disponível para este intervalo. A ausência de dados não representa nível seguro.
            </p>
            {errors[selectedSlug] && (
              <p className="text-xs text-red-600 mt-2">Mensagem técnica: {errors[selectedSlug]}</p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between text-xs text-slate-500">
              <p>
                Horário de Brasília • Unidade: <strong>cm</strong> • Fonte:{' '}
                <strong>{sources[selectedSlug]?.source || currentStation.source}</strong>
              </p>
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-teal-600"></span> Nível Observado
                </span>
                {stationThresholds && (
                  <>
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-blue-600 border-b border-dashed border-blue-600"></span> Atenção ({stationThresholds.attention * 100}cm)
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-amber-600 border-b border-dashed border-amber-600"></span> Alerta ({stationThresholds.alert * 100}cm)
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-3 h-0.5 bg-red-600 border-b border-dashed border-red-600"></span> Inundação ({stationThresholds.flood * 100}cm)
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 30, left: 10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="time"
                    type="number"
                    domain={['dataMin', 'dataMax']}
                    tickFormatter={formatTickTime}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <YAxis
                    unit=" cm"
                    domain={['auto', 'auto']}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                  />
                  <Tooltip
                    labelFormatter={(v) => formatTickTime(Number(v))}
                    formatter={(val) => {
                      const num = Number(val);
                      return [Number.isFinite(num) ? `${num.toFixed(1)} cm (${(num / 100).toFixed(2)} m)` : '—', 'Nível'];
                    }}
                  />

                  {/* Linhas de Cota de Referência no Gráfico */}
                  {stationThresholds && (
                    <>
                      <ReferenceLine
                        y={stationThresholds.attention * 100}
                        stroke="#3b82f6"
                        strokeDasharray="4 4"
                        strokeWidth={1.5}
                      />
                      <ReferenceLine
                        y={stationThresholds.alert * 100}
                        stroke="#f59e0b"
                        strokeDasharray="4 4"
                        strokeWidth={1.5}
                      />
                      <ReferenceLine
                        y={stationThresholds.flood * 100}
                        stroke="#ef4444"
                        strokeDasharray="4 4"
                        strokeWidth={2}
                      />
                    </>
                  )}

                  <Line
                    dataKey="good"
                    name="Consistente"
                    stroke="#0d9488"
                    strokeWidth={2.5}
                    connectNulls={false}
                    type="monotone"
                    dot={false}
                  />
                  <Line
                    dataKey="suspect"
                    name="Suspeito"
                    stroke="none"
                    dot={{ fill: '#b45309', r: 4 }}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Resumo de Variações Temporais */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          {[1, 3, 6, 24].map((h) => {
            const v = variation(stationSeriesRows, h, null);
            return (
              <div key={h} className="bg-slate-50 border border-slate-200 p-3 rounded-xl text-center">
                <span className="text-[11px] font-bold uppercase text-slate-500 block">Variação em {h}h</span>
                {v ? (
                  <p className="text-sm font-bold text-slate-900 mt-1">
                    {v.delta > 0 ? `+${v.delta.toFixed(1)}` : v.delta.toFixed(1)} cm
                    <span className="text-xs font-normal text-slate-500 block">
                      {v.rate > 0 ? `+${v.rate.toFixed(1)}` : v.rate.toFixed(1)} cm/h • {v.trend}
                    </span>
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 mt-1">Não calculável</p>
                )}
              </div>
            );
          })}
        </div>

        <p className="text-xs text-slate-500 border-t border-slate-100 pt-3">
          Dados telemétricos públicos: INEA, ANA HidroWebService e SGB-CPRM. As cotas indicadas são patamares de referência
          oficiais para a calha do rio e não substituem os comunicados da Defesa Civil.
        </p>
      </div>
    </section>
  );
}
