
import React from 'react';
import { BatterySpecs } from '../types';
import { CELL_SPECS } from '../constants';
import { removeImageBackground } from '../services/imageBgService';
import { Upload, X, Sparkles, RotateCcw, Loader2 } from 'lucide-react';

interface BatterySpecsFormProps {
  specs: BatterySpecs;
  onChange: (specs: BatterySpecs) => void;
  mode?: 'report' | 'datasheet';
}

export const BatterySpecsForm: React.FC<BatterySpecsFormProps> = ({
  specs,
  onChange,
  mode = 'report',
}) => {
  const isDatasheet = mode === 'datasheet';
  const [isManualWeight, setIsManualWeight] = React.useState(false);
  const [originalImageUrl, setOriginalImageUrl] = React.useState<string | null>(null);
  const [isRemovingBg, setIsRemovingBg] = React.useState(false);
  const [fullWarrantyYears, setFullWarrantyYears] = React.useState<string>(() => {
    const match = specs.warrantyPeriod?.match(/(\d+(?:\.\d+)?)\s*(?:Years?\s*)?Full/i) || specs.warrantyPeriod?.match(/(\d+(?:\.\d+)?)/);
    return match ? match[1] : '3';
  });

  const formatProRataWarranty = (yearsStr: string): string => {
    const n = parseFloat(yearsStr);
    if (!Number.isFinite(n) || n <= 0) return '';
    const total = Number((n * 2).toFixed(1));
    const single = Number(n.toFixed(1));
    return `${total} Years (${single} Full + ${single} Pro rata)`;
  };

  const handleFullWarrantyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setFullWarrantyYears(val);
    const formatted = formatProRataWarranty(val);
    onChange({
      ...specs,
      warrantyPeriod: formatted || val,
    });
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setOriginalImageUrl(null);
        onChange({
          ...specs,
          productImageUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoveBackground = async () => {
    if (!specs.productImageUrl?.trim()) return;
    setIsRemovingBg(true);
    try {
      const source = originalImageUrl || specs.productImageUrl.trim();
      if (!originalImageUrl) {
        setOriginalImageUrl(specs.productImageUrl.trim());
      }
      const cleanedDataUrl = await removeImageBackground(source);
      onChange({
        ...specs,
        productImageUrl: cleanedDataUrl,
      });
    } catch (err: any) {
      alert(err?.message || 'Failed to remove background.');
    } finally {
      setIsRemovingBg(false);
    }
  };

  const handleRestoreOriginalImage = () => {
    if (!originalImageUrl) return;
    onChange({
      ...specs,
      productImageUrl: originalImageUrl,
    });
    setOriginalImageUrl(null);
  };

  const getCalculatedWeight = (cellType: string, series: number, parallel: number): string | null => {
    const cellSpec = CELL_SPECS[cellType];
    if (!cellSpec) return null;
    const totalWeight = cellSpec.weight * series * parallel * 1.3;
    return `${totalWeight.toFixed(2)} kg`;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    let newValue: any = value;

    if (type === 'number') {
      newValue = parseFloat(value);
    }

    const updatedSpecs = {
      ...specs,
      [name]: newValue
    };

    updateDependentFields(updatedSpecs, name, newValue);
  };

  const handleWeightChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setIsManualWeight(true);
    onChange({
      ...specs,
      weight: raw === '' ? '' : `${raw} kg`
    });
  };

  const handleResetWeight = () => {
    const calculated = getCalculatedWeight(specs.cellType, Number(specs.series) || 0, Number(specs.parallel) || 0);
    setIsManualWeight(false);
    if (calculated) {
      onChange({
        ...specs,
        weight: calculated
      });
    }
  };

  const handleAppChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value, checked } = e.target;
    let currentApps = specs.applications || [];

    if (checked) {
      if (!currentApps.includes(value)) currentApps = [...currentApps, value];
    } else {
      currentApps = currentApps.filter(app => app !== value);
    }

    const updatedSpecs = {
      ...specs,
      applications: currentApps
    };
    onChange(updatedSpecs);
  };

  const updateDependentFields = (currentSpecs: BatterySpecs, changedField: string, newValue: any) => {
    // Automate Warranty, Life Cycle, Voltage, Capacity, Weight
    const triggers = ['chemistry', 'series', 'parallel', 'cellType'];

    if (triggers.includes(changedField)) {
      const chemistry = currentSpecs.chemistry;
      const series = Number(currentSpecs.series) || 0;
      const parallel = Number(currentSpecs.parallel) || 0;
      const cellType = currentSpecs.cellType;

      // 1. Voltage Calculation
      const cellVoltage = chemistry === 'LFP' ? 3.2 : 3.7;
      currentSpecs.nominalVoltage = Number((cellVoltage * series).toFixed(1));

      // 2. Capacity and Weight Calculation (from CELL_SPECS)
      const cellSpec = CELL_SPECS[cellType];
      if (cellSpec) {
        // Capacity = Cell Capacity * Parallel
        currentSpecs.ratedCapacity = Number((cellSpec.capacity * parallel).toFixed(1));

        // Weight = Cell Weight * Total Cells (S * P) * 1.3 (unless manually overridden)
        if (!isManualWeight) {
          const calculatedWeight = getCalculatedWeight(cellType, series, parallel);
          if (calculatedWeight) {
            currentSpecs.weight = calculatedWeight;
          }
        }
      }

      // 3. Life Cycle & Warranty Logic
      // Rule: If 100Ah or 230Ah -> 3000 cycles
      if (cellType === '100Ah' || cellType === '230Ah') {
        currentSpecs.ratedLifeCycle = 3000;
        if (isDatasheet) {
          setFullWarrantyYears('5');
          currentSpecs.warrantyPeriod = formatProRataWarranty('5');
        } else {
          currentSpecs.warrantyPeriod = '5 Years';
        }
      } else if (chemistry === 'LFP') {
        currentSpecs.ratedLifeCycle = 2000;
        if (isDatasheet) {
          setFullWarrantyYears('3');
          currentSpecs.warrantyPeriod = formatProRataWarranty('3');
        } else {
          currentSpecs.warrantyPeriod = '3 Years';
        }
      } else {
        currentSpecs.ratedLifeCycle = 1000;
        if (isDatasheet) {
          setFullWarrantyYears('2');
          currentSpecs.warrantyPeriod = formatProRataWarranty('2');
        } else {
          currentSpecs.warrantyPeriod = '2 Years';
        }
      }
    }
    onChange(currentSpecs);
  };

  const APP_OPTIONS = [
    "Inverters",
    "UPS",
    "Pumps",
    "Solar Storage",
    "2W EV",
    "3W EV",
    "Solar Street Light",
    "ESS",
  ];

  const inputClass = "w-full px-6 py-3.5 bg-gray-50 border-2 border-gray-200 focus:outline-none focus:border-[#78AD3E] text-[#1A1C19] font-medium transition-colors placeholder-gray-400 font-sans rounded-full";
  const disabledInputClass = "w-full px-6 py-3.5 bg-gray-100 border-2 border-gray-200 text-gray-400 font-medium rounded-full cursor-not-allowed";
  const labelClass = "block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2 ml-4";

  return (
    <div className="bg-white p-8 rounded-3xl border-2 border-gray-200 shadow-[8px_8px_0_0_#1A1C19]">
      <h2 className="text-2xl font-black text-[#1A1C19] mb-6 uppercase tracking-tighter flex items-center gap-3">
        <span className="w-3 h-8 bg-[#78AD3E] rounded-full"></span>
        {isDatasheet ? 'Datasheet Specifications' : 'Battery Specifications'}
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* --- Editable Fields --- */}
        <div>
          <label className={labelClass}>Chemistry</label>
          <select
            name="chemistry"
            value={specs.chemistry}
            onChange={handleChange}
            className={inputClass}
          >
            <option value="LFP">LFP (Lithium Iron Phosphate)</option>
            <option value="NMC">NMC (Nickel Manganese Cobalt)</option>
          </select>
        </div>

        <div>
           <label className={labelClass}>Cell Type</label>
          <select
            name="cellType"
            value={specs.cellType}
            onChange={handleChange}
            className={inputClass}
          >
            {Object.keys(CELL_SPECS).map(type => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
        </div>

        <div className="flex gap-4">
          <div className="flex-[2]">
            <label className={labelClass}>Series</label>
            <input
              type="number"
              name="series"
              value={specs.series}
              onChange={handleChange}
              min="1"
              className={inputClass}
            />
          </div>
          <div className="flex-[2]">
            <label className={labelClass}>Parallel</label>
            <input
              type="number"
              name="parallel"
              value={specs.parallel}
              onChange={handleChange}
              min="1"
              className={inputClass}
            />
          </div>
        </div>


        <div>
          <label className={labelClass}>Dimensions (L W H)</label>
          <div className="flex gap-2">
            <input
              type="number"
              name="length"
              placeholder="L"
              value={specs.length || ''}
              onChange={handleChange}
              className={inputClass}
            />
            <input
              type="number"
              name="width"
              placeholder="W"
              value={specs.width || ''}
              onChange={handleChange}
              className={inputClass}
            />
            <input
              type="number"
              name="height"
              placeholder="H"
              value={specs.height || ''}
              onChange={handleChange}
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Nominal Voltage (V)</label>
          <input
            type="number"
            name="nominalVoltage"
            value={specs.nominalVoltage}
            onChange={handleChange}
            step="0.1"
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>Rated Capacity (Ah)</label>
          <input
            type="number"
            name="ratedCapacity"
            value={specs.ratedCapacity}
            readOnly
            disabled
            className={disabledInputClass}
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 ml-4">
              Weight (kg) {isManualWeight ? '(Manual)' : '(Auto 1.3×)'}
            </label>
            {isManualWeight && (
              <button
                type="button"
                onClick={handleResetWeight}
                className="text-xs font-bold text-[#78AD3E] hover:underline mr-2"
              >
                Reset to 1.3×
              </button>
            )}
          </div>
          <input
            type="number"
            name="weight"
            step="0.01"
            min="0"
            placeholder="Enter weight in kg"
            value={specs.weight ? specs.weight.replace(/\s*kg$/i, '') : ''}
            onChange={handleWeightChange}
            className={inputClass}
          />
        </div>

        {/* --- Read-Only in Report Mode / Editable in Datasheet Mode --- */}
        <div>
          <label className={labelClass}>Rated Life Cycle</label>
          <input
            type="number"
            name="ratedLifeCycle"
            value={specs.ratedLifeCycle}
            onChange={isDatasheet ? handleChange : undefined}
            readOnly={!isDatasheet}
            disabled={!isDatasheet}
            className={isDatasheet ? inputClass : disabledInputClass}
          />
        </div>

        <div>
          <label className={labelClass}>{isDatasheet ? 'BMS' : 'BMS Type'}</label>
          <input
            type="text"
            name="bms"
            value={isDatasheet ? specs.bms : "Yes (Passive)"}
            onChange={isDatasheet ? handleChange : undefined}
            placeholder={isDatasheet ? "Manufactured in India (Hardware)" : undefined}
            readOnly={!isDatasheet}
            disabled={!isDatasheet}
            className={isDatasheet ? inputClass : disabledInputClass}
          />
        </div>

        <div className="">
          <label className={labelClass}>
            {isDatasheet ? 'Full Warranty (Years) — Auto + Pro Rata' : 'Warranty Period'}
          </label>
          {isDatasheet ? (
            <div>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={fullWarrantyYears}
                onChange={handleFullWarrantyChange}
                placeholder="e.g. 3"
                className={inputClass}
              />
              {specs.warrantyPeriod && (
                <p className="text-[11px] font-semibold text-[#78AD3E] mt-1.5 ml-4">
                  Datasheet shows: {specs.warrantyPeriod}
                </p>
              )}
            </div>
          ) : (
            <input
              type="text"
              name="warrantyPeriod"
              value={specs.warrantyPeriod}
              readOnly
              disabled
              className={disabledInputClass}
            />
          )}
        </div>

        {isDatasheet && (
          <>
            <div>
              <label className={labelClass}>Terminal Type</label>
              <input
                type="text"
                name="terminalType"
                value={specs.terminalType}
                onChange={handleChange}
                placeholder="e.g. Copper busbars / M6 Bolted"
                className={inputClass}
              />
            </div>

            <div className="md:col-span-2">
              <label className={labelClass}>Product Image (Paste Link or Upload File)</label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="url"
                  name="productImageUrl"
                  value={specs.productImageUrl?.startsWith('data:') ? '' : (specs.productImageUrl || '')}
                  onChange={handleChange}
                  placeholder="https://... (paste image link, or upload on the right)"
                  className={`${inputClass} flex-1`}
                />
                <label className="cursor-pointer px-6 py-3.5 bg-[#1A1C19] hover:bg-[#78AD3E] text-white font-bold text-xs uppercase tracking-wider rounded-full transition-colors flex items-center justify-center gap-2 whitespace-nowrap">
                  <Upload className="w-4 h-4" /> Upload Image
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
              </div>
              {specs.productImageUrl?.trim() && (
                <div className="mt-3 ml-2 flex flex-wrap items-center gap-3">
                  <img
                    src={
                      specs.productImageUrl.startsWith('data:')
                        ? specs.productImageUrl
                        : `/api/proxy-image?url=${encodeURIComponent(specs.productImageUrl.trim())}`
                    }
                    alt="Product Preview"
                    className="h-24 w-24 object-contain rounded-xl border border-gray-200 bg-[repeating-conic-gradient(#f3f4f6_0%_25%,#ffffff_0%_50%)] bg-[length:16px_16px] p-1"
                  />
                  <div className="flex flex-col gap-2">
                    <span className="text-xs text-gray-500 font-medium">
                      {originalImageUrl
                        ? 'Background removed (transparent PNG)'
                        : specs.productImageUrl.startsWith('data:')
                        ? 'Uploaded image ready'
                        : 'Cover image preview'}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleRemoveBackground}
                        disabled={isRemovingBg}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#78AD3E] hover:bg-[#1A1C19] text-white text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-60"
                      >
                        {isRemovingBg ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Removing...
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" /> Remove Photo Background
                          </>
                        )}
                      </button>

                      {originalImageUrl && (
                        <button
                          type="button"
                          onClick={handleRestoreOriginalImage}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-gray-300 text-gray-600 hover:text-[#1A1C19] hover:border-gray-400 text-xs font-bold uppercase tracking-wider transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" /> Original
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setOriginalImageUrl(null);
                          onChange({ ...specs, productImageUrl: '' });
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-red-500 hover:text-red-700 px-2 py-1"
                      >
                        <X className="w-3.5 h-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="md:col-span-2">
              <label className={labelClass}>Applications</label>
              <div className="flex flex-wrap gap-2 pl-2">
                {APP_OPTIONS.map((app) => {
                  const checked = (specs.applications || []).includes(app);
                  return (
                    <label
                      key={app}
                      className={`cursor-pointer px-4 py-2 rounded-full border-2 text-xs font-bold uppercase tracking-wider transition-all select-none ${
                        checked
                          ? 'bg-[#1A1C19] border-[#1A1C19] text-[#78AD3E]'
                          : 'bg-gray-50 border-gray-200 text-gray-500 hover:border-gray-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        value={app}
                        checked={checked}
                        onChange={handleAppChange}
                        className="sr-only"
                      />
                      {app}
                    </label>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
