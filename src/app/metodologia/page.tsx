import React from 'react';
import { BookOpen, ShieldAlert } from 'lucide-react';

export default function MetodologiaPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Título */}
      <div className="space-y-2 border-b border-slate-200 pb-5">
        <div className="flex items-center space-x-2 text-teal-700 text-xs font-bold uppercase tracking-wider">
          <BookOpen className="w-4 h-4" />
          <span>Transparência e Ciência</span>
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
          Metodologia, Limitações e Segurança Hidrológica
        </h1>
        <p className="text-slate-600 text-base">
          Diretrizes técnicas, conceitos e princípios norteadores da plataforma Monitor das Águas.
        </p>
      </div>

      {/* Conteúdo Técnico */}
      <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-200 space-y-8 text-sm text-slate-700 leading-relaxed">
        {/* Seção 1 */}
        <div className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900 border-b pb-2">1. Objetivo do Projeto</h2>
          <p>
            O <strong>Monitor das Águas — Bacia do Muriaé</strong> é uma plataforma pública, gratuita e independente de visualização de dados hidrometeorológicos. Seu foco principal é ampliar a transparência e o acesso à informação para os municípios da bacia do Rio Muriaé, com ênfase inicial em Natividade/RJ.
          </p>
        </div>

        {/* Seção 2 */}
        <div className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900 border-b pb-2">2. Conceitos Fundamentais</h2>
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong>Nível vs. Vazão:</strong> O <em>nível</em> representa a altura da lâmina d&apos;água em relação a uma referência física na estação (em centímetros ou metros). A <em>vazão</em> representa o volume de água que escoa por unidade de tempo (em metros cúbicos por segundo — m³/s), calculada por meio de curvas-chave validadas.
            </li>
            <li>
              <strong>Dado Observado vs. Previsto:</strong> O <em>dado observado</em> é a medição real captada por sensores no momento da observação. O <em>dado previsto</em> é um prognóstico numérico gerado por modelos meteorológicos.
            </li>
            <li>
              <strong>Oficial, Experimental e Demonstrativo:</strong> Dados oficiais provêm de órgãos competentes (ANA, SGB, INEA). Dados experimentais estão em fase de validação técnica. Dados demonstrativos são simulações puramente didáticas para testes de interface.
            </li>
          </ul>
        </div>

        {/* Seção 3 */}
        <div className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900 border-b pb-2">3. Dados Demonstrativos na Fase 1</h2>
          <p>
            Para validar a interface de gráficos e séries temporais, esta versão utiliza um conjunto de dados simulados e determinísticos. Esses dados <strong>nunca</strong> devem ser confundidos com medições reais de campo do Rio Carangola ou do Rio Muriaé.
          </p>
        </div>

        {/* Seção 4 */}
        <div className="space-y-3">
          <h2 className="text-lg font-bold text-slate-900 border-b pb-2">4. Limitações da Plataforma</h2>
          <p>
            Na Fase 1, a plataforma não possui integração ativa com APIs em tempo real. A ausência de dados em Natividade ou outras estações reflete a pendência de conectores oficiais e não indica estabilidade ou segurança hidrológica.
          </p>
        </div>

        {/* Seção 5: Aviso Defesa Civil */}
        <div className="bg-amber-50 border-l-4 border-amber-500 p-5 rounded-r-lg space-y-2 text-amber-900">
          <div className="flex items-center space-x-2 font-bold text-amber-950">
            <ShieldAlert className="w-5 h-5 text-amber-700" />
            <span>5. Importância da Defesa Civil</span>
          </div>
          <p>
            <strong>Esta plataforma não é um sistema oficial de alerta e não substitui os comunicados da Defesa Civil.</strong> Em caso de emergência ou risco de alagamento, siga estritamente as instruções das autoridades locais de proteção e defesa civil.
          </p>
        </div>
      </div>
    </div>
  );
}

