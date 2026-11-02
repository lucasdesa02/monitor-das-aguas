'use client';
import React, { useState, useEffect } from 'react';
import { Droplets, CloudRain, Clock, MapPin, RefreshCw, ShieldAlert } from 'lucide-react';
import { MUNICIPIOS_METEO, WeatherForecastResult, getOpenMeteoForecast } from '@/lib/services/openMeteoService';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

export default function ChuvasPage() {
  const [slug, setSlug] = useState('natividade');
  const [fc, setFc] = useState<WeatherForecastResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    getOpenMeteoForecast(slug).then((d) => {
      if (active) {
        setFc(d);
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [slug]);

  const handleSlugChange = (newSlug: string) => {
    if (newSlug !== slug) {
      setSlug(newSlug);
      setLoading(true);
    }
  };

  const chartData = fc?.hourly.slice(0, 48).map((h) => ({
    time: `${new Date(h.timestamp).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${new Date(h.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
    precip: h.precipitation,
  })) || [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="space-y-2 border-b border-slate-200 pb-5">
        <div className="flex items-center space-x-2 text-teal-700 text-xs font-bold uppercase tracking-wider">
          <Droplets className="w-4 h-4" />
          <span>Pluviometria & Meteorologia</span>
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Chuvas e Previsão</h1>
        <p className="text-slate-600 text-base max-w-3xl">
          Acompanhamento dos volumes na bacia do Rio Muriaé. Pluviometria em solo (indisponível) e previsão Open-Meteo (CC BY 4.0).
        </p>
      </div>

      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-2 text-slate-700 text-sm font-semibold">
          <MapPin className="w-4 h-4 text-teal-600" />
          <span>Município:</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {MUNICIPIOS_METEO.map((m) => (
            <button key={m.slug} onClick={() => handleSlugChange(m.slug)} className={`px-4 py-2 rounded-lg text-xs font-bold ${slug === m.slug ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
              {m.name}/{m.state}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex items-start space-x-3 text-xs sm:text-sm text-amber-900">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <p><strong>Aviso:</strong> Previsões numéricas não substituem pluviômetros físicos e não servem isoladamente para alertas de inundação.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center space-x-3"><div className="p-2 bg-teal-600 text-white rounded-lg"><Droplets className="w-5 h-5" /></div><h2 className="text-lg font-bold">Chuva Observada</h2></div>
            <p className="text-sm text-slate-600">Volume registrado por sensores em solo.</p>
          </div>
          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 text-xs text-slate-600">
            <strong>Estado:</strong> Indisponível (Sem telemetria na Fase 1).
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center space-x-3"><div className="p-2 bg-slate-900 text-teal-400 rounded-lg"><CloudRain className="w-5 h-5" /></div><h2 className="text-lg font-bold">Previsão Open-Meteo</h2></div>
            <div className="text-xs text-slate-500 flex items-center space-x-2"><Clock className="w-3.5 h-3.5" /><span>{fc?.fetchedAt ? new Date(fc.fetchedAt).toLocaleString('pt-BR') : '—'}</span></div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <div className="bg-slate-50 p-2 rounded text-center"><span className="text-xs text-slate-500 block">6h</span><span className="font-bold">{loading ? '...' : `${fc?.accumulated.next6h}mm`}</span></div>
            <div className="bg-slate-50 p-2 rounded text-center"><span className="text-xs text-slate-500 block">12h</span><span className="font-bold">{loading ? '...' : `${fc?.accumulated.next12h}mm`}</span></div>
            <div className="bg-slate-50 p-2 rounded text-center"><span className="text-xs text-slate-500 block">24h</span><span className="font-bold text-teal-700">{loading ? '...' : `${fc?.accumulated.next24h}mm`}</span></div>
            <div className="bg-slate-50 p-2 rounded text-center"><span className="text-xs text-slate-500 block">48h</span><span className="font-bold">{loading ? '...' : `${fc?.accumulated.next48h}mm`}</span></div>
          </div>
        </div>
      </div>

      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">Previsão Horária (48h)</h3>
          <RefreshCw className={`w-4 h-4 text-teal-600 ${loading ? 'animate-spin' : ''}`} />
        </div>
        {loading ? (
          <div className="h-60 flex items-center justify-center text-slate-400 text-sm">Carregando...</div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="time" stroke="#64748b" fontSize={10} interval={5} />
                <YAxis stroke="#64748b" fontSize={10} unit=" mm" />
                <Tooltip />
                <Bar dataKey="precip" fill="#0d9488" radius={[4, 4, 0, 0]} name="Precipitação" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}
