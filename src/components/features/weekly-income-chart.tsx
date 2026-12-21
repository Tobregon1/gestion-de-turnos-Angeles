'use client';

import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import { formatARS, formatDateAR } from '@/lib/formatters';

export interface DailyIncomePoint {
  label: string;
  iso: string;
  amount: number;
  isToday: boolean;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: DailyIncomePoint }>;
}

function IncomeTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  return (
    <div className="rounded-xl bg-ink-primary text-white px-3 py-2 shadow-card text-xs">
      <p className="font-medium text-beige-200">{formatDateAR(item.iso)}</p>
      <p className="font-semibold text-sm mt-0.5">{formatARS(item.amount)}</p>
    </div>
  );
}

export function WeeklyIncomeChart({ data }: { data: DailyIncomePoint[] }) {
  return (
    <div className="h-44 w-full min-w-0">
      <ResponsiveContainer width="100%" height={176} minWidth={0}>
        <BarChart
          data={data}
          margin={{ top: 8, right: 4, left: 4, bottom: 0 }}
          barCategoryGap="22%"
        >
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#A39595', fontSize: 11, fontWeight: 500 }}
          />
          <Tooltip
            content={<IncomeTooltip />}
            cursor={{ fill: '#F7F3EE', radius: 12 }}
          />
          <Bar
            dataKey="amount"
            radius={[10, 10, 4, 4]}
            minPointSize={6}
            isAnimationActive={false}
          >
            {data.map((entry) => (
              <Cell
                key={entry.iso}
                fill={entry.isToday ? '#E598B2' : '#F9D8E6'}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
