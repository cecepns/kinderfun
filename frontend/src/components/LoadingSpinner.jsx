import React from 'react';
import { Loader2 } from 'lucide-react';

export const LoadingSpinner = ({ text = 'Memuat data...', size = 'md', className = '' }) => {
  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-7 h-7',
    lg: 'w-10 h-10'
  };

  return (
    <div className={`flex flex-col items-center justify-center p-8 space-y-2.5 ${className}`}>
      <Loader2 className={`${sizeClasses[size] || sizeClasses.md} animate-spin text-amber-500`} />
      {text && <p className="text-xs font-bold text-slate-500 animate-pulse">{text}</p>}
    </div>
  );
};

export const TableLoading = ({ colSpan = 7, text = 'Memuat data tabel...' }) => {
  return (
    <tr>
      <td colSpan={colSpan} className="p-10 text-center">
        <LoadingSpinner text={text} size="md" />
      </td>
    </tr>
  );
};
