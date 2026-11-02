import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { runIneaImportDryRun } from './ineaHydroImporter';
import * as fs from 'fs';
import * as path from 'path';

describe('INEA Hydro Importer & Dry-Run Service (Fase 3C)', () => {
  const testDir = path.join(process.cwd(), 'data', 'test-temp');
  const validCsvPath = path.join(testDir, 'valid_natividade.csv');

  beforeEach(() => {
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }
  });

  afterEach(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  it('should successfully run dry-run on a valid CSV file with correct statistics', async () => {
    const csvContent = [
      'observed_at,raw_value,raw_unit,standardized_value,reference_datum,provenance,quality,validation_state',
      '2020-01-01T00:00:00.000Z,3.78,m,3.78,INEA Padrão Oficial,official,good,pending',
      '2020-01-01T00:15:00.000Z,3.80,m,3.80,INEA Padrão Oficial,official,good,pending',
      '2020-01-01T00:30:00.000Z,,m,,INEA Padrão Oficial,official,missing,pending'
    ].join('\n');

    fs.writeFileSync(validCsvPath, csvContent, 'utf-8');

    const result = await runIneaImportDryRun(validCsvPath, 'station-uuid-123', '58934500', 'INEA');

    expect(result.totalReadings).toBe(3);
    expect(result.validReadings).toBe(3);
    expect(result.invalidReadings).toBe(0);
    expect(result.duplicateReadings).toBe(0);
    expect(result.minValue).toBe(378);
    expect(result.maxValue).toBe(380);
    expect(result.unit).toBe('cm');
    expect(result.qualitySummary.good).toBe(2);
    expect(result.qualitySummary.missing).toBe(1);
    expect(result.isPublishedDefault).toBe(false);
    expect(result.fileHash).toBeDefined();
    expect(result.fileName).toBe('valid_natividade.csv');
  });

  it('should detect duplicate timestamps and count them correctly (idempotency simulation)', async () => {
    const csvContent = [
      'observed_at,raw_value,raw_unit,standardized_value,reference_datum,provenance,quality,validation_state',
      '2020-01-01T00:00:00.000Z,3.78,m,3.78,INEA Padrão Oficial,official,good,pending',
      '2020-01-01T00:00:00.000Z,3.78,m,3.78,INEA Padrão Oficial,official,good,pending', // Duplicate
      '2020-01-01T00:15:00.000Z,3.80,m,3.80,INEA Padrão Oficial,official,good,pending'
    ].join('\n');

    fs.writeFileSync(validCsvPath, csvContent, 'utf-8');

    const result = await runIneaImportDryRun(validCsvPath, 'station-uuid-123', '58934500', 'INEA');

    expect(result.totalReadings).toBe(3);
    expect(result.validReadings).toBe(2);
    expect(result.duplicateReadings).toBe(1);
  });

  it('should identify invalid records such as future dates or invalid date formats', async () => {
    const csvContent = [
      'observed_at,raw_value,raw_unit,standardized_value,reference_datum,provenance,quality,validation_state',
      '2099-01-01T00:00:00.000Z,3.78,m,3.78,INEA Padrão Oficial,official,good,pending', // Future date error
      'INVALID-DATE,3.80,m,3.80,INEA Padrão Oficial,official,good,pending', // Invalid date format
      '2020-01-01T00:30:00.000Z,INVALID_NUM,m,,INEA Padrão Oficial,official,invalid,pending' // Invalid numeric value parsed as invalid quality
    ].join('\n');

    fs.writeFileSync(validCsvPath, csvContent, 'utf-8');

    const result = await runIneaImportDryRun(validCsvPath, 'station-uuid-123', '58934500', 'INEA');

    expect(result.totalReadings).toBe(3);
    expect(result.invalidReadings).toBe(2); // 2 structural validation failures (future date & invalid date)
    expect(result.qualitySummary.invalid).toBe(3); // All 3 have quality or validation issues
  });

  it('should throw an error if the processed file does not exist', async () => {
    const nonExistentPath = path.join(testDir, 'non_existent.csv');
    await expect(
      runIneaImportDryRun(nonExistentPath, 'station-uuid-123', '58934500', 'INEA')
    ).rejects.toThrow();
  });
});
