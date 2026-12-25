import React, { useState } from 'react';
import { Search, Loader2, FileSpreadsheet, FileText } from 'lucide-react';
import { Button } from './Button';

interface ProductIdInputProps {
  onSearch: (id: string) => void;
  onDatasheetStart?: (customName: string, sampleProductId: string) => void;
  isLoading: boolean;
  initialValue?: string;
}

export const ProductIdInput: React.FC<ProductIdInputProps> = ({
  onSearch,
  onDatasheetStart,
  isLoading,
  initialValue = '',
}) => {
  const [tab, setTab] = useState<'report' | 'datasheet'>('report');
  const [productId, setProductId] = useState(initialValue);
  const [customName, setCustomName] = useState('');
  const [sampleProductId, setSampleProductId] = useState('');

  React.useEffect(() => {
    if (initialValue) {
      setProductId(initialValue);
    }
  }, [initialValue]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'report') {
      if (productId.trim()) {
        onSearch(productId.trim());
      }
    } else if (onDatasheetStart) {
      if (customName.trim() && sampleProductId.trim()) {
        onDatasheetStart(customName.trim(), sampleProductId.trim());
      }
    }
  };

  const inputClass =
    'w-full px-6 py-4 pl-14 bg-gray-50 border-2 border-gray-200 focus:outline-none focus:border-[#78AD3E] text-[#1A1C19] font-medium transition-colors placeholder-gray-400 font-sans rounded-full';

  return (
    <div className="w-full max-w-2xl mx-auto animate-fadeIn">
      <div className="mb-8 pl-2">
        <h2 className="text-4xl md:text-5xl font-black text-[#1A1C19] uppercase tracking-tighter leading-none mb-3">
          {tab === 'report' ? 'Report' : 'Datasheet'}
          <br />
          <span className="text-[#78AD3E]">{tab === 'report' ? 'Search' : 'Maker'}</span>
        </h2>
        <p className="text-gray-500 font-medium max-w-md">
          {tab === 'report'
            ? 'Enter your Product ID to retrieve the official certified test report.'
            : 'Generate a branded product datasheet with a custom model name and sample Excel graphs.'}
        </p>
      </div>

      <div className="bg-white border-2 border-gray-200 shadow-[8px_8px_0_0_#1A1C19] rounded-3xl p-8">
        {onDatasheetStart && (
          <div className="grid grid-cols-2 gap-2 p-1.5 bg-gray-100 rounded-full mb-6 border border-gray-200">
            <button
              type="button"
              onClick={() => setTab('report')}
              disabled={isLoading}
              className={`py-2.5 px-4 rounded-full text-xs font-extrabold uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                tab === 'report'
                  ? 'bg-[#1A1C19] text-[#78AD3E] shadow-sm'
                  : 'text-gray-500 hover:text-[#1A1C19]'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" /> Test Report
            </button>
            <button
              type="button"
              onClick={() => setTab('datasheet')}
              disabled={isLoading}
              className={`py-2.5 px-4 rounded-full text-xs font-extrabold uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                tab === 'datasheet'
                  ? 'bg-[#1A1C19] text-[#78AD3E] shadow-sm'
                  : 'text-gray-500 hover:text-[#1A1C19]'
              }`}
            >
              <FileText className="w-4 h-4" /> Datasheet Maker
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {tab === 'report' ? (
            <div>
              <label
                htmlFor="productId"
                className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2 ml-4"
              >
                Product ID / Serial Number
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-6 flex items-center pointer-events-none">
                  <Search className="h-5 w-5 text-gray-400" />
                </div>
                <input
                  type="text"
                  id="productId"
                  className={inputClass}
                  placeholder="e.g. DCE-2024-XXXXX"
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  disabled={isLoading}
                  autoFocus
                />
              </div>
            </div>
          ) : (
            <>
              <div>
                <label
                  htmlFor="customName"
                  className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2 ml-4"
                >
                  Custom Datasheet Name / Model Code <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-6 flex items-center pointer-events-none">
                    <FileText className="h-5 w-5 text-gray-400" />
                  </div>
                  <input
                    type="text"
                    id="customName"
                    className={inputClass}
                    placeholder="e.g. CnercellNV24V100Ah"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    disabled={isLoading}
                    required
                    autoFocus
                  />
                </div>
                <p className="text-[11px] text-gray-400 mt-1.5 ml-4">
                  Shown as the datasheet title, QR code payload, and PDF filename.
                </p>
              </div>

              <div>
                <label
                  htmlFor="sampleProductId"
                  className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2 ml-4"
                >
                  Sample Excel Product ID (For Graphs) <span className="text-red-400">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-6 flex items-center pointer-events-none">
                    <Search className="h-5 w-5 text-gray-400" />
                  </div>
                  <input
                    type="text"
                    id="sampleProductId"
                    className={inputClass}
                    placeholder="e.g. DCE-2024-XXXXX"
                    value={sampleProductId}
                    onChange={(e) => setSampleProductId(e.target.value)}
                    disabled={isLoading}
                    required
                  />
                </div>
                <p className="text-[11px] text-gray-400 mt-1.5 ml-4">
                  Fetches sample performance curves from Google Drive without needing a new Excel file.
                </p>
              </div>
            </>
          )}

          <Button
            type="submit"
            fullWidth
            className="py-4 text-lg flex justify-center items-center gap-2 rounded-full mt-2"
            disabled={
              isLoading ||
              (tab === 'report' ? !productId.trim() : !customName.trim() || !sampleProductId.trim())
            }
          >
            {isLoading ? (
              <>
                <Loader2 className="w-6 h-6 animate-spin" />
                {tab === 'report' ? 'SEARCHING DATABASE...' : 'LOADING SAMPLE GRAPHS...'}
              </>
            ) : tab === 'report' ? (
              'GENERATE REPORT'
            ) : (
              'CONFIGURE DATASHEET'
            )}
          </Button>
        </form>

        <div className="mt-6 pt-4 text-center text-xs font-bold tracking-wider text-gray-400 uppercase">
          SECURE CONNECTION TO DC ENERGY LABS
        </div>
      </div>
    </div>
  );
};
