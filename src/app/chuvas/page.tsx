'use client';
import React, { useState, useEffect, useMemo } from 'react';
import {
  Droplets, CloudRain, Cloud, Sun, CloudDrizzle,
  MapPin, RefreshCw, ShieldAlert, TrendingUp, Clock, Thermometer,
} from 'lucide-react';
import { MUNICIPIOS_METEO, WeatherForecastResult, getOpenMeteoForecast } from '@/lib/services/openMeteoService';
import { CptecForecast } from '@/lib/services/cptecService';
import { useRainfall } from '@/lib/hooks/useWaterLevel';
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

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number; name: string }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-lg px-3 py-2 text-xs">
      <p className="font-semibold text-slate-700 mb-1">{label}</p>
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
  const [fc, setFc] = useState<WeatherForecastResult | null>(null);
  const [fcLoading, setFcLoading] = useState(true);
  const [inpeFc, setInpeFc] = useState<CptecForecast | null>(null);
  const now = useNow();

  const { readings, loading, refetch } = useRainfall(slug, Number(period) / 24);
  const { meteoSlug } = STATION_MAP[slug];

  useEffect(() => {
    let alive = true;
    setFcLoading(true);
    setInpeFc(null);
    getOpenMeteoForecast(meteoSlug).then(d => { if (alive) { setFc(d); setFcLoading(false); } });
    fetch(`/api/inpe-forecast?slug=${meteoSlug}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (alive && d && !d.error) setInpeFc(d); });
    return () => { alive = false; };
  }, [meteoSlug]);

  // Horas passadas do Open-Meteo (ERA5 blend — mais completo que SNIRH ponto único)
  const pastHourly = useMemo(() =>
    fc?.hourly.filter(h => h.timestamp <= now) ?? []
  , [fc, now]);

  // Métricas rápidas — usa Open-Meteo passado como principal; SNIRH como fallback
  const acc24h = useMemo(() => {
    const omSum = pastHourly
      .filter(h => h.timestamp >= now - 86_400_000)
      .reduce((s, h) => s + h.precipitation, 0);
    if (omSum > 0) return Math.round(omSum * 10) / 10;
    return readings.filter(r => r.time >= now - 86_400_000 && r.quality === 'good')
                   .reduce((s, r) => s + r.value, 0);
  }, [pastHourly, readings, now]);

  const acc1h = useMemo(() => {
    const omSum = pastHourly
      .filter(h => h.timestamp >= now - 3_600_000)
      .reduce((s, h) => s + h.precipitation, 0);
    if (omSum > 0) return Math.round(omSum * 10) / 10;
    return readings.filter(r => r.time >= now - 3_600_000 && r.quality === 'good')
                   .reduce((s, r) => s + r.value, 0);
  }, [pastHourly, readings, now]);

  const lastUpdate = useMemo(() => {
    const lastOM = pastHourly[pastHourly.length - 1];
    if (lastOM) return formatHour(lastOM.timestamp);
    const last = readings[readings.length - 1];
    return last ? formatHour(last.time) : null;
  }, [pastHourly, readings]);

  const label = rainLabel(acc24h);

  // Dados do gráfico: observado (últimas 48h via Open-Meteo) + previsão (próximas 24h)
  const chartData = useMemo(() => {
    const obsOM = pastHourly
      .filter(h => h.timestamp >= now - 48 * 3_600_000)
      .map(h => ({
        time: formatHour(h.timestamp),
        obs: h.precipitation,
        forecast: null as number | null,
        ts: h.timestamp,
      }));

    // fallback para SNIRH se Open-Meteo ainda não carregou
    const obs = obsOM.length > 0 ? obsOM : readings
      .filter(r => r.quality === 'good')
      .map(r => ({
        time: formatHour(r.time),
        obs: r.value,
        forecast: null as number | null,
        ts: r.time,
      }));

    const futureFc = fc?.hourly
      .filter(h => h.timestamp > now)
      .slice(0, 24)
      .map(h => ({
        time: formatHour(h.timestamp),
        obs: null as number | null,
        forecast: h.precipitation,
        ts: h.timestamp,
      })) || [];

    return [...obs, ...futureFc];
  }, [pastHourly, readings, fc, now]);

  // Dias da previsão (próximos 7 dias agrupados)
  const dailyForecast = useMemo(() => {
    if (!fc) return [];
    const byDay = new Map<string, { precip: number; maxProb: number; ts: number }>();
    fc.hourly.filter(h => h.timestamp > now).forEach(h => {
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
  }, [fc, now]);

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
          Volume observado (ANA) e previsão para os próximos dias (Open-Meteo).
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
          value={fcLoading ? '…' : (fc?.accumulated.next24h ?? 0).toFixed(1)}
          unit="mm"
          sub="Open-Meteo"
        />
        <StatCard
          label="Previsão próx. 48h"
          value={fcLoading ? '…' : (fc?.accumulated.next48h ?? 0).toFixed(1)}
          unit="mm"
          sub="Open-Meteo"
        />
      </div>

      {/* Gráfico: observado + previsão */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Chuva Observada + Previsão</h2>
            <p className="text-xs text-slate-400">Barras sólidas = Observado (Open-Meteo ERA5) · barras claras = previsão</p>
          </div>
          <div className="flex items-center gap-2">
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
            <button
              onClick={refetch}
              disabled={loading}
              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
              title="Atualizar"
            >
              <RefreshCw className={`w-4 h-4 text-teal-600 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {loading && chartData.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-slate-400 text-sm">
            <RefreshCw className="w-4 h-4 animate-spin mr-2" /> Carregando dados…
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

      {/* Previsão 7 dias */}
      {dailyForecast.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-teal-600" />
            <h2 className="text-base font-bold text-slate-900">Previsão — Próximos 7 dias</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {dailyForecast.map((day, i) => (
              <div key={i} className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col items-center gap-1.5 text-center shadow-sm">
                <span className="text-xs font-semibold text-slate-500 capitalize">
                  {formatDayShort(day.ts)}
                </span>
                <ForecastIcon mm={day.precip} prob={day.maxProb} />
                <span className="text-lg font-black text-slate-800">{day.precip.toFixed(0)}</span>
                <span className="text-xs text-slate-400">mm</span>
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                  day.maxProb > 60 ? 'bg-blue-100 text-blue-700' :
                  day.maxProb > 30 ? 'bg-sky-50 text-sky-600' :
                  'bg-slate-100 text-slate-500'
                }`}>
                  {day.maxProb}% chance
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Previsão CPTEC/INPE */}
      {inpeFc && inpeFc.days.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Thermometer className="w-4 h-4 text-orange-500" />
              <h2 className="text-base font-bold text-slate-900">Condição do Tempo — CPTEC/INPE</h2>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-green-50 text-green-700 border border-green-200">
              Fonte Oficial Brasileira
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {inpeFc.days.map((day, i) => {
              const dateLabel = new Date(day.date + 'T12:00:00').toLocaleDateString('pt-BR', {
                timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit',
              });
              return (
                <div key={i} className={`bg-white rounded-xl border p-3 flex flex-col items-center gap-1 text-center shadow-sm ${
                  day.conditionRain ? 'border-blue-200' : 'border-slate-200'
                }`}>
                  <span className="text-xs font-semibold text-slate-500 capitalize">{dateLabel}</span>
                  <span className="text-xl mt-0.5">
                    {day.conditionRain
                      ? (day.condition === 't' ? '⛈️' : day.condition.startsWith('cv') ? '🌦️' : '🌧️')
                      : (day.condition === 'cl' || day.condition === 'ps' ? '☀️' : day.condition === 'nv' ? '🌫️' : '⛅')}
                  </span>
                  <span className="text-xs text-slate-600 font-medium leading-tight">{day.conditionLabel}</span>
                  <div className="flex items-center gap-1 mt-auto pt-1">
                    <span className="text-xs font-bold text-blue-600">{day.minTemp}°</span>
                    <span className="text-xs text-slate-300">/</span>
                    <span className="text-xs font-bold text-orange-500">{day.maxTemp}°</span>
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-slate-400">
            Condição qualitativa por município · Atualização diária · Crédito obrigatório: CPTEC/INPE · Uso não-comercial
          </p>
        </div>
      )}

      {/* Rodapé informativo */}
      <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-slate-100 text-xs text-slate-400">
        <div className="flex items-start gap-1.5">
          <Clock className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>Dados observados: ANA HidroWebService (telemetria oficial, atualização horária).</span>
        </div>
        <div className="flex items-start gap-1.5">
          <CloudRain className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>Previsão: Open-Meteo (CC BY 4.0). Horários de Brasília.</span>
        </div>
        <div className="flex items-start gap-1.5 sm:ml-auto">
          <ShieldAlert className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-500" />
          <span className="text-amber-600">Não substitui alertas oficiais da Defesa Civil.</span>
        </div>
      </div>

    </div>
  );
}
