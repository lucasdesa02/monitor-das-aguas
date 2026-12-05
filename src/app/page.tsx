import React from 'react';
import { CurrentMonitoring } from '@/components/dashboard/CurrentMonitoring';
import { Waves } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Título e Subtítulo */}
      <div className="space-y-2 border-b border-slate-200 pb-5">
        <div className="flex items-center space-x-2 text-teal-700 text-xs font-bold uppercase tracking-wider">
          <Waves className="w-4 h-4" />
          <span>Monitoramento em Tempo Real</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
          Monitoramento Hidrológico — Bacia do Muriaé
        </h1>
        <p className="text-slate-600 text-base max-w-3xl">
          Acompanhamento dos rios Carangola e Muriaé, com foco na situação de Natividade/RJ e municípios da bacia.
        </p>
      </div>

      {/* Monitoramento em Tempo Real */}
      <CurrentMonitoring />
    </div>
  );
}

