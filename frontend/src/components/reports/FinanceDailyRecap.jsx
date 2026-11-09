import React from 'react';
import { Calendar, Eye } from 'lucide-react';
import { TableLoading } from '../LoadingSpinner';
import { formatDateFullID } from '../../utils/dateHelper';

export const FinanceDailyRecap = ({ days = [], loading, periodLabel, onSelectDate }) => {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-purple-600" /> Rekap Keuangan Harian ({periodLabel})
        </h3>
        <p className="text-xs text-slate-500 font-medium">
          Identifikasi arus kas pada setiap tanggal yang telah berlalu dalam periode terpilih. Klik tanggal untuk melihat rincian hari tersebut.
        </p>
      </div>

      <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
        <table className="w-full text-left text-xs text-slate-700 min-w-[700px]">
          <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
            <tr>
              <th className="p-3">Tanggal</th>
              <th className="p-3 text-center">Transaksi</th>
              <th className="p-3 text-center">Pengunjung</th>
              <th className="p-3 text-right">Pemasukan</th>
              <th className="p-3 text-right">Pengeluaran</th>
              <th className="p-3 text-right">Selisih Harian</th>
              <th className="p-3 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <TableLoading colSpan={7} text="Memuat rekap keuangan harian..." />
            ) : days.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center p-6 text-slate-400 font-medium">
                  Tidak ada aktivitas transaksi atau pengeluaran pada periode ini.
                </td>
              </tr>
            ) : (
              days.map((d) => (
                <tr
                  key={d.date}
                  onClick={() => onSelectDate(d.date)}
                  className="hover:bg-slate-50 cursor-pointer transition-all"
                >
                  <td className="p-3 font-bold text-slate-900 whitespace-nowrap">
                    {formatDateFullID(d.date)}
                  </td>
                  <td className="p-3 text-center font-semibold text-slate-700">
                    {d.transaction_count} trx
                  </td>
                  <td className="p-3 text-center">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold border border-indigo-100">
                      {d.total_visitors} Anak
                    </span>
                  </td>
                  <td className="p-3 text-right font-bold text-emerald-600 whitespace-nowrap">
                    Rp {Number(d.total_revenue || 0).toLocaleString('id-ID')}
                  </td>
                  <td className="p-3 text-right font-bold text-rose-600 whitespace-nowrap">
                    Rp {Number(d.total_expenses || 0).toLocaleString('id-ID')}
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">
                    <span className={`font-bold ${d.net_profit >= 0 ? 'text-purple-700' : 'text-rose-700'}`}>
                      Rp {Number(d.net_profit || 0).toLocaleString('id-ID')}
                    </span>
                  </td>
                  <td className="p-3 text-center">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectDate(d.date);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 font-bold text-[11px] transition-all"
                    >
                      <Eye className="w-3 h-3" /> Lihat Tanggal
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
