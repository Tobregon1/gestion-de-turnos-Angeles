'use client';

import { useState } from 'react';
import { cn } from '@/lib/cn';
import { formatARS, formatDateAR } from '@/lib/formatters';

export interface DailyIncomePoint {
  label: string;
  iso: string;
  amount: number;
  isToday: boolean;
}

/**
 * Gráfico de barras liviano sin dependencias externas (reemplaza ~400KB de Recharts/D3).
 * Renderiza al instante en SSR sin ResizeObserver ni saltos de layout.
 */
export function WeeklyIncomeChart({ data }: { data: DailyIncomePoint[] }) {
  const [hoveredIso, setHoveredIso] = useState<string | null>(null);

  let maxAmount = 0;
  for (const d of data) {
    if (d.amount > maxAmount) maxAmount = d.amount;
  }

  return (
    <div
      className="h-44 w-full flex items-end justify-between gap-2 pt-7 pb-1 px-1 select-none"
      role="img"
      aria-label="Gráfico de ingresos de los últimos 7 días"
    >
      {data.map((entry) => {
        const pct =
          maxAmount > 0
            ? Math.max(entry.amount > 0 ? 12 : 5, Math.round((entry.amount / maxAmount) * 100))
            : 6;
        const isHovered = hoveredIso === entry.iso;

        return (
          <div
            key={entry.iso}
            onMouseEnter={() => setHoveredIso(entry.iso)}
            onMouseLeave={() => setHoveredIso(null)}
            onFocus={() => setHoveredIso(entry.iso)}
            onBlur={() => setHoveredIso(null)}
            tabIndex={0}
            aria-label={`${formatDateAR(entry.iso)}: ${formatARS(entry.amount)}`}
            className="relative flex-1 h-full flex flex-col items-center justify-end gap-2 group outline-none cursor-pointer"
          >
            {/* Tooltip flotante */}
            {isHovered ? (
              <div className="pointer-events-none absolute -top-11 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap rounded-xl bg-ink-primary text-white px-2.5 py-1.5 shadow-card text-center">
                <p className="text-[10px] font-medium text-beige-200 leading-none">
                  {formatDateAR(entry.iso)}
                </p>
                <p className="text-xs font-semibold mt-0.5 tabular-nums leading-none">
                  {formatARS(entry.amount)}
                </p>
              </div>
            ) : null}

            {/* Contenedor de barra */}
            <div className="w-full flex-1 flex items-end justify-center rounded-xl group-hover:bg-beige-50/90 transition-colors px-1 pt-1">
              <div
                style={{ height: `${pct}%` }}
                className={cn(
                  'w-full max-w-[34px] min-h-[6px] rounded-t-[10px] rounded-b-[4px] transition-all duration-300 ease-out',
                  entry.isToday
                    ? 'bg-blush-300 group-hover:bg-blush-400'
                    : 'bg-blush-100 group-hover:bg-blush-200'
                )}
              />
            </div>

            <span
              className={cn(
                'text-[11px] font-medium leading-none',
                entry.isToday ? 'text-blush-400 font-semibold' : 'text-ink-muted'
              )}
            >
              {entry.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
