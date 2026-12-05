/**
 * Cache de histórico de leituras no servidor (módulo-level singleton).
 * Persiste enquanto o processo Next.js estiver ativo.
 * Permite acumular série histórica mesmo com fontes que retornam 1 ponto (SNIRH, INEA).
 */

export interface HistoricalPoint {
  stationCode: string;
  observedAt: string;        // ISO 8601
  updatedAt: string;
  valueCm: number;
  quality: 'good' | 'suspect' | 'bad';
  provenance: 'official';
}

const MAX_POINTS_PER_STATION = 500;  // ~5 dias em intervalo de 15 min
const MAX_AGE_MS = 7 * 24 * 3_600_000; // 7 dias

// Singleton no módulo — compartilhado entre requests no mesmo processo
const history = new Map<string, HistoricalPoint[]>();

/** Adiciona pontos ao histórico da estação, deduplicando por observedAt. */
export function pushHistory(stationSlug: string, points: HistoricalPoint[]): void {
  if (points.length === 0) return;
  const existing = history.get(stationSlug) ?? [];
  const known = new Set(existing.map(p => p.observedAt));
  const fresh = points.filter(p => !known.has(p.observedAt));
  if (fresh.length === 0) return;

  const cutoff = Date.now() - MAX_AGE_MS;
  const merged = [...existing, ...fresh]
    .filter(p => new Date(p.observedAt).getTime() >= cutoff)
    .sort((a, b) => new Date(a.observedAt).getTime() - new Date(b.observedAt).getTime());

  if (merged.length > MAX_POINTS_PER_STATION) {
    merged.splice(0, merged.length - MAX_POINTS_PER_STATION);
  }

  history.set(stationSlug, merged);
}

/** Retorna histórico acumulado da estação, opcionalmente limitado por janela de dias. */
export function getHistory(stationSlug: string, days = 7): HistoricalPoint[] {
  const all = history.get(stationSlug) ?? [];
  const cutoff = Date.now() - days * 24 * 3_600_000;
  return all.filter(p => new Date(p.observedAt).getTime() >= cutoff);
}
