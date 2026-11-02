import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { prepareAudit, planInsert, assertWrite, insertOnly } from './import-core.mjs';
import { toCentimeters } from '../../src/lib/hydrology/units.mjs';

const buffer = readFileSync(new URL('../../data/processed/audit_48h_2020.csv', import.meta.url));

describe('Importação privada INEA', () => {
  it('converte metros e mantém centímetros e nulos', () => {
    expect(toCentimeters(3.78, 'm')).toBe(378);
    expect(toCentimeters(378, 'cm')).toBe(378);
    expect(toCentimeters(-0.48, 'm')).toBe(-48);
    expect(toCentimeters(null, 'm')).toBeNull();
    expect(() => toCentimeters(1, 'ft')).toThrow();
    expect(() => toCentimeters(Infinity, 'm')).toThrow();
  });
  it('verifica os 192 registros sem reclassificar nem publicar', () => {
    const { rows, counts } = prepareAudit(buffer);
    expect(counts).toEqual({ good: 171, suspect: 13, missing: 8 });
    expect(rows).toHaveLength(192);
    expect(rows[0].raw_value).toBe(3.78);
    expect(rows[0].standardized_value).toBe(378);
    expect(rows.filter(r => r.raw_value === null)).toHaveLength(8);
    expect(rows.every(r => !r.is_published && r.validation_state === 'pending' && r.reference_datum === null)).toBe(true);
    expect(rows.find(r => r.observed_at === '2020-01-02T22:00:00.000Z')?.quality).toBe('good');
    expect(rows.find(r => r.raw_value === 23.26)?.quality).toBe('suspect');
  });
  it('rejeita alteração do arquivo', () => {
    expect(() => prepareAudit(Buffer.concat([buffer, Buffer.from('x')]))).toThrow('Hash');
  });
  it('não sobrescreve registros revisados ou publicados em repetição', () => {
    const { rows } = prepareAudit(buffer);
    const existing = rows.map(r => ({ ...r, is_published: true, validation_state: 'validated' }));
    const before = JSON.stringify(existing);
    expect(planInsert(rows, existing).pending).toHaveLength(0);
    expect(planInsert(rows, existing).conflicts).toHaveLength(192);
    expect(JSON.stringify(existing)).toBe(before);
    expect(planInsert(rows, []).pending).toHaveLength(192);
  });
  it('dry-run é padrão e escrita exige confirmação e segredo', () => {
    expect(assertWrite([], '/audit.csv', {})).toBe(false);
    expect(() => assertWrite(['--write'], '/audit.csv', {})).toThrow();
  });
  it('usa DO NOTHING na restrição existente, inclusive em concorrência', async () => {
    const select = vi.fn().mockResolvedValue({ data: [], error: null });
    const upsert = vi.fn().mockReturnValue({ select });
    const from = vi.fn().mockReturnValue({ upsert });
    const rows = prepareAudit(buffer).rows;
    await insertOnly({ from }, rows);
    expect(upsert).toHaveBeenCalledWith(rows, { onConflict: 'station_id,observed_at,provider_id', ignoreDuplicates: true });
    await expect(insertOnly({ from }, [{ ...rows[0], is_published: true }])).rejects.toThrow();
    await expect(insertOnly({ from }, [{ ...rows[0], validation_state: 'validated' }])).rejects.toThrow();
    expect(upsert).toHaveBeenCalledTimes(1);
  });
});
