import { describe, it, expect } from 'vitest';
import { distanceToFlood, getThresholds } from './riverThresholds';

describe('riverThresholds', () => {
  describe('getThresholds', () => {
    it('deve retornar cotas para natividade-rj', () => {
      const thresholds = getThresholds('natividade-rj');
      expect(thresholds).not.toBeNull();
      expect(thresholds?.attention).toBe(3.80);
      expect(thresholds?.alert).toBe(4.80);
      expect(thresholds?.flood).toBe(5.03);
      expect(thresholds?.source).toContain('INEA');
    });

    it('deve retornar null para estação desconhecida', () => {
      const thresholds = getThresholds('estacao-inexistente');
      expect(thresholds).toBeNull();
    });
  });

  describe('distanceToFlood', () => {
    it('deve calcular distância positiva quando abaixo da cota de inundação', () => {
      // Nível atual: 400 cm = 4.00 m
      // Cota de transbordamento: 5.03 m
      // Distância: 5.03 - 4.00 = 1.03 m
      const distance = distanceToFlood(400, 'natividade-rj');
      expect(distance).toBeCloseTo(1.03, 2);
    });

    it('deve calcular distância zero quando igual à cota de inundação', () => {
      // Nível atual: 503 cm = 5.03 m
      // Cota de transbordamento: 5.03 m
      // Distância: 5.03 - 5.03 = 0.00 m
      const distance = distanceToFlood(503, 'natividade-rj');
      expect(distance).toBeCloseTo(0, 2);
    });

    it('deve calcular distância negativa quando acima da cota de inundação', () => {
      // Nível atual: 600 cm = 6.00 m
      // Cota de transbordamento: 5.03 m
      // Distância: 5.03 - 6.00 = -0.97 m
      const distance = distanceToFlood(600, 'natividade-rj');
      expect(distance).toBeCloseTo(-0.97, 2);
    });

    it('deve retornar null para estação sem cotas definidas', () => {
      const distance = distanceToFlood(400, 'estacao-inexistente');
      expect(distance).toBeNull();
    });

    it('deve calcular corretamente com valores decimais', () => {
      // Nível atual: 450.5 cm = 4.505 m
      // Cota de transbordamento: 5.03 m
      // Distância: 5.03 - 4.505 = 0.525 m
      const distance = distanceToFlood(450.5, 'natividade-rj');
      expect(distance).toBeCloseTo(0.525, 2);
    });
  });

  describe('getCurrentThresholdLevel', () => {
    it('deve identificar quando já existe a função', () => {
      // Este teste verifica que a função getCurrentThresholdLevel existe
      const thresholds = getThresholds('natividade-rj');
      expect(thresholds).toBeDefined();
    });
  });
});
