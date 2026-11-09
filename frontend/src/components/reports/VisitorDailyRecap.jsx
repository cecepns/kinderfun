import React from 'react';
import { Calendar, Eye } from 'lucide-react';
import { TableLoading } from '../LoadingSpinner';
import { formatDateFullID } from '../../utils/dateHelper';

export const VisitorDailyRecap = ({ days = [], loading, periodLabel, onSelectDate }) => {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-purple-600" /> Rekap Kunjungan Harian ({periodLabel})
        </h3>
        <p className="text-xs text-slate-500 font-medium">
          Identifikasi jumlah pengunjung pada setiap tanggal yang sudah berlalu. Klik tanggal untuk melihat rincian pengunjung di tanggal tersebut.
        </p>
      </div>

      <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
        <table className="w-full text-left text-xs text-slate-700 min-w-[640px]">
          <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
            <tr>
              <th className="p-3">Tanggal Kunjungan</th>
              <th className="p-3 text-center">Total Pengunjung</th>
              <th className="p-3 text-center">Jumlah Transaksi</th>
              <th className="p-3 text-center">Poin Diberikan</th>
              <th className="p-3 text-right">Total Nominal</th>
              <th className="p-3 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <TableLoading colSpan={6} text="Memuat rekap kunjungan harian..." />
            ) : days.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center p-6 text-slate-400 font-medium">
                  Tidak ada data kunjungan pada periode ini.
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
                  <td className="p-3 text-center">
                    <span className="px-2.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold border border-indigo-100">
                      {d.total_visitors} Anak
                    </span>
                  </td>
                  <td className="p-3 text-center font-semibold text-slate-700">
                    {d.transaction_count} transaksi
                  </td>
                  <td className="p-3 text-center font-bold text-emerald-600">
                    +{d.total_points} Poin
                  </td>
                  <td className="p-3 text-right font-bold text-slate-900 whitespace-nowrap">
                    Rp {Number(d.total_amount || 0).toLocaleString('id-ID')}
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
