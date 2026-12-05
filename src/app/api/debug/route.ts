import { NextResponse } from 'next/server';
import { Agent as UndiciAgent, fetch as undiciFetch } from 'undici';

export const maxDuration = 30;

const INEA_URL = 'https://alertadecheias.inea.rj.gov.br/dados/baixo_paraiba_do_sul_e_itabapoana.php';
const SNIRH_URL = 'https://ows.snirh.gov.br/ords/servicos/hidro/mapa/58934500';

export async function GET() {
  const results: Record<string, unknown> = {
    timestamp: new Date().toISOString(),
    env: {
      hasAnaIdentifier: !!process.env.ANA_HIDROWEB_IDENTIFIER,
      hasAnaPassword: !!process.env.ANA_HIDROWEB_PASSWORD,
      nodeVersion: process.version,
    },
  };

  // Teste 1: SNIRH OWS /mapa/ para Natividade
  try {
    const r = await fetch(SNIRH_URL, { signal: AbortSignal.timeout(10000) });
    const j = await r.json();
    const item = (j as { items?: Array<{ nivel_ult: unknown; data_ult: unknown }> }).items?.[0];
    results.snirh = { ok: r.ok, status: r.status, nivel_ult: item?.nivel_ult, data_ult: item?.data_ult };
  } catch (e) {
    results.snirh = { error: String(e) };
  }

  // Teste 2: INEA via undici (mesmo código da rota principal)
  try {
    const agent = new UndiciAgent({ connect: { rejectUnauthorized: false } });
    const r = await undiciFetch(INEA_URL, {
      dispatcher: agent,
      signal: AbortSignal.timeout(15000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Referer': 'https://alertadecheias.inea.rj.gov.br/',
      },
    });
    const html = await r.text();
    // Verificar se contém a tabela de dados de Natividade
    const hasNatividade = html.includes('Natividade') || html.includes('NATIVIDADE');
    const hasTable = html.includes('<table') || html.includes('<tr');
    results.inea = {
      ok: r.ok,
      status: r.status,
      htmlLength: html.length,
      hasNatividade,
      hasTable,
      htmlPreview: html.slice(0, 300),
    };
  } catch (e) {
    const err = e as Error & { cause?: { code?: string; message?: string } };
    results.inea = { error: err.message, cause_code: err.cause?.code, cause_msg: err.cause?.message };
  }

  // Teste 2b: INEA via vercel.json proxy (Cloudflare CDN) — apenas em producao
  if (process.env.VERCEL_URL) {
    try {
      const proxyUrl = `https://${process.env.VERCEL_URL}/inea-proxy`;
      const r = await fetch(proxyUrl, {
        signal: AbortSignal.timeout(20000),
        headers: { 'Accept': 'text/html', 'Cache-Control': 'no-cache' },
      });
      const html = await r.text();
      const hasNatividade = html.includes('Natividade') || html.includes('NATIVIDADE');
      results.inea_via_proxy = { ok: r.ok, status: r.status, htmlLength: html.length, hasNatividade, proxyUrl };
    } catch (e) {
      const err = e as Error & { cause?: { code?: string } };
      results.inea_via_proxy = { error: String(e), cause_code: err.cause?.code };
    }
  } else {
    results.inea_via_proxy = { skipped: 'VERCEL_URL nao definido (desenvolvimento local)' };
  }

  // Teste 2c: INEA via middleware /inea-data (Cloudflare edge) — apenas em producao
  if (process.env.VERCEL_URL) {
    try {
      const middlewareUrl = `https://${process.env.VERCEL_URL}/inea-data`;
      const r = await fetch(middlewareUrl, {
        signal: AbortSignal.timeout(20000),
        headers: { 'Accept': 'text/html' },
      });
      const html = await r.text();
      const hasNatividade = html.includes('Natividade') || html.includes('NATIVIDADE');
      const hasTable = html.includes('<table') || html.includes('<tr');
      results.inea_via_middleware = { ok: r.ok, status: r.status, htmlLength: html.length, hasNatividade, hasTable, preview: html.slice(0, 300) };
    } catch (e) {
      const err = e as Error & { cause?: { code?: string } };
      results.inea_via_middleware = { error: String(e), cause_code: err.cause?.code };
    }
  } else {
    results.inea_via_middleware = { skipped: 'VERCEL_URL nao definido' };
  }

  // Teste 3: ANA HidroWebService para Natividade (se credenciais disponíveis)
  if (process.env.ANA_HIDROWEB_IDENTIFIER && process.env.ANA_HIDROWEB_PASSWORD) {
    try {
      const tokenResp = await fetch('https://www.ana.gov.br/hidrowebservice/EstacoesTelemetricas/OAUth/v1', {
        headers: {
          'Identificador': process.env.ANA_HIDROWEB_IDENTIFIER,
          'Senha': process.env.ANA_HIDROWEB_PASSWORD,
          'Accept': 'application/json',
        },
        signal: AbortSignal.timeout(15000),
      });
      if (tokenResp.ok) {
        const tokenData = await tokenResp.json() as { access_token: string };
        const seriesResp = await fetch(
          'https://www.ana.gov.br/hidrowebservice/EstacoesTelemetricas/HidrosatSerieDados/v1?' + new URLSearchParams({
            'Código da Estação': '58934500',
            'Tipo Filtro Data': 'DATA_LEITURA',
            'Data Inicial (yyyy-MM-dd)': new Date(Date.now() - 7 * 86400000).toISOString().split('T')[0],
            'Data Final (yyyy-MM-dd)': new Date().toISOString().split('T')[0],
          }),
          { headers: { 'Authorization': `Bearer ${tokenData.access_token}`, 'Accept': 'application/json' }, signal: AbortSignal.timeout(15000) }
        );
        const seriesData = await seriesResp.json() as { items?: unknown[]; code?: number; message?: string };
        results.anaHidrosat = { ok: seriesResp.ok, status: seriesResp.status, count: seriesData.items?.length, code: seriesData.code, message: seriesData.message };
      } else {
        results.anaHidrosat = { tokenError: tokenResp.status };
      }
    } catch (e) {
      results.anaHidrosat = { error: String(e) };
    }
  } else {
    results.anaHidrosat = { skipped: 'sem credenciais' };
  }

  return NextResponse.json(results, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
