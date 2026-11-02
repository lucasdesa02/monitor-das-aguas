export function debounce<T extends (...args: unknown[]) => unknown>(
  fn: T,
  delay: number
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  
  return (...args: Parameters<T>) => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
    timeoutId = setTimeout(() => {
      fn(...args);
      timeoutId = null;
    }, delay);
  };
}

export function formatToLocalTime(utcIsoString: string): string {
  try {
    const d = new Date(utcIsoString);
    return d.toLocaleString('pt-BR', { 
      timeZone: 'America/Sao_Paulo', 
      dateStyle: 'short', 
      timeStyle: 'medium' 
    });
  } catch {
    return utcIsoString;
  }
}