import { useEffect, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface Props {
  titulo: string;
  texto: string;
  align?: 'left' | 'right';
}

export function AyudaTooltip({ titulo, texto, align = 'left' }: Props) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setAbierto(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAbierto(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [abierto]);

  return (
    <div ref={ref} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setAbierto((v) => !v);
        }}
        aria-label={`Ayuda sobre ${titulo}`}
        className="text-slate-400 hover:text-[#0f2942] focus:outline-none p-0.5 rounded-full hover:bg-slate-100 transition cursor-pointer"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {abierto && (
        <div
          className={`absolute top-full mt-1.5 z-50 w-64 max-w-[80vw] bg-white border border-slate-200 rounded-xl shadow-lg p-3 text-left normal-case font-normal ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <p className="text-xs font-bold text-[#0f2942] mb-1">{titulo}</p>
          <p className="text-[11px] text-slate-600 leading-relaxed">{texto}</p>
        </div>
      )}
    </div>
  );
}
