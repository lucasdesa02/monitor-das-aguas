import React from 'react';
import { Clock, AlertCircle } from 'lucide-react';

export default function HistoricoPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Título */}
      <div className="space-y-2 border-b border-slate-200 pb-5">
        <div className="flex items-center space-x-2 text-teal-700 text-xs font-bold uppercase tracking-wider">
          <Clock className="w-4 h-4" />
          <span>Memória Hidrológica</span>
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
          Histórico de Enchentes e Eventos Críticos
        </h1>
        <p className="text-slate-600 text-base max-w-3xl">
          Registro documental de grandes cheias e eventos hidrometeorológicos históricos na bacia do Rio Muriaé.
        </p>
      </div>

      {/* Aviso */}
      <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex items-start space-x-3 text-xs sm:text-sm text-amber-900">
        <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <p>
          <strong>Estrutura Visual da Fase 1:</strong> Esta seção foi estruturada para receber registros históricos validados documentalmente. Nenhum evento não documentado foi cadastrado nesta etapa.
        </p>
      </div>

      {/* Caixa Informativa */}
      <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-200 text-center space-y-3 max-w-2xl mx-auto">
        <Clock className="w-10 h-10 text-teal-600 mx-auto" />
        <h2 className="text-lg font-bold text-slate-900">Acervo em Construção</h2>
        <p className="text-sm text-slate-600">
          A curadoria de eventos históricos com relatórios oficiais da Defesa Civil e do SGB será incorporada nas próximas fases do projeto.
        </p>
      </div>
    </div>
  );
}
