'use client';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Droplets, CloudRain, Cloud, Sun, CloudDrizzle,
  MapPin, TrendingUp,
} from 'lucide-react';
import { WeatherForecastResult, getOpenMeteoForecast } from '@/lib/services/openMeteoService';
import { CptecForecast } from '@/lib/services/cptecService';
import { useRainfall, useSaceSgb } from '@/lib/hooks/useWaterLevel';
import { getSaceStation } from '@/lib/services/saceSgbService';
import { useNow } from '@/lib/hooks/useNow';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell,
} from 'recharts';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const STATION_MAP: Record<string, { name: string; state: string; meteoSlug: string }> = {
  'natividade-rj':           { name: 'Natividade',           state: 'RJ', meteoSlug: 'natividade' },
  'orizania-mg':             { name: 'Orizânia',             state: 'MG', meteoSlug: 'orizania' },
  'divino-mg':               { name: 'Divino',               state: 'MG', meteoSlug: 'divino' },
  'carangola-mg':            { name: 'Carangola',            state: 'MG', meteoSlug: 'carangola' },
  'tombos-mg-jusante':       { name: 'Tombos',               state: 'MG', meteoSlug: 'tombos' },
  'porciuncula-rj':          { name: 'Porciúncula',          state: 'RJ', meteoSlug: 'porciuncula' },
  'itaperuna-rj':            { name: 'Itaperuna',            state: 'RJ', meteoSlug: 'itaperuna' },
  'patrocinio-do-muriae-mg': { name: 'Patrocínio do Muriaé', state: 'MG', meteoSlug: 'patrocinio-do-muriae' },
  'cardoso-moreira-rj':      { name: 'Cardoso Moreira',      state: 'RJ', meteoSlug: 'cardoso-moreira' },
};

function rainColor(mm: number) {
  if (mm === 0) return '#cbd5e1';
  if (mm < 2)   return '#7dd3fc';
  if (mm < 5)   return '#38bdf8';
  if (mm < 15)  return '#0ea5e9';
  if (mm < 30)  return '#f59e0b';
  return '#ef4444';
}

function rainLabel(mm24h: number) {
  if (mm24h === 0) return { text: 'Sem chuva', color: 'text-slate-500', bg: 'bg-slate-100' };
  if (mm24h < 5)   return { text: 'Chuva fraca', color: 'text-sky-700', bg: 'bg-sky-50' };
  if (mm24h < 20)  return { text: 'Chuva moderada', color: 'text-blue-700', bg: 'bg-blue-50' };
  if (mm24h < 50)  return { text: 'Chuva forte', color: 'text-amber-700', bg: 'bg-amber-50' };
  return { text: 'Chuva muito forte', color: 'text-red-700', bg: 'bg-red-50' };
}

function ForecastIcon({ mm, prob }: { mm: number; prob: number }) {
  if (mm > 10 || prob > 70) return <CloudRain className="w-6 h-6 text-blue-500" />;
  if (mm > 2 || prob > 40)  return <CloudDrizzle className="w-6 h-6 text-sky-400" />;
  if (mm > 0 || prob > 20)  return <Cloud className="w-6 h-6 text-slate-400" />;
  return <Sun className="w-6 h-6 text-amber-400" />;
}

function formatHour(ts: number) {
  return new Date(ts).toLocaleTimeString('pt-BR', {
    timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit',
  });
}

function formatDayShort(ts: number) {
  return new Date(ts).toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit',
  });
}

// ---------------------------------------------------------------------------
// Componente: stat card
// ---------------------------------------------------------------------------

function StatCard({
  label, value, unit, sub, accent = false, warning = false,
}: { label: string; value: string; unit: string; sub?: string; accent?: boolean; warning?: boolean }) {
  return (
    <div className={`rounded-xl p-5 flex flex-col gap-1 border ${
      warning ? 'bg-amber-50 border-amber-200' :
      accent  ? 'bg-teal-50 border-teal-200' :
                'bg-white border-slate-200'
    }`}>
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
      <div className="flex items-end gap-1">
        <span className={`text-3xl font-black ${warning ? 'text-amber-700' : accent ? 'text-teal-700' : 'text-slate-800'}`}>
          {value}
        </span>
        <span className={`text-sm font-semibold mb-1 ${warning ? 'text-amber-500' : accent ? 'text-teal-500' : 'text-slate-400'}`}>
          {unit}
        </span>
      </div>
      {sub && <span className="text-xs text-slate-400">{sub}</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Componente: tooltip customizado
// ---------------------------------------------------------------------------

function CustomTooltip({ active, payload, label }: {
  active?: boolean;
  payload?: Array<{ value: number; name: string; payload?: { ts: number } }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  const ts = payload[0]?.payload?.ts;
  const dateStr = ts
    ? new Date(ts).toLocaleDateString('pt-BR', {
        timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit',
      })
    : null;
  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-lg px-3 py-2 text-xs">
      <p className="font-semibold text-slate-700 mb-0.5 capitalize">
        {dateStr ?? label}
      </p>
      <p className="text-slate-400 mb-1">{label}</p>
      {payload.map((p, i) => (
        <p key={i} className="text-slate-600">
          {p.name}: <strong>{Number(p.value).toFixed(1)} mm</strong>
        </p>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Página principal
// ---------------------------------------------------------------------------

export default function ChuvasPage() {
  const [slug, setSlug] = useState('natividade-rj');
  const [period, setPeriod] = useState('48');

  // Lê ?cidade= da URL para permitir link direto do card da página principal
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cidade = params.get('cidade');
    if (cidade && cidade in STATION_MAP) setSlug(cidade);
  }, []);
  // Cache por cidade: nunca mostra dados de outra cidade, retorno instantâneo em cidades já visitadas
  const [fcCache, setFcCache] = useState<Record<string, WeatherForecastResult>>({});
  const [inpeFcCache, setInpeFcCache] = useState<Record<string, CptecForecast>>({});
  const now = useNow();

  const { readings, loading } = useRainfall(slug, Number(period) / 24);
  const { meteoSlug } = STATION_MAP[slug];
  const isSace = !!getSaceStation(slug);
  const { data: saceData } = useSaceSgb(slug);

  useEffect(() => {
    let alive = true;
    function doFetch() {
      getOpenMeteoForecast(meteoSlug).then(d => {
        if (alive) setFcCache(prev => ({ ...prev, [meteoSlug]: d }));
      });
      fetch(`/api/inpe-forecast?slug=${meteoSlug}`)
        .then(r => r.ok ? r.json() : null)
        .then(d => { if (alive && d && !d.error) setInpeFcCache(prev => ({ ...prev, [meteoSlug]: d })); });
    }
    doFetch();
    const timer = setInterval(doFetch, 30 * 60 * 1000);
    return () => { alive = false; clearInterval(timer); };
  }, [meteoSlug]);

  // Dados da cidade ATUAL — null para cidades não carregadas ainda
  const activeFc = fcCache[meteoSlug] ?? null;
  const activeInpeFc = inpeFcCache[meteoSlug] ?? null;

  // Horas passadas do Open-Meteo (ERA5 blend — mais completo que SNIRH ponto único)
  const pastHourly = useMemo(() =>
    activeFc?.hourly.filter(h => h.timestamp <= now) ?? []
  , [activeFc, now]);

  // SACE: agregar leituras de 15min em horários (mm/h)
  const saceHourly = useMemo(() => {
    if (!saceData?.rainfallHistory.length) return [];
    const byHour = new Map<number, number>();
    saceData.rainfallHistory.forEach(r => {
      const hourTs = Math.floor(r.time / 3_600_000) * 3_600_000;
      byHour.set(hourTs, (byHour.get(hourTs) ?? 0) + r.valueCm);
    });
    return Array.from(byHour.entries())
      .map(([ts, mm]) => ({ timestamp: ts, precipitation: Math.round(mm * 10) / 10 }))
      .sort((a, b) => a.timestamp - b.timestamp);
  }, [saceData]);

  // Métricas rápidas — SACE (medido) > Open-Meteo ERA5 > SNIRH
  const acc24h = useMemo(() => {
    if (saceData?.rainfall24hMm != null && saceData.rainfall24hMm > 0)
      return Math.round(saceData.rainfall24hMm * 10) / 10;
    const omSum = pastHourly
      .filter(h => h.timestamp >= now - 86_400_000)
      .reduce((s, h) => s + h.precipitation, 0);
    if (omSum > 0) return Math.round(omSum * 10) / 10;
    return readings.filter(r => r.time >= now - 86_400_000 && r.quality === 'good')
                   .reduce((s, r) => s + r.value, 0);
  }, [saceData, pastHourly, readings, now]);

  const acc1h = useMemo(() => {
    if (saceHourly.length) {
      const saceSum = saceHourly
        .filter(h => h.timestamp >= now - 3_600_000)
        .reduce((s, h) => s + h.precipitation, 0);
      if (saceSum > 0) return Math.round(saceSum * 10) / 10;
    }
    const omSum = pastHourly
      .filter(h => h.timestamp >= now - 3_600_000)
      .reduce((s, h) => s + h.precipitation, 0);
    if (omSum > 0) return Math.round(omSum * 10) / 10;
    return readings.filter(r => r.time >= now - 3_600_000 && r.quality === 'good')
                   .reduce((s, r) => s + r.value, 0);
  }, [saceHourly, pastHourly, readings, now]);

  const lastUpdate = useMemo(() => {
    if (saceData?.lastUpdated) return formatHour(new Date(saceData.lastUpdated).getTime());
    const lastOM = pastHourly[pastHourly.length - 1];
    if (lastOM) return formatHour(lastOM.timestamp);
    const last = readings[readings.length - 1];
    return last ? formatHour(last.time) : null;
  }, [saceData, pastHourly, readings]);

  const label = rainLabel(acc24h);

  // Dados do gráfico: SACE (medido) > Open-Meteo ERA5 > SNIRH; + previsão 24h
  const obsSourceLabel = isSace && saceHourly.length > 0 ? 'SACE/SGB' : 'Open-Meteo ERA5';
  const chartData = useMemo(() => {
    // Observado: SACE quando disponível, senão Open-Meteo ERA5
    const obsItems = saceHourly.length > 0
      ? saceHourly.filter(h => h.timestamp >= now - Number(period) * 3_600_000)
                  .map(h => ({ time: formatHour(h.timestamp), obs: h.precipitation, forecast: null as number | null, ts: h.timestamp }))
      : pastHourly.filter(h => h.timestamp >= now - Number(period) * 3_600_000)
                  .map(h => ({ time: formatHour(h.timestamp), obs: h.precipitation, forecast: null as number | null, ts: h.timestamp }));

    // Fallback: SNIRH se ambos vazios
    const obs = obsItems.length > 0 ? obsItems : readings
      .filter(r => r.quality === 'good')
      .map(r => ({ time: formatHour(r.time), obs: r.value, forecast: null as number | null, ts: r.time }));

    const futureFc = activeFc?.hourly
      .filter(h => h.timestamp > now)
      .slice(0, 24)
      .map(h => ({ time: formatHour(h.timestamp), obs: null as number | null, forecast: h.precipitation, ts: h.timestamp })) ?? [];

    return [...obs, ...futureFc];
  }, [saceHourly, pastHourly, readings, activeFc, now]);

  // Dias da previsão (próximos 7 dias agrupados)
  const dailyForecast = useMemo(() => {
    if (!activeFc) return [];
    const byDay = new Map<string, { precip: number; maxProb: number; ts: number }>();
    activeFc.hourly.filter(h => h.timestamp > now).forEach(h => {
      const key = new Date(h.timestamp).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      const existing = byDay.get(key);
      if (!existing) {
        byDay.set(key, { precip: h.precipitation, maxProb: h.precipitationProbability, ts: h.timestamp });
      } else {
        existing.precip += h.precipitation;
        existing.maxProb = Math.max(existing.maxProb, h.precipitationProbability);
      }
    });
    return Array.from(byDay.entries()).slice(0, 7).map(([, v]) => v);
  }, [activeFc, now]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-7">

      {/* Cabeçalho */}
      <div className="space-y-1 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-2 text-teal-700 text-xs font-bold uppercase tracking-wider">
          <Droplets className="w-4 h-4" />
          <span>Pluviometria & Meteorologia</span>
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Chuvas na Bacia</h1>
        <p className="text-slate-500 text-sm max-w-2xl">
          Volume de chuva observado e previsão para os próximos dias.
        </p>
      </div>

      {/* Selector de cidade — dropdown em mobile, chips em desktop */}
      <div className="sm:hidden relative">
        <MapPin className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-teal-600" />
        <select
          value={slug}
          onChange={e => setSlug(e.target.value)}
          className="w-full border border-slate-200 rounded-xl pl-9 pr-10 py-3 text-sm font-semibold text-slate-700 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-400 appearance-none"
        >
          {Object.entries(STATION_MAP).map(([s, info]) => (
            <option key={s} value={s}>{info.name} — {info.state}</option>
          ))}
        </select>
        <svg className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" viewBox="0 0 20 20" fill="currentColor">
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </div>

      <div className="hidden sm:flex flex-wrap gap-2">
        {Object.entries(STATION_MAP).map(([s, info]) => (
          <button
            key={s}
            onClick={() => setSlug(s)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-semibold transition-colors border ${
              slug === s
                ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:border-teal-400 hover:text-teal-700'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            {info.name}
            <span className={`text-xs ${slug === s ? 'text-teal-200' : 'text-slate-400'}`}>{info.state}</span>
          </button>
        ))}
      </div>

      {/* Métricas principais */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          label="Choveu nas últimas 24h"
          value={loading ? '…' : acc24h.toFixed(1)}
          unit="mm"
          sub={label.text}
          accent={acc24h > 0}
          warning={acc24h >= 30}
        />
        <StatCard
          label="Última hora"
          value={loading ? '…' : acc1h.toFixed(1)}
          unit="mm"
          sub={lastUpdate ? `Atualizado ${lastUpdate}` : 'Sem dados'}
        />
        <StatCard
          label="Previsão próx. 24h"
          value={activeFc ? (activeFc.accumulated.next24h ?? 0).toFixed(1) : '…'}
          unit="mm"
          sub="Open-Meteo"
        />
        <StatCard
          label="Previsão próx. 48h"
          value={activeFc ? (activeFc.accumulated.next48h ?? 0).toFixed(1) : '…'}
          unit="mm"
          sub="Open-Meteo"
        />
      </div>

      {/* Gráfico: observado + previsão */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Chuva Observada + Previsão</h2>
            <p className="text-xs text-slate-400">Barras sólidas = Observado ({obsSourceLabel}) · barras claras = previsão (Open-Meteo)</p>
          </div>
          <div className="flex gap-1">
            {[['24', '24h'], ['48', '48h'], ['168', '7 dias']].map(([v, l]) => (
              <button
                key={v}
                onClick={() => setPeriod(v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  period === v ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        {loading && chartData.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-slate-400 text-sm">
            <Cloud className="w-4 h-4 animate-pulse mr-2" /> Carregando dados…
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-slate-400 gap-2">
            <Cloud className="w-8 h-8" />
            <span className="text-sm">Sem registros no período para esta estação.</span>
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} barGap={1}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis
                  dataKey="time"
                  stroke="#94a3b8"
                  fontSize={10}
                  interval="preserveStartEnd"
                  tickLine={false}
                />
                <YAxis stroke="#94a3b8" fontSize={10} unit=" mm" width={45} tickLine={false} axisLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="obs" name="Observado (ANA)" radius={[3, 3, 0, 0]} maxBarSize={16}>
                  {chartData.map((entry, i) => (
                    <Cell key={i} fill={rainColor(entry.obs ?? 0)} />
                  ))}
                </Bar>
                <Bar dataKey="forecast" name="Previsão" fill="#bae6fd" radius={[3, 3, 0, 0]} maxBarSize={16} opacity={0.85} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Previsão 7 dias — Open-Meteo + CPTEC/INPE unificados */}
      {dailyForecast.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-teal-600" />
              <h2 className="text-base font-bold text-slate-900">Previsão — Próximos 7 dias</h2>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {dailyForecast.map((day, i) => {
              const dateKey = new Date(day.ts).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
              const inpeDay = activeInpeFc?.days.find(d => d.date === dateKey);
              return (
                <div key={i} className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col items-center gap-1.5 text-center shadow-sm">
                  <span className="text-xs font-semibold text-slate-500 capitalize">
                    {formatDayShort(day.ts)}
                  </span>
                  <ForecastIcon mm={day.precip} prob={day.maxProb} />
                  {inpeDay && (
                    <span className="text-xs text-slate-500 leading-tight min-h-[2rem] flex items-center justify-center">
                      {inpeDay.conditionLabel}
                    </span>
                  )}
                  <span className="text-lg font-black text-slate-800">{day.precip.toFixed(0)}</span>
                  <span className="text-xs text-slate-400">mm</span>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                    day.maxProb > 60 ? 'bg-blue-100 text-blue-700' :
                    day.maxProb > 30 ? 'bg-sky-50 text-sky-600' :
                    'bg-slate-100 text-slate-500'
                  }`}>
                    {day.maxProb}% chance
                  </span>
                  {inpeDay && (
                    <div className="flex items-center gap-1 pt-1 border-t border-slate-100 w-full justify-center mt-auto">
                      <span className="text-xs font-bold text-blue-500">{inpeDay.minTemp}°</span>
                      <span className="text-xs text-slate-300">/</span>
                      <span className="text-xs font-bold text-orange-500">{inpeDay.maxTemp}°</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}



    </div>
  );
}
