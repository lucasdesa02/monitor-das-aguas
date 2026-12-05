export interface CurrentReading {
  time: number; value: number | null; quality: 'good' | 'suspect' | 'missing';
  source: string; datum: string | null; published: boolean;
}

// Estações prioritárias da bacia (INEA + ANA + SGB)
export const CURRENT_STATIONS = [
  { slug: 'natividade-rj', city: 'Natividade/RJ', river: 'Rio Carangola', source: 'INEA', url: 'https://alertadecheias.inea.rj.gov.br/', latitude: -21.03186, longitude: -41.99336 },
  { slug: 'porciuncula-rj', city: 'Porciúncula/RJ', river: 'Rio Carangola', source: 'ANA', url: 'https://www.ana.gov.br/hidroweb', latitude: -20.9614, longitude: -42.0378 },
  { slug: 'divino-mg', city: 'Divino/MG', river: 'Rio Carangola', source: 'SNIRH/ANA', url: 'https://snirh.gov.br', latitude: -20.6222, longitude: -42.1428 },
  { slug: 'carangola-mg', city: 'Carangola/MG', river: 'Rio Carangola', source: 'ANA', url: 'https://www.ana.gov.br/hidroweb', latitude: -20.74, longitude: -42.0239 },
  { slug: 'tombos-mg-jusante', city: 'Tombos/MG (Jusante)', river: 'Rio Carangola', source: 'SGB-CPRM', url: 'https://www.sgb.gov.br', latitude: -20.9144, longitude: -42.0353 },
  { slug: 'itaperuna-rj', city: 'Itaperuna/RJ', river: 'Rio Muriaé', source: 'INEA', url: 'https://alertadecheias.inea.rj.gov.br/', latitude: -21.2075, longitude: -41.8922 },
  { slug: 'patrocinio-do-muriae-mg', city: 'Patrocínio do Muriaé/MG', river: 'Rio Muriaé', source: 'ANA', url: 'https://www.ana.gov.br/hidroweb', latitude: -21.1509, longitude: -42.2148 },
  { slug: 'cardoso-moreira-rj', city: 'Cardoso Moreira/RJ', river: 'Rio Muriaé', source: 'SGB/CPRM', url: 'https://sace.sgb.gov.br/muriae/', latitude: -21.4883, longitude: -41.6167 },
];

// Estações prioritárias originais (para compatibilidade)
export const PRIORITY_STATIONS = CURRENT_STATIONS.slice(0, 5);

// Contrato de integração: nenhum adaptador autorizado/credenciado ativo neste sprint.
export const MONITORING_POLICY = { enabled: false, expectedIntervalMs: null, freshnessMs: null, scheduler: 'disabled', publication: false } as const;

export function publicWindow(rows: CurrentReading[], start: number, end: number) {
  const counts = new Map<number, number>();
  rows.forEach(r => counts.set(r.time, (counts.get(r.time) || 0) + 1));
  return rows.filter(r => r.published && Number.isFinite(r.time) && r.time >= start && r.time <= end && counts.get(r.time) === 1 && (r.value === null || Number.isFinite(r.value))).sort((a,b) => a.time-b.time);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function variation(rows: CurrentReading[], hours: number, _intervalMs?: number | null) {
  if (!rows.length) return null;
  const last = rows.at(-1)!;
  const cutoff = last.time - hours * 3600000;
  const part = rows.filter(r => r.time >= cutoff && r.value !== null && Number.isFinite(r.time));
  if (part.length < 2) return null;
  const delta = last.value! - part[0].value!;
  return { delta, rate: delta / hours, trend: delta > 0 ? 'Subida' : delta < 0 ? 'Descida' : 'Estável' };
}

export function withGaps(rows: CurrentReading[], intervalMs: number | null) {
  return rows.flatMap((r,i) => {
    const point = { ...r, good: r.quality === 'good' ? r.value : null, suspect: r.quality === 'suspect' ? r.value : null };
    return i && intervalMs && r.time - rows[i-1].time > intervalMs ? [{ ...point, time: rows[i-1].time + intervalMs, good: null, suspect: null }, point] : [point];
  });
}
