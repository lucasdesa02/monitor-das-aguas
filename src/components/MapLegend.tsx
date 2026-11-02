'use client';

import React from 'react';
import { getSeverityColor, type FloodSeverity } from '@/lib/floodSeverity';

interface MapLegendProps {
  showAlta: boolean;
  showMedia: boolean;
  showBaixa: boolean;
  onToggleAlta: () => void;
  onToggleMedia: () => void;
  onToggleBaixa: () => void;
  showNatividade?: boolean;
  onToggleNatividade?: () => void;
  floodEventCount?: number;
}

export function MapLegend({
  showAlta,
  showMedia,
  showBaixa,
  onToggleAlta,
  onToggleMedia,
  onToggleBaixa,
  showNatividade = false,
  onToggleNatividade,
  floodEventCount = 0,
}: MapLegendProps) {
  const legendItems = [
    {
      id: 'alta',
      label: 'Alta (Cota ≥ 100m)',
      color: getSeverityColor('Alta' as FloodSeverity),
      enabled: showAlta,
      onToggle: onToggleAlta,
    },
    {
      id: 'media',
      label: 'Média (Cota 50-100m)',
      color: getSeverityColor('Média' as FloodSeverity),
      enabled: showMedia,
      onToggle: onToggleMedia,
    },
    {
      id: 'baixa',
      label: 'Baixa (Cota < 50m)',
      color: getSeverityColor('Baixa' as FloodSeverity),
      enabled: showBaixa,
      onToggle: onToggleBaixa,
    },
  ];

  return (
    <div className="bg-white/95 dark:bg-slate-800/95 backdrop-blur-sm rounded-lg shadow-lg border border-slate-200 dark:border-slate-700 p-3 w-full max-w-xs">
      <div className="flex items-center justify-between mb-3">
        <h4 className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
          <svg className="w-4 h-4 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          Suscetibilidade a Inundações
        </h4>
      </div>
      
      <div className="space-y-2">
        {legendItems.map(item => (
          <label
            key={item.id}
            className={`flex items-center gap-2 cursor-pointer group transition-opacity ${
              item.enabled ? 'opacity-100' : 'opacity-50'
            }`}
          >
            <input
              type="checkbox"
              checked={item.enabled}
              onChange={item.onToggle}
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-teal-600 focus:ring-teal-500 dark:focus:ring-teal-400 bg-white dark:bg-slate-700"
              aria-label={item.label}
            />
            <span
              className="w-5 h-5 rounded border flex-shrink-0"
              style={{
                backgroundColor: item.color + '40',
                borderColor: item.color,
              }}
              aria-hidden="true"
            />
            <span className="text-sm text-slate-700 dark:text-slate-300 font-medium truncate flex-1 min-w-0">
              {item.label}
            </span>
          </label>
        ))}

        {showNatividade && onToggleNatividade && (
          <label
            className="flex items-center gap-2 cursor-pointer group transition-opacity"
          >
            <input
              type="checkbox"
              checked={showNatividade}
              onChange={onToggleNatividade}
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-red-600 focus:ring-red-500 dark:focus:ring-red-400 bg-white dark:bg-slate-700"
              aria-label="Extensão real de inundação - Natividade 1979"
            />
            <span
              className="w-5 h-5 rounded border flex-shrink-0"
              style={{
                backgroundColor: '#ef444440',
                borderColor: '#ef4444',
                borderStyle: 'dashed',
              }}
              aria-hidden="true"
            />
            <span className="text-sm text-slate-700 dark:text-slate-300 font-medium truncate flex-1 min-w-0">
              🌊 Extensão Real - Natividade 1979 (CEMADEN/IBGE)
            </span>
          </label>
        )}

        {floodEventCount > 0 && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
            {floodEventCount} evento(s) de inundação disponíveis
          </div>
        )}
      </div>
    </div>
  );
}