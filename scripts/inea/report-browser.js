/* Renderização SVG nativa offline: nenhum fetch, biblioteca remota ou credencial. */
(() => {
  const points = JSON.parse(document.getElementById('series').textContent);
  const byId = id => document.getElementById(id);
  const colors = { good: '#087f83', suspect: '#b45309', missing: '#94a3b8' };
  const tools = reportTools; // Injetado pelo gerador, sem dependência externa.
  const flags = new Map(tools.contextualFlags(points).map(flag => [flag.time, flag]));
  const warning = p => flags.get(p.time)?.message || '';
  const zone = () => byId('zone').value;
  const date = time => tools.formatTime(time, zone());
  const number = value => value === null ? '—' : value.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  const svgNode = (parent, tag, attrs, text) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, String(value)));
    if (text) el.textContent = text;
    parent.appendChild(el);
    return el;
  };
  function details(p) {
    byId('tooltip').textContent = `${date(p.time)} (${zone()}) | ${p.value === null ? 'Sem medição' : number(p.value) + ' cm'} | Fonte INEA | ${p.quality} | Validação pendente | ${warning(p)} ${flags.get(p.time)?.reason || ''}`;
  }
  function draw() {
    const start = Number(byId('start').value);
    const end = Math.max(start + 1, Number(byId('end').value));
    byId('end').value = end;
    const visible = points.slice(start, end + 1);
    byId('interval').textContent = `${date(visible[0].time)} — ${date(visible.at(-1).time)} • ${visible.length} registros`;
    const svg = byId('chart'); svg.replaceChildren();
    const mode = byId('mode').value;
    const scale = tools.scale(visible, mode);
    const { low, high } = scale;
    const stats = tools.statistics(visible);
    byId('context-warning').textContent = `${visible.filter(p => flags.has(p.time)).length} leituras good com comportamento atípico no intervalo — revisão recomendada. Anel violeta e aviso na tabela: classificação original mantida, sem exclusão da escala. Heurística contextual exploratória, não validação institucional.`;
    byId('scale-note').textContent = scale.empty
      ? 'Sem leituras aptas para escala neste intervalo. Consulte a tabela ou alterne para Auditoria completa. Indicadores na borda não representam posição em escala.'
      : `${mode === 'observed' ? 'Escala baseada somente em good, com margem de 8% (mínimo 1 cm).' : 'Amplitude completa, incluindo suspect.'} ${scale.outside.length} suspeitos fora da escala: ▲ acima / ▼ abaixo. Toque nos indicadores para consultar o valor original.`;
    const rateText = pair => pair ? `${number(pair.rate)} cm/h (${date(pair.from)} → ${date(pair.to)})` : 'não observada';
    byId('stats').textContent = ['Estatísticas do intervalo selecionado',
      ...Object.entries(stats.classes).map(([q, s]) => `${q}: ${s.count} leituras • mínimo ${number(s.min)} / máximo ${number(s.max)} cm`),
      `Maior subida: ${rateText(stats.rise)} • Maior descida: ${rateText(stats.fall)}`,
      `Cobertura com medição (good + suspect): ${number(stats.coverage)}% • good: ${number(stats.goodCoverage)}% • ${number(stats.durationHours)} h em ${stats.slots} intervalos de 15 min (fim exclusivo).`,
      `Fuso exibido: ${zone()}. Missing não possui extremos numéricos.`].join('\n');
    byId('time-heading').textContent = `Data/hora (${zone()})`;
    byId('tooltip').textContent = `Selecione um ponto. Fuso: ${zone()}. Valores originais preservados.`;
    drawStrip();
    const x = time => 80 + (time - visible[0].time) / (visible.at(-1).time - visible[0].time) * 880;
    const y = value => 340 - (value - low) / (high - low) * 300;
    svgNode(svg, 'text', { x: 12, y: 20, fill: '#172b42' }, 'Nível (cm)');
    for (let i = 0; i <= 5; i++) {
      const v = low + (high - low) * i / 5;
      svgNode(svg, 'line', { x1: 80, x2: 960, y1: y(v), y2: y(v), stroke: '#e2e8f0' });
      svgNode(svg, 'text', { x: 70, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 12 }, scale.empty ? '—' : number(v));
      const t = visible[0].time + (visible.at(-1).time - visible[0].time) * i / 5;
      svgNode(svg, 'text', { x: x(t), y: 375, 'text-anchor': 'middle', 'font-size': 12 }, tools.formatTime(t, zone(), true));
    }
    svgNode(svg, 'text', { x: 520, y: 408, 'text-anchor': 'middle' }, `Data e horário (${zone()})`);
    let previous = null, rising = 0, falling = 0, stable = 0, maxDelta = 0;
    visible.forEach(p => {
      if (p.quality === 'missing') {
        svgNode(svg, 'rect', { x: Math.max(80, x(p.time) - 3), y: 40, width: 6, height: 300, fill: colors.missing, opacity: 0.35 });
        previous = null; return;
      }
      if (p.quality === 'good' && previous && p.time - previous.time === 900000) {
        svgNode(svg, 'line', { x1: x(previous.time), y1: y(previous.value), x2: x(p.time), y2: y(p.value), stroke: colors.good, 'stroke-width': 2 });
        const delta = p.value - previous.value;
        if (delta > 0) rising++; else if (delta < 0) falling++; else stable++;
        maxDelta = Math.max(maxDelta, Math.abs(delta));
      }
      const outside = scale.empty || p.value < low || p.value > high;
      const py = Math.min(340, Math.max(40, y(p.value)));
      const triangle = p.value < low
        ? `${x(p.time)},340 ${x(p.time)-8},328 ${x(p.time)+8},328`
        : `${x(p.time)},40 ${x(p.time)-8},52 ${x(p.time)+8},52`;
      const attrs = p.quality === 'suspect'
        ? { points: outside ? triangle : `${x(p.time)},${py-6} ${x(p.time)+6},${py} ${x(p.time)},${py+6} ${x(p.time)-6},${py}` }
        : { cx: x(p.time), cy: py, r: 4 };
      const mark = svgNode(svg, p.quality === 'suspect' ? 'polygon' : 'circle', { ...attrs, fill: colors[p.quality], stroke: flags.has(p.time) ? '#7e22ce' : 'none', 'stroke-width': 4, tabindex: 0, role: 'button', 'aria-label': `${date(p.time)}, ${p.value} cm, ${p.quality}` });
      svgNode(mark, 'title', {}, `${date(p.time)} | ${p.value} cm | INEA | ${p.quality}`);
      ['mouseenter', 'focus', 'click'].forEach(event => mark.addEventListener(event, () => details(p)));
      previous = p.quality === 'good' ? p : null;
    });
    byId('analysis').textContent = `Pares good consecutivos: ${rising} subidas, ${falling} descidas e ${stable} estáveis. Maior variação absoluta entre esses pares: ${stats.pairs.length ? number(maxDelta) + ' cm em 15 min' : 'não disponível (sem pares aptos)' }. Descrição retrospectiva, não previsão.`;
    const tbody = byId('readings'); tbody.replaceChildren();
    visible.forEach(p => {
      const tr = document.createElement('tr');
      [date(p.time), p.value === null ? '— (lacuna)' : number(p.value), [p.quality, warning(p)].filter(Boolean).join(' — '), 'INEA', number(stats.pairs.find(pair => pair.to === p.time)?.delta ?? null)].forEach(value => { const td = document.createElement('td'); td.textContent = value; tr.appendChild(td); });
      tbody.appendChild(tr);
    });
  }
  function drawStrip() {
  byId('strip').replaceChildren();
  points.forEach((p, i) => {
    const mark = svgNode(byId('strip'), 'rect', { x: 80 + i * 880 / 192, y: 5, width: 880 / 192 - 0.5, height: 26, fill: colors[p.quality], tabindex: 0, 'aria-label': `${date(p.time)} ${p.quality}` });
    svgNode(mark, 'title', {}, `${date(p.time)} | ${p.quality}`);
    ['mouseenter', 'focus', 'click'].forEach(event => mark.addEventListener(event, () => details(p)));
  });
  svgNode(byId('strip'), 'text', { x: 80, y: 55 }, date(points[0].time));
  svgNode(byId('strip'), 'text', { x: 960, y: 55, 'text-anchor': 'end' }, date(points.at(-1).time));
  }
  ['start', 'end', 'mode', 'zone'].forEach(id => byId(id).addEventListener('input', () => { if (id === 'start' || id === 'end') byId('window').value = 'custom'; draw(); }));
  byId('window').addEventListener('change', () => {
    const hours = byId('window').value;
    if (hours === 'custom') return;
    if (hours === 'all') { byId('start').value = 0; byId('end').value = 191; }
    else { const size = Number(hours) * 4; const start = Math.min(Number(byId('start').value), 192 - size); byId('start').value = start; byId('end').value = start + size - 1; }
    draw();
  });
  byId('reset').addEventListener('click', () => { byId('window').value = 'all'; byId('start').value = 0; byId('end').value = 191; draw(); });
  draw();
})();
