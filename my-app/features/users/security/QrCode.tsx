import React, { useMemo } from 'react';
import { create } from 'qrcode';

/** QR desenhado no navegador: o segredo não vai a serviço nenhum. Preto no branco também no tema escuro. */
export function QrCode({ value, label }: { value: string; label: string }) {
  const { path, size } = useMemo(() => {
    const { modules } = create(value, { errorCorrectionLevel: 'M' });
    let d = '';
    for (let i = 0; i < modules.data.length; i++) {
      if (modules.data[i]) d += `M${i % modules.size} ${Math.floor(i / modules.size)}h1v1h-1z`;
    }
    return { path: d, size: modules.size };
  }, [value]);

  return (
    <svg role="img" aria-label={label} viewBox={`-4 -4 ${size + 8} ${size + 8}`} className="w-52 max-w-full bg-white rounded">
      <path d={path} fill="#000" />
    </svg>
  );
}
