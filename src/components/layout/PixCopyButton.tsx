'use client';

import { useState } from 'react';
import { Copy, Check } from 'lucide-react';

export function PixCopyButton({ pixKey }: { pixKey: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(pixKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      onClick={copy}
      className="inline-flex items-center gap-1 text-teal-300 hover:text-teal-200 transition-colors"
      title="Copiar chave PIX"
    >
      <span className="font-mono">{pixKey}</span>
      {copied
        ? <Check className="w-3.5 h-3.5 text-green-400 shrink-0" />
        : <Copy className="w-3.5 h-3.5 shrink-0 opacity-60" />
      }
    </button>
  );
}
