/** Funções puras compartilhadas pelo teste e pelo HTML offline. */
export function reportMath() {
  const step = 900000;
  function formatTime(time, zone = 'UTC', short = false) {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: zone, day: '2-digit', month: '2-digit',
      ...(short ? {} : { year: 'numeric' }), hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).format(new Date(time));
  }
  function statistics(points) {
    const classes = {};
    for (const quality of ['good', 'suspect', 'missing']) {
      const group = points.filter(p => p.quality === quality);
      const values = group.filter(p => Number.isFinite(p.value)).map(p => p.value);
      classes[quality] = { count: group.length, min: values.length ? Math.min(...values) : null, max: values.length ? Math.max(...values) : null };
    }
    const pairs = [];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      if (a.quality === 'good' && b.quality === 'good' && b.time - a.time === step && Number.isFinite(a.value) && Number.isFinite(b.value)) {
        const delta = b.value - a.value;
        pairs.push({ from: a.time, to: b.time, delta, rate: delta * 4 });
      }
    }
    const rise = pairs.filter(p => p.rate > 0).sort((a, b) => b.rate - a.rate)[0] || null;
    const fall = pairs.filter(p => p.rate < 0).sort((a, b) => a.rate - b.rate)[0] || null;
    const slots = points.length ? Math.round((points.at(-1).time - points[0].time) / step) + 1 : 0;
    return { classes, pairs, rise, fall, slots, durationHours: slots / 4,
      coverage: slots ? (classes.good.count + classes.suspect.count) / slots * 100 : 0,
      goodCoverage: slots ? classes.good.count / slots * 100 : 0 };
  }
  function scale(points, mode = 'observed') {
    if (!['observed', 'audit'].includes(mode)) throw new Error('Modo inválido');
    const values = points.filter(p => Number.isFinite(p.value) && (mode === 'audit' || p.quality === 'good')).map(p => p.value);
    if (!values.length) return { low: 0, high: 1, empty: true, outside: [] };
    const min = Math.min(...values), max = Math.max(...values);
    const margin = Math.max(1, (max - min) * 0.08);
    const low = min - margin, high = max + margin;
    return { low, high, empty: false, outside: points.filter(p => p.quality === 'suspect' && (p.value < low || p.value > high)) };
  }
  // Sinalização exploratória, nunca reclassificação ou validação institucional.
  function contextualFlags(points) {
    const median = values => { const sorted = [...values].sort((a, b) => a - b); const m = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2; };
    return points.flatMap((p, i) => {
      if (p.quality !== 'good' || !Number.isFinite(p.value)) return [];
      const neighbors = [points[i - 1], points[i + 1]].filter(Boolean);
      const uncertain = neighbors.some(n => n.quality !== 'good' || Math.abs(n.time - p.time) !== step);
      const baseline = points.slice(0, i).filter(n => n.quality === 'good' && Number.isFinite(n.value) && p.time - n.time > 0 && p.time - n.time <= 6 * 3600000);
      if (!uncertain || baseline.length < 6) return [];
      const center = median(baseline.map(n => n.value));
      const mad = median(baseline.map(n => Math.abs(n.value - center)));
      const threshold = Math.max(200, 6 * 1.4826 * mad);
      if (Math.abs(p.value - center) <= threshold) return [];
      return [{ time: p.time, baseline: center, threshold, difference: p.value - center,
        message: 'Leitura good com comportamento atípico — revisão recomendada',
        reason: 'Contexto adjacente incerto e desvio da mediana de good nas 6h anteriores. Heurística exploratória; não é taxa nem prova de erro.' }];
    });
  }
  return { formatTime, statistics, scale, contextualFlags };
}
