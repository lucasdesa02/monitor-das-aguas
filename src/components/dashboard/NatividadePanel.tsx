'use client';

import React from 'react';
import { AlertCircle, MapPin, Waves, Calendar, Info, TrendingUp, TrendingDown, Minus, CheckCircle2, Clock } from 'lucide-react';
import { useWaterLevel } from '@/lib/hooks/useWaterLevel';
import { useNow } from '@/lib/hooks/useNow';
import { CurrentReading } from '@/lib/hydrology/currentMonitoring';
import { distanceToFlood, getThresholds } from '@/lib/hydrology/riverThresholds';

interface ReadingWithTrend extends CurrentReading {
  trend?: 'rising' | 'falling' | 'stable';
}

// Mapeamento de status hidrológico para exibição
const HYDROLOGICAL_STATUS_LABELS: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  normal: { label: 'Normal', color: 'bg-teal-500', icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
  attention: { label: 'Atenção', color: 'bg-amber-500', icon: <AlertCircle className="w-3.5 h-3.5" /> },
  alert: { label: 'Alerta', color: 'bg-orange-500', icon: <AlertCircle className="w-3.5 h-3.5" /> },
  critical: { label: 'Crítico', color: 'bg-red-500', icon: <AlertCircle className="w-3.5 h-3.5" /> },
  unknown: { label: 'Indefinido', color: 'bg-slate-500', icon: <AlertCircle className="w-3.5 h-3.5" /> },
};

const getOperationalStatus = (loading: boolean, error: string | null, latest: ReadingWithTrend | undefined, sourceInfo: { source: string } | null) => {
  if (loading) return { label: 'Carregando...', color: 'bg-slate-500', icon: null, status: 'loading' as const };
  if (error) return { label: 'Erro na conexão', color: 'bg-red-500', icon: <AlertCircle className="w-3.5 h-3.5" />, status: 'error' as const };
  if (!latest) return { label: 'Sem dados atuais', color: 'bg-amber-500', icon: <AlertCircle className="w-3.5 h-3.5" />, status: 'no_data' as const };
  return { label: `Operacional (${sourceInfo?.source || 'INEA'})`, color: 'bg-teal-500', icon: <CheckCircle2 className="w-3.5 h-3.5" />, status: 'operational' as const };
};

const getHydrologicalStatus = (hydrologicalStatus?: 'normal' | 'attention' | 'alert' | 'critical' | 'unknown') => {
  const status = hydrologicalStatus || 'unknown';
  return HYDROLOGICAL_STATUS_LABELS[status] || HYDROLOGICAL_STATUS_LABELS.unknown;
};

export function NatividadePanel() {
  const { readings, loading, error, sourceInfo } = useWaterLevel('natividade-rj', 7);
  const latest = readings[readings.length - 1] as ReadingWithTrend | undefined;
  const now = useNow(); // Atualiza a cada 30s
  
  // Calculate 1h variation if we have enough data
  // We compute based on latest timestamp minus 1h rather than Date.now() to be deterministic
  const variation = React.useMemo(() => {
    if (!latest || readings.length <= 1 || !latest.time) return null;
    const oneHourAgo = latest.time - 3600000;
    const prevReading = readings.find(r => r.time <= oneHourAgo && r.quality === 'good');
    if (latest.value !== null && prevReading && prevReading.value !== null) {
      return latest.value - prevReading.value;
    }
    return null;
  }, [latest, readings]);

  // Estado operacional da estação
  const operationalStatus = getOperationalStatus(loading, error, latest, sourceInfo);
  
  // Situação hidrológica informada pelo INEA
  const hydrologicalStatus = getHydrologicalStatus(sourceInfo?.hydrologicalStatus);
  
  // Obter cotas de referência e calcular distância até inundação
  const thresholds = getThresholds('natividade-rj');
  const distanceToFloodLevel = latest?.value !== null && latest?.value !== undefined
    ? distanceToFlood(latest.value, 'natividade-rj')
    : null;

  // Calcular idade da medição e selo de alerta
  const getDataAgeInfo = () => {
    if (!sourceInfo?.observedAt || !now) return null;
    const observedTime = new Date(sourceInfo.observedAt).getTime();
    const ageMinutes = Math.floor((now - observedTime) / 60000);
    
    if (ageMinutes < 0) return null; // Não exibir idade negativa
    
    if (ageMinutes > 120) {
      return { 
        ageMinutes, 
        badge: 'critical',
        label: 'Sem leitura recente: não use como sinal de segurança',
        color: 'bg-red-100 text-red-800 border-red-300'
      };
    }
    if (ageMinutes > 30) {
      return { 
        ageMinutes, 
        badge: 'warning',
        label: 'Dados atrasados',
        color: 'bg-yellow-100 text-yellow-800 border-yellow-300'
      };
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

  const getTrendIcon = (trend?: 'rising' | 'falling' | 'stable') => {
    switch (trend) {
      case 'rising': return <TrendingUp className="w-4 h-4 text-red-600" />;
      case 'falling': return <TrendingDown className="w-4 h-4 text-teal-600" />;
      default: return <Minus className="w-4 h-4 text-slate-500" />;
    }
  };

  const getQualityLabel = (quality: string) => {
    switch (quality) {
      case 'good': return <span className="inline-flex items-center gap-1 text-teal-700 font-medium"><span className="w-2 h-2 rounded-full bg-teal-600" /> Boa qualidade</span>;
      case 'suspect': return <span className="inline-flex items-center gap-1 text-amber-700 font-medium"><span className="w-2 h-2 rounded-full bg-amber-600" /> Suspeita</span>;
      case 'bad': return <span className="inline-flex items-center gap-1 text-red-700 font-medium"><span className="w-2 h-2 rounded-full bg-red-600" /> Ruim</span>;
      default: return <span className="text-slate-500">Desconhecida</span>;
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
      <div className="bg-slate-900 text-white px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-teal-600 rounded-lg">
            <Waves className="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 className="text-lg font-bold">Situação de Natividade</h2>
            <p className="text-xs text-teal-300">Município prioritário • Rio Carangola</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 mt-3 sm:mt-0">
          {/* Estado Operacional da Estação */}
          <div className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-white text-xs font-medium ${operationalStatus.color}`}>
            {operationalStatus.icon && <span>{operationalStatus.icon}</span>}
            <span>{operationalStatus.label}</span>
          </div>
          {/* Situação Hidrológica INEA */}
          <div className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-white text-xs font-medium ${hydrologicalStatus.color}`}>
            {hydrologicalStatus.icon}
            <span>Hidrológico: {hydrologicalStatus.label}</span>
          </div>
        </div>
      </div>

      <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 bg-slate-50/50">
        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block mb-1">Município / Rio</span>
          <div className="flex items-center space-x-1.5 text-slate-900 font-semibold text-base">
            <MapPin className="w-4 h-4 text-teal-600" />
            <span>Natividade/RJ • Carangola</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block mb-1">Nível Atual</span>
          {loading ? (
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 border-2 border-teal-400 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : latest && latest.value !== null ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">{latest.value.toFixed(1)} cm</span>
                {latest.trend && getTrendIcon(latest.trend)}
              </div>
              {sourceInfo?.observedAt && (() => {
                const formatted = formatObservedTime(sourceInfo.observedAt);
                return (
                  <div className="mt-2 space-y-1">
                    <p className="text-sm font-semibold text-slate-700 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Medido às {formatted.time} de {formatted.date}
                      {dataAge && dataAge.ageMinutes > 0 && (
                        <span className="text-slate-500 font-normal"> (há {dataAge.ageMinutes} min)</span>
                      )}
                    </p>
                    {dataAge?.badge && (
                      <div className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold border ${dataAge.color}`}>
                        <AlertCircle className="w-3 h-3" />
                        {dataAge.label}
                      </div>
                    )}
                  </div>
                );
              })()}
              <p className="text-xs text-slate-500 mt-1">
                Qualidade: {getQualityLabel(latest.quality)}
              </p>
            </>
          ) : (
            <>
              <span className="text-2xl font-bold text-slate-700">—</span>
              <span className="text-xs text-slate-400 block mt-0.5">Sem medição em tempo real</span>
              {dataAge?.badge && (
                <div className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold border mt-2 ${dataAge.color}`}>
                  <AlertCircle className="w-3 h-3" />
                  {dataAge.label}
                </div>
              )}
            </>
          )}
        </div>

        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block mb-1">Variação 1h</span>
          {loading ? (
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 border-2 border-teal-400 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : variation !== null ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className={`text-2xl font-bold ${variation > 0 ? 'text-red-600' : variation < 0 ? 'text-teal-600' : 'text-slate-700'}`}>
                  {variation > 0 ? '+' : ''}{variation.toFixed(1)} cm
                </span>
                <span className="text-xs text-slate-500">
                  {variation > 0 ? '↗ Subida' : variation < 0 ? '↘ Descida' : '→ Estável'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">Comparado a ~1h atrás</p>
            </>
          ) : latest ? (
            <span className="text-2xl font-bold text-slate-700">—</span>
          ) : (
            <span className="text-2xl font-bold text-slate-700">—</span>
          )}
        </div>

        <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs">
          <span className="text-xs font-medium text-slate-500 block mb-1">Origem & Verificação</span>
          <div className="text-sm font-semibold text-slate-800">
            {sourceInfo?.source || 'ANA HidroWebService'}
          </div>
          {sourceInfo?.fetchedAt && (() => {
            const formatted = formatObservedTime(sourceInfo.fetchedAt);
            return (
              <div className="text-xs text-slate-400 flex items-center space-x-1 mt-1">
                <Calendar className="w-3 h-3" />
                <span>Verificado às {formatted.time}</span>
              </div>
            );
          })()}
          {sourceInfo?.hydrologicalStatus && (
            <div className="mt-2 p-2 bg-slate-50 rounded text-xs">
              <span className="font-medium text-slate-700">Situação Hidrológica (INEA): </span>
              <span className={`font-semibold capitalize ${hydrologicalStatus.color.replace('bg-', 'text-').replace('-500', '-700')}`}>
                {hydrologicalStatus.label}
              </span>
            </div>
          )}
        </div>
        
        {thresholds && distanceToFloodLevel !== null && (
          <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-xs">
            <span className="text-xs font-medium text-slate-500 block mb-1">Distância até Transbordamento (INEA)</span>
            <div className="flex items-baseline gap-2">
              <span className={`text-2xl font-bold ${
                distanceToFloodLevel <= 0 
                  ? 'text-red-600' 
                  : distanceToFloodLevel < 0.5 
                    ? 'text-orange-600' 
                    : 'text-slate-700'
              }`}>
                {distanceToFloodLevel > 0 ? `${distanceToFloodLevel.toFixed(2)} m` : 'Ultrapassada'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {thresholds.note}
            </p>
          </div>
        )}
      </div>

      <div className="px-6 py-3 bg-blue-50 border-t border-blue-200/60 flex items-start space-x-2 text-xs text-blue-900">
        <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
        <p>
          <strong>Cotas de Referência:</strong> Cotas divulgadas oficialmente. Alguns pontos da cidade alagam antes.
          {thresholds && (
            <span className="block mt-1">
              Fonte: {thresholds.source}
            </span>
          )}
        </p>
      </div>

      <div className="px-6 py-3 bg-amber-50 border-t border-amber-200/60 flex items-start space-x-2 text-xs text-amber-900">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <p>
          <strong>Aviso de Segurança:</strong> A ausência de dados atuais não indica estabilidade, segurança ou ausência de risco na região. 
          {sourceInfo ? 'Dados oficiais da ANA HidroWebService (telemetria). ' : ''}
          Qualidade: verde=boa (consistência ANA), âmbar=suspeita, vermelho=ruim.
        </p>
      </div>
    </div>
  );
}
