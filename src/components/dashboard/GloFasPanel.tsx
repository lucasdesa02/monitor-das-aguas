'use client';
import { useEffect, useState } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { GLOFAS_ATTRIBUTION, formatDischarge } from '@/lib/services/gloFas';

interface GloFasPanelProps {
  latitude: number;
  longitude: number;
}

export function GloFasPanel({ latitude, longitude }: GloFasPanelProps) {
  const [data, setData] = useState<{ time: string; value: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/glofas?latitude=${latitude}&longitude=${longitude}&days=14`)
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error ?? 'Vazão modelada indisponível');
        }
        const json = await res.json();
        const glofasData = json.data;
        if (!glofasData?.daily) {
          throw new Error('Resposta inválida da API');
        }
        const list = glofasData.daily.time.map((t: string, i: number) => ({
          time: t,
          value: glofasData.daily.river_discharge[i]
        }));
        setData(list);
        setLoading(false);
      })
      .catch((e) => {
        if (active) {
          setError(String(e));
          setLoading(false);
        }
      });
    return () => { active = false; };
  }, [latitude, longitude]);

  if (loading) return <div className="p-4 bg-slate-50 rounded-lg animate-pulse">Carregando modelo GloFAS...</div>;
  if (error || !data.length) return <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-amber-800">Vazão modelada indisponível no momento.</div>;

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold text-slate-900">Vazão Modelada — GloFAS</h3>
        <span className="text-xs text-slate-500" title={GLOFAS_ATTRIBUTION}>ℹ️ Modelo hidrológico</span>
      </div>
      <p className="text-sm text-amber-700 bg-amber-50 p-3 rounded border border-amber-200">
        <strong>Atenção:</strong> Valores abaixo são resultados de modelo global (GloFAS/ECMWF) com resolução de ~5 km. 
        NÃO representam medições locais de régua. NÃO devem ser usados isoladamente para decisões de segurança.
      </p>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="time" tickFormatter={t => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} stroke="#64748b" fontSize={11} />
            <YAxis unit=" m³/s" stroke="#64748b" fontSize={11} />
            <Tooltip labelFormatter={t => new Date(t as string).toLocaleString('pt-BR')} contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.5rem', color: '#fff', fontSize: '12px' }} formatter={(v) => [formatDischarge(typeof v === 'number' ? v : null), 'Vazão']} />
            <Line type="monotone" dataKey="value" stroke="#0284c7" strokeWidth={2} dot={{ fill: '#0284c7', r: 3 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="text-xs text-slate-500">Coordenadas do modelo: {latitude.toFixed(3)}°S, {Math.abs(longitude).toFixed(3)}°W • Fonte: Open-Meteo/GloFAS v4</p>
    </div>
  );
}