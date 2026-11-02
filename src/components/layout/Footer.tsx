import React from 'react';
import Link from 'next/link';
import { ShieldAlert, ExternalLink, Waves } from 'lucide-react';

export function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-400 border-t border-slate-800 text-sm mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-8">
          {/* Coluna 1: Identidade */}
          <div>
            <div className="flex items-center space-x-2 text-white font-bold text-base mb-3">
              <Waves className="w-5 h-5 text-teal-500" />
              <span>Monitor das Águas — Bacia do Muriaé</span>
            </div>
            <p className="text-slate-400 text-xs leading-relaxed mb-4">
              Plataforma pública e experimental para observação hidrometeorológica na bacia do Rio Muriaé,
              com foco inicial em Natividade/RJ.
            </p>
            <div className="flex items-center space-x-2 text-xs text-amber-400 bg-amber-950/40 border border-amber-800/50 p-2.5 rounded-md">
              <ShieldAlert className="w-5 h-5 shrink-0 text-amber-400" />
              <span>Aviso: Esta plataforma não substitui a Defesa Civil nem emite alertas oficiais.</span>
            </div>
          </div>

          {/* Coluna 2: Links Rápidos */}
          <div>
            <h3 className="text-white font-semibold text-sm mb-3">Navegação</h3>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/" className="hover:text-teal-400 transition-colors">Visão Geral & Situação</Link>
              </li>
              <li>
                <Link href="/estacoes" className="hover:text-teal-400 transition-colors">Estações Preliminares</Link>
              </li>
              <li>
                <Link href="/cameras" className="hover:text-teal-400 transition-colors">Câmeras Públicas</Link>
              </li>
              <li>
                <Link href="/chuvas" className="hover:text-teal-400 transition-colors">Chuvas Observadas</Link>
              </li>
              <li>
                <Link href="/mapa" className="hover:text-teal-400 transition-colors">Mapa da Bacia</Link>
              </li>
              <li>
                <Link href="/historico" className="hover:text-teal-400 transition-colors">Histórico de Eventos</Link>
              </li>
              <li>
                <Link href="/metodologia" className="hover:text-teal-400 transition-colors">Metodologia & Limitações</Link>
              </li>
            </ul>
          </div>

          {/* Coluna 3: Fontes e Instituições */}
          <div>
            <h3 className="text-white font-semibold text-sm mb-3">Fontes Oficiais de Referência</h3>
            <ul className="space-y-2 text-xs">
              <li>
                <a
                  href="https://sace.sgb.gov.br/muriae/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center space-x-1 hover:text-teal-400 transition-colors"
                >
                  <span>SGB / SACE — Alerta Muriaé</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.ana.gov.br/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center space-x-1 hover:text-teal-400 transition-colors"
                >
                  <span>ANA — Hidroweb / Telemetria</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </li>
              <li>
                <a
                  href="https://alertadecheias.inea.rj.gov.br/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center space-x-1 hover:text-teal-400 transition-colors"
                >
                  <span>INEA — Alerta de Cheias RJ</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500">
          <p>© 2026 Monitor das Águas. Versão Pública e Experimental.</p>
          <p className="mt-2 sm:mt-0">Desenvolvido com foco em transparência e segurança hidrológica.</p>
        </div>
      </div>
    </footer>
  );
}

