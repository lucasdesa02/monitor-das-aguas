import { HydrologicalObservationRecord, validateWaterLevelRecord } from './hydrologySourcesService';
import { toCentimeters } from '../hydrology/units.mjs';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as readline from 'readline';

export interface IneaDryRunReport {
  fileName: string;
  fileHash: string;
  provenanceSource: string;
  stationName: string;
  externalCode: string;
  historicalPeriod: { start: string; end: string };
  totalReadings: number;
  validReadings: number;
  invalidReadings: number;
  duplicateReadings: number;
  minValue: number | null;
  maxValue: number | null;
  unit: string;
  referenceDatum: string;
  qualitySummary: { good: number; suspect: number; missing: number; invalid: number };
  problems: Array<{ index: number; message: string }>;
  preview: HydrologicalObservationRecord[];
  isPublishedDefault: boolean;
}

export async function runIneaImportDryRun(
  csvFilePath: string,
  stationId: string,
  externalCode: string,
  sourceName: string = 'INEA'
): Promise<IneaDryRunReport> {
  if (!fs.existsSync(csvFilePath)) {
    throw new Error(`Processed CSV file not found: ${csvFilePath}`);
  }

  const fileBuffer = fs.readFileSync(csvFilePath);
  const fileHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');
  const fileName = csvFilePath.split(/[/\\]/).pop() || 'unknown.csv';

  const rawRecords: HydrologicalObservationRecord[] = [];
  const fileStream = fs.createReadStream(csvFilePath);
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity,
  });

  let isHeader = true;
  // A classificação auditada não deve ser recalculada na importação.

  for await (const line of rl) {
    if (isHeader) {
      isHeader = false;
      continue;
    }
    const parts = parseCsvLine(line);
    if (parts.length < 8) throw new Error('Formato incompatível: utilize scripts/inea/import-audit.mjs para o CSV auditado de 7 colunas.');

    const [observedAt, rawValStr, rawUnit, , , provenance, qualityInput, validationState] = parts;

    let rawValue: number | null = null;
    let quality = qualityInput || 'good';

    if (!rawValStr || rawValStr === '' || rawValStr === '-') {
      rawValue = null;
      quality = 'missing';
    } else {
      const num = Number(rawValStr);
      if (isNaN(num)) {
        rawValue = null;
        quality = 'invalid';
      } else {
        rawValue = num;
        // Preservar qualityInput, inclusive good após uma lacuna.
      }
    }

    const standardizedValue = toCentimeters(rawValue, rawUnit);

    rawRecords.push({
      stationId,
      externalCode,
      observedAt,
      rawValue,
      standardizedValue,
      unit: rawUnit || 'm',
      provenance: (provenance as 'official' | 'experimental') || 'official',
      quality: quality as 'good' | 'suspect' | 'missing' | 'invalid',
      validationState: (validationState as 'pending' | 'validated') || 'pending',
      metadata: {
        sourceFile: fileName,
        fileHash,
        sourceInstitution: sourceName,
        datumNote: 'Cota Altimétrica Absoluta / INEA (Datum Vertical Não Confirmado)',
      },
    });
  }

  const errors: Array<{ index: number; message: string }> = [];
  const preview: HydrologicalObservationRecord[] = [];
  const seenTimestamps = new Set<string>();
  let duplicateCount = 0;

  let minValue: number | null = null;
  let maxValue: number | null = null;
  const qualitySummary = { good: 0, suspect: 0, missing: 0, invalid: 0 };
  let minDate: string | null = null;
  let maxDate: string | null = null;

  rawRecords.forEach((rec, idx) => {
    const valError = validateWaterLevelRecord(rec, idx);
    if (valError) {
      errors.push({ index: idx, message: valError });
      qualitySummary.invalid++;
      return;
    }

    const key = `${rec.stationId}-${rec.observedAt}`;
    if (seenTimestamps.has(key)) {
      duplicateCount++;
      return;
    }
    seenTimestamps.add(key);

    if (rec.standardizedValue !== null) {
      if (minValue === null || rec.standardizedValue < minValue) minValue = rec.standardizedValue;
      if (maxValue === null || rec.standardizedValue > maxValue) maxValue = rec.standardizedValue;
    }

    if (rec.quality in qualitySummary) {
      qualitySummary[rec.quality as keyof typeof qualitySummary]++;
    } else {
      qualitySummary.good++;
    }

    if (!minDate || rec.observedAt < minDate) minDate = rec.observedAt;
    if (!maxDate || rec.observedAt > maxDate) maxDate = rec.observedAt;

    preview.push(rec);
  });

  return {
    fileName,
    fileHash,
    provenanceSource: sourceName,
    stationName: 'Natividade',
    externalCode,
    historicalPeriod: { start: minDate || 'N/A', end: maxDate || 'N/A' },
    totalReadings: rawRecords.length,
    validReadings: preview.length,
    invalidReadings: errors.length,
    duplicateReadings: duplicateCount,
    minValue,
    maxValue,
    unit: 'cm',
    referenceDatum: 'Cota Altimétrica Absoluta / INEA (Datum Vertical Não Confirmado)',
    qualitySummary,
    problems: errors.slice(0, 50),
    preview: preview.slice(0, 100),
    isPublishedDefault: false,
  };
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}
