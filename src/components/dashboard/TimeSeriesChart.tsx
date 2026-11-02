'use client';

import React, { useState, useMemo } from 'react';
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
import { generateDemoTimeSeries, filterTimeSeries } from '@/data/demo/timeseries';
import { AlertTriangle, Info } from 'lucide-react';
import { getThresholds } from '@/lib/hydrology/riverThresholds';

export function TimeSeriesChart() {
  const [period, setPeriod] = useState<'6h' | '12h' | '24h' | '7d' | '30d'>('24h');

  // Gera dados demonstrativos (memorizados)
  const fullData = useMemo(() => generateDemoTimeSeries(), []);
  const chartData = useMemo(() => filterTimeSeries(fullData, period), [fullData, period]);
  
  // Obter cotas de referência para Natividade-RJ
  const thresholds = getThresholds('natividade-rj');

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      {/* Cabeçalho da seção com identificação permanente */}
      <div className="bg-slate-900 text-white px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold">Exemplo de evolução do nível do rio</h3>
          <p className="text-xs text-teal-300">Visualização interativa de série temporal para testes de interface</p>
        </div>
        <div className="inline-flex items-center space-x-1.5 px-3 py-1.5 bg-amber-500 text-slate-950 font-bold text-xs rounded-md shadow-xs uppercase tracking-wider">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>DADOS SIMULADOS — DEMONSTRAÇÃO</span>
        </div>
      </div>

      {/* Aviso descritivo */}
      <div className="bg-amber-50 border-b border-amber-200/60 px-6 py-3 flex items-start space-x-2 text-xs text-amber-900">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <p>
          <strong>Atenção:</strong> Os números exibidos no gráfico abaixo são totalmente simulados e gerados de maneira determinística. Eles <strong>não</strong> representam medições reais do Rio Carangola ou do Rio Muriaé e não devem ser utilizados para monitoramento ou tomada de decisão.
        </p>
      </div>

      {/* Legenda de indicadores de qualidade e tendência */}
      <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <span className="font-semibold text-slate-700">Indicadores de qualidade (dados reais):</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-teal-600" aria-hidden="true" /> Boa qualidade (ANA: status 0)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-amber-600" aria-hidden="true" /> Suspeita (ANA: status 1)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-red-600" aria-hidden="true" /> Ruim (ANA: status 2)
        </span>
        <span className="inline-flex items-center gap-1.5 ml-2">
          <span className="font-medium">↗ Subindo</span> / <span className="font-medium">↘ Descendo</span> / <span className="font-medium">→ Estável</span>
        </span>
      </div>

      {/* Controles de Período */}
      <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Período de Exibição:</span>
        <div className="flex items-center space-x-1.5">
          {(['6h', '12h', '24h', '7d', '30d'] as const).map((p) => (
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

      {/* Gráfico Recharts */}
      <div className="p-6">
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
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
                formatter={(val) => [`${val ?? '—'} cm`, 'Nível Demonstrativo']}
                labelStyle={{ color: '#2dd4bf', fontWeight: 'bold', marginBottom: '4px' }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#0d9488"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#colorValue)"
              />
              {/* Linhas de referência das cotas */}
              {thresholds && (
                <>
                  <ReferenceLine 
                    y={thresholds.attention * 100} 
                    stroke="#f59e0b" 
                    strokeDasharray="3 3" 
                    label={{ value: 'Atenção', position: 'right', fill: '#f59e0b', fontSize: 10 }}
                  />
                  <ReferenceLine 
                    y={thresholds.alert * 100} 
                    stroke="#ea580c" 
                    strokeDasharray="3 3" 
                    label={{ value: 'Alerta', position: 'right', fill: '#ea580c', fontSize: 10 }}
                  />
                  <ReferenceLine 
                    y={thresholds.flood * 100} 
                    stroke="#dc2626" 
                    strokeDasharray="5 5" 
                    strokeWidth={2}
                    label={{ value: 'Transbordamento (INEA)', position: 'right', fill: '#dc2626', fontSize: 10, fontWeight: 'bold' }}
                  />
                </>
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-4 flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-3">
          <span>Eixo horizontal: Horários relativos ao fim da série demonstrativa</span>
          <span className="font-semibold text-teal-800">Unidade: Centímetros (cm)</span>
        </div>
      </div>
    </div>
  );
}
