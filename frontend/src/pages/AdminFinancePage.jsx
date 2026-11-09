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
  getTodayDateString,
} from '../utils/dateHelper';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { TableLoading } from '../components/LoadingSpinner';
import { PeriodFilterBar } from '../components/PeriodFilterBar';
import { FinanceMonthlyRecap } from '../components/reports/FinanceMonthlyRecap';
import { FinanceDailyRecap } from '../components/reports/FinanceDailyRecap';
import toast from 'react-hot-toast';
import {
  TrendingUp,
  CreditCard,
  PlusCircle,
  Trash2,
  Edit3,
  ArrowUpRight,
  ArrowDownRight,
  Wallet,
  Download,
  Search,
  Printer,
  Receipt,
  CalendarDays,
  Calendar,
} from 'lucide-react';

export const AdminFinancePage = () => {
  const [filter, setFilter] = useState(() => createDefaultFilter('monthly'));
  const [activeTab, setActiveTab] = useState('expenses'); // 'expenses' | 'income' | 'daily' | 'monthly'

  const [financeSummary, setFinanceSummary] = useState({
    total_revenue: 0,
    total_expenses: 0,
    net_profit: 0,
    transaction_count: 0,
    expense_count: 0,
    total_visitors: 0,
    payment_breakdown: [],
    expense_by_category: [],
  });

  // Expenses list state
  const [expenses, setExpenses] = useState([]);
  const [expensesLoading, setExpensesLoading] = useState(true);
  const [expPage, setExpPage] = useState(1);
  const [expLimit, setExpLimit] = useState(10);
  const [expTotal, setExpTotal] = useState(0);
  const [expTotalPages, setExpTotalPages] = useState(1);

  // Income transactions list state
  const [transactions, setTransactions] = useState([]);
  const [trxLoading, setTrxLoading] = useState(false);
  const [trxPage, setTrxPage] = useState(1);
  const [trxLimit, setTrxLimit] = useState(10);
  const [trxTotal, setTrxTotal] = useState(0);
  const [trxTotalPages, setTrxTotalPages] = useState(1);

  // History recap state (monthly & daily)
  const [recapYear, setRecapYear] = useState(() => new Date().getFullYear());
  const [availableYears, setAvailableYears] = useState([]);
  const [monthlyRecap, setMonthlyRecap] = useState({ months: [], yearly_totals: {} });
  const [monthlyLoading, setMonthlyLoading] = useState(false);
  const [dailyRecap, setDailyRecap] = useState([]);
  const [dailyLoading, setDailyLoading] = useState(false);

  // Search with >= 300ms debounce
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const expReqRef = useRef(0);
  const trxReqRef = useRef(0);

  // Modal
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    title: '',
    category: 'Operasional',
    amount: '',
    expense_date: getTodayDateString(),
    description: '',
  });

  const handleFilterChange = (nextFilter) => {
    setExpPage(1);
    setTrxPage(1);
    setFilter(nextFilter);
  };

  useEffect(() => {
    if (filter.year && filter.period === 'monthly') {
      setRecapYear(Number(filter.year));
    }
  }, [filter.year, filter.period]);

  // Reset pagination when debounced search changes
  useEffect(() => {
    setExpPage(1);
    setTrxPage(1);
  }, [debouncedSearch]);

  // Fetch summary whenever period changes
  useEffect(() => {
    fetchFinanceSummary();
  }, [
    filter.period,
    filter.date,
    filter.month,
    filter.year,
    filter.start_date,
    filter.end_date,
  ]);

  // Fetch active tab list
  useEffect(() => {
    if (activeTab === 'expenses') {
      fetchExpenses();
    } else if (activeTab === 'income') {
      fetchIncomeTransactions();
    } else if (activeTab === 'daily') {
      fetchDailyRecap();
    }
  }, [
    activeTab,
    filter.period,
    filter.date,
    filter.month,
    filter.year,
    filter.start_date,
    filter.end_date,
    expPage,
    expLimit,
    trxPage,
    trxLimit,
    debouncedSearch,
  ]);

  // Fetch yearly monthly recap (also populates availableYears for PeriodFilterBar)
  useEffect(() => {
    fetchMonthlyRecap();
  }, [recapYear]);

  const fetchFinanceSummary = async () => {
    try {
      const res = await request.get(API_ENDPOINTS.REPORTS.FINANCE, buildPeriodQueryParams(filter));
      if (res.success) {
        setFinanceSummary(res.data);
      }
    } catch (err) {
      toast.error(err.message || 'Gagal memuat ringkasan keuangan');
    }
  };

  const fetchExpenses = async () => {
    const reqId = ++expReqRef.current;
    setExpensesLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.EXPENSES.LIST, {
        ...buildPeriodQueryParams(filter),
        page: expPage,
        limit: expLimit,
        search: debouncedSearch,
      });
      if (reqId !== expReqRef.current) return;
      if (res.success) {
        setExpenses(res.data);
        setExpTotal(res.pagination.total);
        setExpTotalPages(res.pagination.totalPages);
      }
    } catch (err) {
      if (reqId === expReqRef.current) {
        toast.error(err.message || 'Gagal memuat data pengeluaran');
      }
    } finally {
      if (reqId === expReqRef.current) {
        setExpensesLoading(false);
      }
    }
  };

  const fetchIncomeTransactions = async () => {
    const reqId = ++trxReqRef.current;
    setTrxLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.TRANSACTIONS.LIST, {
        ...buildPeriodQueryParams(filter),
        page: trxPage,
        limit: trxLimit,
        search: debouncedSearch,
      });
      if (reqId !== trxReqRef.current) return;
      if (res.success) {
        setTransactions(res.data);
        setTrxTotal(res.pagination.total);
        setTrxTotalPages(res.pagination.totalPages);
      }
    } catch (err) {
      if (reqId === trxReqRef.current) {
        toast.error(err.message || 'Gagal memuat rincian pemasukan');
      }
    } finally {
      if (reqId === trxReqRef.current) {
        setTrxLoading(false);
      }
    }
  };

  const fetchMonthlyRecap = async () => {
    setMonthlyLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.REPORTS.FINANCE_HISTORY, {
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
      toast.error(err.message || 'Gagal memuat riwayat keuangan bulanan');
    } finally {
      setMonthlyLoading(false);
    }
  };

  const fetchDailyRecap = async () => {
    setDailyLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.REPORTS.FINANCE_HISTORY, {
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
      toast.error(err.message || 'Gagal memuat rekap harian keuangan');
    } finally {
      setDailyLoading(false);
    }
  };

  const refreshAllFinanceData = () => {
    fetchFinanceSummary();
    fetchMonthlyRecap();
    if (activeTab === 'expenses') fetchExpenses();
    if (activeTab === 'income') fetchIncomeTransactions();
    if (activeTab === 'daily') fetchDailyRecap();
  };

  const openCreateModal = () => {
    setEditingExpense(null);
    setExpenseForm({
      title: '',
      category: 'Operasional',
      amount: '',
      expense_date: filter.period === 'daily' ? filter.date : getTodayDateString(),
      description: '',
    });
    setIsExpenseModalOpen(true);
  };

  const openEditModal = (exp) => {
    setEditingExpense(exp);
    const normalizedDate = typeof exp.expense_date === 'string' && exp.expense_date.includes('T')
      ? exp.expense_date.split('T')[0]
      : exp.expense_date || getTodayDateString();
    setExpenseForm({
      title: exp.title || '',
      category: exp.category || 'Operasional',
      amount: exp.amount || '',
      expense_date: normalizedDate,
      description: exp.description || '',
    });
    setIsExpenseModalOpen(true);
  };

  const handleSaveExpense = async (e) => {
    e.preventDefault();
    if (!expenseForm.title.trim() || !expenseForm.amount || Number(expenseForm.amount) <= 0) {
      toast.error('Judul pengeluaran dan nominal valid wajib diisi');
      return;
    }

    setSavingExpense(true);
    try {
      if (editingExpense) {
        const res = await request.put(API_ENDPOINTS.EXPENSES.UPDATE(editingExpense.id), expenseForm);
        if (res.success) {
          toast.success('Pengeluaran berhasil diperbarui!');
          setIsExpenseModalOpen(false);
          refreshAllFinanceData();
        }
      } else {
        const res = await request.post(API_ENDPOINTS.EXPENSES.CREATE, expenseForm);
        if (res.success) {
          toast.success('Pengeluaran berhasil dicatat!');
          setIsExpenseModalOpen(false);
          refreshAllFinanceData();
        }
      }
    } catch (err) {
      toast.error(err.message || 'Gagal menyimpan pengeluaran');
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = (exp) => {
    toast((t) => (
      <div className="space-y-3">
        <p className="font-bold text-slate-800 text-sm">
          Hapus pengeluaran <strong>{exp.title}</strong> (Rp {Number(exp.amount).toLocaleString('id-ID')})?
        </p>
        <div className="flex justify-end gap-2">
          <button
            onClick={() => toast.dismiss(t.id)}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200"
          >
            Batal
          </button>
          <button
            onClick={async () => {
              toast.dismiss(t.id);
              try {
                const res = await request.delete(API_ENDPOINTS.EXPENSES.DELETE(exp.id));
                if (res.success) {
                  toast.success('Pengeluaran berhasil dihapus');
                  refreshAllFinanceData();
                }
              } catch (err) {
                toast.error(err.message || 'Gagal menghapus pengeluaran');
              }
            }}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700"
          >
            Hapus
          </button>
        </div>
      </div>
    ), { duration: 5000 });
  };

  const handleSelectMonthFromRecap = (month, year) => {
    setExpPage(1);
    setTrxPage(1);
    setFilter((prev) => ({
      ...prev,
      period: 'monthly',
      month,
      year,
    }));
    setActiveTab('income');
  };

  const handleSelectDateFromRecap = (dateStr) => {
    setExpPage(1);
    setTrxPage(1);
    setFilter((prev) => ({
      ...prev,
      period: 'daily',
      date: dateStr,
    }));
    setActiveTab('income');
  };

  const handleExportExcel = async () => {
    const slug = formatPeriodSlug(filter);

    try {
      if (activeTab === 'monthly') {
        if (!monthlyRecap.months.length) {
          toast.error('Tidak ada data riwayat bulanan untuk diexport');
          return;
        }
        const rows = monthlyRecap.months.map((m) => ({
          Bulan: `${m.month_name} ${m.year}`,
          Transaksi: m.transaction_count,
          Pengunjung: m.total_visitors,
          Pemasukan: m.total_revenue,
          Pengeluaran: m.total_expenses,
          Laba_Bersih: m.net_profit,
        }));
        exportToExcel(rows, [
          { label: 'Bulan', key: 'Bulan' },
          { label: 'Jumlah Transaksi', key: 'Transaksi' },
          { label: 'Total Pengunjung (Anak)', key: 'Pengunjung' },
          { label: 'Pemasukan (Rp)', key: 'Pemasukan' },
          { label: 'Pengeluaran (Rp)', key: 'Pengeluaran' },
          { label: 'Laba Bersih (Rp)', key: 'Laba_Bersih' },
        ], `Riwayat_Keuangan_Bulanan_${recapYear}`);
        toast.success(`Riwayat Keuangan Tahun ${recapYear} berhasil diexport!`);
        return;
      }

      if (activeTab === 'daily') {
        if (!dailyRecap.length) {
          toast.error('Tidak ada data rekap harian untuk diexport');
          return;
        }
        const rows = dailyRecap.map((d) => ({
          Tanggal: formatDateID(d.date),
          Transaksi: d.transaction_count,
          Pengunjung: d.total_visitors,
          Pemasukan: d.total_revenue,
          Pengeluaran: d.total_expenses,
          Selisih: d.net_profit,
        }));
        exportToExcel(rows, [
          { label: 'Tanggal', key: 'Tanggal' },
          { label: 'Jumlah Transaksi', key: 'Transaksi' },
          { label: 'Pengunjung (Anak)', key: 'Pengunjung' },
          { label: 'Pemasukan (Rp)', key: 'Pemasukan' },
          { label: 'Pengeluaran (Rp)', key: 'Pengeluaran' },
          { label: 'Selisih Harian (Rp)', key: 'Selisih' },
        ], `Rekap_Harian_Keuangan_${slug}`);
        toast.success('Rekap Harian Keuangan berhasil diexport!');
        return;
      }

      if (activeTab === 'income') {
        const res = await request.get(API_ENDPOINTS.TRANSACTIONS.LIST, {
          ...buildPeriodQueryParams(filter),
          search: debouncedSearch,
          export: 'true',
        });
        const allTrx = res.success ? res.data : [];
        if (!allTrx.length) {
          toast.error('Tidak ada data pemasukan pada periode ini untuk diexport');
          return;
        }
        const rows = allTrx.map((t) => ({
          Kode: t.trx_code,
          Tanggal: formatDateTimeID(t.created_at),
          Pelanggan: t.customer_name || '-',
          Paket: t.package_name || '-',
          Pengunjung: t.visitors_count || 1,
          Metode: (t.payment_method || 'qris').toUpperCase(),
          Nominal: t.amount,
        }));
        exportToExcel(rows, [
          { label: 'Kode Transaksi', key: 'Kode' },
          { label: 'Waktu Transaksi', key: 'Tanggal' },
          { label: 'Pelanggan', key: 'Pelanggan' },
          { label: 'Paket & Item', key: 'Paket' },
          { label: 'Pengunjung (Anak)', key: 'Pengunjung' },
          { label: 'Metode Bayar', key: 'Metode' },
          { label: 'Nominal (Rp)', key: 'Nominal' },
        ], `Laporan_Pemasukan_${slug}`);
        toast.success('Laporan Pemasukan berhasil diexport!');
        return;
      }

      const res = await request.get(API_ENDPOINTS.EXPENSES.LIST, {
        ...buildPeriodQueryParams(filter),
        search: debouncedSearch,
        export: 'true',
      });
      const allExp = res.success ? res.data : [];
      if (!allExp.length) {
        toast.error('Tidak ada data pengeluaran pada periode ini untuk diexport');
        return;
      }
      exportToExcel(allExp, [
        { label: 'Judul Pengeluaran', key: 'title' },
        { label: 'Kategori', key: 'category' },
        { label: 'Nominal', key: 'amount' },
        { label: 'Tanggal', key: 'expense_date' },
        { label: 'Deskripsi', key: 'description' },
      ], `Laporan_Pengeluaran_${slug}`);
      toast.success('Laporan Pengeluaran berhasil diexport ke Excel!');
    } catch (err) {
      toast.error(err.message || 'Gagal mengexport data keuangan');
    }
  };

  const handlePrintFinance = async () => {
    const periodLabel = formatPeriodLabel(filter);

    if (activeTab === 'monthly') {
      const totals = monthlyRecap.yearly_totals || {};
      const contentHtml = `
        <div class="summary-cards">
          <div class="card">
            <div class="card-label">Total Pemasukan ${recapYear}</div>
            <div class="card-value" style="color: #16a34a;">Rp ${Number(totals.total_revenue || 0).toLocaleString('id-ID')}</div>
          </div>
          <div class="card">
            <div class="card-label">Total Pengeluaran ${recapYear}</div>
            <div class="card-value" style="color: #dc2626;">Rp ${Number(totals.total_expenses || 0).toLocaleString('id-ID')}</div>
          </div>
          <div class="card">
            <div class="card-label">Laba Bersih ${recapYear}</div>
            <div class="card-value" style="color: #2563eb;">Rp ${Number(totals.net_profit || 0).toLocaleString('id-ID')}</div>
          </div>
        </div>

        <h3 style="margin-top:20px; font-size:14px; font-weight:700; color:#0f172a;">Rekapitulasi Keuangan Bulanan Tahun ${recapYear}</h3>
        <table>
          <thead>
            <tr>
              <th>Bulan</th>
              <th>Transaksi</th>
              <th>Pengunjung</th>
              <th style="text-align:right;">Pemasukan (Rp)</th>
              <th style="text-align:right;">Pengeluaran (Rp)</th>
              <th style="text-align:right;">Laba Bersih (Rp)</th>
            </tr>
          </thead>
          <tbody>
            ${monthlyRecap.months.map((m) => `
              <tr>
                <td><strong>${m.month_name} ${m.year}</strong></td>
                <td>${m.transaction_count} trx</td>
                <td>${m.total_visitors} Anak</td>
                <td style="text-align:right; color:#16a34a; font-weight:700;">Rp ${Number(m.total_revenue || 0).toLocaleString('id-ID')}</td>
                <td style="text-align:right; color:#dc2626; font-weight:700;">Rp ${Number(m.total_expenses || 0).toLocaleString('id-ID')}</td>
                <td style="text-align:right; font-weight:700;">Rp ${Number(m.net_profit || 0).toLocaleString('id-ID')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
      directPrint({
        title: `Riwayat Keuangan Bulanan Tahun ${recapYear}`,
        contentHtml,
      });
      return;
    }

    try {
      const [expRes, trxRes] = await Promise.all([
        request.get(API_ENDPOINTS.EXPENSES.LIST, {
          ...buildPeriodQueryParams(filter),
          export: 'true',
        }),
        request.get(API_ENDPOINTS.TRANSACTIONS.LIST, {
          ...buildPeriodQueryParams(filter),
          export: 'true',
        }),
      ]);

      const allExp = expRes.success ? expRes.data : expenses;
      const allTrx = trxRes.success ? trxRes.data : transactions;

      const contentHtml = `
        <div class="summary-cards">
          <div class="card">
            <div class="card-label">Total Pemasukan (Tiket)</div>
            <div class="card-value" style="color: #16a34a;">Rp ${Number(financeSummary.total_revenue).toLocaleString('id-ID')}</div>
          </div>
          <div class="card">
            <div class="card-label">Total Pengeluaran</div>
            <div class="card-value" style="color: #dc2626;">Rp ${Number(financeSummary.total_expenses).toLocaleString('id-ID')}</div>
          </div>
          <div class="card">
            <div class="card-label">Laba Bersih</div>
            <div class="card-value" style="color: #2563eb;">Rp ${Number(financeSummary.net_profit).toLocaleString('id-ID')}</div>
          </div>
        </div>

        <h3 style="margin-top:20px; font-size:14px; font-weight:700; color:#0f172a;">Rincian Pemasukan Transaksi (${periodLabel})</h3>
        <table>
          <thead>
            <tr>
              <th>No</th>
              <th>Kode TRX</th>
              <th>Waktu Transaksi</th>
              <th>Pelanggan</th>
              <th>Paket & Item</th>
              <th>Metode</th>
              <th style="text-align:right;">Nominal (Rp)</th>
            </tr>
          </thead>
          <tbody>
            ${allTrx.length === 0 ? `<tr><td colspan="7" style="text-align:center;">Tidak ada transaksi pemasukan pada periode ini.</td></tr>` :
              allTrx.map((t, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td><strong>${t.trx_code}</strong></td>
                  <td>${formatDateTimeID(t.created_at)}</td>
                  <td>${t.customer_name || '-'}</td>
                  <td>${t.package_name || '-'}</td>
                  <td style="text-transform:uppercase;">${t.payment_method || 'QRIS'}</td>
                  <td style="text-align:right; font-weight:700; color:#16a34a;">Rp ${Number(t.amount).toLocaleString('id-ID')}</td>
                </tr>
              `).join('')
            }
          </tbody>
        </table>

        <h3 style="margin-top:24px; font-size:14px; font-weight:700; color:#0f172a;">Rincian Pengeluaran Operasional (${periodLabel})</h3>
        <table>
          <thead>
            <tr>
              <th>No</th>
              <th>Judul Pengeluaran</th>
              <th>Kategori</th>
              <th>Tanggal</th>
              <th>Deskripsi</th>
              <th style="text-align:right;">Nominal (Rp)</th>
            </tr>
          </thead>
          <tbody>
            ${allExp.length === 0 ? `<tr><td colspan="6" style="text-align:center;">Tidak ada catatan pengeluaran pada periode ini.</td></tr>` :
              allExp.map((e, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td><strong>${e.title}</strong></td>
                  <td>${e.category || '-'}</td>
                  <td>${formatDateID(e.expense_date)}</td>
                  <td>${e.description || '-'}</td>
                  <td style="text-align:right; font-weight:700; color:#dc2626;">Rp ${Number(e.amount).toLocaleString('id-ID')}</td>
                </tr>
              `).join('')
            }
          </tbody>
        </table>
      `;

      directPrint({
        title: `Laporan Keuangan & Arus Kas (${periodLabel})`,
        contentHtml,
      });
    } catch (err) {
      toast.error(err.message || 'Gagal menyiapkan dokumen cetak');
    }
  };

  const periodLabel = formatPeriodLabel(filter);

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Banner Header */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white text-slate-900 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-slate-200">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-purple-50 text-purple-700 text-xs font-bold uppercase tracking-wider">
            <TrendingUp className="w-4 h-4 text-purple-600" /> Laporan Keuangan Playground
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-wide text-slate-900">
            Arus Kas & Riwayat Keuangan
          </h1>
          <p className="text-slate-500 text-xs font-medium">
            Pantau pemasukan tiket, pengeluaran operasional, & riwayat keuangan per bulan atau tanggal berlalu.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            onClick={handlePrintFinance}
            className="flex-1 sm:flex-initial py-2.5 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> Cetak Langsung
          </button>
          <button
            onClick={handleExportExcel}
            className="flex-1 sm:flex-initial py-2.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-1.5"
          >
            <Download className="w-4 h-4" /> Export Excel
          </button>
          <button
            onClick={openCreateModal}
            className="flex-1 sm:flex-initial py-2.5 px-3.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-1.5"
          >
            <PlusCircle className="w-4 h-4 text-white" /> Pengeluaran
          </button>
        </div>
      </div>

      {/* Time History Filter Bar */}
      <PeriodFilterBar
        filter={filter}
        onChange={handleFilterChange}
        availableYears={availableYears}
      />

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Pemasukan Tiket</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200">
              <ArrowUpRight className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-emerald-600">
            Rp {Number(financeSummary.total_revenue).toLocaleString('id-ID')}
          </p>
          <p className="text-xs text-slate-500 font-medium">
            {financeSummary.transaction_count} transaksi • {financeSummary.total_visitors || 0} anak ({periodLabel})
          </p>
          {Array.isArray(financeSummary.payment_breakdown) && financeSummary.payment_breakdown.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {financeSummary.payment_breakdown.map((pb) => (
                <span
                  key={pb.payment_method}
                  className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase"
                >
                  {pb.payment_method}: Rp {Number(pb.total).toLocaleString('id-ID')}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Pengeluaran Operasional</span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200">
              <ArrowDownRight className="w-5 h-5" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-bold text-rose-600">
            Rp {Number(financeSummary.total_expenses).toLocaleString('id-ID')}
          </p>
          <p className="text-xs text-slate-500 font-medium">
            Total dari {financeSummary.expense_count} pos pengeluaran ({periodLabel})
          </p>
          {Array.isArray(financeSummary.expense_by_category) && financeSummary.expense_by_category.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {financeSummary.expense_by_category.slice(0, 3).map((cat) => (
                <span
                  key={cat.category}
                  className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold"
                >
                  {cat.category}: Rp {Number(cat.total).toLocaleString('id-ID')}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-purple-50 text-slate-900 shadow-2xs space-y-2 border border-purple-200 sm:col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-purple-700 uppercase tracking-wider">Laba Bersih Estimasi</span>
            <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center border border-purple-200">
              <Wallet className="w-5 h-5" />
            </div>
          </div>
          <p className={`text-xl sm:text-2xl font-bold ${financeSummary.net_profit >= 0 ? 'text-purple-800' : 'text-rose-700'}`}>
            Rp {Number(financeSummary.net_profit).toLocaleString('id-ID')}
          </p>
          <p className="text-xs text-slate-600 font-medium">
            Pemasukan – Pengeluaran pada <strong className="text-purple-800">{periodLabel}</strong>
          </p>
        </div>
      </div>

      {/* Tabbed Detail & History Container */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs space-y-4">
        {/* Sub-Navigation Tabs */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
            {[
              { id: 'expenses', label: 'Rincian Pengeluaran', icon: CreditCard },
              { id: 'income', label: 'Rincian Pemasukan', icon: Receipt },
              { id: 'daily', label: 'Rekap Harian', icon: Calendar },
              { id: 'monthly', label: 'Riwayat Bulanan (Jan–Des)', icon: CalendarDays },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-purple-600 text-white shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {(activeTab === 'expenses' || activeTab === 'income') && (
            <div className="relative w-full md:w-64">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder={activeTab === 'expenses' ? 'Cari pengeluaran...' : 'Cari transaksi / pelanggan...'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
          )}
        </div>

        {/* Tab 1: Expenses List */}
        {activeTab === 'expenses' && (
          <>
            <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
              <table className="w-full text-left text-xs text-slate-700 min-w-[650px]">
                <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
                  <tr>
                    <th className="p-3">Judul Pengeluaran</th>
                    <th className="p-3">Kategori</th>
                    <th className="p-3">Nominal</th>
                    <th className="p-3">Tanggal</th>
                    <th className="p-3">Keterangan</th>
                    <th className="p-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expensesLoading ? (
                    <TableLoading colSpan={6} text="Memuat data pengeluaran..." />
                  ) : expenses.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center p-6 text-slate-400 font-medium">
                        Tidak ada pengeluaran pada periode {periodLabel}.
                      </td>
                    </tr>
                  ) : (
                    expenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-slate-50 transition-all">
                        <td className="p-3 font-bold text-slate-900">{exp.title}</td>
                        <td className="p-3">
                          <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[11px] font-semibold border border-slate-200 whitespace-nowrap">
                            {exp.category}
                          </span>
                        </td>
                        <td className="p-3 font-bold text-rose-600 whitespace-nowrap">
                          Rp {Number(exp.amount).toLocaleString('id-ID')}
                        </td>
                        <td className="p-3 text-slate-600 font-semibold whitespace-nowrap">
                          {formatDateID(exp.expense_date)}
                        </td>
                        <td className="p-3 text-slate-500 max-w-xs truncate">{exp.description || '-'}</td>
                        <td className="p-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => openEditModal(exp)}
                              className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border border-indigo-200 transition-all"
                              title="Edit Pengeluaran"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteExpense(exp)}
                              className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 transition-all"
                              title="Hapus"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              page={expPage}
              totalPages={expTotalPages}
              limit={expLimit}
              total={expTotal}
              onPageChange={setExpPage}
              onLimitChange={(newLimit) => {
                setExpLimit(newLimit);
                setExpPage(1);
              }}
            />
          </>
        )}

        {/* Tab 2: Income Transactions List */}
        {activeTab === 'income' && (
          <>
            <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
              <table className="w-full text-left text-xs text-slate-700 min-w-[720px]">
                <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
                  <tr>
                    <th className="p-3">No Tiket</th>
                    <th className="p-3">Tanggal & Waktu</th>
                    <th className="p-3">Pelanggan</th>
                    <th className="p-3">Paket & Item</th>
                    <th className="p-3 text-center">Pengunjung</th>
                    <th className="p-3">Metode</th>
                    <th className="p-3 text-right">Nominal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {trxLoading ? (
                    <TableLoading colSpan={7} text="Memuat rincian pemasukan..." />
                  ) : transactions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center p-6 text-slate-400 font-medium">
                        Tidak ada transaksi pemasukan pada periode {periodLabel}.
                      </td>
                    </tr>
                  ) : (
                    transactions.map((trx) => (
                      <tr key={trx.id} className="hover:bg-slate-50 transition-all">
                        <td className="p-3 font-bold text-purple-700 whitespace-nowrap">{trx.trx_code}</td>
                        <td className="p-3 text-slate-600 font-semibold whitespace-nowrap">
                          {formatDateTimeID(trx.created_at)}
                        </td>
                        <td className="p-3 font-semibold text-slate-900">{trx.customer_name || '-'}</td>
                        <td className="p-3 max-w-[220px] truncate" title={trx.package_name}>
                          {trx.package_name || '-'}
                        </td>
                        <td className="p-3 text-center whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold border border-indigo-200">
                            {trx.visitors_count || 1} Anak
                          </span>
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold uppercase text-[10px] border border-slate-200">
                            {trx.payment_method || 'QRIS'}
                          </span>
                        </td>
                        <td className="p-3 text-right font-bold text-emerald-600 whitespace-nowrap">
                          Rp {Number(trx.amount).toLocaleString('id-ID')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              page={trxPage}
              totalPages={trxTotalPages}
              limit={trxLimit}
              total={trxTotal}
              onPageChange={setTrxPage}
              onLimitChange={(newLimit) => {
                setTrxLimit(newLimit);
                setTrxPage(1);
              }}
            />
          </>
        )}

        {/* Tab 3: Daily Recap */}
        {activeTab === 'daily' && (
          <FinanceDailyRecap
            days={dailyRecap}
            loading={dailyLoading}
            periodLabel={periodLabel}
            onSelectDate={handleSelectDateFromRecap}
          />
        )}

        {/* Tab 4: Monthly History Recap (Jan - Dec) */}
        {activeTab === 'monthly' && (
          <FinanceMonthlyRecap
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

      {/* Modal Add / Edit Expense */}
      <Modal
        isOpen={isExpenseModalOpen}
        onClose={() => setIsExpenseModalOpen(false)}
        title={editingExpense ? 'Edit Catatan Pengeluaran' : 'Catat Pengeluaran Operasional'}
      >
        <form onSubmit={handleSaveExpense} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">Judul / Keperluan Pengeluaran *</label>
            <input
              type="text"
              required
              placeholder="Contoh: Pembelian Sabun Cuci Mainan"
              value={expenseForm.title}
              onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Kategori</label>
              <select
                value={expenseForm.category}
                onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="Operasional">Operasional</option>
                <option value="Kebersihan">Kebersihan</option>
                <option value="Utilitas">Utilitas (Listrik/Air/WiFi)</option>
                <option value="Gaji">Gaji Staf</option>
                <option value="Perbaikan">Perbaikan & Maintenance</option>
                <option value="Lainnya">Lainnya</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Nominal (Rp) *</label>
              <input
                type="number"
                required
                min={1}
                placeholder="150000"
                value={expenseForm.amount}
                onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">Tanggal Pengeluaran *</label>
            <input
              type="date"
              required
              value={expenseForm.expense_date}
              onChange={(e) => setExpenseForm({ ...expenseForm, expense_date: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">Deskripsi Tambahan</label>
            <textarea
              rows={3}
              placeholder="Catatan detail pengeluaran..."
              value={expenseForm.description}
              onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsExpenseModalOpen(false)}
              className="px-4 py-2 rounded-xl text-slate-500 font-bold text-sm hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingExpense}
              className="px-5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white font-bold text-sm shadow-2xs"
            >
              {savingExpense ? 'Menyimpan...' : editingExpense ? 'Perbarui Pengeluaran' : 'Simpan Pengeluaran'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
