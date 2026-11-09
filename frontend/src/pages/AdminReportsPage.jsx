import React, { useState, useEffect, useRef } from 'react';
import { request } from '../utils/request';
import { API_ENDPOINTS } from '../utils/endpoints';
import { exportToExcel } from '../utils/excelExport';
import { directPrint } from '../utils/printHelper';
import { useDebounce } from '../hooks/useDebounce';
import {
  createDefaultFilter,
  buildPeriodQueryParams,
  formatPeriodLabel,
  formatPeriodSlug,
  formatDateID,
  formatDateTimeID,
} from '../utils/dateHelper';
import { Pagination } from '../components/Pagination';
import { TableLoading } from '../components/LoadingSpinner';
import { PeriodFilterBar } from '../components/PeriodFilterBar';
import { VisitorMonthlyRecap } from '../components/reports/VisitorMonthlyRecap';
import { VisitorDailyRecap } from '../components/reports/VisitorDailyRecap';
import toast from 'react-hot-toast';
import {
  FileText,
  Users,
  UserCheck,
  Sparkles,
  Download,
  Printer,
  Search,
  Ticket,
  Calendar,
  CalendarDays,
  ListChecks,
} from 'lucide-react';

export const AdminReportsPage = () => {
  const [activeTab, setActiveTab] = useState('visitors'); // 'visitors' | 'attendance'
  const [visitorView, setVisitorView] = useState('detail'); // 'detail' | 'daily' | 'monthly'
  const [filter, setFilter] = useState(() => createDefaultFilter('daily'));

  // Visitor detailed & summary state
  const [visitorStats, setVisitorStats] = useState({
    total_visitors: 0,
    total_points_awarded: 0,
    total_transactions: 0,
    total_amount: 0,
    recent_visitors: [],
  });
  const [visPage, setVisPage] = useState(1);
  const [visLimit, setVisLimit] = useState(10);
  const [visTotal, setVisTotal] = useState(0);
  const [visTotalPages, setVisTotalPages] = useState(1);

  // Visitor history (monthly & daily)
  const [recapYear, setRecapYear] = useState(() => new Date().getFullYear());
  const [availableYears, setAvailableYears] = useState([]);
  const [monthlyRecap, setMonthlyRecap] = useState({ months: [], yearly_totals: {} });
  const [monthlyLoading, setMonthlyLoading] = useState(false);
  const [dailyRecap, setDailyRecap] = useState([]);
  const [dailyLoading, setDailyLoading] = useState(false);

  // Attendance state
  const [attendanceLogs, setAttendanceLogs] = useState([]);
  const [attPage, setAttPage] = useState(1);
  const [attLimit, setAttLimit] = useState(10);
  const [attTotal, setAttTotal] = useState(0);
  const [attTotalPages, setAttTotalPages] = useState(1);

  const [loading, setLoading] = useState(false);

  // Search with >= 300ms debounce
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const visReqRef = useRef(0);
  const attReqRef = useRef(0);

  const handleFilterChange = (nextFilter) => {
    setVisPage(1);
    setAttPage(1);
    setFilter(nextFilter);
  };

  useEffect(() => {
    if (filter.year && filter.period === 'monthly') {
      setRecapYear(Number(filter.year));
    }
  }, [filter.year, filter.period]);

  useEffect(() => {
    setVisPage(1);
    setAttPage(1);
  }, [debouncedSearch]);

  useEffect(() => {
    if (activeTab === 'visitors') {
      fetchVisitorReports();
      if (visitorView === 'daily') {
        fetchVisitorDailyRecap();
      }
    } else {
      fetchAttendanceReports();
    }
  }, [
    activeTab,
    visitorView,
    filter.period,
    filter.date,
    filter.month,
    filter.year,
    filter.start_date,
    filter.end_date,
    visPage,
    visLimit,
    attPage,
    attLimit,
    debouncedSearch,
  ]);

  useEffect(() => {
    fetchVisitorMonthlyRecap();
  }, [recapYear]);

  const fetchVisitorReports = async () => {
    const reqId = ++visReqRef.current;
    setLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.REPORTS.VISITORS, {
        ...buildPeriodQueryParams(filter),
        page: visPage,
        limit: visLimit,
        search: debouncedSearch,
      });
      if (reqId !== visReqRef.current) return;
      if (res.success) {
        setVisitorStats(res.data);
        if (res.pagination) {
          setVisTotal(res.pagination.total);
          setVisTotalPages(res.pagination.totalPages);
        } else {
          setVisTotal(res.data.recent_visitors?.length || 0);
          setVisTotalPages(1);
        }
      }
    } catch (err) {
      if (reqId === visReqRef.current) {
        toast.error(err.message || 'Gagal memuat laporan pengunjung');
      }
    } finally {
      if (reqId === visReqRef.current) {
        setLoading(false);
      }
    }
  };

  const fetchVisitorMonthlyRecap = async () => {
    setMonthlyLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.REPORTS.VISITORS_HISTORY, {
        group_by: 'month',
        year: recapYear,
      });
      if (res.success && res.data) {
        setMonthlyRecap({
          months: res.data.months || [],
          yearly_totals: res.data.yearly_totals || {},
        });
        if (Array.isArray(res.data.available_years)) {
          setAvailableYears(res.data.available_years);
        }
      }
    } catch (err) {
      toast.error(err.message || 'Gagal memuat riwayat kunjungan bulanan');
    } finally {
      setMonthlyLoading(false);
    }
  };

  const fetchVisitorDailyRecap = async () => {
    setDailyLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.REPORTS.VISITORS_HISTORY, {
        ...buildPeriodQueryParams(filter),
        group_by: 'day',
      });
      if (res.success && res.data) {
        setDailyRecap(res.data.days || []);
        if (Array.isArray(res.data.available_years)) {
          setAvailableYears(res.data.available_years);
        }
      }
    } catch (err) {
      toast.error(err.message || 'Gagal memuat rekap kunjungan harian');
    } finally {
      setDailyLoading(false);
    }
  };

  const fetchAttendanceReports = async () => {
    const reqId = ++attReqRef.current;
    setLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.ATTENDANCE.LIST, {
        ...buildPeriodQueryParams(filter),
        page: attPage,
        limit: attLimit,
        search: debouncedSearch,
      });
      if (reqId !== attReqRef.current) return;
      if (res.success) {
        setAttendanceLogs(res.data);
        if (res.pagination) {
          setAttTotal(res.pagination.total);
          setAttTotalPages(res.pagination.totalPages);
        }
      }
    } catch (err) {
      if (reqId === attReqRef.current) {
        toast.error(err.message || 'Gagal memuat laporan presensi');
      }
    } finally {
      if (reqId === attReqRef.current) {
        setLoading(false);
      }
    }
  };

  const handleSelectMonthFromRecap = (month, year) => {
    setVisPage(1);
    setAttPage(1);
    setFilter((prev) => ({
      ...prev,
      period: 'monthly',
      month,
      year,
    }));
    setVisitorView('detail');
  };

  const handleSelectDateFromRecap = (dateStr) => {
    setVisPage(1);
    setAttPage(1);
    setFilter((prev) => ({
      ...prev,
      period: 'daily',
      date: dateStr,
    }));
    setVisitorView('detail');
  };

  const handleExportVisitors = async () => {
    const slug = formatPeriodSlug(filter);

    try {
      if (visitorView === 'monthly') {
        if (!monthlyRecap.months.length) {
          toast.error('Tidak ada data riwayat bulanan untuk diexport');
          return;
        }
        const rows = monthlyRecap.months.map((m) => ({
          Bulan: `${m.month_name} ${m.year}`,
          Pengunjung: m.total_visitors,
          Transaksi: m.transaction_count,
          Poin: m.total_points,
          Nominal: m.total_amount,
        }));
        exportToExcel(rows, [
          { label: 'Bulan', key: 'Bulan' },
          { label: 'Total Pengunjung (Anak)', key: 'Pengunjung' },
          { label: 'Jumlah Transaksi', key: 'Transaksi' },
          { label: 'Poin Diberikan', key: 'Poin' },
          { label: 'Total Nominal (Rp)', key: 'Nominal' },
        ], `Riwayat_Kunjungan_Bulanan_${recapYear}`);
        toast.success(`Riwayat Kunjungan Tahun ${recapYear} berhasil diexport!`);
        return;
      }

      if (visitorView === 'daily') {
        if (!dailyRecap.length) {
          toast.error('Tidak ada data rekap harian untuk diexport');
          return;
        }
        const rows = dailyRecap.map((d) => ({
          Tanggal: formatDateID(d.date),
          Pengunjung: d.total_visitors,
          Transaksi: d.transaction_count,
          Poin: d.total_points,
          Nominal: d.total_amount,
        }));
        exportToExcel(rows, [
          { label: 'Tanggal Kunjungan', key: 'Tanggal' },
          { label: 'Total Pengunjung (Anak)', key: 'Pengunjung' },
          { label: 'Jumlah Transaksi', key: 'Transaksi' },
          { label: 'Poin Diberikan', key: 'Poin' },
          { label: 'Total Nominal (Rp)', key: 'Nominal' },
        ], `Rekap_Kunjungan_Harian_${slug}`);
        toast.success('Rekap Kunjungan Harian berhasil diexport!');
        return;
      }

      const res = await request.get(API_ENDPOINTS.REPORTS.VISITORS, {
        ...buildPeriodQueryParams(filter),
        search: debouncedSearch,
        export: 'true',
      });
      const allVisitors = res.success ? (res.data.recent_visitors || []) : [];
      if (!allVisitors.length) {
        toast.error('Tidak ada data kunjungan untuk diexport');
        return;
      }
      const rows = allVisitors.map((v) => ({
        trx_code: v.trx_code,
        customer_name: v.customer_name || '-',
        visitors_count: v.visitors_count || 1,
        package_name: v.package_name || '-',
        amount: v.amount,
        points_earned: v.points_earned || 0,
        created_at: formatDateTimeID(v.created_at),
      }));
      exportToExcel(rows, [
        { label: 'Kode Transaksi', key: 'trx_code' },
        { label: 'Nama Pelanggan', key: 'customer_name' },
        { label: 'Jumlah Anak (Pengunjung)', key: 'visitors_count' },
        { label: 'Rincian Paket & Item', key: 'package_name' },
        { label: 'Biaya Total', key: 'amount' },
        { label: 'Poin Kunjungan', key: 'points_earned' },
        { label: 'Waktu Transaksi', key: 'created_at' },
      ], `Laporan_Pengunjung_${slug}`);
      toast.success('Laporan Pengunjung berhasil diexport ke Excel!');
    } catch (err) {
      toast.error(err.message || 'Gagal mengexport laporan pengunjung');
    }
  };

  const handleExportAttendance = async () => {
    const slug = formatPeriodSlug(filter);
    try {
      const res = await request.get(API_ENDPOINTS.ATTENDANCE.LIST, {
        ...buildPeriodQueryParams(filter),
        search: debouncedSearch,
        export: 'true',
      });
      const allLogs = res.success ? (res.data || []) : [];
      if (!allLogs.length) {
        toast.error('Tidak ada data presensi untuk diexport');
        return;
      }
      const exportData = allLogs.map((log) => ({
        Nama_Staf: log.staff_name,
        Tanggal: formatDateID(log.attendance_date),
        Jam_Masuk: log.check_in_time || '-',
        Jam_Keluar: log.check_out_time || '-',
        Status: log.status === 'present' ? 'Hadir' : log.status === 'late' ? 'Terlambat' : log.status === 'on_leave' ? 'Izin/Cuti' : 'Alpha',
        Catatan: log.notes || '-',
      }));
      exportToExcel(exportData, [
        { label: 'Nama Staf', key: 'Nama_Staf' },
        { label: 'Tanggal', key: 'Tanggal' },
        { label: 'Jam Masuk', key: 'Jam_Masuk' },
        { label: 'Jam Keluar', key: 'Jam_Keluar' },
        { label: 'Status', key: 'Status' },
        { label: 'Catatan', key: 'Catatan' },
      ], `Laporan_Presensi_Staf_${slug}`);
      toast.success('Laporan Presensi Staf berhasil diexport ke Excel!');
    } catch (err) {
      toast.error(err.message || 'Gagal mengexport laporan presensi');
    }
  };

  const handlePrintReports = async () => {
    const periodLabel = formatPeriodLabel(filter);

    if (activeTab === 'visitors') {
      if (visitorView === 'monthly') {
        const totals = monthlyRecap.yearly_totals || {};
        const contentHtml = `
          <div class="summary-cards">
            <div class="card">
              <div class="card-label">Total Pengunjung Tahun ${recapYear}</div>
              <div class="card-value">${totals.total_visitors || 0} Anak</div>
            </div>
            <div class="card">
              <div class="card-label">Total Transaksi</div>
              <div class="card-value">${totals.transaction_count || 0} Transaksi</div>
            </div>
            <div class="card">
              <div class="card-label">Total Nominal</div>
              <div class="card-value" style="color:#16a34a;">Rp ${Number(totals.total_amount || 0).toLocaleString('id-ID')}</div>
            </div>
          </div>

          <h3 style="margin-top:20px; font-size:14px; font-weight:700; color:#0f172a;">Riwayat Kunjungan Bulanan Tahun ${recapYear}</h3>
          <table>
            <thead>
              <tr>
                <th>Bulan</th>
                <th>Pengunjung</th>
                <th>Transaksi</th>
                <th>Poin</th>
                <th style="text-align:right;">Total Nominal (Rp)</th>
              </tr>
            </thead>
            <tbody>
              ${monthlyRecap.months.map((m) => `
                <tr>
                  <td><strong>${m.month_name} ${m.year}</strong></td>
                  <td><strong>${m.total_visitors} Anak</strong></td>
                  <td>${m.transaction_count} trx</td>
                  <td>+${m.total_points} Pts</td>
                  <td style="text-align:right; font-weight:700;">Rp ${Number(m.total_amount || 0).toLocaleString('id-ID')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `;
        directPrint({
          title: `Riwayat Kunjungan Bulanan Tahun ${recapYear}`,
          contentHtml,
        });
        return;
      }

      try {
        const res = await request.get(API_ENDPOINTS.REPORTS.VISITORS, {
          ...buildPeriodQueryParams(filter),
          search: debouncedSearch,
          export: 'true',
        });
        const allVisitors = res.success ? (res.data.recent_visitors || []) : visitorStats.recent_visitors;

        const contentHtml = `
          <div class="summary-cards">
            <div class="card">
              <div class="card-label">Total Pengunjung Anak</div>
              <div class="card-value">${visitorStats.total_visitors} Anak</div>
            </div>
            <div class="card">
              <div class="card-label">Total Transaksi</div>
              <div class="card-value">${visitorStats.total_transactions || allVisitors.length} Transaksi</div>
            </div>
            <div class="card">
              <div class="card-label">Total Poin Diberikan</div>
              <div class="card-value" style="color:#8b5cf6;">${visitorStats.total_points_awarded} Pts</div>
            </div>
          </div>

          <h3 style="margin-top:20px; font-size:14px; font-weight:700; color:#0f172a;">Daftar Transaksi Tiket Pengunjung (${periodLabel})</h3>
          <table>
            <thead>
              <tr>
                <th>No</th>
                <th>Kode TRX</th>
                <th>Waktu</th>
                <th>Nama Pelanggan</th>
                <th>Pengunjung</th>
                <th>Rincian Paket & Item</th>
                <th>Poin</th>
                <th style="text-align:right;">Total Biaya (Rp)</th>
              </tr>
            </thead>
            <tbody>
              ${allVisitors.length === 0 ? `<tr><td colspan="8" style="text-align:center;">Tidak ada data transaksi pada periode ini.</td></tr>` :
                allVisitors.map((v, idx) => `
                  <tr>
                    <td>${idx + 1}</td>
                    <td><strong>${v.trx_code}</strong></td>
                    <td>${formatDateTimeID(v.created_at)}</td>
                    <td>${v.customer_name || '-'}</td>
                    <td><strong>${v.visitors_count || 1} Anak</strong></td>
                    <td>${v.package_name || '-'}</td>
                    <td>+${v.points_earned || 0} Pts</td>
                    <td style="text-align:right; font-weight:700;">Rp ${Number(v.amount).toLocaleString('id-ID')}</td>
                  </tr>
                `).join('')
              }
            </tbody>
          </table>
        `;

        directPrint({
          title: `Laporan Kunjungan Playground (${periodLabel})`,
          contentHtml,
        });
      } catch (err) {
        toast.error(err.message || 'Gagal menyiapkan dokumen cetak');
      }
    } else {
      try {
        const res = await request.get(API_ENDPOINTS.ATTENDANCE.LIST, {
          ...buildPeriodQueryParams(filter),
          search: debouncedSearch,
          export: 'true',
        });
        const allLogs = res.success ? (res.data || []) : attendanceLogs;

        const contentHtml = `
          <h3 style="margin-top:10px; font-size:14px; font-weight:700; color:#0f172a;">Laporan Kehadiran & Presensi Staf (${periodLabel})</h3>
          <table>
            <thead>
              <tr>
                <th>No</th>
                <th>Nama Staf</th>
                <th>Tanggal</th>
                <th>Jam Masuk</th>
                <th>Jam Keluar</th>
                <th>Status</th>
                <th>Catatan</th>
              </tr>
            </thead>
            <tbody>
              ${allLogs.length === 0 ? `<tr><td colspan="7" style="text-align:center;">Tidak ada log presensi pada periode ini.</td></tr>` :
                allLogs.map((log, idx) => `
                  <tr>
                    <td>${idx + 1}</td>
                    <td><strong>${log.staff_name}</strong></td>
                    <td>${formatDateID(log.attendance_date)}</td>
                    <td>${log.check_in_time || '-'}</td>
                    <td>${log.check_out_time || '-'}</td>
                    <td>${log.status === 'present' ? 'Hadir' : log.status === 'late' ? 'Terlambat' : log.status === 'on_leave' ? 'Izin/Cuti' : 'Alpha'}</td>
                    <td>${log.notes || '-'}</td>
                  </tr>
                `).join('')
              }
            </tbody>
          </table>
        `;

        directPrint({
          title: `Laporan Presensi Staf Kinderfun (${periodLabel})`,
          contentHtml,
        });
      } catch (err) {
        toast.error(err.message || 'Gagal menyiapkan dokumen cetak');
      }
    }
  };

  const periodLabel = formatPeriodLabel(filter);

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Banner Header */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white text-slate-900 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-slate-200">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-purple-50 text-purple-700 text-xs font-bold uppercase tracking-wider mb-2">
            <FileText className="w-4 h-4 text-purple-600" /> Laporan Khusus Admin
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-wide text-slate-900">
            Laporan Kunjungan & Presensi
          </h1>
          <p className="text-slate-500 text-xs font-medium">
            Lacak riwayat kunjungan anak & presensi staf berdasarkan bulan, tanggal tertentu, atau rentang waktu.
          </p>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <button
            onClick={handlePrintReports}
            className="flex-1 sm:flex-initial py-2.5 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-1.5"
          >
            <Printer className="w-4 h-4 text-white" /> Cetak Langsung
          </button>
          <button
            onClick={activeTab === 'visitors' ? handleExportVisitors : handleExportAttendance}
            className="flex-1 sm:flex-initial py-2.5 px-3.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4 text-white" /> Export Excel
          </button>
        </div>
      </div>

      {/* Time History Filter Bar */}
      <PeriodFilterBar
        filter={filter}
        onChange={handleFilterChange}
        availableYears={availableYears}
      />

      {/* Main Tabs Navigation */}
      <div className="flex border-b border-slate-200 gap-2 sm:gap-4 overflow-x-auto">
        <button
          onClick={() => setActiveTab('visitors')}
          className={`pb-3 font-bold text-xs flex items-center gap-2 transition-all border-b-2 whitespace-nowrap ${
            activeTab === 'visitors'
              ? 'border-purple-600 text-purple-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4" /> Laporan Kunjungan
        </button>

        <button
          onClick={() => setActiveTab('attendance')}
          className={`pb-3 font-bold text-xs flex items-center gap-2 transition-all border-b-2 whitespace-nowrap ${
            activeTab === 'attendance'
              ? 'border-purple-600 text-purple-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <UserCheck className="w-4 h-4" /> Laporan Presensi Staf
        </button>
      </div>

      {/* Tab 1: Visitors Report */}
      {activeTab === 'visitors' && (
        <div className="space-y-5 md:space-y-6">
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center font-bold text-lg border border-purple-100 flex-shrink-0">
                <Users className="w-6 h-6 text-purple-600" />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Kunjungan</span>
                <p className="text-2xl font-bold text-slate-900 mt-0.5">
                  {visitorStats.total_visitors} <span className="text-xs font-normal text-slate-500">Anak</span>
                </p>
                <p className="text-[11px] text-slate-400 font-medium">{periodLabel}</p>
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-lg border border-indigo-100 flex-shrink-0">
                <Ticket className="w-6 h-6 text-indigo-600" />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Transaksi & Nominal</span>
                <p className="text-2xl font-bold text-slate-900 mt-0.5">
                  {visitorStats.total_transactions ?? visTotal} <span className="text-xs font-normal text-slate-500">Transaksi</span>
                </p>
                <p className="text-[11px] text-emerald-600 font-bold">
                  Rp {Number(visitorStats.total_amount || 0).toLocaleString('id-ID')}
                </p>
              </div>
            </div>

            <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center gap-4 sm:col-span-2 lg:col-span-1">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-lg border border-emerald-100 flex-shrink-0">
                <Sparkles className="w-6 h-6 text-emerald-600" />
              </div>
              <div>
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Poin Diberikan</span>
                <p className="text-2xl font-bold text-emerald-600 mt-0.5">
                  +{visitorStats.total_points_awarded} <span className="text-xs font-normal text-slate-500">Poin</span>
                </p>
                <p className="text-[11px] text-slate-400 font-medium">{periodLabel}</p>
              </div>
            </div>
          </div>

          {/* Visitors Detail & History Container */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
                {[
                  { id: 'detail', label: 'Rincian Kunjungan', icon: ListChecks },
                  { id: 'daily', label: 'Rekap Harian', icon: Calendar },
                  { id: 'monthly', label: 'Riwayat Bulanan (Jan–Des)', icon: CalendarDays },
                ].map((vTab) => {
                  const Icon = vTab.icon;
                  const active = visitorView === vTab.id;
                  return (
                    <button
                      key={vTab.id}
                      type="button"
                      onClick={() => setVisitorView(vTab.id)}
                      className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                        active
                          ? 'bg-purple-600 text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{vTab.label}</span>
                    </button>
                  );
                })}
              </div>

              {visitorView === 'detail' && (
                <div className="relative w-full md:w-64">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Cari tiket, nama, atau paket..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              )}
            </div>

            {/* Sub-view 1: Detailed Visitors Table */}
            {visitorView === 'detail' && (
              <>
                <h3 className="text-base font-bold text-slate-900">
                  Rincian Kunjungan Pelanggan ({periodLabel})
                </h3>

                <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
                  <table className="w-full text-left text-xs text-slate-700 min-w-[700px]">
                    <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
                      <tr>
                        <th className="p-3">No Tiket</th>
                        <th className="p-3">Pelanggan</th>
                        <th className="p-3">Pengunjung</th>
                        <th className="p-3">Rincian Paket & Item</th>
                        <th className="p-3">Nominal Total</th>
                        <th className="p-3">Perolehan Poin</th>
                        <th className="p-3">Tanggal & Waktu</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loading ? (
                        <TableLoading colSpan={7} text="Memuat data laporan pengunjung..." />
                      ) : visitorStats.recent_visitors.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center p-6 text-slate-400 font-medium">
                            Tidak ada data kunjungan pada periode {periodLabel}.
                          </td>
                        </tr>
                      ) : (
                        visitorStats.recent_visitors.map((v) => (
                          <tr key={v.id} className="hover:bg-slate-50 transition-all">
                            <td className="p-3 font-bold text-purple-700 whitespace-nowrap">{v.trx_code}</td>
                            <td className="p-3 font-semibold text-slate-900">{v.customer_name || 'Pelanggan'}</td>
                            <td className="p-3 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold border border-indigo-200">
                                {v.visitors_count || 1} Anak
                              </span>
                            </td>
                            <td className="p-3 max-w-[220px] truncate" title={v.package_name}>
                              <span className="text-slate-800 font-medium">
                                {v.package_name}
                              </span>
                            </td>
                            <td className="p-3 font-bold text-slate-900 whitespace-nowrap">
                              Rp {Number(v.amount).toLocaleString('id-ID')}
                            </td>
                            <td className="p-3 font-bold text-emerald-600 whitespace-nowrap">+{v.points_earned} Poin</td>
                            <td className="p-3 text-slate-600 font-semibold whitespace-nowrap">
                              {formatDateTimeID(v.created_at)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <Pagination
                  page={visPage}
                  totalPages={visTotalPages}
                  limit={visLimit}
                  total={visTotal}
                  onPageChange={setVisPage}
                  onLimitChange={(newLimit) => {
                    setVisLimit(newLimit);
                    setVisPage(1);
                  }}
                />
              </>
            )}

            {/* Sub-view 2: Daily Recap */}
            {visitorView === 'daily' && (
              <VisitorDailyRecap
                days={dailyRecap}
                loading={dailyLoading}
                periodLabel={periodLabel}
                onSelectDate={handleSelectDateFromRecap}
              />
            )}

            {/* Sub-view 3: Monthly History Recap (Jan - Dec) */}
            {visitorView === 'monthly' && (
              <VisitorMonthlyRecap
                year={recapYear}
                availableYears={availableYears}
                onYearChange={setRecapYear}
                months={monthlyRecap.months}
                yearlyTotals={monthlyRecap.yearly_totals}
                loading={monthlyLoading}
                activeMonth={filter.period === 'monthly' && Number(filter.year) === Number(recapYear) ? filter.month : null}
                onSelectMonth={handleSelectMonthFromRecap}
              />
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Attendance Report */}
      {activeTab === 'attendance' && (
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-base font-bold text-slate-900">
              Rekapitulasi Presensi Staf ({periodLabel})
            </h3>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Cari nama staf..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
            <table className="w-full text-left text-xs text-slate-700 min-w-[600px]">
              <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
                <tr>
                  <th className="p-3">Nama Staf</th>
                  <th className="p-3">Tanggal</th>
                  <th className="p-3">Jam Masuk</th>
                  <th className="p-3">Jam Pulang</th>
                  <th className="p-3">Status Kehadiran</th>
                  <th className="p-3">Catatan Staf</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <TableLoading colSpan={6} text="Memuat data presensi staf..." />
                ) : attendanceLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center p-6 text-slate-400 font-medium">
                      Tidak ada log presensi staf pada periode {periodLabel}.
                    </td>
                  </tr>
                ) : (
                  attendanceLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50 transition-all">
                      <td className="p-3 font-bold text-slate-900 whitespace-nowrap">{log.staff_name}</td>
                      <td className="p-3 text-slate-600 font-semibold whitespace-nowrap">{formatDateID(log.attendance_date)}</td>
                      <td className="p-3 font-bold text-emerald-600 whitespace-nowrap">{log.check_in_time || '-'}</td>
                      <td className="p-3 font-bold text-rose-600 whitespace-nowrap">{log.check_out_time || '-'}</td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                          log.status === 'present'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : log.status === 'late'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}>
                          {log.status === 'present' ? 'Tepat Waktu' : log.status === 'late' ? 'Terlambat' : log.status === 'on_leave' ? 'Izin/Cuti' : 'Alpha'}
                        </span>
                      </td>
                      <td className="p-3 text-slate-500 max-w-xs truncate">{log.notes || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            page={attPage}
            totalPages={attTotalPages}
            limit={attLimit}
            total={attTotal}
            onPageChange={setAttPage}
            onLimitChange={(newLimit) => {
              setAttLimit(newLimit);
              setAttPage(1);
            }}
          />
        </div>
      )}
    </div>
  );
};
