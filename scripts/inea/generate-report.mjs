import { readFileSync, mkdirSync, writeFileSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { PROJECT, STATION, PROVIDER, START, END } from './import-core.mjs';
import { renderReport } from './report-core.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
export function assertOutsideWorkspace(directory) {
  const rel = relative(realpathSync(root), realpathSync(directory));
  if (!rel || (!rel.startsWith('..') && !isAbsolute(rel))) throw new Error('Relatório deve ficar fora do workspace');
}

export async function generateReport(env = process.env) {
  if (env.INEA_ADMIN_LOCAL !== 'true' || env.CI || env.VERCEL || env.NODE_ENV === 'test' || !env.SUPABASE_SECRET_KEY?.startsWith('sb_secret_')) throw new Error('Configure INEA_ADMIN_LOCAL=true e SUPABASE_SECRET_KEY no ambiente protegido local');
  const url = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  if (url !== `https://${PROJECT}.supabase.co`) throw new Error('Projeto incorreto');
  const client = createClient(url, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }, global: {
    fetch: (input, init) => {
      const method = (init?.method || 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD') throw new Error('Somente leitura permitida');
      return fetch(input, init);
    },
  } });
  const { data: link, error: linkError } = await client.from('station_identifiers').select('station_id,provider_id,external_code').eq('station_id', STATION).eq('provider_id', PROVIDER).eq('external_code', '58934500').single();
  if (linkError || !link) throw new Error('Cadastro incompatível');
  const { data, error } = await client.from('water_level_observations')
    .select('station_id,provider_id,observed_at,raw_value,raw_unit,standardized_value,quality,provenance,reference_datum,validation_state,is_published')
    .eq('station_id', STATION).eq('provider_id', PROVIDER).gte('observed_at', START).lt('observed_at', END).order('observed_at').limit(193);
  if (error) throw new Error('Leitura administrativa falhou');
  const html = renderReport(data, readFileSync(new URL('./report-browser.js', import.meta.url), 'utf8'));
  if (html.includes(env.SUPABASE_SECRET_KEY) || /sb_secret_|sb_publishable_/.test(html)) throw new Error('Segredo detectado no relatório');
  const dir = join(homedir(), 'MonitorDasAguas-Privado');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  assertOutsideWorkspace(dir);
  const output = join(dir, `natividade-2020-${Date.now()}.private.html`);
  writeFileSync(output, html, { flag: 'wx', mode: 0o600 });
  console.log(`Relatório privado gerado (192 registros): ${output}`);
  return output;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length !== 2) { console.error('Nenhum argumento é aceito. Configure o ambiente protegido.'); process.exitCode = 1; }
  else generateReport().catch(() => { console.error('Relatório não gerado: verifique credencial administrativa local, projeto, cadastro e integridade dos 192 registros. Erros remotos omitidos por segurança.'); process.exitCode = 1; });
}
