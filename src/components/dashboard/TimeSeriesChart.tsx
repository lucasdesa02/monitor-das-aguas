'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react';
import { getThresholds } from '@/lib/hydrology/riverThresholds';

interface WaterLevelPoint {
  stationCode: string;
  observedAt: string;
  updatedAt: string;
  valueCm: number;
  quality: 'good' | 'suspect' | 'bad';
  provenance: 'official';
}

interface WaterLevelResponse {
  stationSlug: string;
  stationCode: number;
  source: string;
  hydrologicalStatus: string;
  currentLevelM: number;
  period: { start: string; end: string };
  count: number;
  data: WaterLevelPoint[];
  observedAt: string;
  fetchedAt: string;
  note: string;
  error?: string;
}

interface ChartPoint {
  dateStr: string;
  valueCm: number;
  quality: 'good' | 'suspect' | 'bad';
  iso: string;
}

const PERIOD_TO_DAYS: Record<string, number> = {
  '24h': 1,
  '3d': 3,
  '7d': 7,
  '14d': 14,
  '30d': 30,
};

function formatDate(iso: string, days: number): string {
  const d = new Date(iso);
  if (days <= 1) {
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  }
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });
}

interface Props {
  station?: string;
  stationLabel?: string;
}

export function TimeSeriesChart({ station = 'natividade-rj', stationLabel }: Props) {
  const [period, setPeriod] = useState<'24h' | '3d' | '7d' | '14d' | '30d'>('7d');
  const [data, setData] = useState<WaterLevelResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const days = PERIOD_TO_DAYS[period];
  const thresholds = getThresholds(station);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/water-level/recent?station=${station}&days=${days}`);
      const json = await res.json() as WaterLevelResponse;
      if (!res.ok || json.error) {
        setError(json.error ?? `HTTP ${res.status}`);
        setData(null);
      } else {
        setData(json);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na requisição');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [station, days]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const chartPoints: ChartPoint[] = (data?.data ?? []).map(p => ({
    dateStr: formatDate(p.observedAt, days),
    valueCm: p.valueCm,
    quality: p.quality,
    iso: p.observedAt,
  }));

  const label = stationLabel ?? station.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      {/* Cabeçalho */}
      <div className="bg-slate-900 text-white px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold">Nível do Rio — {label}</h3>
          <p className="text-xs text-teal-300">
            {data
              ? `${data.count} leituras reais · fonte: ${data.source}`
              : loading
              ? 'Carregando dados reais…'
              : 'Dados indisponíveis'}
          </p>
        </div>
        <button
          onClick={fetchData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-700 hover:bg-teal-600 disabled:opacity-50 text-white text-xs font-medium rounded-md transition-colors"
          aria-label="Atualizar dados"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Carregando…' : 'Atualizar'}
        </button>
      </div>

      {/* Legenda cotas */}
      <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <span className="font-semibold text-slate-700">Cotas de referência:</span>
        {thresholds ? (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-1.5 rounded bg-amber-500" /> Atenção ({(thresholds.attention).toFixed(2)}m)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-1.5 rounded bg-orange-600" /> Alerta ({(thresholds.alert).toFixed(2)}m)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-1.5 rounded bg-red-600" /> Transbordamento ({(thresholds.flood).toFixed(2)}m)
            </span>
          </>
        ) : (
          <span className="text-slate-400">Sem cotas cadastradas para esta estação</span>
        )}
        <span className="ml-auto font-medium text-teal-700">
          {data?.observedAt
            ? `Última leitura: ${new Date(data.observedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`
            : ''}
        </span>
      </div>

      {/* Controles de Período */}
      <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Período:</span>
        <div className="flex items-center space-x-1.5">
          {(['24h', '3d', '7d', '14d', '30d'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                period === p
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Estado de erro */}
      {error && !loading && (
        <div className="mx-6 mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <div>
            <strong>Dados indisponíveis:</strong> {error}
            <br />
            <span className="text-red-600">Verifique as credenciais ANA e a conexão com o servidor.</span>
          </div>
        </div>
      )}

      {/* Aviso de dados insuficientes */}
      {!loading && !error && chartPoints.length === 0 && (
        <div className="mx-6 mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>Sem leituras no período selecionado. Tente um intervalo maior ou verifique a disponibilidade da estação.</span>
        </div>
      )}

      {/* Gráfico */}
      <div className="p-6">
        <div className="h-72 w-full">
          {loading ? (
            <div className="h-full flex items-center justify-center text-slate-400 text-sm">
              <RefreshCw className="w-5 h-5 animate-spin mr-2" />
              Buscando dados reais…
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartPoints} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorWater" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="dateStr" stroke="#64748b" fontSize={11} tickLine={false} />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} unit=" cm" domain={['auto', 'auto']} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.5rem',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                  formatter={(val: unknown) => [`${val} cm`, 'Nível (ANA)']}
                  labelStyle={{ color: '#2dd4bf', fontWeight: 'bold', marginBottom: '4px' }}
                />
                <Area
                  type="monotone"
                  dataKey="valueCm"
                  stroke="#0d9488"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorWater)"
                  dot={false}
                  activeDot={{ r: 4 }}
                />
                {thresholds && (
                  <>
                    <ReferenceLine
                      y={thresholds.attention * 100}
                      stroke="#f59e0b"
                      strokeDasharray="3 3"
                      label={{ value: 'Atenção', position: 'insideTopRight', fill: '#f59e0b', fontSize: 10 }}
                    />
                    <ReferenceLine
                      y={thresholds.alert * 100}
                      stroke="#ea580c"
                      strokeDasharray="3 3"
                      label={{ value: 'Alerta', position: 'insideTopRight', fill: '#ea580c', fontSize: 10 }}
                    />
                    <ReferenceLine
                      y={thresholds.flood * 100}
                      stroke="#dc2626"
                      strokeDasharray="5 5"
                      strokeWidth={2}
                      label={{ value: 'Transbordamento', position: 'insideTopRight', fill: '#dc2626', fontSize: 10, fontWeight: 'bold' }}
                    />
                  </>
                )}
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="mt-4 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-3">
          <span>Fonte: ANA HidroWebService — dados telemétricos oficiais</span>
          <span className="font-semibold text-teal-800">Unidade: Centímetros (cm)</span>
        </div>
      </div>
    </div>
  );
}
