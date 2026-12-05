'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Waves, Menu, X, Activity, MapPin, Droplets, BookOpen, Clock, Video } from 'lucide-react';

export function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();

  const navItems = [
    { name: 'Visão Geral', href: '/', icon: Activity },
    { name: 'Estações', href: '/estacoes', icon: MapPin },
    { name: 'Câmeras', href: '/cameras', icon: Video },
    { name: 'Chuvas', href: '/chuvas', icon: Droplets },
    { name: 'Mapa', href: '/mapa', icon: MapPin },
    { name: 'Histórico', href: '/historico', icon: Clock },
    { name: 'Metodologia', href: '/metodologia', icon: BookOpen },
  ];

  const isActive = (path: string) => pathname === path;

  return (
    <header className="sticky top-0 z-50 bg-[#18323a] text-white shadow-[0_2px_12px_rgba(20,45,48,0.14)] border-b border-[#2d5053]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo e Identificação da Bacia */}
          <div className="flex items-center space-x-3">
            <Link href="/" className="flex items-center space-x-2 group">
              <div className="p-2 bg-[#2b9a8f] rounded-lg text-white group-hover:bg-[#42b5a8] transition-colors">
                <Waves className="w-6 h-6" />
              </div>
              <div>
                <span className="font-bold text-lg tracking-tight block">Monitor das Águas</span>
                <span className="text-xs text-[#b7e1d9] font-medium">Bacia do Rio Muriaé • Natividade/RJ</span>
              </div>
            </Link>
          </div>

          {/* Navegação Desktop */}
          <nav className="hidden md:flex items-center space-x-1 lg:space-x-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`flex items-center space-x-1 px-2.5 py-2 rounded-md text-sm font-medium transition-colors ${
active
                       ? 'bg-[#2b817b] text-white shadow-sm'
                       : 'text-[#d2e0df] hover:bg-[#24464b] hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 text-[#9bd5cc]" />
                  <span>{item.name}</span>
                </Link>
              );
            })}
          </nav>

          {/* Botão menu mobile */}
          <div className="flex md:hidden">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 focus:outline-none"
              aria-label="Abrir menu"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Menu Mobile */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#18323a] border-b border-[#2d5053] px-4 pt-2 pb-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.name}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center space-x-2 px-3 py-2.5 rounded-md text-base font-medium ${
active
                     ? 'bg-[#2b817b] text-white'
                     : 'text-[#d2e0df] hover:bg-[#24464b] hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5 text-teal-400" />
                <span>{item.name}</span>
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}

