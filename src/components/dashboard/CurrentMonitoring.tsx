'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { CURRENT_STATIONS, publicWindow, variation, withGaps, CurrentReading } from '@/lib/hydrology/currentMonitoring';
import { useAllPriorityWaterLevels } from '@/lib/hooks/useWaterLevel';
import { useNow } from '@/lib/hooks/useNow';
import { AlertCircle, Clock } from 'lucide-react';

interface ReadingWithAge extends CurrentReading {
  ageMs: number;
  trend?: 'rising' | 'falling' | 'stable';
}

export function CurrentMonitoring() {
  const [slug, setSlug] = useState('natividade-rj');
  const [period, setPeriod] = useState('168');
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  const now = useNow(); // Atualiza a cada 30s
  const { readings, loading, errors, sources, refetch } = useAllPriorityWaterLevels(7);
  const station = CURRENT_STATIONS.find(s => s.slug === slug)!;
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const start = period === 'custom' ? Date.parse(from + 'Z') : now - Number(period) * 3600000;
  const end = period === 'custom' ? Date.parse(until + 'Z') : now;
  const invalid = !Number.isFinite(start) || !Number.isFinite(end) || start >= end || end > now || end - start > 7 * 86400000;
  const rows = invalid ? [] : publicWindow(readings[slug] || [], start, end);
  const chart = withGaps(rows, null);
  const format = (t: number) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const sourceInfo = sources[slug];
  const stationError = errors[slug];

  const getDataAgeInfo = (observedAt?: string) => {
    if (!observedAt || !now) return null;
    const observedTime = new Date(observedAt).getTime();
    const ageMinutes = Math.floor((now - observedTime) / 60000);
    
    if (ageMinutes < 0) return null; // Não exibir idade negativa
    
    if (ageMinutes > 120) {
      return { ageMinutes, badge: 'critical', label: 'Sem leitura recente: não use como sinal de segurança', color: 'bg-red-100 text-red-800 border-red-300' };
    }
    if (ageMinutes > 30) {
      return { ageMinutes, badge: 'warning', label: 'Dado atrasado', color: 'bg-yellow-100 text-yellow-800 border-yellow-300' };
    }
    return { ageMinutes, badge: null, label: null, color: null };
  };

  const formatObservedTime = (isoString: string) => {
    const date = new Date(isoString);
    return {
      time: date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      date: date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
    };
  };

  return (
    <section id="monitoramento" aria-labelledby="monitor-title" className="space-y-5">
      <div>
        <h2 id="monitor-title" className="text-2xl font-bold text-white">Níveis dos rios — monitoramento atual</h2>
        <p className="text-slate-300">
          {loading ? 'Carregando medições recentes da ANA HidroWebService...' : 
           stationError ? `Erro ao buscar dados: ${stationError}` :
           rows.length > 0 ? `Fontes: INEA (Natividade) e ANA/SGB (demais estações) — ${rows.length} ${rows.length === 1 ? 'medição' : 'medições'} nos últimos ${period === 'custom' ? 'período selecionado' : period === '168' ? '7 dias' : period + ' horas'}` :
           'Nenhuma medição recente disponível. Ausência de dados não significa segurança.'}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CURRENT_STATIONS.map(s => {
          const stationReadings = readings[s.slug] || [];
          const latest = stationReadings[stationReadings.length - 1];
          const source = sources[s.slug];
          const err = errors[s.slug];
          const dataAge = getDataAgeInfo(source?.observedAt);
          
          return (
            <article key={s.slug} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h3 className="text-lg font-bold text-slate-900">{s.city}</h3>
              <p className="text-sm text-slate-700">{s.river} • Estação {s.city.split('/')[0]}</p>
              
              {loading ? (
                <p className="text-2xl font-semibold text-slate-500 animate-pulse">Carregando...</p>
              ) : err ? (
                <p className="text-2xl font-semibold text-red-600">Erro</p>
              ) : latest && latest.value !== null ? (
                <>
                  <p className="text-3xl font-bold text-slate-900">{latest.value.toFixed(1)} cm</p>
                  {source?.observedAt && (() => {
                    const formatted = formatObservedTime(source.observedAt);
                    return (
                      <div className="space-y-2">
                        <p className="text-sm text-slate-700 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          Medido às {formatted.time} de {formatted.date}
                          {dataAge && dataAge.ageMinutes > 0 && (
                            <span className="text-slate-500"> (há {dataAge.ageMinutes} min)</span>
                          )}
                        </p>
                        {dataAge?.badge && (
                          <div className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold border ${dataAge.color}`}>
                            <AlertCircle className="w-3 h-3" />
                            {dataAge.label}
                          </div>
                        )}
                        {source.fetchedAt && (
                          <p className="text-xs text-slate-400">
                            Verificado às {formatObservedTime(source.fetchedAt).time}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                  {!source?.observedAt && (
                    <p className="text-xs text-slate-500">
                      {source ? `Fonte: ${source.source}` : s.source}
                    </p>
                  )}
                </>
              ) : (
                <div className="space-y-2">
                  <p className="text-2xl font-semibold text-slate-900">Sem dados</p>
                  <p className="text-xs text-slate-700">Sem dados recentes. Não interprete como rio normal.</p>
                  {dataAge?.badge && (
                    <div className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-semibold border ${dataAge.color}`}>
                      <AlertCircle className="w-3 h-3" />
                      {dataAge.label}
                    </div>
                  )}
                </div>
              )}
              
              <p className="text-sm text-slate-700">
                {latest 
                  ? `Última medição: ${new Date(latest.time).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} (Brasília)`
                  : 'Última medição: não conhecida'}
                <br />
                Origem: {source?.source || s.source}
                <br />
                Estado: {loading ? 'Carregando...' : err ? 'Erro' : stationReadings.length > 0 ? 'Dados reais' : 'Sem dados recentes'}
              </p>


<p className="text-sm text-slate-700">
                {latest && stationReadings.length > 1 ? 
                  `Variação 1h: ${variation(stationReadings, 1, null)?.delta.toFixed(1) ?? '—'} cm | Tendência: ${variation(stationReadings, 1, null)?.trend ?? '—'}` :
                  <>Variação 1h / 3h / 6h / 24h: —<br />Tendência: não calculável</>}
              </p>
              
              <div className="flex flex-wrap gap-4 text-sm">
                <button 
                  className="min-h-11 underline text-teal-700 hover:text-teal-900" 
                  onClick={() => { 
                    setSlug(s.slug); 
                    document.getElementById('current-chart')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); 
                  }}
                >
                  Gráfico e intervalos
                </button>
                <a className="min-h-11 underline text-teal-700 hover:text-teal-900" href={s.url} target="_blank" rel="noopener noreferrer">
                  Fonte oficial ↗
                </a>
                <Link className="underline text-teal-700 hover:text-teal-900" href={`/estacoes/${s.slug}`}>
                  Cadastro
                </Link>
                {source && (
                  <span className="text-xs text-slate-700">
                    Código ANA: {source.anaCode}
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>

      <div id="current-chart" className="rounded-xl border bg-white p-4 sm:p-6 space-y-4 scroll-mt-20">
        <h3 className="text-xl font-bold">Série recente — {station.city}</h3>
        <div className="flex flex-wrap gap-4">
          <label>
            Estação
            <select className="block max-w-full border rounded p-2" value={slug} onChange={e => setSlug(e.target.value)}>
              {CURRENT_STATIONS.map(s => <option key={s.slug} value={s.slug}>{s.city}</option>)}
            </select>
          </label>
          <label>
            Período
            <select className="block border rounded p-2" value={period} onChange={e => setPeriod(e.target.value)}>
              {[['6', '6 horas'], ['12', '12 horas'], ['24', '24 horas'], ['168', '7 dias'], ['custom', 'Personalizado (até 7 dias)']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <button onClick={refetch} className="min-h-11 px-4 py-2 border rounded bg-teal-600 text-white hover:bg-teal-700" disabled={loading}>
            {loading ? 'Atualizando...' : 'Atualizar agora'}
          </button>
        </div>
        
        {period === 'custom' && (
          <div className="flex flex-wrap gap-3">
            <label>Início UTC<input className="block border p-2 max-w-full" type="datetime-local" value={from} onChange={e => setFrom(e.target.value)} /></label>
            <label>Fim UTC<input className="block border p-2 max-w-full" type="datetime-local" value={until} onChange={e => setUntil(e.target.value)} /></label>
          </div>
        )}

        {invalid ? (
          <p role="status">Selecione intervalo válido, passado e de até 7 dias.</p>
        ) : !rows.length ? (
          <div role="status" className="rounded-lg bg-slate-50 border border-dashed p-8 text-center">
            <strong>Sem dados atuais</strong>
            <p>Nenhuma observação pública disponível neste intervalo. Nenhum dado de 2020 ou simulado é utilizado aqui.</p>
            {stationError && <p className="text-red-600 mt-2">Erro: {stationError}</p>}
          </div>
        ) : (
          <>
            <p>Horários de Brasília • cm • {sourceInfo?.source || station.source}. Última atualização: {sourceInfo ? new Date(sourceInfo.fetchedAt).toLocaleString('pt-BR') : 'agora'}.</p>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chart}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="time" type="number" domain={['dataMin', 'dataMax']} tickFormatter={format} />
                  <YAxis unit=" cm" domain={['auto', 'auto']} />
                  <Tooltip labelFormatter={v => format(Number(v))} />
                  <Line dataKey="good" name="good" stroke="#0d9488" connectNulls={false} type="linear" />
                  <Line dataKey="suspect" name="Suspeito" stroke="none" dot={{ fill: '#b45309', r: 4 }} connectNulls={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[1, 3, 6, 24].map(h => {
            const v = variation(rows, h, null);
            return (
              <div key={h} className="bg-slate-50 p-3 rounded">
                {h}h: {v ? `${v.delta.toFixed(1)} cm • ${v.rate.toFixed(1)} cm/h • ${v.trend}` : 'Não calculável'}
              </div>
            );
          })}
        </div>

        <p className="text-xs text-slate-600">
          Sem comparação entre referenciais. Sem previsão de inundação. Dados: ANA HidroWebService (telemetria oficial). 
          Qualidade: verde=good (consistência ANA), âmbar=suspect.
        </p>
      </div>
    </section>
  );
}