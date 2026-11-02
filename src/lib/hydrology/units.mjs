/** Normaliza nível para centímetros sem alterar o valor bruto ou o datum. */
export function toCentimeters(value, unit) {
  if (unit !== 'm' && unit !== 'cm') throw new Error('Unidade não suportada');
  if (value === null) return null;
  if (!Number.isFinite(value)) throw new Error('Valor não finito');
  return Math.round(value * (unit === 'm' ? 100 : 1) * 100) / 100;
}
