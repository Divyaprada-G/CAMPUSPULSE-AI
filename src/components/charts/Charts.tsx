import React from 'react';
import {
  CategoryDistributionItem,
  DailyTrendPoint,
  MonthlyTrendPoint,
} from '../../types';

export function CategoryDistributionChart({
  data,
  onSelectCategory,
}: {
  data: CategoryDistributionItem[];
  onSelectCategory?: (category: CategoryDistributionItem['category']) => void;
}) {
  const maxCount = Math.max(...data.map((d) => d.count), 1);

  return (
    <div className="space-y-3.5">
      {data.map((item) => {
        const widthPct = Math.round((item.count / maxCount) * 100);
        return (
          <div key={item.category} className="group">
            <div className="flex items-baseline justify-between gap-3 text-sm mb-1.5">
              {onSelectCategory ? (
                <button
                  type="button"
                  onClick={() => onSelectCategory(item.category)}
                  className="font-medium text-slate-800 hover:text-blue-700 text-left truncate transition-colors"
                >
                  {item.category}
                </button>
              ) : (
                <span className="font-medium text-slate-800 truncate">
                  {item.category}
                </span>
              )}
              <div className="flex items-center gap-2 shrink-0 text-xs tabular-nums text-slate-500">
                <span className="font-semibold text-slate-900">
                  {item.count}
                </span>
                <span aria-hidden="true">/</span>
                <span>{item.percentage.toFixed(1)}%</span>
              </div>
            </div>
            <div className="h-2 w-full bg-slate-100 rounded-sm overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-300 rounded-sm"
                style={{ width: `${widthPct}%` }}
              />
            </div>
            <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500 tabular-nums">
              <span>{item.pendingCount} pending</span>
              <span aria-hidden="true">·</span>
              <span>{item.highPriorityCount} high/urgent priority</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TrendBarChart({
  data,
  labelStep = 2,
}: {
  data: Array<DailyTrendPoint | MonthlyTrendPoint>;
  labelStep?: number;
}) {
  const [hoveredIndex, setHoveredIndex] = React.useState<number | null>(null);
  const maxVal = Math.max(
    ...data.map((d) => Math.max(d.submitted, d.resolved)),
    4
  );

  const chartHeight = 176;

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-blue-600 inline-block" />
            Submitted
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 inline-block" />
            Resolved
          </span>
        </div>
        {hoveredIndex !== null && data[hoveredIndex] && (
          <div className="text-xs text-slate-700 tabular-nums">
            <span className="font-medium">{data[hoveredIndex].label}:</span>{' '}
            {data[hoveredIndex].submitted} submitted ·{' '}
            {data[hoveredIndex].resolved} resolved
          </div>
        )}
      </div>

      <div className="relative">
        <div
          className="grid gap-1.5 items-end border-b border-slate-200 pb-1"
          style={{
            gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`,
            height: `${chartHeight}px`,
          }}
        >
          {data.map((point, idx) => {
            const subHeight = Math.round((point.submitted / maxVal) * (chartHeight - 20));
            const resHeight = Math.round((point.resolved / maxVal) * (chartHeight - 20));
            const key = 'date' in point ? point.date : point.monthKey;

            return (
              <div
                key={key}
                onMouseEnter={() => setHoveredIndex(idx)}
                onMouseLeave={() => setHoveredIndex(null)}
                className="h-full flex items-end justify-center gap-0.5 px-0.5 cursor-default rounded-t hover:bg-slate-50 transition-colors"
                title={`${point.label}: ${point.submitted} submitted, ${point.resolved} resolved`}
              >
                <div
                  className="w-2.5 bg-blue-600 rounded-t-xs transition-all duration-200"
                  style={{ height: `${Math.max(subHeight, point.submitted > 0 ? 4 : 0)}px` }}
                />
                <div
                  className="w-2.5 bg-teal-600 rounded-t-xs transition-all duration-200"
                  style={{ height: `${Math.max(resHeight, point.resolved > 0 ? 4 : 0)}px` }}
                />
              </div>
            );
          })}
        </div>
        <div
          className="grid gap-1.5 mt-1.5"
          style={{
            gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))`,
          }}
        >
          {data.map((point, idx) => {
            const key = 'date' in point ? point.date : point.monthKey;
            return (
              <div
                key={key}
                className="text-[10px] text-slate-500 text-center tabular-nums truncate"
              >
                {idx % labelStep === 0 ? point.label : ''}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function HorizontalBreakdownList({
  items,
  barColorClass = 'bg-teal-600',
}: {
  items: Array<{ label: string; count: number; percentage: number }>;
  barColorClass?: string;
}) {
  const maxCount = Math.max(...items.map((i) => i.count), 1);

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const widthPct = Math.round((item.count / maxCount) * 100);
        return (
          <div key={item.label}>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-medium text-slate-800 truncate">
                {item.label}
              </span>
              <span className="text-slate-600 tabular-nums shrink-0">
                <strong className="text-slate-900">{item.count}</strong> ·{' '}
                {item.percentage.toFixed(1)}%
              </span>
            </div>
            <div className="h-1.5 w-full bg-slate-100 rounded-sm overflow-hidden">
              <div
                className={`h-full rounded-sm transition-all duration-300 ${barColorClass}`}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
