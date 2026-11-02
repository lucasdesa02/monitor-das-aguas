import { STATION, PROVIDER, START } from './import-core.mjs';
import { reportMath } from './report-math.mjs';
import { toCentimeters } from '../../src/lib/hydrology/units.mjs';

/** Allowlist: nunca serializar a resposta administrativa inteira. */
export function validateReport(rows) {
  if (!Array.isArray(rows) || rows.length !== 192) throw new Error('Esperados 192 registros');
  const counts = { good: 0, suspect: 0, missing: 0 };
  const points = rows.map((r, i) => {
    const time = Date.parse(r.observed_at);
    if (time !== Date.parse(START) + i * 900000) throw new Error('Grade UTC inválida ou duplicada');
    if (r.station_id !== STATION || r.provider_id !== PROVIDER || r.provenance !== 'official' || r.is_published !== false || r.validation_state !== 'pending' || r.reference_datum !== null) throw new Error('Estado cadastral, publicação ou datum divergente');
    if (!Object.hasOwn(counts, r.quality)) throw new Error('Qualidade inválida');
    if ((r.raw_value === null) !== (r.quality === 'missing') || r.standardized_value !== toCentimeters(r.raw_value, r.raw_unit)) throw new Error('Conversão ou ausência inconsistente');
    counts[r.quality]++;
    return { time, value: r.standardized_value, quality: r.quality };
  });
  if (counts.good !== 171 || counts.suspect !== 13 || counts.missing !== 8) throw new Error('Contagens divergentes');
  return { points, counts };
}

export function goodSegments(points) {
  const segments = [];
  let current = [];
  for (const p of points) {
    if (p.quality !== 'good') { if (current.length) segments.push(current); current = []; continue; }
    if (current.length && p.time - current.at(-1).time !== 900000) { segments.push(current); current = []; }
    current.push(p);
  }
  if (current.length) segments.push(current);
  return segments;
}

export function renderReport(rows, browserCode) {
  const report = validateReport(rows);
  const payload = JSON.stringify(report.points).replaceAll('<', '\\u003c');
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; img-src 'none'; base-uri 'none'; form-action 'none'">
<title>Natividade — série histórica privada INEA</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#edf2f7;color:#172b42;font:16px system-ui,sans-serif}main{max-width:1200px;margin:auto;padding:24px}header{background:#102b46;color:white;padding:28px;border-radius:16px}h1{margin:8px 0}p{line-height:1.6}.tag{color:#72e5d0;font-weight:700}.warning{background:#fff2cd;padding:16px;border-left:5px solid #a45a00}.cards{display:flex;flex-wrap:wrap;gap:12px;margin:20px 0}.cards div{background:white;padding:16px;flex:1;min-width:120px;border-radius:10px}.cards strong{display:block;font-size:28px}.panel{background:white;padding:20px;border-radius:16px;margin:16px 0}svg{width:100%;height:auto;min-height:250px}label{display:inline-block;margin:8px}input{max-width:100%}button{padding:9px;border:1px solid #718096;border-radius:6px;background:white;cursor:pointer}#tooltip{padding:14px;background:#102b46;color:white;min-height:70px;border-radius:8px}.legend{display:flex;flex-wrap:wrap;gap:20px}.good{color:#087f83}.suspect{color:#a94a00}.missing{color:#596778}table{border-collapse:collapse;width:100%;font-size:14px}td,th{padding:8px;border-bottom:1px solid #ddd;text-align:left}.scroll{overflow:auto;max-height:360px}footer{font-size:14px} @media(max-width:600px){main{padding:10px}.panel{padding:10px}h1{font-size:24px}}
.controls{display:flex;flex-wrap:wrap;background:#eef6f7;border-radius:10px;padding:10px}select{max-width:100%;padding:10px;border:1px solid #718096;border-radius:6px;background:white;color:#172b42}label{font-weight:600}select:focus-visible,button:focus-visible,[tabindex]:focus-visible{outline:3px solid #0284c7;outline-offset:3px}.statistics{white-space:pre-line;line-height:1.8;background:#f3f7fa;border-radius:10px;padding:16px}#scale-note{border-left:4px solid #b45309;padding-left:12px}#strip{min-height:70px}#chart{touch-action:manipulation}.legend{font-size:14px}
</style><main><header><span class="tag">ADMINISTRATIVO LOCAL • NÃO PUBLICADO</span><h1>Natividade/RJ — Rio Carangola</h1><p>INEA • Estação 58934500 • Série histórica de 2020</p></header>
<p class="warning"><strong>Não representa a situação atual do rio.</strong> Referencial não confirmado; validação institucional pendente. “good” significa apenas aprovação na triagem automática. Não comparar com cotas municipais nem utilizar para previsão de inundação.</p>
<div class="cards"><div>Total<strong>192</strong></div><div>good<strong>171</strong></div><div>suspect<strong>13</strong></div><div>missing<strong>8</strong></div></div>
<section class="panel"><h2>Evolução do nível — centímetros</h2><p>Período original: 01/01/2020 00:00 UTC a 03/01/2020 00:00 UTC (fim exclusivo). Instantes originais preservados em UTC.</p>
<div class="controls"><label>Visualização <select id="mode"><option value="observed">A — Evolução observada (escala good)</option><option value="audit">B — Auditoria completa</option></select></label><label>Fuso <select id="zone"><option value="America/Sao_Paulo">Brasília — America/Sao_Paulo</option><option value="UTC">UTC</option></select></label><label>Janela <select id="window"><option value="custom">Intervalo personalizado</option><option value="all" selected>48 horas</option><option value="24">24 horas</option><option value="6">6 horas</option><option value="1">1 hora</option></select></label></div>
<p id="context-warning" class="warning" role="status"></p><p id="scale-note" role="status"></p><div id="stats" class="statistics"></div>
<label>Início <input id="start" type="range" min="0" max="190" value="0"></label><label>Fim <input id="end" type="range" min="1" max="191" value="191"></label><button id="reset">Restaurar 48 horas</button>
<p id="interval"></p><div class="legend"><span class="good">● good — linha apenas entre leituras consecutivas</span><span class="suspect">◆ suspect — pontos isolados</span><span class="missing">▧ missing — faixas sem medição</span></div>
<svg id="chart" viewBox="0 0 1000 420" role="img" aria-label="Nível em centímetros ao longo do tempo UTC"></svg>
<div id="tooltip" role="status" aria-live="polite">Selecione um ponto ou consulte a tabela para detalhes.</div><p id="analysis"></p>
<h3>Distribuição temporal das classificações</h3><svg id="strip" viewBox="0 0 1000 70" role="img" aria-label="Distribuição das 192 classificações durante 48 horas"></svg></section>
<section class="panel"><h2>Leituras no intervalo selecionado</h2><div class="scroll"><table><thead><tr><th id="time-heading">Data/hora</th><th>Nível (cm)</th><th>Classificação</th><th>Fonte</th><th>Δ good consecutivos (cm)</th></tr></thead><tbody id="readings"></tbody></table></div></section>
<footer>Relatório privado: contém medições históricas. Não enviar ao Git, publicar ou compartilhar sem autorização. Nenhuma interpolação; suspeitos não corrigidos; variações calculadas somente entre good consecutivos.</footer></main>
<script id="series" type="application/json">${payload}</script><script>const reportTools = (${reportMath.toString()})();\n${browserCode}</script></html>`;
}
