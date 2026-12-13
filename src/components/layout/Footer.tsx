import React from 'react';
import Link from 'next/link';
import { ShieldAlert, ExternalLink, Waves, Phone, Heart } from 'lucide-react';

export function Footer() {
  return (
    <footer className="bg-[#18323a] text-[#c3d2d1] border-t border-[#2d5053] text-sm mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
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
                <Link href="/chuvas" className="hover:text-teal-400 transition-colors">Chuvas Observadas</Link>
              </li>
              <li>
                <Link href="/historico" className="hover:text-teal-400 transition-colors">Histórico de Eventos</Link>
              </li>
              <li>
                <Link href="/metodologia" className="hover:text-teal-400 transition-colors">Metodologia & Limitações</Link>
              </li>
            </ul>
          </div>

          {/* Coluna 3: Emergência */}
          <div>
            <h3 className="text-white font-semibold text-sm mb-3 flex items-center gap-1.5">
              <Phone className="w-4 h-4 text-red-400" />
              Emergência
            </h3>
            <ul className="space-y-3 text-xs">
              <li className="flex items-center justify-between gap-3 bg-red-950/30 border border-red-900/40 rounded-md px-3 py-2">
                <span className="text-slate-300">Bombeiros</span>
                <a href="tel:193" className="text-red-400 font-bold text-base tracking-wide hover:text-red-300 transition-colors">193</a>
              </li>
              <li className="flex items-center justify-between gap-3 bg-orange-950/30 border border-orange-900/40 rounded-md px-3 py-2">
                <span className="text-slate-300">Defesa Civil</span>
                <a href="tel:199" className="text-orange-400 font-bold text-base tracking-wide hover:text-orange-300 transition-colors">199</a>
              </li>
              <li className="flex items-center justify-between gap-3 bg-blue-950/30 border border-blue-900/40 rounded-md px-3 py-2">
                <span className="text-slate-300">SAMU</span>
                <a href="tel:192" className="text-blue-400 font-bold text-base tracking-wide hover:text-blue-300 transition-colors">192</a>
              </li>
            </ul>
            <p className="text-[10px] text-slate-500 mt-2">Válidos em todo o território nacional</p>
          </div>

          {/* Coluna 4: Fontes e Instituições */}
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
              <li>
                <a
                  href="https://global-flood.emergency.copernicus.eu/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center space-x-1 hover:text-teal-400 transition-colors"
                >
                  <span>GloFAS v4 (Copernicus) + Open-Meteo</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </li>
              <li>
                <a
                  href="https://previsaonumerica.cptec.inpe.br/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center space-x-1 hover:text-teal-400 transition-colors"
                >
                  <span>CPTEC/INPE — Previsão Numérica</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Apoio via PIX */}
        <div className="border-t border-slate-700/60 pt-6 pb-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Heart className="w-5 h-5 text-rose-400 shrink-0" />
            <div>
              <p className="text-white text-xs font-semibold">Apoie para manter o projeto funcionando</p>
              <p className="text-slate-400 text-[11px] mt-0.5">Qualquer valor ajuda a cobrir custos de servidores e desenvolvimento.</p>
            </div>
          </div>
          <div className="flex items-center gap-3 bg-teal-900/40 border border-teal-700/50 rounded-lg px-4 py-2.5">
            <div className="text-right">
              <p className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold">Chave PIX (e-mail)</p>
              <p className="text-teal-300 font-mono text-sm font-semibold select-all">lukinhafreeride@gmail.com</p>
            </div>
          </div>
        </div>

        <div className="border-t border-slate-800 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500">
          <p>© 2026 Monitor das Águas. Versão Pública e Experimental.</p>
          <p className="mt-2 sm:mt-0">Desenvolvido por <span className="text-teal-400 font-semibold">Lucas de Sá</span> com foco em transparência e segurança hidrológica.</p>
        </div>
      </div>
    </footer>
  );
}

