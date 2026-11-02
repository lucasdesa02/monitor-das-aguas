import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { HASH, PROJECT, STATION, PROVIDER, START, END, prepareAudit, planInsert, assertWrite, insertOnly } from './import-core.mjs';

export async function main(args = process.argv.slice(2), env = process.env) {
  if (env.CI || env.VERCEL || env.NODE_ENV === 'test') throw new Error('Somente execução local explícita');
  const file = fileURLToPath(new URL('../../data/processed/audit_48h_2020.csv', import.meta.url));
  const allowed = ['--write', '--verify', '--confirm-project=', '--confirm-file=', '--confirm-count=', '--confirm-sha256=', '--confirm-environment='];
  if (args.some(arg => !allowed.some(flag => flag.endsWith('=') ? arg.startsWith(flag) : arg === flag))) throw new Error('Opção desconhecida');
  if (args.includes('--write') && args.includes('--verify')) throw new Error('Modos incompatíveis');
  const write = assertWrite(args, file, env);
  const audit = prepareAudit(readFileSync(file));
  console.log(JSON.stringify({ mode: write ? 'write' : 'dry-run/read-only', file, hash: HASH, count: audit.rows.length, quality: audit.counts, first: audit.rows[0], last: audit.rows.at(-1).observed_at }));
  const url = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  if (url !== `https://${PROJECT}.supabase.co`) throw new Error('Projeto incompatível');
  const publicKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!publicKey) throw new Error('Chave publicável necessária para teste anônimo');
  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  const anon = createClient(url, publicKey, options);
  const secret = env.SUPABASE_SECRET_KEY;
  if (secret && (!secret.startsWith('sb_secret_') || env.INEA_ADMIN_LOCAL !== 'true')) throw new Error('Configuração administrativa inválida');
  const client = secret ? createClient(url, secret, options) : anon;
  const [s, p, link] = await Promise.all([
    client.from('stations').select('id,slug').eq('slug', 'natividade-rj').single(),
    client.from('data_providers').select('id,name').eq('name', 'INEA').single(),
    client.from('station_identifiers').select('station_id,provider_id,external_code').eq('provider_id', PROVIDER).eq('external_code', '58934500').single(),
  ]);
  if (s.error || p.error || link.error || s.data.id !== STATION || p.data.id !== PROVIDER || link.data.station_id !== STATION) throw new Error('Cadastro incompatível');
  console.log(JSON.stringify({ station: s.data, provider: p.data, identifier: link.data }));
  const scoped = c => c.from('water_level_observations').select('*').eq('station_id', STATION).eq('provider_id', PROVIDER).gte('observed_at', START).lt('observed_at', END).limit(1000);
  const publicResult = await scoped(anon);
  if (publicResult.error) throw new Error('Falha na leitura anônima');
  console.log(JSON.stringify({ anonymousVisible: publicResult.data.length, note: 'Antes da importação, zero não comprova isolamento de registros inexistentes.' }));
  if (publicResult.data.length) throw new Error('Observações do intervalo visíveis ao visitante; revisar antes de prosseguir');
  if (!secret) {
    console.log('INCOMPLETO: sem SUPABASE_SECRET_KEY; conflitos privados e pós-importação não verificáveis. Nenhuma escrita.');
    if (args.includes('--verify')) throw new Error('Verificação requer leitura administrativa');
    return;
  }
  const current = await scoped(client);
  if (current.error) throw new Error('Falha na leitura administrativa');
  const plan = planInsert(audit.rows, current.data);
  console.log(JSON.stringify({ pending: plan.pending.length, conflicts: plan.conflicts.map(row => ({ id: row.id, observed_at: row.observed_at, validation_state: row.validation_state, is_published: row.is_published })) }));
  if (write) {
    const inserted = await insertOnly(client, plan.pending);
    console.log(JSON.stringify({ inserted: inserted.length, concurrentConflicts: plan.pending.length - inserted.length }));
  }
  if (write || args.includes('--verify')) {
    const [after, visitor] = await Promise.all([scoped(client), scoped(anon)]);
    if (after.error || visitor.error || visitor.data.length || after.data.length !== 192) throw new Error('Verificação pós-importação falhou');
    for (const expected of audit.rows) {
      const actual = after.data.find(row => new Date(row.observed_at).toISOString() === expected.observed_at);
      for (const field of ['raw_value', 'raw_unit', 'standardized_value', 'reference_datum', 'quality', 'provenance', 'validation_state', 'is_published']) {
        if (!actual || actual[field] !== expected[field]) throw new Error('Divergência pós-importação; nenhum registro será atualizado');
      }
    }
    console.log('VERIFICADO: 192 registros privados, conteúdo preservado, zero visível anonimamente.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(() => { console.error('Operação interrompida. Verifique cadastro, arquivo, confirmações e configuração; credenciais e erros remotos omitidos.'); process.exitCode = 1; });
}
