import { createHash } from 'node:crypto';
import { toCentimeters } from '../../src/lib/hydrology/units.mjs';

export const HASH = '99610f271e6058bc1e9606e04c3bbd3f03cce6e41709822c4a0b74f80f2fb5e1';
export const PROJECT = 'vebfqmsfojidfkmikjyl';
export const STATION = 'a9664126-ce47-42a7-a200-a256e9ab5f65';
export const PROVIDER = 'de28da38-e442-40fb-b6aa-11127518dc28';
export const START = '2020-01-01T00:00:00.000Z';
export const END = '2020-01-03T00:00:00.000Z';

export function prepareAudit(buffer) {
  if (createHash('sha256').update(buffer).digest('hex') !== HASH) throw new Error('Hash divergente');
  const lines = buffer.toString('utf8').trimEnd().split(/\r?\n/);
  if (lines.shift() !== 'observed_at,raw_value,unit,quality,reference_datum,justification,source_row_index') throw new Error('Cabeçalho divergente');
  const counts = { good: 0, suspect: 0, missing: 0 };
  const seen = new Set();
  const rows = lines.map((line, index) => {
    const fields = line.split(',');
    if (fields.length !== 7) throw new Error('Linha CSV incompatível');
    const [time, raw, unit, quality, datum, justification, sourceRow] = fields;
    const observed = new Date(time).toISOString();
    if (!/(Z|\+00:00)$/.test(time) || Date.parse(observed) !== Date.parse(START) + index * 900000 || seen.has(observed)) throw new Error('Grade UTC ou duplicação inválida');
    seen.add(observed);
    if (!Object.hasOwn(counts, quality) || datum !== 'NULL (Desconhecido / Não Confirmado)') throw new Error('Qualidade ou datum inesperado');
    const value = raw === '' ? null : Number(raw);
    if ((value === null) !== (quality === 'missing') || (value !== null && !Number.isFinite(value))) throw new Error('Valor/qualidade incompatíveis');
    counts[quality]++;
    return {
      station_id: STATION, provider_id: PROVIDER, observed_at: observed,
      raw_value: value, raw_unit: unit, standardized_value: toCentimeters(value, unit),
      reference_datum: null, provenance: 'official', quality,
      validation_state: 'pending', is_published: false,
      metadata: { audit_sha256: HASH, source_row_index: Number(sourceRow), justification },
    };
  });
  if (rows.length !== 192 || counts.good !== 171 || counts.suspect !== 13 || counts.missing !== 8) throw new Error('Totais divergentes');
  return { rows, counts, hash: HASH };
}

export function planInsert(rows, existing) {
  const keys = new Set(existing.map(row => new Date(row.observed_at).toISOString()));
  return { pending: rows.filter(row => !keys.has(row.observed_at)), conflicts: existing };
}

export function assertWrite(args, file, env) {
  if (!args.includes('--write')) return false;
  for (const flag of [`--confirm-project=${PROJECT}`, `--confirm-file=${file}`, '--confirm-count=192', `--confirm-sha256=${HASH}`, '--confirm-environment=remote-private']) {
    if (!args.includes(flag)) throw new Error('Confirmações de escrita incompletas');
  }
  if (env.INEA_ADMIN_LOCAL !== 'true' || env.CI || env.VERCEL || env.NODE_ENV === 'test') throw new Error('Execução administrativa local obrigatória');
  if (!env.SUPABASE_SECRET_KEY?.startsWith('sb_secret_')) throw new Error('SUPABASE_SECRET_KEY administrativa obrigatória');
  return true;
}

export async function insertOnly(client, rows) {
  if (rows.some(row => row.is_published !== false || row.validation_state !== 'pending' || row.reference_datum !== null)) throw new Error('Publicação/validação proibida');
  if (!rows.length) return [];
  // PostgREST: ON CONFLICT DO NOTHING, nunca DO UPDATE.
  const { data, error } = await client.from('water_level_observations').upsert(rows, {
    onConflict: 'station_id,observed_at,provider_id', ignoreDuplicates: true,
  }).select('id,observed_at');
  if (error) throw new Error('Inserção recusada; consultar estado antes de repetir');
  return data;
}
