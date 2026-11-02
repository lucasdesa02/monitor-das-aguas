'use client';
import { useEffect, useState } from 'react';
import { matchToCatalog, formatAnaUpdate, type AnaStationMeta } from '@/lib/services/anaArcGis';
import { PRELIMINARY_STATIONS } from '@/data/demo/stations';
import { Link as LinkIcon, AlertTriangle } from 'lucide-react';

export function AnaMetadataPanel() {
  const [stations, setStations] = useState<AnaStationMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/ana/stations?basin=PARAÍBA&state=RIO DE JANEIRO')
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          const json = await res.json().catch(() => ({}));
          throw new Error(json.error ?? 'Metadados da ANA indisponíveis no momento');
        }
        const json = await res.json();
        setStations(json.stations ?? []);
        setLoading(false);
      })
      .catch((e) => {
        if (active) {
          setError(String(e));
          setLoading(false);
        }
      });
    return () => { active = false; };
  }, []);

  const catalog = PRELIMINARY_STATIONS.map(s => ({ code: s.code, slug: s.slug, lat: s.latitude ?? undefined, lon: s.longitude ?? undefined }));
  const matches = matchToCatalog(catalog, stations);

  if (loading) return <div className="p-4 bg-slate-50 rounded-lg animate-pulse">Carregando metadados ANA...</div>;
  if (error) return <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-amber-800">Metadados da ANA indisponíveis no momento</div>;

  return (
    <section className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold text-slate-900">Estações Oficiais — SNIRH/ANA</h3>
        <a href="https://portal1.snirh.gov.br/" target="_blank" rel="noopener noreferrer" className="text-sm text-teal-600 hover:underline flex items-center gap-1">
          Fonte oficial <LinkIcon className="w-4 h-4" />
        </a>
      </div>
      <p className="text-sm text-slate-600">Metadados públicos de estações telemétricas na bacia do Paraíba do Sul. Atualização cadastral, não necessariamente dados hidrológicos em tempo real.</p>
      <div className="overflow-auto max-h-96 border rounded-lg">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 sticky top-0">
            <tr>
              <th className="p-2 text-left">Estação</th>
              <th className="p-2 text-left">Estado</th>
              <th className="p-2 text-left">Situação</th>
              <th className="p-2 text-left">Atualização</th>
              <th className="p-2 text-left">Correspondência</th>
            </tr>
          </thead>
          <tbody>
            {matches.map((s, i) => (
              <tr key={i} className="border-t hover:bg-slate-50">
                <td className="p-2">
                  <div className="font-medium">{s.name}</div>
                  <div className="text-xs text-slate-500">{s.basin.split(',')[0]} • {s.subBasin.split(',')[0]}</div>
                </td>
                <td className="p-2">{s.state}</td>
                <td className="p-2">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${s.operating === 1 ? 'bg-emerald-100 text-emerald-800' : s.operating === 0 ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-600'}`}>
                    {s.operating === 1 ? 'Operando' : s.operating === 0 ? 'Parada' : 'Desconhecida'}
                  </span>
                </td>
                <td className="p-2 text-slate-600">{formatAnaUpdate(s.lastUpdate)}</td>
                <td className="p-2">
                  {s.originalSlug ? (
                    <span className="text-teal-600 font-medium">{s.originalSlug} <span className="text-slate-400 text-xs">({s.distanceKm < Infinity ? s.distanceKm.toFixed(1) + ' km' : 'sem coords'})</span></span>
                  ) : (
                    <span className="text-amber-600 text-xs flex items-center gap-1"><AlertTriangle className="w-3 h-3" />Sem correspondência direta</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">Total: {stations.length} estações encontradas na bacia (RJ/MG). Não confunda atualização cadastral com horário da última leitura de nível.</p>
    </section>
  );
}