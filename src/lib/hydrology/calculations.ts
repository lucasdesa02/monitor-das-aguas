/**
 * Funções puras e testáveis para cálculos hidrológicos e validações.
 */

export interface CalculationResult {
  value: number | null;
  formatted: string;
  status: 'success' | 'insufficient_data' | 'invalid_input';
}

/**
 * Calcula a variação absoluta entre a medição atual e a anterior.
 */
export function calculateVariation(current: number | null, previous: number | null): CalculationResult {
  if (current === null || previous === null || isNaN(current) || isNaN(previous)) {
    return {
      value: null,
      formatted: '—',
      status: 'insufficient_data',
    };
  }

  const diff = Math.round((current - previous) * 100) / 100;
  const sign = diff > 0 ? '+' : '';
  return {
    value: diff,
    formatted: `${sign}${diff} cm`,
    status: 'success',
  };
}

/**
 * Calcula a taxa média de variação por hora entre duas medições e intervalos de tempo.
 */
export function calculateHourlyRate(
  current: number | null,
  previous: number | null,
  hoursElapsed: number
): CalculationResult {
  if (
    current === null ||
    previous === null ||
    hoursElapsed <= 0 ||
    isNaN(current) ||
    isNaN(previous) ||
    isNaN(hoursElapsed)
  ) {
    return {
      value: null,
      formatted: '—',
      status: 'insufficient_data',
    };
  }

  const rate = Math.round(((current - previous) / hoursElapsed) * 100) / 100;
  if (!isFinite(rate)) {
    return {
      value: null,
      formatted: '—',
      status: 'invalid_input',
    };
  }

  const sign = rate > 0 ? '+' : '';
  return {
    value: rate,
    formatted: `${sign}${rate} cm/h`,
    status: 'success',
  };
}

/**
 * Converte unidades de nível (ex: cm para metros).
 */
export function convertLevelUnit(value: number | null, fromUnit: 'cm' | 'm', toUnit: 'cm' | 'm'): number | null {
  if (value === null || isNaN(value)) return null;
  if (fromUnit === toUnit) return value;
  if (fromUnit === 'cm' && toUnit === 'm') return Math.round((value / 100) * 1000) / 1000;
  if (fromUnit === 'm' && toUnit === 'cm') return Math.round(value * 100 * 10) / 10;
  return value;
}

/**
 * Formata valores numéricos com segurança, evitando NaN/Infinity.
 */
export function formatValue(val: number | null, unit: string = 'cm'): string {
  if (val === null || val === undefined || isNaN(val) || !isFinite(val)) {
    return '—';
  }
  return `${val} ${unit}`;
}

/**
 * Valida se um timestamp ISO é válido.
 */
export function validateTimestamp(isoString: string): boolean {
  const d = new Date(isoString);
  return !isNaN(d.getTime());
}
