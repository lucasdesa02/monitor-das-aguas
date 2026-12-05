import React from 'react';
import { Clock, Droplets, AlertTriangle, ExternalLink, TrendingUp, Users, Home } from 'lucide-react';

// ---------------------------------------------------------------------------
// Dados — eventos verificados com fonte oficial ou jornalística primária
// ---------------------------------------------------------------------------

type Severity = 'extremo' | 'critico' | 'alto';

interface FloodEvent {
  id: string;
  date: string;         // ex: "Fevereiro de 2021"
  dateSort: string;     // ISO para ordenação: "2021-02"
  river: string;
  municipalities: string[];
  peakLevel?: { value: number; station: string; threshold: number };
  displaced?: number;
  homeless?: number;
  deaths?: number;
  affected?: number;
  highlights: string[];
  severity: Severity;
  sources: { label: string; url: string }[];
}

const EVENTS: FloodEvent[] = [
  {
    id: 'carangola-2021-02',
    date: 'Fevereiro de 2021',
    dateSort: '2021-02',
    river: 'Rio Carangola',
    municipalities: ['Porciúncula/RJ', 'Carangola/MG', 'Tombos/MG'],
    peakLevel: { value: 8.40, station: 'Porciúncula/RJ', threshold: 5.20 },
    displaced: 3100,
    homeless: 126,
    affected: 8600,
    highlights: [
      'Maior nível já registrado na série histórica do Rio Carangola em Porciúncula/RJ (8,40 m).',
      'Causada por chuvas intensas na Zona da Mata mineira no fim de semana de 20–21/02.',
      '146 pessoas sem para onde ir foram encaminhadas para abrigos municipais em Porciúncula.',
      'Carangola/MG também registrou recorde histórico — impacto detalhado não disponível nas fontes acessadas.',
    ],
    severity: 'extremo',
    sources: [
      { label: 'Agência Brasil — 21/02/2021', url: 'https://agenciabrasil.ebc.com.br/geral/noticia/2021-02/chuvas-deixam-mais-de-3-mil-desalojados-no-interior-do-rj' },
      { label: 'Tribuna de Minas — Carangola/MG', url: 'https://tribunademinas.com.br/?p=412446' },
      { label: 'SGB — Relatório Anual SAH Muriaé 2021', url: 'https://rigeo.cprm.gov.br/jspui/bitstream/doc/22484/3/RELAT%c3%93RIO_ANUAL_2021_MURIA%c3%89.pdf' },
    ],
  },
  {
    id: 'muriae-2020-01',
    date: 'Janeiro de 2020',
    dateSort: '2020-01',
    river: 'Rio Muriaé',
    municipalities: ['Itaperuna/RJ', 'Cardoso Moreira/RJ', 'Italva/RJ', 'Patrocínio do Muriaé/MG'],
    peakLevel: { value: 5.99, station: 'Itaperuna/RJ', threshold: 4.50 },
    displaced: 3570,
    homeless: 75,
    highlights: [
      'Pico de 5,99 m em Itaperuna em 26/01/2020 (cota de transbordo: 4,50 m).',
      'Em Cardoso Moreira o rio atingiu 8,81 m (cota de inundação: 7,50 m), deixando 45 famílias desabrigadas.',
      'Patrocínio do Muriaé/MG registrou 9,53 m — maior nível desde o início das medições em 1929.',
      'Governo estadual liberou R$ 10 milhões para ajuda humanitária.',
    ],
    severity: 'extremo',
    sources: [
      { label: 'Agência Brasil — 27/01/2020', url: 'https://agenciabrasil.ebc.com.br/geral/noticia/2020-01/nivel-do-rio-muriae-em-itaperuna-comeca-baixar' },
      { label: 'Wikipédia — Enchentes no Sudeste 2020', url: 'https://pt.wikipedia.org/wiki/Enchentes_e_deslizamentos_no_Sudeste_do_Brasil_em_2020' },
    ],
  },
  {
    id: 'carangola-2022-01',
    date: 'Janeiro de 2022',
    dateSort: '2022-01',
    river: 'Rio Carangola',
    municipalities: ['Porciúncula/RJ', 'Natividade/RJ'],
    peakLevel: { value: 6.52, station: 'Porciúncula/RJ', threshold: 5.20 },
    displaced: 600,
    homeless: 149,
    affected: 1800,
    highlights: [
      'Após quatro dias de chuva, o rio atingiu 6,52 m — 1,32 m acima da cota de inundação.',
      'Em Natividade/RJ, 82 residências foram afetadas e houve deslizamento no Morro São Pedro.',
      'Total de 715 desalojados em 10 cidades do interior do RJ.',
    ],
    severity: 'critico',
    sources: [
      { label: 'CNN Brasil — enchentes no interior do RJ', url: 'https://www.cnnbrasil.com.br/nacional/enchentes-deixam-desalojados-no-rio-de-janeiro/' },
      { label: 'Defesa Civil Porciúncula — 10/01/2022', url: 'https://adilsonribeiro.net/2022/01/10/segunda-feira-2055-rio-carangola-em-porciuncula-comeca-a-baixar-segundo-defesa-civil-veja-abaixo/' },
    ],
  },
  {
    id: 'muriae-2022-02',
    date: 'Fevereiro de 2022',
    dateSort: '2022-02',
    river: 'Rio Muriaé',
    municipalities: ['Patrocínio do Muriaé/MG', 'Itaperuna/RJ'],
    peakLevel: { value: 7.96, station: 'Patrocínio do Muriaé/MG', threshold: 5.00 },
    highlights: [
      '3º maior nível registrado em 93 anos em Patrocínio do Muriaé, atrás apenas de jan/2020 (9,53 m) e 1979 (8,96 m).',
      'Relatório SGB indica que toda a bacia teve chuva acima da média na temporada 2021–2022.',
      'Itaperuna permaneceu em situação de alagamento por período prolongado.',
    ],
    severity: 'critico',
    sources: [
      { label: 'Climatempo — 11/02/2022', url: 'https://www.climatempo.com.br/noticia/2022/02/11/terceiro-maior-nivel-em-93-anos-para-fevereiro-no-rio-muriae-mg-4244' },
      { label: 'SGB — Relatório Anual SAH Muriaé 2022', url: 'https://rigeo.sgb.gov.br/bitstream/doc/22819/1/relatorio_anual_2022_Muriae.pdf' },
    ],
  },
  {
    id: 'muriae-1979',
    date: '1979',
    dateSort: '1979-01',
    river: 'Rio Muriaé',
    municipalities: ['Patrocínio do Muriaé/MG', 'Itaperuna/RJ'],
    peakLevel: { value: 8.96, station: 'Patrocínio do Muriaé/MG', threshold: 5.00 },
    highlights: [
      '2º maior nível registrado na série histórica iniciada em 1929 em Patrocínio do Muriaé.',
      'Superado apenas pelo evento de janeiro de 2020 (9,53 m).',
      'Referência histórica recorrente nos relatórios oficiais do Sistema de Alerta Hidrológico (SAH-Muriaé/SGB).',
    ],
    severity: 'alto',
    sources: [
      { label: 'SGB — Relatório Anual SAH Muriaé 2022 (série histórica)', url: 'https://rigeo.sgb.gov.br/bitstream/doc/22819/1/relatorio_anual_2022_Muriae.pdf' },
    ],
  },
];

// ---------------------------------------------------------------------------
// Helpers visuais
// ---------------------------------------------------------------------------

const SEVERITY_CONFIG = {
  extremo: { label: 'Extremo', bg: 'bg-red-100', text: 'text-red-700', border: 'border-red-200', dot: 'bg-red-500' },
  critico: { label: 'Crítico', bg: 'bg-amber-100', text: 'text-amber-700', border: 'border-amber-200', dot: 'bg-amber-500' },
  alto:    { label: 'Alto',    bg: 'bg-orange-100', text: 'text-orange-700', border: 'border-orange-200', dot: 'bg-orange-400' },
};

function SeverityBadge({ severity }: { severity: Severity }) {
  const cfg = SEVERITY_CONFIG[severity];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${cfg.bg} ${cfg.text} border ${cfg.border}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

function EventCard({ event }: { event: FloodEvent }) {
  const cfg = SEVERITY_CONFIG[event.severity];
  return (
    <div className={`bg-white rounded-xl border ${cfg.border} shadow-sm overflow-hidden`}>
      {/* Cabeçalho colorido */}
      <div className={`${cfg.bg} px-5 py-4 flex items-start justify-between gap-3`}>
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Clock className={`w-4 h-4 ${cfg.text}`} />
            <span className={`text-sm font-bold ${cfg.text}`}>{event.date}</span>
          </div>
          <h3 className="text-base font-black text-slate-900">{event.river}</h3>
          <p className="text-xs text-slate-600 mt-0.5">
            {event.municipalities.join(' · ')}
          </p>
        </div>
        <SeverityBadge severity={event.severity} />
      </div>

      <div className="p-5 space-y-4">
        {/* Métricas */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {event.peakLevel && (
            <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
              <div className="flex items-center gap-1 mb-1">
                <TrendingUp className="w-3.5 h-3.5 text-teal-600" />
                <span className="text-xs text-slate-500 font-medium">Pico registrado</span>
              </div>
              <p className="text-xl font-black text-slate-800">{event.peakLevel.value.toFixed(2)} m</p>
              <p className="text-xs text-slate-400">{event.peakLevel.station}</p>
              <p className="text-xs text-slate-400">cota inundação: {event.peakLevel.threshold.toFixed(2)} m</p>
            </div>
          )}
          {event.displaced !== undefined && (
            <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
              <div className="flex items-center gap-1 mb-1">
                <Users className="w-3.5 h-3.5 text-amber-600" />
                <span className="text-xs text-slate-500 font-medium">Desalojados</span>
              </div>
              <p className="text-xl font-black text-slate-800">{event.displaced.toLocaleString('pt-BR')}</p>
            </div>
          )}
          {event.homeless !== undefined && (
            <div className="bg-slate-50 rounded-lg p-3 border border-slate-100">
              <div className="flex items-center gap-1 mb-1">
                <Home className="w-3.5 h-3.5 text-red-500" />
                <span className="text-xs text-slate-500 font-medium">Desabrigados</span>
              </div>
              <p className="text-xl font-black text-slate-800">{event.homeless.toLocaleString('pt-BR')}</p>
            </div>
          )}
          {event.deaths !== undefined && (
            <div className="bg-red-50 rounded-lg p-3 border border-red-100">
              <div className="flex items-center gap-1 mb-1">
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                <span className="text-xs text-red-600 font-medium">Óbitos</span>
              </div>
              <p className="text-xl font-black text-red-700">{event.deaths}</p>
            </div>
          )}
        </div>

        {/* Destaques */}
        <ul className="space-y-1.5">
          {event.highlights.map((h, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
              {h}
            </li>
          ))}
        </ul>

        {/* Fontes */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap gap-3">
          {event.sources.map((s, i) => (
            <a
              key={i}
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-teal-700 hover:underline"
            >
              <ExternalLink className="w-3 h-3" />
              {s.label}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------------

export default function HistoricoPage() {
  const sorted = [...EVENTS].sort((a, b) => b.dateSort.localeCompare(a.dateSort));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">

      {/* Cabeçalho */}
      <div className="space-y-1 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-2 text-teal-700 text-xs font-bold uppercase tracking-wider">
          <Clock className="w-4 h-4" />
          <span>Memória Hidrológica</span>
        </div>
        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">
          Histórico de Enchentes
        </h1>
        <p className="text-slate-500 text-sm max-w-2xl">
          Eventos registrados nos rios Carangola e Muriaé com fontes verificáveis.
          Dados de níveis, impactos e relatórios oficiais.
        </p>
      </div>

      {/* Resumo rápido */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 text-center shadow-sm">
          <Droplets className="w-6 h-6 text-teal-600 mx-auto mb-1" />
          <p className="text-2xl font-black text-slate-800">{EVENTS.length}</p>
          <p className="text-xs text-slate-500">eventos documentados</p>
        </div>
        <div className="bg-red-50 rounded-xl border border-red-200 p-4 text-center shadow-sm">
          <AlertTriangle className="w-6 h-6 text-red-600 mx-auto mb-1" />
          <p className="text-2xl font-black text-red-700">
            {EVENTS.filter(e => e.severity === 'extremo').length}
          </p>
          <p className="text-xs text-red-600">eventos extremos</p>
        </div>
        <div className="bg-amber-50 rounded-xl border border-amber-200 p-4 text-center shadow-sm">
          <Users className="w-6 h-6 text-amber-600 mx-auto mb-1" />
          <p className="text-2xl font-black text-amber-700">
            {EVENTS.reduce((s, e) => s + (e.displaced ?? 0), 0).toLocaleString('pt-BR')}+
          </p>
          <p className="text-xs text-amber-600">pessoas desalojadas (soma)</p>
        </div>
      </div>

      {/* Legenda de severidade */}
      <div className="flex flex-wrap gap-3 text-xs">
        {(Object.entries(SEVERITY_CONFIG) as [Severity, typeof SEVERITY_CONFIG[Severity]][]).map(([key, cfg]) => (
          <span key={key} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-semibold ${cfg.bg} ${cfg.text} border ${cfg.border}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
            {cfg.label}
          </span>
        ))}
        <span className="text-slate-400 self-center">— classificação por pico e impacto humano</span>
      </div>

      {/* Lista de eventos */}
      <div className="space-y-5">
        {sorted.map(event => (
          <EventCard key={event.id} event={event} />
        ))}
      </div>

      {/* Rodapé */}
      <div className="pt-4 border-t border-slate-100 text-xs text-slate-400 space-y-1">
        <p>Fontes: SGB/CPRM (Relatórios Anuais do SAH-Muriaé), Agência Brasil, Tribuna de Minas, CNN Brasil.</p>
        <p>Apenas eventos com fonte verificável são incluídos. Dados de impacto humano refletem os balanços disponíveis no pico de cada evento — números finais podem diferir.</p>
      </div>

    </div>
  );
}
