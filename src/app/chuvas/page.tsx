'use client';
import React, { useState, useEffect, useMemo } from 'react';
import { Droplets, CloudRain, Clock, MapPin, RefreshCw, ShieldAlert, AlertCircle, CheckCircle } from 'lucide-react';
import { MUNICIPIOS_METEO, WeatherForecastResult, getOpenMeteoForecast } from '@/lib/services/openMeteoService';
import { useRainfall, RainfallReading } from '@/lib/hooks/useWaterLevel';
import { useNow } from '@/lib/hooks/useNow';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Line } from 'recharts';

const STATION_SLUG_TO_METEO: Record<string, string> = {
  'natividade-rj': 'natividade',
  'porciuncula-rj': 'porciuncula',
  'carangola-mg': 'carangola',
  'itaperuna-rj': 'natividade', // fallback - mesma região
  'patrocinio-do-muriae-mg': 'carangola',
  'cardoso-moreira-rj': 'porciuncula',
};

// Nomes de exibição das estações (para o seletor)
const STATION_DISPLAY: Record<string, { name: string; state: string }> = {
  'natividade-rj': { name: 'Natividade', state: 'RJ' },
  'porciuncula-rj': { name: 'Porciúncula', state: 'RJ' },
  'carangola-mg': { name: 'Carangola', state: 'MG' },
  'itaperuna-rj': { name: 'Itaperuna', state: 'RJ' },
  'patrocinio-do-muriae-mg': { name: 'Patrocínio do Muriaé', state: 'MG' },
  'cardoso-moreira-rj': { name: 'Cardoso Moreira', state: 'RJ' },
};

function formatTime(t: number) {
  return new Date(t).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatDate(t: number) {
  return new Date(t).toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit'
  });
}

export default function ChuvasPage() {
  const [stationSlug, setStationSlug] = useState('natividade-rj');
  const [period, setPeriod] = useState('168'); // 7 dias
  const [fc, setFc] = useState<WeatherForecastResult | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const now = useNow();

  const { readings, loading, error, sourceInfo, refetch } = useRainfall(stationSlug, period === 'custom' ? 7 : Number(period) / 24);

  const municipio = MUNICIPIOS_METEO.find(m => m.slug === STATION_SLUG_TO_METEO[stationSlug]);
  const stationName = MUNICIPIOS_METEO.find(m => m.slug === STATION_SLUG_TO_METEO[stationSlug])?.name || stationSlug;

  // Buscar previsão do tempo
  useEffect(() => {
    let active = true;
    getOpenMeteoForecast(STATION_SLUG_TO_METEO[stationSlug] || 'natividade').then((d) => {
      if (active) {
        setFc(d);
        setWeatherLoading(false);
      }
    });
    return () => { active = false; };
  }, [stationSlug]);

  // Preparar dados para gráfico de chuva observada
  const observedChartData = useMemo(() =>
    readings.map(r => ({
      time: formatTime(r.time),
      precip: r.value,
      quality: r.quality,
    }))
  , [readings]);

  // Preparar dados para gráfico de previsão
  const forecastChartData = useMemo(() =>
    fc?.hourly.slice(0, 48).map((h) => ({
      time: `${new Date(h.timestamp).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${new Date(h.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
      precip: h.precipitation,
    })) || []
  , [fc]);

  const handleStationChange = (newSlug: string) => {
    if (newSlug !== stationSlug) {
      setStationSlug(newSlug);
      setWeatherLoading(true);
    }
  };

  const handlePeriodChange = (newPeriod: string) => {
    if (newPeriod !== period) {
      setPeriod(newPeriod);
    }
  };

  const hasObservedData = readings.length > 0;
  const latestReading = readings[readings.length - 1];
  const accumulated24h = readings
    .filter(r => r.time >= now - 24 * 60 * 60 * 1000)
    .reduce((sum, r) => sum + (r.quality === 'good' ? r.value : 0), 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="space-y-2 border-b border-slate-200 pb-5">
        <div className="flex items-center space-x-2 text-teal-700 text-xs font-bold uppercase tracking-wider">
          <Droplets className="w-4 h-4" />
          <span>Pluviometria & Meteorologia</span>
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Chuvas Observadas e Previsão</h1>
        <p className="text-slate-600 text-base max-w-3xl">
          Acompanhamento dos volumes na bacia do Rio Muriaé. Pluviometria oficial ANA (sensores em solo) e previsão Open-Meteo (CC BY 4.0).
        </p>
      </div>

      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-2 text-slate-700 text-sm font-semibold">
          <MapPin className="w-4 h-4 text-teal-600" />
          <span>Estação:</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {Object.entries(STATION_DISPLAY).map(([slug, info]) => (
            <button
              key={slug}
              onClick={() => handleStationChange(slug)}
              className={`px-4 py-2 rounded-lg text-xs font-bold ${stationSlug === slug ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
            >
              {info.name}/{info.state}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-2 text-slate-700 text-sm font-semibold">
          <Clock className="w-4 h-4 text-teal-600" />
          <span>Período:</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {[
            ['6', '6h'],
            ['12', '12h'],
            ['24', '24h'],
            ['168', '7 dias'],
            ['custom', 'Personalizado']
          ].map(([v, l]) => (
            <button
              key={v}
              onClick={() => handlePeriodChange(v)}
              className={`px-4 py-2 rounded-lg text-xs font-bold ${period === v ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex items-start space-x-3 text-xs sm:text-sm text-amber-900">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <p><strong>Aviso:</strong> Previsões numéricas não substituem pluviômetros físicos e não servem isoladamente para alertas de inundação. Dados ANA: Fase 1 — cobertura parcial.</p>
      </div>

      {/* Resumo: Chuva Observada vs Previsão */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* CHUVA OBSERVADA - AGORA COM DADOS REAIS */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center space-x-3">
              <div className={`p-2 rounded-lg ${hasObservedData ? 'bg-teal-600 text-white' : 'bg-slate-300 text-slate-600'}`}>
                <Droplets className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-bold">Chuva Observada (Solo)</h2>
            </div>
            <p className="text-sm text-slate-600">Volume registrado por pluviômetros telemétricos da ANA (HidroWebService).</p>
          </div>

          {loading ? (
            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 text-center">
              <div className="animate-pulse text-teal-600">Carregando dados da ANA...</div>
            </div>
          ) : error ? (
            <div className="bg-red-50 p-4 rounded-lg border border-red-200 text-red-800 text-xs">
              <strong>Erro:</strong> {error}
              <br />
              <span className="text-red-600">Verifique credenciais ANA ou tente novamente.</span>
            </div>
          ) : !hasObservedData ? (
            <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs text-slate-600">
              <strong>Estado:</strong> Sem dados no período selecionado.
              <br />
              <span className="text-slate-500">Esta estação pode não ter sensor pluviométrico ativo ou não transmitiu dados.</span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-teal-50 p-4 rounded-lg border border-teal-200">
                  <p className="text-xs text-teal-700">Última medição</p>
                  <p className="text-2xl font-bold text-teal-900">{latestReading?.value.toFixed(1) || '—'} mm</p>
                  <p className="text-xs text-teal-600">{latestReading ? formatTime(latestReading.time) : '—'}</p>
                </div>
                <div className="bg-blue-50 p-4 rounded-lg border border-blue-200">
                  <p className="text-xs text-blue-700">Acumulado 24h</p>
                  <p className="text-2xl font-bold text-blue-900">{accumulated24h.toFixed(1)} mm</p>
                  <p className="text-xs text-blue-600">{readings.filter(r => r.quality === 'good').length} leituras boas</p>
                </div>
              </div>
              <div className="bg-white p-3 rounded-lg border border-slate-200 text-xs text-slate-600">
                <strong>Fonte:</strong> {sourceInfo?.source || 'ANA HidroWebService'}
                <br />
                <strong>Consultado em:</strong> {sourceInfo?.fetchedAt ? new Date(sourceInfo.fetchedAt).toLocaleString('pt-BR') : '—'}
                <br />
                <strong>Medição em:</strong> {sourceInfo?.observedAt ? new Date(sourceInfo.observedAt).toLocaleString('pt-BR') : '—'}
                <br />
                <strong>Código ANA:</strong> {sourceInfo?.stationCode || '—'}
              </div>
            </>
          )}
        </div>

        {/* PREVISÃO OPEN-METEO */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center space-x-3">
              <div className="p-2 bg-slate-900 text-teal-400 rounded-lg">
                <CloudRain className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-bold">Previsão Open-Meteo</h2>
            </div>
            <div className="text-xs text-slate-500 flex items-center space-x-2">
              <Clock className="w-3.5 h-3.5" />
              <span>{fc?.fetchedAt ? new Date(fc.fetchedAt).toLocaleString('pt-BR') : weatherLoading ? 'Carregando...' : '—'}</span>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <div className="bg-slate-50 p-2 rounded text-center">
              <span className="text-xs text-slate-500 block">6h</span>
              <span className="font-bold">{weatherLoading ? '...' : `${fc?.accumulated.next6h ?? 0}mm`}</span>
            </div>
            <div className="bg-slate-50 p-2 rounded text-center">
              <span className="text-xs text-slate-500 block">12h</span>
              <span className="font-bold">{weatherLoading ? '...' : `${fc?.accumulated.next12h ?? 0}mm`}</span>
            </div>
            <div className="bg-slate-50 p-2 rounded text-center">
              <span className="text-xs text-slate-500 block">24h</span>
              <span className="font-bold text-teal-700">{weatherLoading ? '...' : `${fc?.accumulated.next24h ?? 0}mm`}</span>
            </div>
            <div className="bg-slate-50 p-2 rounded text-center">
              <span className="text-xs text-slate-500 block">48h</span>
              <span className="font-bold">{weatherLoading ? '...' : `${fc?.accumulated.next48h ?? 0}mm`}</span>
            </div>
          </div>
        </div>
      </div>

      {/* GRÁFICO COMPARATIVO: Observado vs Previsto */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-lg font-bold">Série: Chuva Observada vs Previsão (48h)</h3>
          <div className="flex items-center gap-2">
            <button
              onClick={refetch}
              className="min-h-11 px-4 py-2 border rounded bg-teal-600 text-white hover:bg-teal-700 text-sm"
              disabled={loading}
            >
              {loading ? 'Atualizando...' : 'Atualizar agora'}
            </button>
            <RefreshCw className={`w-4 h-4 text-teal-600 ${loading ? 'animate-spin' : ''}`} />
          </div>
        </div>

        {(loading || weatherLoading) && !hasObservedData ? (
          <div className="h-60 flex items-center justify-center text-slate-400 text-sm">Carregando...</div>
        ) : (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={observedChartData.length > 0 ? observedChartData : forecastChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="time"
                  stroke="#64748b"
                  fontSize={10}
                  interval={observedChartData.length > 0 ? 'preserveStartEnd' : 5}
                  tickFormatter={(v) => v}
                />
                <YAxis stroke="#64748b" fontSize={10} unit=" mm" />
                <Tooltip
                  labelFormatter={(v) => v}
                  formatter={(value, name) => [value !== undefined && value !== '' && value !== null ? Number(value).toFixed(1) : '—', name || '']}
                />
                {observedChartData.length > 0 && (
                  <>
                    <Bar
                      dataKey="precip"
                      name="Observado (ANA)"
                      fill="#0d9488"
                      radius={[4, 4, 0, 0]}
                    />
                    <Line
                      type="stepAfter"
                      dataKey="precip"
                      name="Observado - Qualidade"
                      stroke="#0d9488"
                      strokeWidth={2}
                      dot={{ r: 3, strokeWidth: 2 }}
                    />
                  </>
                )}
                {forecastChartData.length > 0 && observedChartData.length === 0 && (
                  <Bar
                    dataKey="precip"
                    name="Previsão (Open-Meteo)"
                    fill="#64748b"
                    radius={[4, 4, 0, 0]}
                    opacity={0.7}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Legenda de qualidade */}
        {hasObservedData && (
          <div className="flex flex-wrap gap-4 text-xs text-slate-600 border-t border-slate-200 pt-4">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-teal-600 rounded" />
              <span>Chuva Observada (ANA)</span>
            </div>
            {forecastChartData.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 bg-slate-400 rounded" style={{opacity: 0.7}} />
                <span>Previsão (Open-Meteo)</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <AlertCircle className="w-3 h-3 text-amber-600" />
              <span>suspect = qualidade suspeita (ANA)</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle className="w-3 h-3 text-teal-600" />
              <span>good = qualidade validada (ANA)</span>
            </div>
          </div>
        )}

        {!hasObservedData && forecastChartData.length > 0 && (
          <p className="text-xs text-slate-600 border-t border-slate-200 pt-4">
            Exibindo apenas previsão Open-Meteo. Dados observados indisponíveis para esta estação/período.
          </p>
        )}

        <p className="text-xs text-slate-500">
          Horários de Brasília • mm • Fonte observada: ANA HidroWebService (telemetria oficial) • Fonte prevista: Open-Meteo (CC BY 4.0).
          Qualidade ANA: verde=good (consistência), âmbar=suspect. Nenhum dado simulado.
        </p>
      </div>
    </div>
  );
}
