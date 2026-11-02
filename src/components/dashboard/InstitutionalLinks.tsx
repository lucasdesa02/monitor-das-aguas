import React from 'react';
import { ExternalLink, BookOpen } from 'lucide-react';

export function InstitutionalLinks() {
  const sources = [
    {
      name: 'SGB / SACE — Alerta Muriaé',
      url: 'https://sace.sgb.gov.br/muriae/',
      description: 'Sistema de Alerta de Eventos Críticos do Serviço Geológico do Brasil.',
    },
    {
      name: 'ANA — Hidroweb Service / Swagger',
      url: 'https://www.ana.gov.br/hidrowebservice/swagger-ui/index.html',
      description: 'Serviços de dados hidrológicos e telemetria da Agência Nacional de Águas.',
    },
    {
      name: 'INEA — Alerta de Cheias RJ',
      url: 'https://alertadecheias.inea.rj.gov.br/mapa.php',
      description: 'Sistema de monitoramento e alerta de cheias do Instituto Estadual do Ambiente do Rio de Janeiro.',
    },
  ];

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
      <div className="flex items-center space-x-3 mb-4">
        <div className="p-2 bg-slate-900 text-teal-400 rounded-lg">
          <BookOpen className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-900">Fontes Oficiais e Referências Externas</h3>
          <p className="text-xs text-slate-500">Sites externos de monitoramento (integrações automáticas em etapas futuras)</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {sources.map((source, idx) => (
          <a
            key={idx}
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="p-4 rounded-lg border border-slate-200 hover:border-teal-600 hover:shadow-sm transition-all flex flex-col justify-between group bg-slate-50/50"
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-sm text-slate-900 group-hover:text-teal-700 transition-colors">
                  {source.name}
                </span>
                <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-teal-600 shrink-0" />
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{source.description}</p>
            </div>
            <div className="mt-4 text-xs font-medium text-teal-700 flex items-center space-x-1">
              <span>Acessar portal externo</span>
              <span>→</span>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}
