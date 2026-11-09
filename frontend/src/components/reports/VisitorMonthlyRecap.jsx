import React from 'react';
import { CalendarDays, Eye } from 'lucide-react';
import { TableLoading } from '../LoadingSpinner';

export const VisitorMonthlyRecap = ({
  year,
  availableYears = [],
  onYearChange,
  months = [],
  yearlyTotals = {},
  loading,
  activeMonth,
  onSelectMonth,
}) => {
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from(new Set([currentYear, currentYear - 1, ...availableYears, year])).sort((a, b) => b - a);
  const maxVisitors = Math.max(1, ...months.map((m) => m.total_visitors || 0));

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-purple-600" /> Riwayat Kunjungan Bulanan ({year})
          </h3>
          <p className="text-xs text-slate-500 font-medium">
            Rekap jumlah kunjungan anak, transaksi, poin, dan total pemasukan per bulan (Januari – Desember). Klik bulan untuk melihat detail kunjungan.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-500">Tahun:</span>
          <select
            value={year}
            onChange={(e) => onYearChange(Number(e.target.value))}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
        <table className="w-full text-left text-xs text-slate-700 min-w-[680px]">
          <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
            <tr>
              <th className="p-3">Bulan</th>
              <th className="p-3 text-center">Total Pengunjung</th>
              <th className="p-3 text-center">Jumlah Transaksi</th>
              <th className="p-3 text-center">Poin Diberikan</th>
              <th className="p-3 text-right">Total Nominal</th>
              <th className="p-3 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <TableLoading colSpan={6} text="Memuat riwayat kunjungan bulanan..." />
            ) : months.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center p-6 text-slate-400 font-medium">
                  Belum ada data kunjungan untuk tahun {year}.
                </td>
              </tr>
            ) : (
              months.map((m) => {
                const isSelected = Number(activeMonth) === Number(m.month);
                const hasData = m.transaction_count > 0;
                const barWidth = Math.round(((m.total_visitors || 0) / maxVisitors) * 100);
                return (
                  <tr
                    key={m.month}
                    onClick={() => onSelectMonth(m.month, year)}
                    className={`cursor-pointer transition-all ${
                      isSelected ? 'bg-purple-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <span className={`font-bold ${isSelected ? 'text-purple-700' : 'text-slate-900'}`}>
                          {m.month_name} {m.year}
                        </span>
                        {!hasData && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-400 font-semibold">
                            Kosong
                          </span>
                        )}
                      </div>
                      {hasData && (
                        <div className="w-28 h-1.5 bg-slate-100 rounded-full mt-1.5 overflow-hidden">
                          <div className="h-full bg-purple-600 rounded-full" style={{ width: `${barWidth}%` }} />
                        </div>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      <span className="px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold border border-indigo-100">
                        {m.total_visitors} Anak
                      </span>
                    </td>
                    <td className="p-3 text-center font-semibold text-slate-700">
                      {m.transaction_count} transaksi
                    </td>
                    <td className="p-3 text-center font-bold text-emerald-600">
                      +{m.total_points} Poin
                    </td>
                    <td className="p-3 text-right font-bold text-slate-900 whitespace-nowrap">
                      Rp {Number(m.total_amount || 0).toLocaleString('id-ID')}
                    </td>
                    <td className="p-3 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectMonth(m.month, year);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 font-bold text-[11px] transition-all"
                      >
                        <Eye className="w-3 h-3" /> Detail
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {!loading && months.length > 0 && (
            <tfoot className="bg-slate-100 border-t-2 border-slate-200 font-bold text-slate-900">
              <tr>
                <td className="p-3">Total Tahun {year}</td>
                <td className="p-3 text-center text-purple-800">{yearlyTotals.total_visitors || 0} Anak</td>
                <td className="p-3 text-center">{yearlyTotals.transaction_count || 0} transaksi</td>
                <td className="p-3 text-center text-emerald-700">+{yearlyTotals.total_points || 0} Poin</td>
                <td className="p-3 text-right whitespace-nowrap">
                  Rp {Number(yearlyTotals.total_amount || 0).toLocaleString('id-ID')}
                </td>
                <td className="p-3" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};
