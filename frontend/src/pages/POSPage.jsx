import React, { useState, useEffect } from 'react';
import { request } from '../utils/request';
import { API_ENDPOINTS } from '../utils/endpoints';
import { Modal } from '../components/Modal';
import { Pagination } from '../components/Pagination';
import { LoadingSpinner, TableLoading } from '../components/LoadingSpinner';
import toast from 'react-hot-toast';
import { printThermalReceipt } from '../utils/printHelper';
import { 
  Ticket, 
  Sparkles, 
  Clock, 
  Plus, 
  Printer, 
  Search, 
  UserPlus, 
  CreditCard,
  Banknote,
  QrCode,
  Users,
  Baby,
  ShoppingBag,
  Trash2,
  PlusCircle,
  MinusCircle
} from 'lucide-react';

export const POSPage = ({ user }) => {
  const [packages, setPackages] = useState([]);
  const [packagesLoading, setPackagesLoading] = useState(true);
  const [quickAddons, setQuickAddons] = useState([]);
  const [addonsLoading, setAddonsLoading] = useState(true);
  const [customers, setCustomers] = useState([]);
  const [custLoading, setCustLoading] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [isWeekend, setIsWeekend] = useState(() => {
    const day = new Date().getDay();
    return day === 0 || day === 6;
  });
  const [paymentMethod, setPaymentMethod] = useState('qris');
  const [defaultVisitPoints, setDefaultVisitPoints] = useState(10);
  const [customPointsEarned, setCustomPointsEarned] = useState(null);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);

  // Cart: Child Tickets & Add-on Items
  const [ticketItems, setTicketItems] = useState([]);
  const [addonItems, setAddonItems] = useState([]);

  // Active package selection for adding child ticket
  const [activePackage, setActivePackage] = useState(null);
  const [childNameInput, setChildNameInput] = useState('');

  // Custom Item Modal & Form
  const [isCustomItemModalOpen, setIsCustomItemModalOpen] = useState(false);
  const [customItemForm, setCustomItemForm] = useState({ name: '', price: '', qty: 1 });

  // Recent transactions list state
  const [transactions, setTransactions] = useState([]);
  const [trxLoading, setTrxLoading] = useState(true);
  const [trxPage, setTrxPage] = useState(1);
  const [trxLimit, setTrxLimit] = useState(10);
  const [trxTotal, setTrxTotal] = useState(0);
  const [trxTotalPages, setTrxTotalPages] = useState(1);
  const [searchTrx, setSearchTrx] = useState('');

  // Modals
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [isNewCustModalOpen, setIsNewCustModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [currentReceipt, setCurrentReceipt] = useState(null);

  // New Customer Form State (with multiple children)
  const [newCustForm, setNewCustForm] = useState({
    parent_name: '',
    children: [''],
    phone: '',
    email: ''
  });

  useEffect(() => {
    fetchSettings();
    fetchPackages();
    fetchQuickAddons();
    fetchCustomers();
  }, []);

  useEffect(() => {
    fetchTransactions();
  }, [trxPage, trxLimit, searchTrx]);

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

  const fetchPackages = async () => {
    setPackagesLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.PACKAGES.LIST);
      if (res.success) {
        setPackages(res.data);
        if (res.data.length > 0 && !activePackage) {
          setActivePackage(res.data[0]);
        }
      }
    } catch (err) {
      toast.error(err.message || 'Gagal memuat paket bermain');
    } finally {
      setPackagesLoading(false);
    }
  };

  const fetchQuickAddons = async () => {
    setAddonsLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.ADDONS.LIST, {
        active_only: 'true',
        limit: 100
      });
      if (res.success) {
        setQuickAddons(res.data || []);
      }
    } catch (err) {
      toast.error(err.message || 'Gagal memuat daftar barang');
    } finally {
      setAddonsLoading(false);
    }
  };

  const fetchCustomers = async (search = '') => {
    setCustLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.CUSTOMERS.LIST, { limit: 50, search });
      if (res.success) setCustomers(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setCustLoading(false);
    }
  };

  const fetchTransactions = async () => {
    setTrxLoading(true);
    try {
      const res = await request.get(API_ENDPOINTS.TRANSACTIONS.LIST, {
        page: trxPage,
        limit: trxLimit,
        search: searchTrx
      });
      if (res.success) {
        setTransactions(res.data);
        setTrxTotal(res.pagination.total);
        setTrxTotalPages(res.pagination.totalPages);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setTrxLoading(false);
    }
  };

  const getCustomerChildren = (cust) => {
    if (!cust || !cust.child_name) return [];
    return cust.child_name.split(',').map(s => s.trim()).filter(Boolean);
  };

  const handleSelectCustomer = (cust) => {
    setSelectedCustomer(cust);
    setIsCustomerModalOpen(false);
    const kids = getCustomerChildren(cust);
    if (kids.length > 0 && ticketItems.length === 0 && packages.length > 0) {
      const defaultPkg = activePackage || packages[0];
      const price = isWeekend ? Number(defaultPkg.weekend_price) : Number(defaultPkg.weekday_price);
      const pkgPoints = defaultPkg.points_reward !== undefined && defaultPkg.points_reward !== null
        ? Number(defaultPkg.points_reward)
        : defaultVisitPoints;
      setTicketItems([{
        id: Date.now(),
        child_name: kids[0],
        package_id: defaultPkg.id,
        package_name: defaultPkg.name,
        duration_hours: defaultPkg.duration_hours,
        is_member_package: defaultPkg.is_member_package,
        points_reward: pkgPoints,
        price,
        qty: 1
      }]);
    }
  };

  const handleAddChildTicket = (childName, pkgToUse = null) => {
    const pkg = pkgToUse || activePackage || packages[0];
    if (!pkg) {
      toast.error('Pilih paket bermain terlebih dahulu');
      return;
    }

    const targetName = (childName || childNameInput || '').trim() || `Anak ${ticketItems.length + 1}`;
    const price = isWeekend ? Number(pkg.weekend_price) : Number(pkg.weekday_price);
    const pkgPoints = pkg.points_reward !== undefined && pkg.points_reward !== null
      ? Number(pkg.points_reward)
      : defaultVisitPoints;

    const newItem = {
      id: Date.now() + Math.random(),
      child_name: targetName,
      package_id: pkg.id,
      package_name: pkg.name,
      duration_hours: pkg.duration_hours,
      is_member_package: pkg.is_member_package,
      points_reward: pkgPoints,
      price,
      qty: 1
    };

    setCustomPointsEarned(null);
    setTicketItems(prev => [...prev, newItem]);
    setChildNameInput('');
    toast.success(`Tiket bermain untuk ${targetName} (${pkg.name}) ditambahkan!`);
  };

  const handleRemoveChildTicket = (id) => {
    setCustomPointsEarned(null);
    setTicketItems(prev => prev.filter(t => t.id !== id));
  };

  const handleChangeTicketPackage = (ticketId, newPackageId) => {
    const pkg = packages.find(p => p.id === parseInt(newPackageId));
    if (!pkg) return;
    const price = isWeekend ? Number(pkg.weekend_price) : Number(pkg.weekday_price);
    const pkgPoints = pkg.points_reward !== undefined && pkg.points_reward !== null
      ? Number(pkg.points_reward)
      : defaultVisitPoints;

    setCustomPointsEarned(null);
    setTicketItems(prev => prev.map(t => {
      if (t.id === ticketId) {
        return {
          ...t,
          package_id: pkg.id,
          package_name: pkg.name,
          duration_hours: pkg.duration_hours,
          is_member_package: pkg.is_member_package,
          points_reward: pkgPoints,
          price
        };
      }
      return t;
    }));
  };

  const handleAddQuickAddon = (addon) => {
    const existingIdx = addonItems.findIndex(a => a.name.toLowerCase() === addon.name.toLowerCase());
    if (existingIdx !== -1) {
      setAddonItems(prev => prev.map((item, idx) => {
        if (idx === existingIdx) {
          const newQty = item.qty + 1;
          return { ...item, qty: newQty, subtotal: item.price * newQty };
        }
        return item;
      }));
    } else {
      setAddonItems(prev => [...prev, {
        id: Date.now() + Math.random(),
        name: addon.name,
        price: addon.price,
        qty: 1,
        subtotal: addon.price
      }]);
    }
    toast.success(`${addon.name} ditambahkan`);
  };

  const handleAddCustomItem = (e) => {
    e.preventDefault();
    if (!customItemForm.name || !customItemForm.price) {
      toast.error('Nama barang dan harga wajib diisi');
      return;
    }
    const price = parseFloat(customItemForm.price) || 0;
    const qty = parseInt(customItemForm.qty) || 1;

    setAddonItems(prev => [...prev, {
      id: Date.now() + Math.random(),
      name: customItemForm.name,
      price,
      qty,
      subtotal: price * qty
    }]);

    setCustomItemForm({ name: '', price: '', qty: 1 });
    setIsCustomItemModalOpen(false);
    toast.success('Barang tambahan berhasil ditambahkan');
  };

  const handleAdjustAddonQty = (id, delta) => {
    setAddonItems(prev => prev.map(a => {
      if (a.id === id) {
        const newQty = a.qty + delta;
        if (newQty <= 0) return null;
        return { ...a, qty: newQty, subtotal: a.price * newQty };
      }
      return a;
    }).filter(Boolean));
  };

  const handleRemoveAddon = (id) => {
    setAddonItems(prev => prev.filter(a => a.id !== id));
  };

  useEffect(() => {
    setTicketItems(prev => prev.map(t => {
      const pkg = packages.find(p => p.id === t.package_id);
      if (!pkg) return t;
      const price = isWeekend ? Number(pkg.weekend_price) : Number(pkg.weekday_price);
      return { ...t, price };
    }));
  }, [isWeekend, packages]);

  // Calculations
  const totalVisitors = ticketItems.reduce((acc, t) => acc + (parseInt(t.qty) || 1), 0);
  const ticketSubtotal = ticketItems.reduce((acc, t) => acc + (t.price * (t.qty || 1)), 0);
  const addonSubtotal = addonItems.reduce((acc, a) => acc + (a.subtotal || a.price * a.qty), 0);
  const totalAmount = ticketSubtotal + addonSubtotal;
  const autoPointsEarned = ticketItems.length > 0
    ? ticketItems.reduce((acc, t) => {
        const pts = t.points_reward !== undefined && t.points_reward !== null ? Number(t.points_reward) : defaultVisitPoints;
        return acc + (pts * (parseInt(t.qty) || 1));
      }, 0)
    : (addonItems.length > 0 ? 0 : defaultVisitPoints);
  const pointsEarned = customPointsEarned !== null ? Math.max(0, parseInt(customPointsEarned, 10) || 0) : autoPointsEarned;

  const handleAddChildField = () => {
    setNewCustForm(prev => ({ ...prev, children: [...prev.children, ''] }));
  };

  const handleChildFieldChange = (idx, val) => {
    setNewCustForm(prev => {
      const newChildren = [...prev.children];
      newChildren[idx] = val;
      return { ...prev, children: newChildren };
    });
  };

  const handleRemoveChildField = (idx) => {
    if (newCustForm.children.length <= 1) return;
    setNewCustForm(prev => ({
      ...prev,
      children: prev.children.filter((_, i) => i !== idx)
    }));
  };

  const handleCreateCustomer = async (e) => {
    e.preventDefault();
    const validChildren = newCustForm.children.map(c => c.trim()).filter(Boolean);
    if (!newCustForm.parent_name || validChildren.length === 0 || !newCustForm.phone) {
      toast.error('Nama orang tua, minimal 1 nama anak, dan telepon wajib diisi');
      return;
    }

    try {
      const payload = {
        parent_name: newCustForm.parent_name,
        child_name: validChildren.join(', '),
        child_names: validChildren,
        phone: newCustForm.phone,
        email: newCustForm.email
      };

      const res = await request.post(API_ENDPOINTS.CUSTOMERS.CREATE, payload);
      if (res.success) {
        toast.success('Pelanggan baru berhasil didaftarkan!');
        setSelectedCustomer(res.data);
        setNewCustForm({ parent_name: '', children: [''], phone: '', email: '' });
        setIsNewCustModalOpen(false);
        fetchCustomers();

        if (packages.length > 0) {
          const defaultPkg = activePackage || packages[0];
          const price = isWeekend ? Number(defaultPkg.weekend_price) : Number(defaultPkg.weekday_price);
          const pkgPoints = defaultPkg.points_reward !== undefined && defaultPkg.points_reward !== null
            ? Number(defaultPkg.points_reward)
            : defaultVisitPoints;
          const initialTickets = validChildren.map((name, i) => ({
            id: Date.now() + i,
            child_name: name,
            package_id: defaultPkg.id,
            package_name: defaultPkg.name,
            duration_hours: defaultPkg.duration_hours,
            is_member_package: defaultPkg.is_member_package,
            points_reward: pkgPoints,
            price,
            qty: 1
          }));
          setCustomPointsEarned(null);
          setTicketItems(initialTickets);
        }
      }
    } catch (err) {
      toast.error(err.message || 'Gagal mendaftarkan pelanggan');
    }
  };

  const handleProcessCheckout = async () => {
    if (!selectedCustomer) {
      toast.error('Silakan pilih Pelanggan (Orang Tua) terlebih dahulu');
      return;
    }
    if (ticketItems.length === 0 && addonItems.length === 0) {
      toast.error('Tambahkan minimal 1 Tiket Anak atau Barang Tambahan');
      return;
    }

    setLoading(true);
    try {
      const itemsPayload = [
        ...ticketItems.map(t => ({
          type: 'ticket',
          child_name: t.child_name,
          package_id: t.package_id,
          package_name: t.package_name,
          points_reward: t.points_reward,
          price: t.price,
          qty: t.qty || 1
        })),
        ...addonItems.map(a => ({
          type: 'item',
          name: a.name,
          price: a.price,
          qty: a.qty,
          subtotal: a.subtotal
        }))
      ];

      const payload = {
        customer_id: selectedCustomer.id,
        items: itemsPayload,
        visitors_count: totalVisitors,
        amount: totalAmount,
        is_weekend: isWeekend,
        payment_method: paymentMethod,
        points_earned: pointsEarned,
        notes
      };

      const res = await request.post(API_ENDPOINTS.TRANSACTIONS.CREATE, payload);
      if (res.success) {
        toast.success(res.message || 'Transaksi Berhasil!');
        
        const receiptData = {
          trx_code: res.data.trx_code,
          customer_name: `${selectedCustomer.parent_name} (${selectedCustomer.child_name})`,
          items_detail: itemsPayload,
          package_name: res.data.package_name || 'Tiket Bermain',
          visitors_count: totalVisitors,
          amount: totalAmount,
          is_weekend: isWeekend,
          points_earned: pointsEarned,
          payment_method: paymentMethod,
          date: new Date().toLocaleString('id-ID')
        };

        setCurrentReceipt(receiptData);
        setIsReceiptModalOpen(true);
        
        setTicketItems([]);
        setAddonItems([]);
        setSelectedCustomer(null);
        setCustomPointsEarned(null);
        setNotes('');
        fetchTransactions();
      }
    } catch (err) {
      toast.error(err.message || 'Gagal memproses transaksi');
    } finally {
      setLoading(false);
    }
  };

  const handleReprintReceipt = (trx) => {
    let itemsDetail = trx.items_detail;
    if (typeof itemsDetail === 'string') {
      try {
        itemsDetail = JSON.parse(itemsDetail);
      } catch (e) {
        itemsDetail = [];
      }
    }

    const receiptData = {
      trx_code: trx.trx_code,
      customer_name: trx.customer_name || 'Pelanggan',
      items_detail: itemsDetail || [],
      package_name: trx.package_name,
      visitors_count: trx.visitors_count || 1,
      amount: trx.amount,
      is_weekend: trx.is_weekend,
      points_earned: trx.points_earned,
      payment_method: trx.payment_method,
      date: new Date(trx.created_at).toLocaleString('id-ID')
    };

    setCurrentReceipt(receiptData);
    setIsReceiptModalOpen(true);
  };

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Header Banner */}
      <div className="p-4 sm:p-6 rounded-2xl bg-white text-slate-900 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-slate-200">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-emerald-50 text-emerald-700 text-xs font-bold uppercase tracking-wider border border-emerald-200">
            <Ticket className="w-4 h-4 text-emerald-600" /> Kasir Tiket POS & Multi-Pengunjung
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-wide text-slate-900">
            Pencetakan Tiket Bermain & Barang Tambahan
          </h1>
          <p className="text-slate-500 text-xs font-medium">
            Mendukung pendaftaran tiket per anak, kaos kaki, minuman, serta akumulasi <strong className="text-amber-600">+{defaultVisitPoints} Poin</strong> per anak bermain.
          </p>
        </div>

        {/* Day toggle button */}
        <div className="bg-slate-100 p-1 rounded-xl border border-slate-200 flex items-center gap-1 w-full md:w-auto">
          <button
            onClick={() => setIsWeekend(false)}
            className={`flex-1 md:flex-initial px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all text-center ${
              !isWeekend ? 'bg-indigo-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hari Kerja (Weekday)
          </button>
          <button
            onClick={() => setIsWeekend(true)}
            className={`flex-1 md:flex-initial px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all text-center ${
              isWeekend ? 'bg-rose-600 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Weekend / Libur
          </button>
        </div>
      </div>

      {/* POS Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left 7 Columns: Selection Area (Packages & Items) */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Section 1: Customer Selection */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-600" /> Pelanggan / Orang Tua *
              </h2>
              {selectedCustomer && (
                <button
                  onClick={() => {
                    setSelectedCustomer(null);
                    setTicketItems([]);
                  }}
                  className="text-xs font-bold text-rose-600 hover:underline"
                >
                  Ganti Pelanggan
                </button>
              )}
            </div>

            {selectedCustomer ? (
              <div className="p-4 rounded-xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-extrabold text-slate-900 text-base">{selectedCustomer.parent_name}</h3>
                    <p className="text-xs text-slate-600 font-medium">WhatsApp / HP: <span className="font-bold text-slate-800">{selectedCustomer.phone}</span></p>
                  </div>
                  <span className="text-xs font-bold bg-amber-500 text-white px-2.5 py-1 rounded-lg shadow-2xs">
                    {selectedCustomer.points_balance || 0} Poin
                  </span>
                </div>

                {/* Registered children chips */}
                <div className="pt-2 border-t border-amber-200/60">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                    Daftar Anak Terdaftar (Klik untuk tambah tiket bermain):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {getCustomerChildren(selectedCustomer).map((child, idx) => {
                      const alreadyAdded = ticketItems.some(t => t.child_name.toLowerCase() === child.toLowerCase());
                      return (
                        <button
                          key={idx}
                          onClick={() => handleAddChildTicket(child)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                            alreadyAdded 
                              ? 'bg-emerald-600 text-white shadow-2xs' 
                              : 'bg-white text-slate-800 border border-amber-300 hover:bg-amber-100 hover:border-amber-400'
                          }`}
                        >
                          <Baby className="w-3.5 h-3.5" />
                          <span>{child}</span>
                          <Plus className="w-3 h-3 ml-0.5" />
                        </button>
                      );
                    })}

                    <button
                      onClick={() => {
                        const name = prompt('Masukkan nama anak baru untuk keluarga ini:');
                        if (name && name.trim()) {
                          handleAddChildTicket(name.trim());
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-bold border border-dashed border-amber-400 text-amber-800 hover:bg-amber-100 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Anak Lain
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    fetchCustomers();
                    setIsCustomerModalOpen(true);
                  }}
                  className="flex-1 py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-2 border border-slate-200 transition-all shadow-2xs"
                >
                  <Search className="w-4 h-4 text-slate-600" /> Cari Pelanggan Terdaftar
                </button>
                <button
                  onClick={() => setIsNewCustModalOpen(true)}
                  className="py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-all"
                >
                  <UserPlus className="w-4 h-4" /> Pelanggan Baru
                </button>
              </div>
            )}
          </div>

          {/* Section 2: Play Packages */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-500" /> Pilihan Paket Bermain Anak
              </h2>
              <span className="text-xs font-bold text-slate-500">
                Tarif: <strong className={isWeekend ? 'text-rose-600' : 'text-indigo-600'}>{isWeekend ? 'Weekend' : 'Weekday'}</strong>
              </span>
            </div>

            {packagesLoading ? (
              <LoadingSpinner text="Memuat paket bermain..." size="md" />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {packages.map((pkg) => {
                  const price = isWeekend ? Number(pkg.weekend_price) : Number(pkg.weekday_price);
                  const isSelected = activePackage?.id === pkg.id;

                  return (
                    <div
                      key={pkg.id}
                      onClick={() => setActivePackage(pkg)}
                      className={`cursor-pointer rounded-xl p-3.5 transition-all border-2 text-left flex flex-col justify-between ${
                        isSelected
                          ? 'border-orange-500 bg-orange-50/70 shadow-sm ring-2 ring-orange-200'
                          : 'border-slate-200 bg-slate-50 hover:bg-white hover:border-orange-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-xs font-black text-slate-900">{pkg.name}</span>
                          {pkg.best_value === 1 && (
                            <span className="bg-amber-500 text-white text-[9px] font-black uppercase px-1.5 py-0.2 rounded">
                              Best
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 font-semibold">
                          {pkg.is_member_package ? `${pkg.visits_count}x Kunjungan` : `${pkg.duration_hours} Jam`}
                        </p>
                      </div>

                      <div className="mt-3 pt-2 border-t border-slate-200/80 flex items-center justify-between gap-1">
                        <p className="text-xs font-extrabold text-orange-600">
                          Rp {price.toLocaleString('id-ID')}
                        </p>
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-100/80 px-1.5 py-0.5 rounded">
                          +{pkg.points_reward ?? defaultVisitPoints} Poin
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick Add Child with Selected Package */}
            <div className="pt-2 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Ketik nama anak (contoh: Qia, Qila)..."
                value={childNameInput}
                onChange={(e) => setChildNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddChildTicket();
                  }
                }}
                className="flex-1 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <button
                type="button"
                onClick={() => handleAddChildTicket()}
                className="px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-2xs transition-all whitespace-nowrap"
              >
                <Plus className="w-4 h-4" /> Tambah Tiket Anak ({activePackage?.name || 'Paket'})
              </button>
            </div>
          </div>

          {/* Section 3: Add-on Items */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-emerald-600" /> Barang & Tambahan (Kaos Kaki, Minuman, Snack)
              </h2>
              <button
                onClick={() => setIsCustomItemModalOpen(true)}
                className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 hover:bg-emerald-100 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Item Lainnya
              </button>
            </div>

            {addonsLoading ? (
              <LoadingSpinner text="Memuat daftar barang..." size="sm" />
            ) : quickAddons.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                Belum ada daftar barang. {user?.role === 'admin' ? 'Tambahkan di menu Manajemen Paket Tiket → Harga Barang.' : ''}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {quickAddons.map((addon) => (
                  <button
                    key={addon.id}
                    onClick={() => handleAddQuickAddon({ ...addon, price: Number(addon.price) })}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-left transition-all group flex flex-col justify-between"
                  >
                    <span className="text-xs font-bold text-slate-800 group-hover:text-emerald-900">{addon.name}</span>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-xs font-extrabold text-emerald-700">Rp {Number(addon.price).toLocaleString('id-ID')}</span>
                      <span className="w-5 h-5 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-600 transition-all">
                        <Plus className="w-3 h-3" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* Right 5 Columns: Cart & Checkout Panel */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-2xs space-y-5 flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-emerald-600" /> Ringkasan Kasir
                </h2>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold px-2.5 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-md">
                    {totalVisitors} Pengunjung Anak
                  </span>
                </div>
              </div>

              {/* Cart List Items */}
              <div className="mt-4 space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {ticketItems.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between">
                      <span>Tiket Bermain ({ticketItems.length} Anak):</span>
                    </div>

                    {ticketItems.map((t, idx) => (
                      <div key={t.id} className="p-3 rounded-xl bg-orange-50/70 border border-orange-200 flex items-center justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Baby className="w-3.5 h-3.5 text-orange-600 flex-shrink-0" />
                            <p className="text-xs font-extrabold text-slate-900 truncate">
                              {idx + 1}. {t.child_name}
                            </p>
                          </div>
                          
                          <div className="mt-1 flex items-center gap-2">
                            <select
                              value={t.package_id}
                              onChange={(e) => handleChangeTicketPackage(t.id, e.target.value)}
                              className="text-[11px] font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-orange-300 focus:outline-none"
                            >
                              {packages.map(p => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({isWeekend ? `Rp ${Number(p.weekend_price).toLocaleString('id-ID')}` : `Rp ${Number(p.weekday_price).toLocaleString('id-ID')}`})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="text-right flex items-center gap-2">
                          <span className="text-xs font-black text-slate-900">
                            Rp {Number(t.price).toLocaleString('id-ID')}
                          </span>
                          <button
                            onClick={() => handleRemoveChildTicket(t.id)}
                            className="p-1 rounded text-rose-500 hover:bg-rose-100 transition-all"
                            title="Hapus Tiket"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {addonItems.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <span>Barang / Item Tambahan:</span>
                    </div>

                    {addonItems.map((item) => (
                      <div key={item.id} className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">• {item.name}</p>
                          <p className="text-[10px] text-slate-500">@ Rp {Number(item.price).toLocaleString('id-ID')}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-1 bg-white px-1.5 py-0.5 rounded-lg border border-emerald-300">
                            <button
                              onClick={() => handleAdjustAddonQty(item.id, -1)}
                              className="text-slate-500 hover:text-rose-600"
                            >
                              <MinusCircle className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-bold px-1 text-slate-800">{item.qty}</span>
                            <button
                              onClick={() => handleAdjustAddonQty(item.id, 1)}
                              className="text-slate-500 hover:text-emerald-600"
                            >
                              <PlusCircle className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <span className="text-xs font-black text-slate-900 w-20 text-right">
                            Rp {Number(item.subtotal).toLocaleString('id-ID')}
                          </span>

                          <button
                            onClick={() => handleRemoveAddon(item.id)}
                            className="p-1 rounded text-rose-500 hover:bg-rose-100"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {ticketItems.length === 0 && addonItems.length === 0 && (
                  <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 space-y-2">
                    <ShoppingBag className="w-8 h-8 mx-auto text-slate-300" />
                    <p className="text-xs font-bold text-slate-500">Keranjang kasir masih kosong</p>
                    <p className="text-[11px] text-slate-400">Pilih pelanggan, tiket anak, atau barang tambahan di sisi kiri.</p>
                  </div>
                )}
              </div>

              {/* Payment Method Selector */}
              <div className="mt-5 space-y-2">
                <label className="text-xs font-bold text-slate-600 uppercase tracking-wider block">
                  Metode Pembayaran
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'qris', label: 'QRIS', icon: QrCode },
                    { id: 'cash', label: 'Tunai', icon: Banknote },
                    { id: 'transfer', label: 'Transfer', icon: CreditCard }
                  ].map((pm) => {
                    const Icon = pm.icon;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMethod(pm.id)}
                        className={`py-2 px-2 rounded-xl font-bold text-xs flex flex-col items-center gap-1 transition-all ${
                          paymentMethod === pm.id
                            ? 'bg-emerald-600 text-white shadow-2xs'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {pm.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Summary Totals */}
              <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Subtotal Tiket Anak ({totalVisitors}x):</span>
                  <span className="font-bold text-slate-800">Rp {ticketSubtotal.toLocaleString('id-ID')}</span>
                </div>
                {addonItems.length > 0 && (
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Subtotal Barang Tambahan:</span>
                    <span className="font-bold text-slate-800">Rp {addonSubtotal.toLocaleString('id-ID')}</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-amber-700 bg-amber-50/80 p-2 rounded-lg border border-amber-200 gap-2">
                  <span className="font-bold flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" /> Perolehan Poin:
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-extrabold text-amber-700">+</span>
                    <input
                      type="number"
                      min={0}
                      value={pointsEarned}
                      onChange={(e) => setCustomPointsEarned(e.target.value)}
                      className="w-16 px-2 py-0.5 rounded border border-amber-300 bg-white text-center font-extrabold text-amber-900 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                      title="Edit perolehan poin untuk transaksi ini"
                    />
                    <span className="text-xs font-bold text-amber-800">Poin</span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-base font-black">
                  <span className="text-slate-900">Total Bayar:</span>
                  <span className="text-emerald-700 text-xl font-black">
                    Rp {totalAmount.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={handleProcessCheckout}
              disabled={loading || !selectedCustomer || (ticketItems.length === 0 && addonItems.length === 0)}
              className="w-full py-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 mt-4"
            >
              {loading ? 'Memproses Transaksi...' : <><Printer className="w-4 h-4" /> Cetak Tiket & Selesaikan Bayar</>}
            </button>
          </div>
        </div>

      </div>

      {/* Recent Transactions List Section */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Ticket className="w-4 h-4 text-emerald-600" /> Riwayat Transaksi Tiket Terbaru
          </h2>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              placeholder="Cari kode / nama..."
              value={searchTrx}
              onChange={(e) => setSearchTrx(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
          <table className="w-full text-left text-xs text-slate-700 min-w-[700px]">
            <thead className="bg-slate-100 text-slate-800 font-bold uppercase border-b border-slate-200">
              <tr>
                <th className="p-3">Kode Trx</th>
                <th className="p-3">Pelanggan</th>
                <th className="p-3">Pengunjung</th>
                <th className="p-3">Rincian Paket & Item</th>
                <th className="p-3">Total Biaya</th>
                <th className="p-3">Metode</th>
                <th className="p-3">Poin</th>
                <th className="p-3">Waktu</th>
                <th className="p-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {trxLoading ? (
                <TableLoading colSpan={9} text="Memuat riwayat transaksi..." />
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center p-6 text-slate-400 font-medium">
                    Belum ada transaksi tiket.
                  </td>
                </tr>
              ) : (
                transactions.map((trx) => (
                  <tr key={trx.id} className="hover:bg-slate-50 transition-all">
                    <td className="p-3 font-bold text-emerald-700 whitespace-nowrap">{trx.trx_code}</td>
                    <td className="p-3 font-semibold text-slate-900">{trx.customer_name || 'Pelanggan'}</td>
                    <td className="p-3 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold border border-indigo-200">
                        {trx.visitors_count || 1} Anak
                      </span>
                    </td>
                    <td className="p-3 max-w-[220px] truncate" title={trx.package_name}>
                      <span className="text-slate-800 font-medium">
                        {trx.package_name}
                      </span>
                    </td>
                    <td className="p-3 font-bold text-slate-900 whitespace-nowrap">
                      Rp {Number(trx.amount).toLocaleString('id-ID')}
                    </td>
                    <td className="p-3 uppercase font-bold text-slate-500 whitespace-nowrap">{trx.payment_method}</td>
                    <td className="p-3 font-bold text-amber-600 whitespace-nowrap">+{trx.points_earned} Poin</td>
                    <td className="p-3 text-slate-500 whitespace-nowrap">
                      {new Date(trx.created_at).toLocaleString('id-ID')}
                    </td>
                    <td className="p-3 text-center whitespace-nowrap">
                      <button
                        onClick={() => handleReprintReceipt(trx)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-bold text-[11px] border border-emerald-200 flex items-center gap-1 mx-auto"
                      >
                        <Printer className="w-3 h-3" /> Struk
                      </button>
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
          onLimitChange={setTrxLimit}
        />
      </div>

      {/* Select Customer Modal */}
      <Modal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        title="Pilih Pelanggan (Orang Tua)"
      >
        <div className="space-y-4">
          <input
            type="text"
            placeholder="Cari nama orang tua / anak / HP..."
            onChange={(e) => fetchCustomers(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />

          <div className="max-h-72 overflow-y-auto space-y-2">
            {custLoading ? (
              <LoadingSpinner text="Mencari data pelanggan..." size="sm" />
            ) : customers.length === 0 ? (
              <p className="text-center py-6 text-xs text-slate-400 font-semibold">Tidak ditemukan pelanggan.</p>
            ) : (
              customers.map((c) => (
                <div
                  key={c.id}
                  onClick={() => handleSelectCustomer(c)}
                  className="p-3.5 rounded-xl border border-slate-200 hover:bg-amber-50 cursor-pointer transition-all flex items-center justify-between"
                >
                  <div>
                    <p className="font-bold text-slate-900 text-sm">{c.parent_name}</p>
                    <p className="text-xs text-slate-600 font-medium">Anak: <span className="font-bold text-slate-800">{c.child_name}</span> | HP: {c.phone}</p>
                  </div>
                  <span className="text-xs font-bold bg-amber-50 text-amber-700 px-2.5 py-1 rounded-md border border-amber-200">
                    {c.points_balance || 0} Poin
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>

      {/* Register New Customer Modal */}
      <Modal
        isOpen={isNewCustModalOpen}
        onClose={() => setIsNewCustModalOpen(false)}
        title="Pendaftaran Pelanggan Baru"
      >
        <form onSubmit={handleCreateCustomer} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">Nama Orang Tua *</label>
            <input
              type="text"
              required
              placeholder="Contoh: Bunda Ani"
              value={newCustForm.parent_name}
              onChange={(e) => setNewCustForm({ ...newCustForm, parent_name: e.target.value })}
              className="w-full px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-slate-600">Daftar Nama Anak *</label>
              <button
                type="button"
                onClick={handleAddChildField}
                className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1"
              >
                <Plus className="w-3 h-3" /> Tambah Anak
              </button>
            </div>

            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {newCustForm.children.map((child, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <input
                    type="text"
                    required
                    placeholder={`Nama Anak ${idx + 1} (contoh: Qia)`}
                    value={child}
                    onChange={(e) => handleChildFieldChange(idx, e.target.value)}
                    className="flex-1 px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  {newCustForm.children.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveChildField(idx)}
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
            <label className="text-xs font-bold text-slate-600 block mb-1">No WhatsApp / Telepon *</label>
            <input
              type="tel"
              required
              placeholder="Contoh: 081234567890"
              value={newCustForm.phone}
              onChange={(e) => setNewCustForm({ ...newCustForm, phone: e.target.value })}
              className="w-full px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsNewCustModalOpen(false)}
              className="px-4 py-2 rounded-xl text-slate-500 font-bold text-sm hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-2xs"
            >
              Simpan & Pilih Pelanggan
            </button>
          </div>
        </form>
      </Modal>

      {/* Custom Item Modal */}
      <Modal
        isOpen={isCustomItemModalOpen}
        onClose={() => setIsCustomItemModalOpen(false)}
        title="Tambah Barang / Item Tambahan"
      >
        <form onSubmit={handleAddCustomItem} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-600 block mb-1">Nama Barang / Layanan *</label>
            <input
              type="text"
              required
              placeholder="Contoh: Kaos Kaki Premium / Sewa Loker"
              value={customItemForm.name}
              onChange={(e) => setCustomItemForm({ ...customItemForm, name: e.target.value })}
              className="w-full px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Harga Satuan (Rp) *</label>
              <input
                type="number"
                required
                min="0"
                placeholder="10000"
                value={customItemForm.price}
                onChange={(e) => setCustomItemForm({ ...customItemForm, price: e.target.value })}
                className="w-full px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-600 block mb-1">Jumlah (Qty) *</label>
              <input
                type="number"
                required
                min="1"
                value={customItemForm.qty}
                onChange={(e) => setCustomItemForm({ ...customItemForm, qty: e.target.value })}
                className="w-full px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCustomItemModalOpen(false)}
              className="px-4 py-2 rounded-xl text-slate-500 font-bold text-sm hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-2xs"
            >
              Tambah ke Keranjang
            </button>
          </div>
        </form>
      </Modal>

      {/* Printable Receipt Modal */}
      <Modal
        isOpen={isReceiptModalOpen}
        onClose={() => setIsReceiptModalOpen(false)}
        title="Struk Tiket & Transaksi Kinderfun"
      >
        {currentReceipt && (
          <div className="space-y-5 text-center">
            <div className="p-5 rounded-2xl bg-slate-50 space-y-4 text-left border border-slate-200">
              <div className="text-center pb-2 border-b border-slate-200">
                <h4 className="text-base font-extrabold text-slate-900 tracking-wide">KINDERFUN PLAYGROUND</h4>
                <p className="text-[11px] text-amber-600 font-semibold">Fun for kids, peace of mind for parents</p>
              </div>

              <div className="text-xs space-y-1.5 text-slate-700">
                <div className="flex justify-between">
                  <span className="text-slate-500">No. Tiket:</span>
                  <span className="font-bold text-slate-900">{currentReceipt.trx_code}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Pelanggan:</span>
                  <span className="font-bold text-slate-900">{currentReceipt.customer_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Pengunjung:</span>
                  <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                    {currentReceipt.visitors_count || 1} Anak
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Waktu:</span>
                  <span>{currentReceipt.date}</span>
                </div>
              </div>

              {/* Breakdown if items_detail is available */}
              {Array.isArray(currentReceipt.items_detail) && currentReceipt.items_detail.length > 0 && (
                <div className="pt-2 border-t border-slate-200 space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Rincian Transaksi:</p>
                  {currentReceipt.items_detail.map((item, idx) => (
                    <div key={idx} className="flex justify-between text-xs text-slate-800">
                      <span>
                        {item.type === 'ticket' ? `🎟️ ${item.child_name} (${item.package_name})` : `🛍️ ${item.name} (x${item.qty})`}
                      </span>
                      <span className="font-bold">
                        Rp {Number(item.type === 'ticket' ? (item.price * (item.qty || 1)) : (item.subtotal || item.price * item.qty)).toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Metode Bayar:</span>
                  <span className="font-bold uppercase text-slate-800">{currentReceipt.payment_method || 'QRIS'}</span>
                </div>
                <div className="flex justify-between text-amber-700 font-bold">
                  <span>Poin Kunjungan:</span>
                  <span>+{currentReceipt.points_earned} Poin</span>
                </div>
                <div className="flex justify-between text-sm font-extrabold text-emerald-800 pt-1">
                  <span>Total Bayar:</span>
                  <span>Rp {Number(currentReceipt.amount).toLocaleString('id-ID')}</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => {
                printThermalReceipt(currentReceipt);
                setIsReceiptModalOpen(false);
              }}
              className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-2xs transition-all"
            >
              <Printer className="w-4 h-4" /> Cetak Struk Thermal
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
};
