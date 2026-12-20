import React, { useState, useEffect } from 'react';
import { request } from '../utils/request';
import { API_ENDPOINTS } from '../utils/endpoints';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { TableLoading } from '../components/LoadingSpinner';
import toast from 'react-hot-toast';
import { 
  Award, 
  Search, 
  UserPlus, 
  Edit3, 
  Trash2, 
  PlusCircle, 
  MinusCircle, 
  Sparkles,
  Phone,
  Mail,
  UserCheck,
  Settings,
  ArrowUpDown
} from 'lucide-react';


export const CustomerPointsPage = () => {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortOption, setSortOption] = useState('newest'); // 'newest' | 'points_desc' | 'points_asc'

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPointModalOpen, setIsPointModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);

  // Settings State
  const [defaultVisitPoints, setDefaultVisitPoints] = useState(10);
  const [savingSettings, setSavingSettings] = useState(false);

  // Form State
  const [form, setForm] = useState({
    parent_name: '',
    children: [''],
    phone: '',
    email: '',
    is_member: false
  });

  const [pointDelta, setPointDelta] = useState(10);
  const [pointAction, setPointAction] = useState('add');

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const res = await request.get(API_ENDPOINTS.SETTINGS.GET);
      if (res.success && res.data && res.data.default_visit_points) {
        setDefaultVisitPoints(parseInt(res.data.default_visit_points) || 10);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await request.put(API_ENDPOINTS.SETTINGS.UPDATE, {
        default_visit_points: defaultVisitPoints
      });
      if (res.success) {
        toast.success('Default poin reward kunjungan berhasil diperbarui!');
        setIsSettingsModalOpen(false);
      }
    } catch (err) {
      toast.error(err.message || 'Gagal menyimpan pengaturan');
    } finally {
      setSavingSettings(false);
    }
  };

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);

  useEffect(() => {
    fetchCustomers();
  }, [page, limit, debouncedSearch, sortOption]);

  const fetchCustomers = async () => {
    setLoading(true);
    try {
      const sortParams = {};
      if (sortOption === 'points_desc') {
        sortParams.sort_by = 'points_balance';
        sortParams.sort_order = 'DESC';
      } else if (sortOption === 'points_asc') {
        sortParams.sort_by = 'points_balance';
        sortParams.sort_order = 'ASC';
      }

      const res = await request.get(API_ENDPOINTS.CUSTOMERS.LIST, {
        page,
        limit,
        search: debouncedSearch,
        ...sortParams
      });
      if (res.success) {
        setCustomers(res.data);
        setTotal(res.pagination.total);
        setTotalPages(res.pagination.totalPages);
      }
    } catch (err) {
      toast.error(err.message || 'Gagal memuat data pelanggan');
    } finally {
      setLoading(false);
    }
  };

  const handleAddChildInput = () => {
    setForm(prev => ({ ...prev, children: [...prev.children, ''] }));
  };

  const handleChildInputChange = (idx, val) => {
    setForm(prev => {
      const newKids = [...prev.children];
      newKids[idx] = val;
      return { ...prev, children: newKids };
    });
  };

  const handleRemoveChildInput = (idx) => {
    if (form.children.length <= 1) return;
    setForm(prev => ({ ...prev, children: prev.children.filter((_, i) => i !== idx) }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const validChildren = form.children.map(c => c.trim()).filter(Boolean);
    if (!form.parent_name || validChildren.length === 0 || !form.phone) {
      toast.error('Nama orang tua, minimal 1 nama anak, dan telepon wajib diisi');
      return;
    }

    const payload = {
      parent_name: form.parent_name,
      child_name: validChildren.join(', '),
      child_names: validChildren,
      phone: form.phone,
      email: form.email,
      is_member: form.is_member ? 1 : 0
    };

    try {
      if (editingCustomer) {
        const res = await request.put(API_ENDPOINTS.CUSTOMERS.UPDATE(editingCustomer.id), payload);
        if (res.success) {
          toast.success('Data pelanggan berhasil diperbarui');
          setIsModalOpen(false);
          fetchCustomers();
        }
      } else {
        const res = await request.post(API_ENDPOINTS.CUSTOMERS.CREATE, payload);
        if (res.success) {
          toast.success('Pelanggan baru berhasil ditambahkan');
          setIsModalOpen(false);
          fetchCustomers();
        }
      }
    } catch (err) {
      toast.error(err.message || 'Gagal menyimpan data');
    }
  };

  const handleDelete = (cust) => {
    toast((t) => (
      <div className="space-y-3">
        <p className="font-bold text-slate-800 text-sm">
          Apakah Anda yakin ingin menghapus data pelanggan <strong>{cust.parent_name}</strong>?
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
                const res = await request.delete(API_ENDPOINTS.CUSTOMERS.DELETE(cust.id));
                if (res.success) {
                  toast.success('Pelanggan berhasil dihapus');
                  fetchCustomers();
                }
              } catch (err) {
                toast.error(err.message || 'Gagal menghapus pelanggan');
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

  const handleAdjustPoints = async () => {
    if (!editingCustomer) return;
    const currentPoints = editingCustomer.points_balance || 0;
    const delta = parseInt(pointDelta) || 0;
    const newPoints = pointAction === 'add' ? currentPoints + delta : Math.max(0, currentPoints - delta);

    try {
      const res = await request.put(API_ENDPOINTS.CUSTOMERS.UPDATE(editingCustomer.id), {
        ...editingCustomer,
        points_balance: newPoints
      });
      if (res.success) {
        toast.success(`Poin berhasil ${pointAction === 'add' ? 'ditambahkan' : 'dikurangi'}`);
        setIsPointModalOpen(false);
        fetchCustomers();
      }
    } catch (err) {
      toast.error(err.message || 'Gagal mengubah poin');
    }
  };

  const openCreateModal = () => {
    setEditingCustomer(null);
    setForm({ parent_name: '', children: [''], phone: '', email: '', is_member: false });
    setIsModalOpen(true);
  };

  const openEditModal = (cust) => {
    setEditingCustomer(cust);
    const existingKids = cust.child_name ? cust.child_name.split(',').map(s => s.trim()).filter(Boolean) : [''];
    setForm({
      parent_name: cust.parent_name,
      children: existingKids.length > 0 ? existingKids : [''],
      phone: cust.phone,
      email: cust.email || '',
      is_member: cust.is_member === 1
    });
    setIsModalOpen(true);
  };

  const openPointModal = (cust) => {
    setEditingCustomer(cust);
    setPointDelta(10);
    setPointAction('add');
    setIsPointModalOpen(true);
  };

  return (
    <div className="space-y-5 md:space-y-6">
      <div className="p-4 sm:p-6 rounded-2xl bg-white text-slate-900 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border border-slate-200">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-amber-50 text-amber-700 text-xs font-bold uppercase tracking-wider mb-2 border border-amber-200">
            <Award className="w-4 h-4 text-amber-600" /> Modul Loyalitas Kinderfun
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-wide text-slate-900">
            Pencatatan Poin Pelanggan & Multi-Anak
          </h1>
          <p className="text-slate-500 text-xs font-medium">
            Kelola saldo poin, keanggotaan member, dan data orang tua serta anak.
          </p>
        </div>

        <div className="w-full sm:w-auto flex items-center gap-2">
          <button
            onClick={() => setIsSettingsModalOpen(true)}
            className="flex-1 sm:flex-initial py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-2"
          >
            <Settings className="w-4 h-4" /> Pengaturan Poin Default ({defaultVisitPoints} Pts)
          </button>
          <button
            onClick={openCreateModal}
            className="py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-2xs transition-all flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" /> Tambah Pelanggan
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
              <input
                type="text"
                placeholder="Cari orang tua / anak / No HP..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <ArrowUpDown className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <select
                value={sortOption}
                onChange={(e) => {
                  setSortOption(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="newest">Urutan: Pendaftar Terbaru</option>
                <option value="points_desc">Poin: Terbanyak → Terendah</option>
                <option value="points_asc">Poin: Terendah → Terbanyak</option>
              </select>
            </div>
          </div>

          <div className="text-xs text-slate-500 font-medium">
            * Poin default <strong className="text-amber-600 font-bold">{defaultVisitPoints} Poin</strong> (mengikuti klasifikasi paket)
          </div>
        </div>

        <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
          <table className="w-full text-left text-xs text-slate-700 min-w-[650px]">
            <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
              <tr>
                <th className="p-3">Nama Orang Tua</th>
                <th className="p-3">Daftar Nama Anak</th>
                <th className="p-3">No. HP / Telepon</th>
                <th className="p-3">Member</th>
                <th className="p-3">Saldo Poin</th>
                <th className="p-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <TableLoading colSpan={6} text="Memuat data pelanggan..." />
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center p-6 text-slate-400 font-medium">
                    Tidak ada data pelanggan.
                  </td>
                </tr>
              ) : (
                customers.map((cust) => {
                  const kids = cust.child_name ? cust.child_name.split(',').map(s => s.trim()).filter(Boolean) : [];
                  return (
                    <tr key={cust.id} className="hover:bg-slate-50 transition-all">
                      <td className="p-3 font-bold text-slate-900">{cust.parent_name}</td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1">
                          {kids.map((kid, idx) => (
                            <span key={idx} className="px-2 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200 text-[11px] font-bold">
                              {kid}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="p-3 text-slate-600 font-medium whitespace-nowrap">
                        <span className="flex items-center gap-1"><Phone className="w-3.5 h-3.5 text-slate-400" /> {cust.phone}</span>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        {cust.is_member === 1 ? (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-bold">
                            ★ Member
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px] font-medium">
                            Non-Member
                          </span>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 font-bold text-xs">
                          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                          {cust.points_balance || 0} Poin
                        </div>
                      </td>
                      <td className="p-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => openPointModal(cust)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 transition-all text-xs font-semibold flex items-center gap-1"
                            title="Tambah/Kurang Poin"
                          >
                            <PlusCircle className="w-3.5 h-3.5" /> Adjust Poin
                          </button>
                          <button
                            onClick={() => openEditModal(cust)}
                            className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition-all"
                            title="Edit Customer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(cust)}
                            className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 transition-all"
                            title="Hapus Customer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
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

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingCustomer ? 'Edit Data Pelanggan' : 'Daftar Pelanggan Baru'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">Nama Orang Tua *</label>
            <input
              type="text"
              required
              placeholder="Contoh: Bunda Ani"
              value={form.parent_name}
              onChange={(e) => setForm({ ...form, parent_name: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-600">Daftar Nama Anak *</label>
              <button
                type="button"
                onClick={handleAddChildInput}
                className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1"
              >
                <PlusCircle className="w-3 h-3" /> Tambah Anak
              </button>
            </div>

            <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
              {form.children.map((child, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <input
                    type="text"
                    required
                    placeholder={`Nama Anak ${idx + 1} (contoh: Qia)`}
                    value={child}
                    onChange={(e) => handleChildInputChange(idx, e.target.value)}
                    className="flex-1 px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  {form.children.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveChildInput(idx)}
                      className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">No. WhatsApp / Telepon *</label>
            <input
              type="tel"
              required
              placeholder="Contoh: 081311112222"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">Email (Opsional)</label>
            <input
              type="email"
              placeholder="ani@gmail.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <input
              type="checkbox"
              id="is_member_check"
              checked={form.is_member}
              onChange={(e) => setForm({ ...form, is_member: e.target.checked })}
              className="w-4 h-4 text-amber-500 rounded focus:ring-amber-500"
            />
            <label htmlFor="is_member_check" className="text-xs font-bold text-slate-700 cursor-pointer">
              Tandai sebagai Paket Member Kinderfun
            </label>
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
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-2xs"
            >
              Simpan Data
            </button>
          </div>
        </form>
      </Modal>

      {/* Adjust Points Modal */}
      <Modal
        isOpen={isPointModalOpen}
        onClose={() => setIsPointModalOpen(false)}
        title="Penyesuaian Poin Manual"
      >
        {editingCustomer && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[11px] font-bold text-slate-400 uppercase">Pelanggan:</p>
              <p className="text-base font-bold text-slate-900">{editingCustomer.parent_name} ({editingCustomer.child_name})</p>
              <p className="text-xs text-slate-600 font-semibold mt-0.5">
                Saldo Poin Saat Ini: <strong>{editingCustomer.points_balance || 0} Poin</strong>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPointAction('add')}
                className={`py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1 ${
                  pointAction === 'add' ? 'bg-emerald-600 text-white shadow-2xs' : 'bg-slate-100 text-slate-600'
                }`}
              >
                <PlusCircle className="w-4 h-4" /> Tambah Poin
              </button>
              <button
                type="button"
                onClick={() => setPointAction('subtract')}
                className={`py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1 ${
                  pointAction === 'subtract' ? 'bg-rose-600 text-white shadow-2xs' : 'bg-slate-100 text-slate-600'
                }`}
              >
                <MinusCircle className="w-4 h-4" /> Kurangi Poin
              </button>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Jumlah Poin *</label>
              <input
                type="number"
                min={1}
                value={pointDelta}
                onChange={(e) => setPointDelta(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-base font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="pt-4 flex justify-end gap-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsPointModalOpen(false)}
                className="px-4 py-2 rounded-xl text-slate-500 font-bold text-sm hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleAdjustPoints}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-2xs"
              >
                Konfirmasi Penyesuaian
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Default Points Settings Modal */}
      <Modal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        title="Pengaturan Default Poin Kunjungan"
      >
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="p-3.5 bg-amber-50 rounded-xl border border-amber-200 text-amber-900 text-xs font-semibold leading-relaxed">
            💡 Setiap transaksi pembelian tiket / kunjungan anak akan secara otomatis memberikan jumlah poin ini kepada akun pelanggan.
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 block mb-1">Jumlah Poin Default per Kunjungan *</label>
            <input
              type="number"
              min={1}
              required
              value={defaultVisitPoints}
              onChange={(e) => setDefaultVisitPoints(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-lg font-bold text-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="pt-4 flex justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsSettingsModalOpen(false)}
              className="px-4 py-2 rounded-xl text-slate-500 font-bold text-sm hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingSettings}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm shadow-2xs disabled:opacity-40"
            >
              {savingSettings ? 'Simpan...' : 'Simpan Pengaturan Poin'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

