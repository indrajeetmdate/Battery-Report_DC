import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BatteryChemistry,
  BatteryComparisonInput,
  calculateComparison,
  submitComparisonLead,
} from '../services/comparisonService';
import { generateComparisonPDF } from '../services/comparisonPdfService';
import {
  ShieldCheck,
  Sparkles,
  Download,
  MessageCircle,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Zap,
} from 'lucide-react';

const formatINR = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export const BatteryComparison: React.FC = () => {
  const navigate = useNavigate();
  const [customerName, setCustomerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [voltage, setVoltage] = useState('');
  const [capacity, setCapacity] = useState('');
  const [buyingCost, setBuyingCost] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [theirWarranty, setTheirWarranty] = useState('');
  const [chemistry, setChemistry] = useState<BatteryChemistry>('LFP');

  const [submittedInput, setSubmittedInput] = useState<BatteryComparisonInput | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [formError, setFormError] = useState('');

  const resultRef = useRef<HTMLDivElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const v = parseFloat(voltage);
    const c = parseFloat(capacity);
    const cost = parseFloat(buyingCost);
    const qty = quantity.trim() === '' ? 1 : parseInt(quantity, 10);
    const w = theirWarranty.trim() === '' ? null : parseFloat(theirWarranty);

    if (!companyName.trim()) {
      setFormError('Please enter your Company Name.');
      return;
    }
    if (!v || v <= 0 || !c || c <= 0) {
      setFormError('Please enter valid Voltage (V) and Capacity (Ah).');
      return;
    }
    if (!cost || cost <= 0) {
      setFormError('Please enter your battery Buying Cost.');
      return;
    }
    if (!qty || qty < 1) {
      setFormError('Quantity must be at least 1.');
      return;
    }

    const payload: BatteryComparisonInput = {
      customer_name: customerName.trim(),
      phone_number: phoneNumber.trim(),
      company_name: companyName.trim(),
      voltage: v,
      capacity: c,
      buying_cost: cost,
      quantity: qty,
      their_warranty_years: w && w > 0 ? w : null,
      chemistry,
    };

    const metrics = calculateComparison(payload);
    setSubmittedInput(payload);
    setIsSubmitting(true);

    submitComparisonLead(payload, metrics).finally(() => {
      setIsSubmitting(false);
    });

    setTimeout(() => {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const handleChemistryToggle = (nextChem: BatteryChemistry) => {
    setChemistry(nextChem);
    if (submittedInput) {
      setSubmittedInput({ ...submittedInput, chemistry: nextChem });
    }
  };

  const handleDownloadPdf = async () => {
    if (!submittedInput) return;
    setIsDownloadingPdf(true);
    try {
      const metrics = calculateComparison(submittedInput);
      await generateComparisonPDF(submittedInput, metrics);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleReset = () => {
    setSubmittedInput(null);
    setFormError('');
  };

  const activeMetrics = submittedInput ? calculateComparison(submittedInput) : null;

  const inputClass =
    'w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-[#1A1C19] placeholder-gray-400 font-medium text-sm focus:outline-none focus:border-[#78AD3E] transition-all shadow-md';
  const labelClass = 'block text-[11px] font-bold uppercase tracking-widest text-white/90 mb-1.5 ml-1 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]';

  return (
    <div className="relative min-h-screen px-4 sm:px-6 lg:px-8 py-8 overflow-hidden bg-black text-white">
      {/* Fullscreen Looping Muted Background Video — Black Left/Right Sides, Uncropped */}
      <video
        src="/dc-battery-bg.mp4"
        autoPlay
        loop
        muted
        playsInline
        className="fixed inset-0 w-full h-full object-contain object-center opacity-100 pointer-events-none z-0"
      />

      <div className="relative z-10 max-w-5xl mx-auto space-y-8">
        {/* Back Button */}
        <div>
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-black/55 hover:bg-white/15 border border-white/25 text-white text-xs font-bold uppercase tracking-wider backdrop-blur-sm transition-all"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </button>
        </div>
        {/* Hero Hook — Transparent (No Box) */}
        <div className="text-center max-w-3xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-black/50 border border-[#78AD3E]/60 text-[#9FE059] text-xs font-extrabold uppercase tracking-widest backdrop-blur-sm">
            <Sparkles className="w-3.5 h-3.5" /> 10-Second Battery Reality Check
          </div>
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-black tracking-tight leading-[1.08] text-white drop-shadow-[0_3px_14px_rgba(0,0,0,0.95)]">
            Paying Too Much Every Year{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#8ED048] to-[#B4D192]">
              for Your Battery?
            </span>
          </h1>
          <p className="text-white/90 text-sm sm:text-base max-w-xl mx-auto font-medium drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
            Enter what you paid for your current battery. We&apos;ll instantly compare your{' '}
            <span className="font-bold text-white">real yearly cost</span> against a DC Energy battery backed by up to{' '}
            <span className="text-[#9FE059] font-bold">6 Years Warranty</span>.
          </p>
        </div>

        {/* Transparent Form Area (No Outer Curvy Box — Only White Input Boxes) */}
        <div className="p-2 sm:p-4">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Chemistry Pill Toggle */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/15">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-white/75 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">Compare Against DC Energy</p>
                <p className="text-sm font-bold text-white mt-0.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">Select Battery Chemistry</p>
              </div>
              <div className="inline-flex p-1 rounded-full bg-black/60 border border-white/25 self-start sm:self-auto backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => handleChemistryToggle('LFP')}
                  className={`px-5 py-2 rounded-full text-xs font-extrabold uppercase tracking-wider transition-all ${
                    chemistry === 'LFP'
                      ? 'bg-[#78AD3E] text-white shadow-md'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  LFP • 6 Yr Warranty
                </button>
                <button
                  type="button"
                  onClick={() => handleChemistryToggle('NMC')}
                  className={`px-5 py-2 rounded-full text-xs font-extrabold uppercase tracking-wider transition-all ${
                    chemistry === 'NMC'
                      ? 'bg-[#78AD3E] text-white shadow-md'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  NMC • 4 Yr Warranty
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className={labelClass} htmlFor="cmp_company">
                  Company Name <span className="text-[#9FE059]">*</span>
                </label>
                <input
                  id="cmp_company"
                  type="text"
                  placeholder="e.g. ABC Logistics"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="cmp_name">
                  Customer Name <span className="text-white/60 normal-case">(Optional)</span>
                </label>
                <input
                  id="cmp_name"
                  type="text"
                  placeholder="Your name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="cmp_phone">
                  Phone / WhatsApp <span className="text-white/60 normal-case">(Optional)</span>
                </label>
                <input
                  id="cmp_phone"
                  type="tel"
                  placeholder="+91 XXXXX XXXXX"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="cmp_voltage">
                  Voltage (V) <span className="text-[#9FE059]">*</span>
                </label>
                <input
                  id="cmp_voltage"
                  type="number"
                  step="0.1"
                  min="1"
                  placeholder="e.g. 60"
                  value={voltage}
                  onChange={(e) => setVoltage(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="cmp_capacity">
                  Capacity (Ah) <span className="text-[#9FE059]">*</span>
                </label>
                <input
                  id="cmp_capacity"
                  type="number"
                  step="0.1"
                  min="1"
                  placeholder="e.g. 30"
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="cmp_cost">
                  Your Buying Cost (₹ / Battery) <span className="text-[#9FE059]">*</span>
                </label>
                <input
                  id="cmp_cost"
                  type="number"
                  min="1"
                  placeholder="e.g. 20000"
                  value={buyingCost}
                  onChange={(e) => setBuyingCost(e.target.value)}
                  required
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="cmp_qty">
                  Quantity <span className="text-[#9FE059]">*</span>
                </label>
                <input
                  id="cmp_qty"
                  type="number"
                  min="1"
                  placeholder="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  onBlur={() => {
                    if (!quantity.trim() || parseInt(quantity, 10) < 1) setQuantity('1');
                  }}
                  required
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-2">
                <label className={labelClass} htmlFor="cmp_warranty">
                  Their Warranty in Years <span className="text-white/60 normal-case">(Optional — leave blank if unsure)</span>
                </label>
                <input
                  id="cmp_warranty"
                  type="number"
                  step="0.5"
                  min="0.5"
                  placeholder="e.g. 2 or 3 (leave blank if you don't know)"
                  value={theirWarranty}
                  onChange={(e) => setTheirWarranty(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            {formError && (
              <div className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-red-100/90 border border-red-300 text-red-800 text-sm font-semibold">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 text-red-600" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full sm:flex-1 py-4 px-8 rounded-full bg-gradient-to-r from-[#659B2C] to-[#78AD3E] hover:from-[#1A1C19] hover:to-[#2C302A] text-white font-black text-base uppercase tracking-wider shadow-[0_10px_25px_rgba(120,173,62,0.35)] transition-all flex items-center justify-center gap-2"
              >
                <Zap className="w-5 h-5" />
                Compare &amp; Reveal True Cost
                <ArrowRight className="w-5 h-5" />
              </button>

              {submittedInput && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="w-full sm:w-auto py-4 px-6 rounded-full bg-white/75 hover:bg-white border border-gray-300 text-[#1A1C19] font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" /> Clear
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Highlighted Green vs Red Comparison Verdict */}
        {submittedInput && activeMetrics && (
          <div ref={resultRef} className="space-y-6 animate-fadeIn">
            {/* Value Banner */}
            {activeMetrics.annualSavings !== null && activeMetrics.annualSavings > 0 ? (
              <div className="rounded-3xl bg-[#F0FBE4]/85 border-2 border-[#78AD3E] backdrop-blur-md p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-lg">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#78AD3E] text-white flex items-center justify-center flex-shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-[#4A7C1C]">Smart Buyer Verdict</p>
                    <p className="text-lg sm:text-xl font-black text-[#1A1C19]">
                      You save <span className="text-[#4A7C1C]">{formatINR(activeMetrics.annualSavings)}/year</span> with DC Energy {submittedInput.chemistry}!
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold px-3 py-1.5 rounded-full bg-white/80 border border-[#78AD3E]/30 text-[#1A1C19] whitespace-nowrap">
                  {submittedInput.voltage}V {submittedInput.capacity}Ah • {submittedInput.quantity}x Pack{submittedInput.quantity > 1 ? 's' : ''}
                </span>
              </div>
            ) : (
              <div className="rounded-3xl bg-[#F0FBE4]/85 border-2 border-[#78AD3E] backdrop-blur-md p-5 flex items-center justify-between gap-4 shadow-lg">
                <div className="flex items-center gap-3">
                  <ShieldCheck className="w-7 h-7 text-[#4A7C1C] flex-shrink-0" />
                  <p className="text-sm sm:text-base font-bold text-[#1A1C19]">
                    DC Energy {submittedInput.chemistry} protects your {submittedInput.voltage}V {submittedInput.capacity}Ah investment for{' '}
                    <span className="text-[#4A7C1C]">{activeMetrics.dcWarrantyYears} Full Years</span> at just{' '}
                    <span className="text-[#4A7C1C]">{formatINR(activeMetrics.dcCostPerYear)}/year</span>.
                  </p>
                </div>
              </div>
            )}

            {/* Side-by-Side Green (Us) vs Red (Them) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* GREEN: DC ENERGY (US) */}
              <div className="relative rounded-3xl bg-[#F0FBE4]/80 backdrop-blur-md border-2 border-[#78AD3E] p-6 sm:p-8 shadow-[0_15px_40px_rgba(120,173,62,0.22)]">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#78AD3E] text-white text-[11px] font-black uppercase tracking-widest mb-4">
                  <ShieldCheck className="w-3.5 h-3.5" /> Recommended • DC Energy {submittedInput.chemistry}
                </div>

                <div className="space-y-5">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-600">
                      Total Cost {submittedInput.quantity > 1 ? `(${submittedInput.quantity} Batteries)` : ''}
                    </p>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-4xl sm:text-5xl font-black text-[#4A7C1C]">
                        {formatINR(activeMetrics.dcTotalCost)}
                      </span>
                      <span className="text-xs font-bold text-gray-600 uppercase">+ GST</span>
                    </div>
                    {submittedInput.quantity > 1 && (
                      <p className="text-xs text-gray-600 mt-1">
                        {formatINR(activeMetrics.dcUnitCost)} <span className="text-[10px]">+ GST</span> per unit
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-4 border-t border-[#78AD3E]/25">
                    <div className="rounded-2xl bg-white/75 border border-[#78AD3E]/30 p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Total Warranty</p>
                      <p className="text-2xl font-black text-[#1A1C19] mt-1">{activeMetrics.dcWarrantyYears} Years</p>
                    </div>
                    <div className="rounded-2xl bg-white/75 border border-[#78AD3E]/30 p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Cost / Warranty Yr</p>
                      <p className="text-2xl font-black text-[#4A7C1C] mt-1">
                        {formatINR(activeMetrics.dcCostPerYear)}
                        <span className="text-xs font-semibold text-gray-600">/yr</span>
                      </p>
                      <span className="text-[10px] text-gray-500">+ GST</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* RED: THEIR BATTERY */}
              <div className="relative rounded-3xl bg-red-50/80 backdrop-blur-md border-2 border-red-400 p-6 sm:p-8 shadow-[0_15px_40px_rgba(239,68,68,0.14)]">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-600 text-white text-[11px] font-black uppercase tracking-widest mb-4">
                  Your Current Battery
                </div>

                <div className="space-y-5">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-600">
                      Total Buying Cost {submittedInput.quantity > 1 ? `(${submittedInput.quantity} Batteries)` : ''}
                    </p>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-4xl sm:text-5xl font-black text-red-600">
                        {formatINR(activeMetrics.theirTotalCost)}
                      </span>
                    </div>
                    {submittedInput.quantity > 1 && (
                      <p className="text-xs text-gray-600 mt-1">
                        {formatINR(activeMetrics.theirUnitCost)} per unit
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-4 border-t border-red-200">
                    <div className="rounded-2xl bg-white/75 border border-red-200 p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Warranty</p>
                      <p className="text-2xl font-black text-[#1A1C19] mt-1">
                        {submittedInput.their_warranty_years
                          ? `${submittedInput.their_warranty_years} Yr${submittedInput.their_warranty_years > 1 ? 's' : ''}`
                          : 'Unknown'}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white/75 border border-red-200 p-4">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-600">Cost / Warranty Yr</p>
                      <p className="text-2xl font-black text-red-600 mt-1">
                        {activeMetrics.theirCostPerYear !== null ? (
                          <>
                            {formatINR(activeMetrics.theirCostPerYear)}
                            <span className="text-xs font-semibold text-gray-600">/yr</span>
                          </>
                        ) : (
                          <span className="text-lg text-gray-500">Not Provided</span>
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center pt-2">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isDownloadingPdf}
                className="px-8 py-4 rounded-full bg-[#1A1C19] text-white hover:bg-[#78AD3E] font-black text-sm uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg disabled:opacity-60"
              >
                <Download className="w-5 h-5" />
                {isDownloadingPdf ? 'Generating PDF...' : 'Download PDF Comparison'}
              </button>

              <a
                href={`https://wa.me/918956340980?text=${encodeURIComponent(
                  `Hi DC Energy, I just compared a ${submittedInput.voltage}V ${submittedInput.capacity}Ah (${submittedInput.quantity}x) ${submittedInput.chemistry} battery for ${submittedInput.company_name}. Please share a formal quote.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-8 py-4 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white font-black text-sm uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-lg"
              >
                <MessageCircle className="w-5 h-5" />
                Get Formal Quote on WhatsApp
              </a>
            </div>

            {/* Subtle, Small, Non-Highlighted Pro-Rata Fine Print */}
            <div className="bg-white/65 backdrop-blur-sm rounded-2xl px-4 py-2.5 text-center text-[11px] text-gray-600 space-y-0.5 max-w-2xl mx-auto">
              <p className="font-semibold text-gray-700">
                DC Energy {submittedInput.chemistry} Warranty Terms ({activeMetrics.dcWarrantyLabel}):
              </p>
              <p>
                {activeMetrics.proRataSchedule
                  .map((p) => `${p.period} (${p.duration}, ${p.range} of Pro-Rata): Customer Pays ${p.customerPays}`)
                  .join('  •  ')}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
