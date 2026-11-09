export const MONTH_OPTIONS = [
  { value: 1, label: 'Januari' },
  { value: 2, label: 'Februari' },
  { value: 3, label: 'Maret' },
  { value: 4, label: 'April' },
  { value: 5, label: 'Mei' },
  { value: 6, label: 'Juni' },
  { value: 7, label: 'Juli' },
  { value: 8, label: 'Agustus' },
  { value: 9, label: 'September' },
  { value: 10, label: 'Oktober' },
  { value: 11, label: 'November' },
  { value: 12, label: 'Desember' },
];

export const toLocalDateInput = (dateObj = new Date()) => {
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const dd = String(dateObj.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export const getTodayDateString = () => toLocalDateInput(new Date());

export const getYesterdayDateString = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toLocalDateInput(d);
};

export const getCurrentMonthYear = () => {
  const now = new Date();
  return {
    month: now.getMonth() + 1,
    year: now.getFullYear(),
  };
};

export const createDefaultFilter = (defaultPeriod = 'monthly') => {
  const { month, year } = getCurrentMonthYear();
  const today = getTodayDateString();
  const firstDayOfMonth = `${year}-${String(month).padStart(2, '0')}-01`;
  return {
    period: defaultPeriod,
    date: today,
    month,
    year,
    start_date: firstDayOfMonth,
    end_date: today,
  };
};

const parseDateParts = (dateStr) => {
  if (!dateStr) return null;
  if (typeof dateStr === 'string') {
    const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match && !dateStr.endsWith('Z')) {
      return {
        year: Number(match[1]),
        month: Number(match[2]),
        day: Number(match[3]),
      };
    }
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return {
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    day: d.getDate(),
  };
};

export const formatDateID = (dateStr) => {
  const parts = parseDateParts(dateStr);
  if (!parts) return '-';
  const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const dd = String(parts.day).padStart(2, '0');
  return `${dd} ${shortMonths[parts.month - 1] || ''} ${parts.year}`;
};

export const formatDateFullID = (dateStr) => {
  const parts = parseDateParts(dateStr);
  if (!parts) return '-';
  const monthLabel = MONTH_OPTIONS[parts.month - 1]?.label || '';
  const dd = String(parts.day).padStart(2, '0');
  return `${dd} ${monthLabel} ${parts.year}`;
};

export const formatDateTimeID = (dateVal) => {
  if (!dateVal) return '-';
  const d = new Date(typeof dateVal === 'string' && !dateVal.includes('T') ? dateVal.replace(' ', 'T') : dateVal);
  if (Number.isNaN(d.getTime())) return formatDateID(dateVal);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const formatPeriodLabel = (filter) => {
  if (!filter) return '-';
  switch (filter.period) {
    case 'daily':
      return `Tanggal ${formatDateFullID(filter.date)}`;
    case 'weekly':
      return '7 Hari Terakhir';
    case 'monthly': {
      if (filter.month === 'all' || filter.month === 0) {
        return `Tahun ${filter.year} (Januari – Desember)`;
      }
      const monthName = MONTH_OPTIONS[Number(filter.month) - 1]?.label || '';
      return `${monthName} ${filter.year}`;
    }
    case 'yearly':
      return `Tahun ${filter.year}`;
    case 'range':
      return `${formatDateID(filter.start_date)} s/d ${formatDateID(filter.end_date)}`;
    case 'all':
      return 'Semua Riwayat Waktu';
    default:
      return '-';
  }
};

export const formatPeriodSlug = (filter) => {
  if (!filter) return 'Semua';
  switch (filter.period) {
    case 'daily':
      return filter.date || getTodayDateString();
    case 'weekly':
      return '7_Hari_Terakhir';
    case 'monthly': {
      if (filter.month === 'all' || filter.month === 0) {
        return `Tahun_${filter.year}`;
      }
      const monthName = MONTH_OPTIONS[Number(filter.month) - 1]?.label || filter.month;
      return `${monthName}_${filter.year}`;
    }
    case 'yearly':
      return `Tahun_${filter.year}`;
    case 'range':
      return `${filter.start_date}_sd_${filter.end_date}`;
    case 'all':
      return 'Semua_Riwayat';
    default:
      return 'Laporan';
  }
};

export const buildPeriodQueryParams = (filter) => {
  if (!filter) return {};
  switch (filter.period) {
    case 'daily':
      return { period: 'daily', date: filter.date };
    case 'weekly':
      return { period: 'weekly' };
    case 'monthly':
      if (filter.month === 'all' || filter.month === 0) {
        return { period: 'yearly', year: filter.year };
      }
      return { period: 'monthly', month: filter.month, year: filter.year };
    case 'yearly':
      return { period: 'yearly', year: filter.year };
    case 'range':
      return { period: 'range', start_date: filter.start_date, end_date: filter.end_date };
    case 'all':
      return { period: 'all' };
    default:
      return { period: filter.period };
  }
};

