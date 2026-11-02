import React from 'react';
import { NatividadePanel } from '@/components/dashboard/NatividadePanel';
import { IndicatorsGrid } from '@/components/dashboard/IndicatorsGrid';
import { TimeSeriesChart } from '@/components/dashboard/TimeSeriesChart';
import { StationsSummary } from '@/components/dashboard/StationsSummary';
import { InstitutionalLinks } from '@/components/dashboard/InstitutionalLinks';
import { CurrentMonitoring } from '@/components/dashboard/CurrentMonitoring';
import { AnaMetadataPanel } from '@/components/dashboard/AnaMetadataPanel';
import { GloFasPanel } from '@/components/dashboard/GloFasPanel';
import { ShieldAlert, Waves } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Título e Subtítulo */}
      <div className="space-y-2 border-b border-slate-200 pb-5">
        <div className="flex items-center space-x-2 text-teal-700 text-xs font-bold uppercase tracking-wider">
          <Waves className="w-4 h-4" />
          <span>Fase 1 — Versão Pública e Experimental</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
          Monitoramento Hidrológico — Bacia do Muriaé
        </h1>
        <p className="text-slate-600 text-base max-w-3xl">
          Acompanhamento dos rios Carangola e Muriaé, com foco inicial na situação de Natividade/RJ.
        </p>
      </div>

      {/* Aviso Crítico Inicial */}
      <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-lg shadow-xs flex items-start space-x-3">
        <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-amber-900 space-y-1">
          <strong className="block font-bold text-amber-950">Aviso Importante de Segurança Hidrológica:</strong>
          <p>
            Esta plataforma encontra-se na Fase 1 (estruturação e demonstração). Os dados oficiais em tempo real ainda não estão integrados. A ausência de leituras não significa segurança ou estabilidade. Em caso de risco de enchente, siga sempre as orientações oficiais da Defesa Civil.
          </p>
        </div>
      </div>

      {/* Monitoramento das estações atuais */}
      <CurrentMonitoring />

      {/* Metadados de Estações Oficiais — SNIRH/ANA */}
      <AnaMetadataPanel />

      {/* Vazão Modelada GloFAS — Natividade/RJ (coordenadas aproximadas) */}
      <GloFasPanel latitude={-21.116} longitude={-41.883} />

      {/* Situação de Natividade */}
      <NatividadePanel />

      {/* 8.2 Indicadores */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Indicadores Atuais da Bacia</h2>
        <IndicatorsGrid />
      </div>

      {/* 8.3 Demonstração Gráfica */}
      <TimeSeriesChart />

      {/* 8.4 Resumo das Estações */}
      <StationsSummary />

      {/* 8.5 Informações Institucionais */}
      <InstitutionalLinks />
    </div>
  );
}

