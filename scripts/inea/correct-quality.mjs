import { createClient } from '@supabase/supabase-js';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { STATION, PROVIDER, PROJECT, START, END, prepareAudit } from './import-core.mjs';
const TIME = '2020-01-02T22:00:00.000Z';
export function assertTarget(row) {
  if (!row || row.station_id !== STATION || row.provider_id !== PROVIDER || new Date(row.observed_at).toISOString() !== TIME || row.raw_value !== 11.39 || row.raw_unit !== 'm' || row.standardized_value !== 1139 || row.reference_datum !== null || row.validation_state !== 'pending' || row.is_published !== false || row.provenance !== 'official' || !['good', 'suspect'].includes(row.quality)) throw new Error('Estado divergente');
}
export async function main() {
  const env = process.env;
  if (process.argv.slice(2).join(' ') !== '--apply-authorized-correction' || env.INEA_ADMIN_LOCAL !== 'true' || !env.SUPABASE_SECRET_KEY?.startsWith('sb_secret_') || env.CI || env.VERCEL) throw new Error('Credencial/confirmação ausente');
  if ((env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL) !== `https://${PROJECT}.supabase.co`) throw new Error('Projeto incorreto');
  const xlsx = readFileSync(new URL('../../data/imports/Natividade.xlsx', import.meta.url));
  if (createHash('sha256').update(xlsx).digest('hex') !== '57a7a508c8e7ea456c9613b8f35d94c58f2ee17967c0475ed0ae15e9a5bfa9ed') throw new Error('XLSX alterado');
  const expected = prepareAudit(readFileSync(new URL('../../data/processed/audit_48h_2020.csv', import.meta.url))).rows;
  const c = createClient(`https://${PROJECT}.supabase.co`, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const link = await c.from('station_identifiers').select('station_id').eq('provider_id', PROVIDER).eq('external_code', '58934500').single();
  const station = await c.from('stations').select('slug').eq('id', STATION).single();
  const provider = await c.from('data_providers').select('name').eq('id', PROVIDER).single();
  if (link.error || link.data.station_id !== STATION || station.data?.slug !== 'natividade-rj' || provider.data?.name !== 'INEA') throw new Error('Cadastro incompatível');
  const read = () => c.from('water_level_observations').select('id,station_id,provider_id,observed_at,raw_value,raw_unit,standardized_value,reference_datum,validation_state,is_published,quality,provenance').eq('station_id', STATION).eq('provider_id', PROVIDER).gte('observed_at', START).lt('observed_at', END).order('observed_at');
  const before = await read();
  if (before.error || before.data.length !== 192) throw new Error('Amostra divergente');
  const target = before.data.find(r => new Date(r.observed_at).toISOString() === TIME); assertTarget(target);
  for (let i = 0; i < 192; i++) for (const field of ['raw_value','raw_unit','standardized_value','quality','validation_state','is_published','reference_datum','provenance']) {
    const wanted = field === 'quality' && expected[i].observed_at === TIME ? target.quality : expected[i][field];
    if (before.data[i][field] !== wanted || new Date(before.data[i].observed_at).toISOString() !== expected[i].observed_at) throw new Error('Conteúdo divergente');
  }
  const dir = join(homedir(), 'MonitorDasAguas-Privado'); mkdirSync(dir, { recursive: true });
  const prefix = join(dir, `correcao-${Date.now()}`);
  const evidence = { decision: 'Prompt 15: correção única autorizada pelo usuário', source: 'Natividade.xlsx / 2020 / I187 = Suspeito; C187 = 11.39 m', before: before.data };
  writeFileSync(`${prefix}-before.json`, JSON.stringify(evidence, null, 2), { flag: 'wx', mode: 0o600 });
  if (target.quality === 'good') {
    const result = await c.from('water_level_observations').update({ quality: 'suspect' }).eq('id', target.id).eq('station_id', STATION).eq('provider_id', PROVIDER).eq('observed_at', TIME).eq('quality', 'good').eq('raw_value', 11.39).eq('raw_unit', 'm').eq('standardized_value', 1139).eq('validation_state', 'pending').eq('is_published', false).eq('provenance', 'official').is('reference_datum', null).select('id');
    if (result.error || result.data.length !== 1) throw new Error('Correção não confirmada; verificar antes de repetir');
  }
  const after = await read();
  writeFileSync(`${prefix}-after.json`, JSON.stringify({ data: after.data, readFailed: !!after.error }, null, 2), { flag: 'wx', mode: 0o600 });
  if (after.error || after.data.length !== 192) throw new Error('Verificação falhou');
  const wanted = before.data.map(r => r.id === target.id ? { ...r, quality: 'suspect' } : r);
  if (JSON.stringify(after.data) !== JSON.stringify(wanted)) throw new Error('Estado posterior divergente');
  console.log('Verificado: 170 good, 14 suspect, 8 missing. Evidência privada:', prefix);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(() => { console.error('Correção interrompida: conferir ambiente administrativo e evidências locais. Nenhuma credencial registrada.'); process.exitCode = 1; });
