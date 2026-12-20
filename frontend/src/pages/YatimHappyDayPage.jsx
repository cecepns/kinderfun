import React, { useState, useEffect } from 'react';
import { request } from '../utils/request';
import { API_ENDPOINTS } from '../utils/endpoints';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { TableLoading } from '../components/LoadingSpinner';
import { useDebounce } from '../hooks/useDebounce';
import { formatDateFullID, getTodayDateString } from '../utils/dateHelper';
import toast from 'react-hot-toast';
import {
  HeartHandshake,
  Plus,
  Search,
  Edit3,
  Trash2,
  Calendar,
  Phone,
  MapPin,
  Ticket,
  Settings,
  Printer,
  CheckCircle2,
  Clock,
  Users
} from 'lucide-react';

function getNearestThursdayString() {
  const d = new Date();
  const day = d.getDay(); // 0=Sun, 4=Thu
  const diff = (4 - day + 7) % 7;
  d.setDate(d.getDate() + diff);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const YatimHappyDayPage = ({ user }) => {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);

  const [filterMode, setFilterMode] = useState('date'); // 'date' | 'all'
  const [selectedPlayDate, setSelectedPlayDate] = useState(getNearestThursdayString);

  const [quotaMeta, setQuotaMeta] = useState({ quota: 10, used_for_date: 0, remaining_for_date: 10 });

  // Create / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    nik: '',
    child_name: '',
    age: '',
    companion_phone: '',
    address: '',
    play_date: getNearestThursdayString(),
    status: 'played',
    notes: ''
  });

  // Quota Settings Modal
  const [isQuotaModalOpen, setIsQuotaModalOpen] = useState(false);
  const [quotaInput, setQuotaInput] = useState(10);
  const [savingQuota, setSavingQuota] = useState(false);

  // Voucher Preview Modal
  const [voucherEntry, setVoucherEntry] = useState(null);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, filterMode, selectedPlayDate]);

  useEffect(() => {
    fetchEntries();
  }, [page, limit, debouncedSearch, filterMode, selectedPlayDate]);

  const fetchEntries = async () => {
    setLoading(true);
    try {
      const params = {
        page,
        limit,
        search: debouncedSearch
      };
      if (filterMode === 'date' && selectedPlayDate) {
        params.play_date = selectedPlayDate;
      }

      const res = await request.get(API_ENDPOINTS.YATIM_HAPPY_DAY.LIST, params);
      if (res.success) {
        setEntries(res.data || []);
        if (res.meta) {
          setQuotaMeta(res.meta);
          setQuotaInput(res.meta.quota || 10);
        }
        setTotal(res.pagination?.total || 0);
        setTotalPages(res.pagination?.totalPages || 1);
      }
    } catch (err) {
      toast.error(err.message || 'Gagal memuat data Yatim Happy Day');
    } finally {
      setLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingEntry(null);
    setForm({
      nik: '',
      child_name: '',
      age: '',
      companion_phone: '',
      address: '',
      play_date: selectedPlayDate || getNearestThursdayString(),
      status: 'played',
      notes: ''
    });
    setIsModalOpen(true);
  };

  const openEditModal = (entry) => {
    setEditingEntry(entry);
    setForm({
      nik: entry.nik || '',
      child_name: entry.child_name || '',
      age: entry.age || '',
      companion_phone: entry.companion_phone || '',
      address: entry.address || '',
      play_date: entry.play_date ? String(entry.play_date).slice(0, 10) : getTodayDateString(),
      status: entry.status || 'played',
      notes: entry.notes || ''
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.child_name.trim() || !form.age || !form.companion_phone.trim() || !form.address.trim()) {
      toast.error('Nama anak, usia, no. HP pendamping, dan alamat wajib diisi');
      return;
    }

    setSaving(true);
    try {
      if (editingEntry) {
        const res = await request.put(API_ENDPOINTS.YATIM_HAPPY_DAY.UPDATE(editingEntry.id), form);
        if (res.success) {
          toast.success(res.message || 'Data peserta berhasil diperbarui');
          setIsModalOpen(false);
          fetchEntries();
        }
      } else {
        const res = await request.post(API_ENDPOINTS.YATIM_HAPPY_DAY.CREATE, form);
        if (res.success) {
          toast.success(res.message || 'Peserta Yatim Happy Day berhasil dicatat!');
          setIsModalOpen(false);
          if (res.data) {
            setVoucherEntry(res.data);
          }
          fetchEntries();
        }
      }
    } catch (err) {
      toast.error(err.message || 'Gagal menyimpan data Yatim Happy Day');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (entry) => {
    toast((t) => (
      <div className="space-y-3">
        <p className="font-bold text-slate-800 text-sm">
          Hapus data peserta <strong>{entry.child_name}</strong> ({entry.voucher_code})?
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
                const res = await request.delete(API_ENDPOINTS.YATIM_HAPPY_DAY.DELETE(entry.id));
                if (res.success) {
                  toast.success('Data peserta berhasil dihapus');
                  fetchEntries();
                }
              } catch (err) {
                toast.error(err.message || 'Gagal menghapus data');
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

  const handleSaveQuota = async (e) => {
    e.preventDefault();
    setSavingQuota(true);
    try {
      const res = await request.put(API_ENDPOINTS.SETTINGS.UPDATE, {
        yatim_weekly_quota: quotaInput
      });
      if (res.success) {
        toast.success('Kuota Yatim Happy Day berhasil diperbarui!');
        setIsQuotaModalOpen(false);
        fetchEntries();
      }
    } catch (err) {
      toast.error(err.message || 'Gagal menyimpan kuota');
    } finally {
      setSavingQuota(false);
    }
  };

  const handlePrintVoucher = (entry) => {
    const printWin = window.open('', '_blank', 'width=480,height=640');
    if (!printWin) {
      toast.error('Pop-up diblokir browser. Izinkan pop-up untuk mencetak voucher.');
      return;
    }
    printWin.document.write(`
      <html>
        <head>
          <title>Voucher Yatim Happy Day - ${entry.voucher_code}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; color: #0f172a; }
            .card { border: 2px dashed #ea580c; border-radius: 14px; padding: 18px; max-width: 380px; margin: 0 auto; }
            .title { text-align: center; color: #ea580c; font-size: 18px; font-weight: 800; margin-bottom: 4px; }
            .sub { text-align: center; font-size: 12px; color: #475569; margin-bottom: 14px; }
            .code { text-align: center; background: #fff7ed; border: 1px solid #fed7aa; padding: 8px; border-radius: 8px; font-weight: 800; font-size: 15px; letter-spacing: 1px; margin-bottom: 14px; }
            .row { display: flex; justify-content: space-between; font-size: 12px; padding: 6px 0; border-bottom: 1px solid #f1f5f9; gap: 10px; }
            .label { color: #64748b; font-weight: 600; }
            .val { font-weight: 700; text-align: right; }
            .footer { text-align: center; font-size: 11px; color: #64748b; margin-top: 14px; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="title">KINDERFUN PLAYGROUND</div>
            <div class="sub">Voucher Bermain Gratis - Yatim Happy Day</div>
            <div class="code">${entry.voucher_code}</div>
            <div className="row"><span class="label">Nama Anak</span><span class="val">${entry.child_name}</span></div>
            <div class="row"><span class="label">NIK</span><span class="val">${entry.nik || '-'}</span></div>
            <div class="row"><span class="label">Usia</span><span class="val">${entry.age} Tahun</span></div>
            <div class="row"><span class="label">No. HP Pendamping</span><span class="val">${entry.companion_phone}</span></div>
            <div class="row"><span class="label">Alamat</span><span class="val">${entry.address}</span></div>
            <div class="row"><span class="label">Jadwal Bermain</span><span class="val">${formatDateFullID(String(entry.play_date).slice(0, 10))}</span></div>
            <div class="row"><span class="label">Biaya / Poin</span><span class="val">GRATIS (Rp 0 / 0 Poin)</span></div>
            <div class="footer">Berlaku 1x bermain setiap Hari Kamis • Usia 2 - 12 Tahun</div>
          </div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  const quotaPercent = quotaMeta.quota > 0
    ? Math.min(100, Math.round((quotaMeta.used_for_date / quotaMeta.quota) * 100))
    : 0;
  const isQuotaFull = filterMode === 'date' && quotaMeta.used_for_date >= quotaMeta.quota;

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Header Banner */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white text-slate-900 shadow-2xs flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 border border-slate-200">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-orange-50 text-orange-700 text-xs font-bold uppercase tracking-wider mb-2 border border-orange-200">
            <HeartHandshake className="w-4 h-4 text-orange-600" /> POS Program Sosial (Gratis & Tanpa Poin)
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-wide text-slate-900">
            POS Yatim Happy Day
          </h1>
          <p className="text-slate-500 text-xs font-medium">
            Pencatatan khusus peserta anak yatim setiap Hari Kamis (Rp 0, tidak menambah poin, kuota maksimal {quotaMeta.quota} anak/Kamis).
          </p>
        </div>

        <div className="w-full lg:w-auto flex flex-wrap items-center gap-2">
          {user?.role === 'admin' && (
            <button
              onClick={() => setIsQuotaModalOpen(true)}
              className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs shadow-2xs transition-all flex items-center gap-2"
            >
              <Settings className="w-4 h-4" /> Kuota: {quotaMeta.quota} Anak/Kamis
            </button>
          )}
          <button
            onClick={openCreateModal}
            disabled={isQuotaFull}
            className="flex-1 sm:flex-initial py-2.5 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" /> Input Data Anak Yatim
          </button>
        </div>
      </div>

      {/* Quota Status Card */}
      {filterMode === 'date' && (
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 flex-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-orange-500" />
                Kuota Tanggal: <strong className="text-slate-900">{formatDateFullID(selectedPlayDate)}</strong>
              </span>
              <span className={`font-extrabold ${isQuotaFull ? 'text-rose-600' : 'text-emerald-700'}`}>
                {quotaMeta.used_for_date} / {quotaMeta.quota} Anak Terdaftar
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all rounded-full ${isQuotaFull ? 'bg-rose-500' : 'bg-orange-500'}`}
                style={{ width: `${quotaPercent}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 font-medium">
              {isQuotaFull
                ? 'Kuota untuk tanggal ini sudah penuh. Pilih tanggal Kamis lain untuk mendaftarkan peserta baru.'
                : `Tersisa ${quotaMeta.remaining_for_date} kuota anak lagi untuk tanggal ini.`}
            </p>
          </div>
        </div>
      )}

      {/* Filter & Data Table */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama anak / NIK / kode voucher / HP..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setFilterMode('date')}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                filterMode === 'date'
                  ? 'bg-orange-500 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Per Tanggal Kamis
            </button>
            <button
              onClick={() => setFilterMode('all')}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                filterMode === 'all'
                  ? 'bg-orange-500 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Semua Riwayat
            </button>

            {filterMode === 'date' && (
              <div className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-slate-400" />
                <input
                  type="date"
                  value={selectedPlayDate}
                  onChange={(e) => setSelectedPlayDate(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            )}
          </div>
        </div>

        <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
          <table className="w-full text-left text-xs text-slate-700 min-w-[760px]">
            <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
              <tr>
                <th className="p-3">Kode Voucher</th>
                <th className="p-3">NIK</th>
                <th className="p-3">Nama Anak</th>
                <th className="p-3">Usia</th>
                <th className="p-3">No. HP Pendamping</th>
                <th className="p-3">Alamat</th>
                <th className="p-3">Tanggal Bermain</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <TableLoading colSpan={9} text="Memuat data Yatim Happy Day..." />
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center p-8 text-slate-400 font-medium">
                    Belum ada data peserta Yatim Happy Day pada filter ini.
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50 transition-all">
                    <td className="p-3 font-mono font-bold text-orange-700 whitespace-nowrap">
                      {entry.voucher_code}
                    </td>
                    <td className="p-3 font-mono text-slate-600 whitespace-nowrap">
                      {entry.nik || '-'}
                    </td>
                    <td className="p-3 font-bold text-slate-900">{entry.child_name}</td>
                    <td className="p-3 whitespace-nowrap font-semibold">{entry.age} Thn</td>
                    <td className="p-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 text-slate-600 font-medium">
                        <Phone className="w-3.5 h-3.5 text-slate-400" /> {entry.companion_phone}
                      </span>
                    </td>
                    <td className="p-3 max-w-[200px]">
                      <span className="inline-flex items-start gap-1 text-slate-600">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0 mt-0.5" />
                        <span className="line-clamp-2">{entry.address}</span>
                      </span>
                    </td>
                    <td className="p-3 whitespace-nowrap font-medium">
                      {formatDateFullID(String(entry.play_date).slice(0, 10))}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      {entry.status === 'played' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                          <CheckCircle2 className="w-3 h-3" /> Sudah Bermain
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-bold">
                          <Clock className="w-3 h-3" /> Ambil Voucher
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => setVoucherEntry(entry)}
                          className="p-1.5 rounded-lg bg-orange-50 text-orange-700 hover:bg-orange-100 border border-orange-200 transition-all"
                          title="Lihat / Cetak Voucher"
                        >
                          <Ticket className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => openEditModal(entry)}
                          className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition-all"
                          title="Edit Data"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(entry)}
                          className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 transition-all"
                          title="Hapus Data"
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
          page={page}
          totalPages={totalPages}
          limit={limit}
          total={total}
          onPageChange={setPage}
          onLimitChange={setLimit}
        />
      </div>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingEntry ? 'Edit Data Yatim Happy Day' : 'Input Data Yatim Happy Day (Gratis)'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-800 font-semibold">
            Program bermain gratis (Rp 0, tanpa poin). Berlaku untuk anak usia 2 - 12 tahun setiap Hari Kamis.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="text-xs font-bold text-slate-600 block mb-1">Nama Anak *</label>
              <input
                type="text"
                required
                placeholder="Contoh: Ahmad Fauzan"
                value={form.child_name}
                onChange={(e) => setForm({ ...form, child_name: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Usia (Tahun) *</label>
              <input
                type="number"
                required
                min={1}
                max={17}
                placeholder="7"
                value={form.age}
                onChange={(e) => setForm({ ...form, age: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">NIK Anak</label>
            <input
              type="text"
              maxLength={20}
              placeholder="Contoh: 6401041205180001 (16 digit NIK sesuai KK/KIA)"
              value={form.nik}
              onChange={(e) => setForm({ ...form, nik: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-mono font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">No. HP Pendamping *</label>
              <input
                type="tel"
                required
                placeholder="Contoh: 081234567890"
                value={form.companion_phone}
                onChange={(e) => setForm({ ...form, companion_phone: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Tanggal Bermain (Kamis) *</label>
              <input
                type="date"
                required
                value={form.play_date}
                onChange={(e) => setForm({ ...form, play_date: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">Alamat *</label>
            <textarea
              rows={2}
              required
              placeholder="Alamat lengkap anak / panti asuhan / pendamping..."
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Status Voucher</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="played">Sudah Bermain (Hari Kamis)</option>
                <option value="registered">Ambil Voucher (Hari Senin)</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Catatan (Opsional)</label>
              <input
                type="text"
                placeholder="Contoh: Pendamping Ibu Siti"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 rounded-xl text-slate-500 font-bold text-sm hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white font-bold text-sm shadow-2xs"
            >
              {saving ? 'Menyimpan...' : 'Simpan Data'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quota Settings Modal */}
      <Modal
        isOpen={isQuotaModalOpen}
        onClose={() => setIsQuotaModalOpen(false)}
        title="Pengaturan Kuota Yatim Happy Day"
      >
        <form onSubmit={handleSaveQuota} className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Atur jumlah kuota maksimal peserta anak yatim untuk setiap hari Kamis.
          </p>
          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Kuota Maksimal per Kamis (Anak)</label>
            <input
              type="number"
              min={1}
              required
              value={quotaInput}
              onChange={(e) => setQuotaInput(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>
          <div className="pt-4 flex justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsQuotaModalOpen(false)}
              className="px-4 py-2 rounded-xl text-slate-500 font-bold text-sm hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingQuota}
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white font-bold text-sm shadow-2xs"
            >
              {savingQuota ? 'Menyimpan...' : 'Simpan Kuota'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Voucher Preview & Print Modal */}
      <Modal
        isOpen={Boolean(voucherEntry)}
        onClose={() => setVoucherEntry(null)}
        title="Voucher Yatim Happy Day"
      >
        {voucherEntry && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl border-2 border-dashed border-orange-400 bg-orange-50/50 space-y-2.5 text-xs">
              <div className="text-center border-b border-orange-200 pb-2.5">
                <p className="text-sm font-black text-orange-600">VOUCHER BERMAIN GRATIS</p>
                <p className="font-mono text-base font-extrabold text-slate-900 mt-1">{voucherEntry.voucher_code}</p>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Nama Anak:</span>
                <span className="font-bold text-slate-900">{voucherEntry.child_name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">NIK:</span>
                <span className="font-mono font-bold text-slate-900">{voucherEntry.nik || '-'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Usia:</span>
                <span className="font-bold text-slate-900">{voucherEntry.age} Tahun</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">No. HP Pendamping:</span>
                <span className="font-bold text-slate-900">{voucherEntry.companion_phone}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Alamat:</span>
                <span className="font-bold text-slate-900 text-right">{voucherEntry.address}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-semibold">Tanggal Bermain:</span>
                <span className="font-bold text-slate-900">{formatDateFullID(String(voucherEntry.play_date).slice(0, 10))}</span>
              </div>
              <div className="flex justify-between gap-2 pt-2 border-t border-orange-200">
                <span className="text-slate-500 font-semibold">Tarif / Poin:</span>
                <span className="font-extrabold text-emerald-700">GRATIS (Rp 0 • 0 Poin)</span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVoucherEntry(null)}
                className="px-4 py-2 rounded-xl text-slate-600 font-bold text-xs hover:bg-slate-100"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => handlePrintVoucher(voucherEntry)}
                className="px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" /> Cetak Voucher
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
