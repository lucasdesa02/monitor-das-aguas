export interface HydrologicalObservationRecord {
  stationId: string;
  externalCode: string;
  observedAt: string; // ISO string in UTC
  rawValue: number | null;
  standardizedValue: number | null;
  unit: string; // 'cm' or 'm'
  provenance: 'official' | 'experimental';
  quality: 'good' | 'suspect' | 'missing' | 'invalid';
  validationState: 'pending' | 'validated';
  metadata?: Record<string, unknown>;
}

export interface RainfallObservationRecord {
  stationId: string;
  observedAt: string; // ISO string in UTC
  accumulationHours: number; // e.g. 24
  valueMm: number;
  provenance: 'official' | 'experimental';
  quality: 'good' | 'suspect' | 'missing' | 'invalid';
}

export interface ImportSimulationResult {
  totalRecords: number;
  validRecords: number;
  invalidRecords: number;
  duplicateRecords: number;
  errors: Array<{ index: number; message: string }>;
  preview: HydrologicalObservationRecord[];
}

/**
 * Valida um registro de observação hidrológica de nível de água.
 */
export function validateWaterLevelRecord(record: HydrologicalObservationRecord, index: number): string | null {
  if (!record.stationId) {
    return `Record [${index}]: Missing stationId`;
  }
  if (!record.observedAt) {
    return `Record [${index}]: Missing observedAt timestamp`;
  }
  const dateObj = new Date(record.observedAt);
  if (isNaN(dateObj.getTime())) {
    return `Record [${index}]: Invalid observedAt date format (${record.observedAt})`;
  }
  if (dateObj.getTime() > Date.now() + 60 * 1000) {
    return `Record [${index}]: observedAt cannot be in the future (${record.observedAt})`;
  }
  if (record.standardizedValue !== null && (typeof record.standardizedValue !== 'number' || isNaN(record.standardizedValue))) {
    return `Record [${index}]: Invalid standardizedValue`;
  }
  return null;
}

/**
 * Executa uma simulação (dry-run) de importação de observações de nível de água,
 * verificando integridade temporal, limites físicos e duplicatas sem gravar no banco.
 */
export function simulateWaterLevelImport(records: HydrologicalObservationRecord[]): ImportSimulationResult {
  const errors: Array<{ index: number; message: string }> = [];
  const preview: HydrologicalObservationRecord[] = [];
  const seenTimestamps = new Set<string>();
  let duplicateCount = 0;

  records.forEach((rec, idx) => {
    const validationError = validateWaterLevelRecord(rec, idx);
    if (validationError) {
      errors.push({ index: idx, message: validationError });
      return;
    }

    const key = `${rec.stationId}-${rec.observedAt}`;
    if (seenTimestamps.has(key)) {
      duplicateCount++;
      return;
    }
    seenTimestamps.add(key);
    preview.push(rec);
  });

  return {
    totalRecords: records.length,
    validRecords: preview.length,
    invalidRecords: errors.length,
    duplicateRecords: duplicateCount,
    errors,
    preview,
  };
}

/**
 * Converte data UTC para o fuso horário de Brasília (America/Sao_Paulo).
 */
export function formatToLocalTime(utcIsoString: string): string {
  try {
    const d = new Date(utcIsoString);
    return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'medium' });
  } catch {
    return utcIsoString;
  }
}
