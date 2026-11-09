import React from 'react';
import {
  Calendar,
  CalendarDays,
  CalendarRange,
  Clock,
  History,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  MONTH_OPTIONS,
  getTodayDateString,
  getYesterdayDateString,
  formatPeriodLabel,
} from '../utils/dateHelper';

const FILTER_MODES = [
  { id: 'monthly', label: 'Per Bulan', icon: CalendarDays },
  { id: 'daily', label: 'Per Tanggal', icon: Calendar },
  { id: 'range', label: 'Rentang', icon: CalendarRange },
  { id: 'weekly', label: '7 Hari', icon: Clock },
  { id: 'all', label: 'Semua', icon: History },
];

export const PeriodFilterBar = ({ filter, onChange, availableYears = [] }) => {
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from(
    new Set([currentYear, currentYear - 1, ...(availableYears || []), Number(filter.year) || currentYear])
  ).sort((a, b) => b - a);

  const handleModeChange = (mode) => {
    onChange({ ...filter, period: mode });
  };

  const handleStepMonth = (delta) => {
    const currentM = filter.month === 'all' ? (delta > 0 ? 1 : 12) : Number(filter.month) || 1;
    let nextMonth = currentM + delta;
    let nextYear = Number(filter.year) || currentYear;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    onChange({
      ...filter,
      period: 'monthly',
      month: nextMonth,
      year: nextYear,
    });
  };

  const todayStr = getTodayDateString();
  const yesterdayStr = getYesterdayDateString();

  return (
    <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
          {FILTER_MODES.map((m) => {
            const Icon = m.icon;
            const active = filter.period === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => handleModeChange(m.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  active
                    ? 'bg-purple-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Period Pill */}
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-purple-50 border border-purple-200 text-purple-800 text-xs font-bold self-start lg:self-auto">
          <History className="w-3.5 h-3.5 text-purple-600 shrink-0" />
          <span>Periode: {formatPeriodLabel(filter)}</span>
        </div>
      </div>

      {/* Contextual Controls */}
      {filter.period === 'monthly' && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <span className="text-xs font-bold text-slate-500 mr-1">Pilih Bulan & Tahun:</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleStepMonth(-1)}
              className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-all"
              title="Bulan Sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <select
              value={filter.month}
              onChange={(e) => {
                const val = e.target.value === 'all' ? 'all' : Number(e.target.value);
                onChange({ ...filter, month: val });
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
            >
              <option value="all">Semua Bulan (1 Tahun)</option>
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <select
              value={filter.year}
              onChange={(e) => onChange({ ...filter, year: Number(e.target.value) })}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => handleStepMonth(1)}
              className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-all"
              title="Bulan Berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {filter.period === 'daily' && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <span className="text-xs font-bold text-slate-500 mr-1">Pilih Tanggal:</span>
          <input
            type="date"
            value={filter.date}
            onChange={(e) => onChange({ ...filter, date: e.target.value || todayStr })}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <button
            type="button"
            onClick={() => onChange({ ...filter, date: todayStr })}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
              filter.date === todayStr
                ? 'bg-purple-600 text-white border-purple-600'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Hari Ini
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...filter, date: yesterdayStr })}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
              filter.date === yesterdayStr
                ? 'bg-purple-600 text-white border-purple-600'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Kemarin
          </button>
        </div>
      )}

      {filter.period === 'range' && (
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <span className="text-xs font-bold text-slate-500">Dari Tanggal:</span>
          <input
            type="date"
            value={filter.start_date}
            onChange={(e) => {
              const nextStart = e.target.value;
              onChange({
                ...filter,
                start_date: nextStart,
                end_date: filter.end_date && nextStart > filter.end_date ? nextStart : filter.end_date,
              });
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
          <span className="text-xs font-bold text-slate-500">s/d</span>
          <input
            type="date"
            value={filter.end_date}
            min={filter.start_date || undefined}
            onChange={(e) => onChange({ ...filter, end_date: e.target.value })}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>
      )}
    </div>
  );
};

