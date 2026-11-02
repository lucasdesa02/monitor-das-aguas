import { describe, it, expect } from 'vitest';
import { simulateWaterLevelImport, validateWaterLevelRecord, HydrologicalObservationRecord } from './hydrologySourcesService';

describe('Hydrology Sources Service & Dry-Run Importer (Prompt 06 / Fase 3B)', () => {
  it('validates a correct water level record successfully', () => {
    const record: HydrologicalObservationRecord = {
      stationId: 'uuid-station-1',
      externalCode: '58930000',
      observedAt: '2026-10-29T12:00:00Z',
      rawValue: 150,
      standardizedValue: 150,
      unit: 'cm',
      provenance: 'official',
      quality: 'good',
      validationState: 'validated',
    };
    expect(validateWaterLevelRecord(record, 0)).toBeNull();
  });

  it('detects missing stationId or invalid timestamp', () => {
    const invalidRecord: HydrologicalObservationRecord = {
      stationId: '',
      externalCode: '58930000',
      observedAt: 'invalid-date',
      rawValue: 100,
      standardizedValue: 100,
      unit: 'cm',
      provenance: 'official',
      quality: 'good',
      validationState: 'pending',
    };
    expect(validateWaterLevelRecord(invalidRecord, 0)).not.toBeNull();
  });

  it('simulates water level import with dry-run report (valid, duplicates, errors)', () => {
    const nowIso = new Date(Date.now() - 3600000).toISOString(); // 1 hour ago
    const records: HydrologicalObservationRecord[] = [
      {
        stationId: 'st-1',
        externalCode: '58930000',
        observedAt: nowIso,
        rawValue: 200,
        standardizedValue: 200,
        unit: 'cm',
        provenance: 'official',
        quality: 'good',
        validationState: 'validated',
      },
      {
        stationId: 'st-1',
        externalCode: '58930000',
        observedAt: nowIso, // Duplicate
        rawValue: 200,
        standardizedValue: 200,
        unit: 'cm',
        provenance: 'official',
        quality: 'good',
        validationState: 'validated',
      },
      {
        stationId: '',
        externalCode: '58934000',
        observedAt: nowIso,
        rawValue: 100,
        standardizedValue: 100,
        unit: 'cm',
        provenance: 'official',
        quality: 'good',
        validationState: 'pending',
      },
    ];

    const result = simulateWaterLevelImport(records);
    expect(result.totalRecords).toBe(3);
    expect(result.validRecords).toBe(1);
    expect(result.duplicateRecords).toBe(1);
    expect(result.invalidRecords).toBe(1);
    expect(result.preview.length).toBe(1);
  });
});
