'use client';

import React from 'react';
import { useAllPriorityWaterLevels } from '@/lib/hooks/useWaterLevel';
import { useNow } from '@/lib/hooks/useNow';
import { Waves, TrendingUp, CloudRain, MapPin, CheckCircle2, AlertCircle, TrendingDown, Minus, Clock } from 'lucide-react';
import { variation } from '@/lib/hydrology/currentMonitoring';

// Mapeamento de status hidrológico para exibição
const HYDROLOGICAL_STATUS_LABELS: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  normal: { label: 'Normal', color: 'bg-teal-500', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  attention: { label: 'Atenção', color: 'bg-amber-500', icon: <AlertCircle className="w-3.5 h-3.5" /> },
  alert: { label: 'Alerta', color: 'bg-orange-500', icon: <AlertCircle className="w-3.5 h-3.5" /> },
  critical: { label: 'Crítico', color: 'bg-red-500', icon: <AlertCircle className="w-3.5 h-3.5" /> },
  unknown: { label: 'Indefinido', color: 'bg-slate-500', icon: <AlertCircle className="w-3.5 h-3.5" /> },
};

const getHydrologicalStatus = (hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown') => {
  const status = hydrologicalStatus || 'unknown';
  return HYDROLOGICAL_STATUS_LABELS[status] || HYDROLOGICAL_STATUS_LABELS.unknown;
};

export function IndicatorsGrid() {
  const { readings, loading, sources } = useAllPriorityWaterLevels(7);
  const natividadeReadings = readings['natividade-rj'] || [];
  const latest = natividadeReadings[natividadeReadings.length - 1];
  const sourceInfo = sources['natividade-rj'];
  const now = useNow(); // Atualiza a cada 30s
  
  // Situação hidrológica informada pelo INEA
  const hydrologicalStatus = getHydrologicalStatus(sourceInfo?.hydrologicalStatus);

  // Calculate variations
  const var1h = variation(natividadeReadings, 1, null);
  const var24h = variation(natividadeReadings, 24, null);

  // Calcular idade da medição e selo de alerta
  const getDataAgeInfo = () => {
    if (!sourceInfo?.observedAt || !now) return null;
    const observedTime = new Date(sourceInfo.observedAt).getTime();
    const ageMinutes = Math.floor((now - observedTime) / 60000);
    
    if (ageMinutes < 0) return null; // Não exibir idade negativa
    
    if (ageMinutes > 120) {
      return { ageMinutes, badge: 'critical', label: 'Sem leitura recente: não use como sinal de segurança', color: 'bg-red-100 text-red-800 border-red-300' };
    }
    if (ageMinutes > 30) {
      return { ageMinutes, badge: 'warning', label: 'Dados atrasados', color: 'bg-yellow-100 text-yellow-800 border-yellow-300' };
    }
    return { ageMinutes, badge: null, label: null, color: null };
  };

  const dataAge = getDataAgeInfo();

  const formatObservedTime = (isoString: string) => {
    const date = new Date(isoString);
    return {
      time: date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      date: date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    };
  };

  const getTrendIcon = (delta: number | null | undefined) => {
    if (delta === null || delta === undefined) return <Minus className="w-4 h-4 text-slate-500" />;
    if (delta > 0) return <TrendingUp className="w-4 h-4 text-red-600" />;
    if (delta < 0) return <TrendingDown className="w-4 h-4 text-teal-600" />;
    return <Minus className="w-4 h-4 text-slate-500" />;
  };

  const getTrendLabel = (delta: number | null | undefined) => {
    if (delta === null || delta === undefined) return 'Não calculável';
    if (delta > 0) return 'Subindo';
    if (delta < 0) return 'Descendo';
    return 'Estável';
  };

  const getTrendColor = (delta: number | null | undefined) => {
    if (delta === null || delta === undefined) return 'text-slate-700';
    if (delta > 0) return 'text-red-600';
    if (delta < 0) return 'text-teal-600';
    return 'text-slate-700';
  };



  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {/* 1. Nível do Rio (Natividade) */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Nível do Rio (Natividade)</span>
          <div className="p-2 bg-slate-100 rounded-lg text-slate-600">
            <Waves className="w-5 h-5 text-teal-600" />
          </div>
        </div>
        <div>
          {loading ? (
            <div className="text-2xl font-semibold text-slate-500 animate-pulse">Carregando...</div>
          ) : latest && latest.value !== null ? (
            <>
              <div className="text-3xl font-extrabold text-slate-900">{latest.value.toFixed(1)} cm</div>
              {sourceInfo?.observedAt && (() => {
                const formatted = formatObservedTime(sourceInfo.observedAt);
                return (
                  <div className="mt-2 space-y-1">
                    <p className="text-xs text-slate-600 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Medido às {formatted.time} de {formatted.date}
                      {dataAge && dataAge.ageMinutes > 0 && (
                        <span className="text-slate-500"> (há {dataAge.ageMinutes} min)</span>
                      )}
                    </p>
                    {dataAge?.badge && (
                      <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold border ${dataAge.color}`}>
                        <AlertCircle className="w-3 h-3" />
                        {dataAge.label}
                      </div>
                    )}
                  </div>
                );
              })()}
            </>
          ) : (
            <>
              <div className="text-3xl font-extrabold text-slate-700">—</div>
              <p className="text-xs text-slate-500 mt-1">Sem leitura em tempo real</p>
              {dataAge?.badge && (
                <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold border mt-1 ${dataAge.color}`}>
                  <AlertCircle className="w-3 h-3" />
                  {dataAge.label}
                </div>
              )}
            </>
          )}
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Fonte:</span>
            <span className="font-medium text-slate-700">{sourceInfo?.source || 'ANA HidroWeb'}</span>
          </div>
          {sourceInfo?.fetchedAt && (
            <div className="text-xs text-slate-400">
              Verificado às {formatObservedTime(sourceInfo.fetchedAt).time}
            </div>
          )}
        </div>
      </div>

      {/* 2. Variação em 1 hora */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Variação (1 Hora)</span>
          <div className="p-2 bg-slate-100 rounded-lg text-slate-600">
            {getTrendIcon(var1h?.delta ?? null)}
          </div>
        </div>
        <div>
          <div className={`text-3xl font-extrabold ${getTrendColor(var1h?.delta ?? null)}`}>
            {var1h?.delta !== null && var1h?.delta !== undefined ? `${var1h.delta > 0 ? '+' : ''}${var1h.delta.toFixed(1)} cm` : '—'}
          </div>
          <p className="text-xs text-slate-500 mt-1">{getTrendLabel(var1h?.delta ?? null)}</p>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>Taxa horária:</span>
          <span className={getTrendColor(var1h?.rate ?? null)}>
            {var1h?.rate !== null && var1h?.rate !== undefined ? `${var1h.rate > 0 ? '+' : ''}${var1h.rate.toFixed(1)} cm/h` : '—'}
          </span>
        </div>
      </div>

      {/* 3. Variação em 24 horas */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Variação (24 Horas)</span>
          <div className="p-2 bg-slate-100 rounded-lg text-slate-600">
            {getTrendIcon(var24h?.delta ?? null)}
          </div>
        </div>
        <div>
          <div className={`text-3xl font-extrabold ${getTrendColor(var24h?.delta ?? null)}`}>
            {var24h?.delta !== null && var24h?.delta !== undefined ? `${var24h.delta > 0 ? '+' : ''}${var24h.delta.toFixed(1)} cm` : '—'}
          </div>
          <p className="text-xs text-slate-500 mt-1">{getTrendLabel(var24h?.delta ?? null)}</p>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>Tendência:</span>
          <span className={getTrendColor(var24h?.delta ?? null)}>{var24h?.trend || 'Não calculável'}</span>
        </div>
      </div>

      {/* 4. Chuva observada - ainda não disponível */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Chuva Observada</span>
          <div className="p-2 bg-slate-100 rounded-lg text-slate-600">
            <CloudRain className="w-5 h-5 text-teal-600" />
          </div>
        </div>
        <div>
          <div className="text-3xl font-extrabold text-slate-700">—</div>
          <p className="text-xs text-slate-500 mt-1">Pluviômetros não integrados</p>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>Acumulado 24h:</span>
          <span className="text-slate-400">—</span>
        </div>
      </div>

      {/* 5. Número de estações cadastradas */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Estações Cadastradas</span>
          <div className="p-2 bg-slate-100 rounded-lg text-slate-600">
            <MapPin className="w-5 h-5 text-teal-600" />
          </div>
        </div>
        <div>
          <div className="text-3xl font-extrabold text-slate-900">6</div>
          <p className="text-xs text-slate-500 mt-1">Bacia dos rios Carangola e Muriaé</p>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>Referência preliminar:</span>
          <span className="text-teal-700 font-medium">Mapeadas</span>
        </div>
      </div>

      {/* 6. Estações com leituras recentes */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Leituras Operacionais</span>
          <div className="p-2 bg-slate-100 rounded-lg text-slate-600">
            <CheckCircle2 className="w-5 h-5 text-teal-600" />
          </div>
        </div>
        <div>
          <div className="text-3xl font-extrabold text-slate-900">
            {Object.values(readings).filter(r => r.length > 0).length}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {Object.values(readings).filter(r => r.length > 0).length} de {Object.keys(readings).length} com dados
          </p>
        </div>
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>Estado operacional:</span>
          {Object.values(readings).some(r => r.length > 0) ? (
            <span className="text-teal-600 font-medium">Parcial</span>
          ) : (
            <span className="text-amber-600 font-medium">Pendente</span>
          )}
        </div>
      </div>
    </div>
  );
}
