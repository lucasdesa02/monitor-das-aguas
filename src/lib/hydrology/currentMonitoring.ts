export interface CurrentReading {
  time: number; value: number | null; quality: 'good' | 'suspect' | 'missing';
  source: string; datum: string | null; published: boolean;
}
export const CURRENT_STATIONS = [
  { slug: 'carangola-mg', city: 'Carangola/MG', river: 'Rio Carangola', source: 'SGB/SACE', url: 'https://sace.sgb.gov.br/muriae/' },
  { slug: 'porciuncula-rj', city: 'Porciúncula/RJ', river: 'Rio Carangola', source: 'INEA', url: 'https://alertadecheias.inea.rj.gov.br/' },
  { slug: 'natividade-rj', city: 'Natividade/RJ', river: 'Rio Carangola', source: 'INEA', url: 'https://alertadecheias.inea.rj.gov.br/', latitude: -21.03186, longitude: -41.99336 },
  { slug: 'itaperuna-rj', city: 'Itaperuna/RJ', river: 'Rio Muriaé', source: 'SGB/SACE', url: 'https://sace.sgb.gov.br/muriae/' },
  { slug: 'patrocinio-do-muriae-mg', city: 'Patrocínio do Muriaé/MG', river: 'Rio Muriaé', source: 'SGB/SACE', url: 'https://sace.sgb.gov.br/muriae/' },
];
// Contrato de integração: nenhum adaptador autorizado/credenciado ativo neste sprint.
export const MONITORING_POLICY = { enabled: false, expectedIntervalMs: null, freshnessMs: null, scheduler: 'disabled', publication: false } as const;
export function publicWindow(rows: CurrentReading[], start: number, end: number) {
  const counts = new Map<number, number>();
  rows.forEach(r => counts.set(r.time, (counts.get(r.time) || 0) + 1));
  return rows.filter(r => r.published && Number.isFinite(r.time) && r.time >= start && r.time <= end && counts.get(r.time) === 1 && (r.value === null || Number.isFinite(r.value))).sort((a,b) => a.time-b.time);
}
export function variation(rows: CurrentReading[], hours: number, intervalMs: number | null) {
  if (!intervalMs || !rows.length) return null;
  const last = rows.at(-1)!;
  const firstIndex = rows.findIndex(r => r.time === last.time - hours * 3600000);
  if (firstIndex < 0) return null;
  const part = rows.slice(firstIndex);
  if (part.some((r,i) => r.quality !== 'good' || r.value === null || r.source !== last.source || r.datum !== last.datum || (i > 0 && r.time-part[i-1].time !== intervalMs))) return null;
  const delta = last.value! - part[0].value!;
  return { delta, rate: delta / hours, trend: delta > 0 ? 'Subida' : delta < 0 ? 'Descida' : 'Estável' };
}
export function withGaps(rows: CurrentReading[], intervalMs: number | null) {
  return rows.flatMap((r,i) => {
    const point = { ...r, good: r.quality === 'good' ? r.value : null, suspect: r.quality === 'suspect' ? r.value : null };
    return i && intervalMs && r.time - rows[i-1].time > intervalMs ? [{ ...point, time: rows[i-1].time + intervalMs, good: null, suspect: null }, point] : [point];
  });
}
