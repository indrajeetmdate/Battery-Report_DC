import React, { useState } from 'react';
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
  Download,
  MessageCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Pencil,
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const v = parseFloat(voltage);
    const c = parseFloat(capacity);
    const cost = parseFloat(buyingCost);
    const qty = quantity.trim() === '' ? 1 : parseInt(quantity, 10);
    const w = theirWarranty.trim() === '' ? null : parseFloat(theirWarranty);

    if (!companyName.trim()) {
      setFormError('Enter Company Name.');
      return;
    }
    if (!v || v <= 0 || !c || c <= 0) {
      setFormError('Enter valid Voltage & Capacity.');
      return;
    }
    if (!cost || cost <= 0) {
      setFormError('Enter Buying Cost.');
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

  const activeMetrics = submittedInput ? calculateComparison(submittedInput) : null;

  const inputClass =
    'w-full px-3 py-2 sm:px-4 sm:py-2.5 bg-white border border-gray-200 rounded-xl text-[#1A1C19] placeholder-gray-400 font-medium text-xs sm:text-sm focus:outline-none focus:border-[#78AD3E] transition-all shadow-md';
  const labelClass =
    'block text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-white/95 mb-1 ml-0.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] truncate';

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-black text-white flex flex-col justify-between px-3 sm:px-6 py-3 sm:py-5">
      {/* Fullscreen Looping Muted Background Video — Black Left/Right Sides, Uncropped */}
      <video
        src="/dc-battery-bg.mp4"
        autoPlay
        loop
        muted
        playsInline
        className="fixed inset-0 w-full h-full object-contain object-center opacity-100 pointer-events-none z-0"
      />

      <div className="relative z-10 max-w-4xl w-full mx-auto flex flex-col justify-between h-full gap-2 sm:gap-4">
        {/* Top Bar: Logo + Back + Chemistry Toggle */}
        <div className="flex items-center justify-between gap-2 flex-shrink-0">
          <div className="flex items-center gap-2 sm:gap-3">
            <img
              src="https://bfkxdpripwjxenfvwpfu.supabase.co/storage/v1/object/public/Logo/DC_Energyfull_black_bg_.png"
              alt="DC Energy"
              className="h-8 sm:h-10 w-auto object-contain flex-shrink-0"
            />
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 hover:bg-white/15 border border-white/25 text-white text-[11px] font-bold uppercase tracking-wider backdrop-blur-sm transition-all"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>

            {submittedInput && (
              <button
                type="button"
                onClick={() => setSubmittedInput(null)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[11px] font-bold uppercase tracking-wider backdrop-blur-sm transition-all"
              >
                <Pencil className="w-3 h-3" /> Edit
              </button>
            )}
          </div>

          <div className="inline-flex p-1 rounded-full bg-black/70 border border-white/30 backdrop-blur-sm shadow-lg">
            <button
              type="button"
              onClick={() => handleChemistryToggle('LFP')}
              className={`px-4 sm:px-6 py-2 sm:py-2.5 rounded-full text-sm sm:text-base font-extrabold uppercase tracking-wider transition-all ${
                chemistry === 'LFP' ? 'bg-[#78AD3E] text-white shadow' : 'text-white/80 hover:text-white'
              }`}
            >
              LFP • 6Y
            </button>
            <button
              type="button"
              onClick={() => handleChemistryToggle('NMC')}
              className={`px-4 sm:px-6 py-2 sm:py-2.5 rounded-full text-sm sm:text-base font-extrabold uppercase tracking-wider transition-all ${
                chemistry === 'NMC' ? 'bg-[#78AD3E] text-white shadow' : 'text-white/80 hover:text-white'
              }`}
            >
              NMC • 4Y
            </button>
          </div>
        </div>

        {/* STAGE 1: COMPACT SINGLE-SCREEN FORM */}
        {!submittedInput && (
          <div className="flex-1 flex flex-col justify-center gap-3 sm:gap-5 min-h-0">
            {/* Concise To-the-Point Hero */}
            <div className="text-center space-y-1.5 px-1">
              <h1 className="text-xl sm:text-4xl font-black tracking-tight leading-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                Paying Too Much Every Year{' '}
                <span className="text-[#9FE059]">for Your Battery?</span>
              </h1>
              <p className="text-white/90 text-[11px] sm:text-sm max-w-xl mx-auto leading-snug font-medium drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
                Enter what you paid for your current battery. We&apos;ll instantly compare your real yearly cost against a DC Energy battery backed by up to{' '}
                <span className="text-[#9FE059] font-bold">6 Years Warranty</span>.
              </p>
            </div>

            {/* 2-Column Mobile-First Transparent Form */}
            <form onSubmit={handleSubmit} className="space-y-2.5 sm:space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
                <div>
                  <label className={labelClass} htmlFor="cmp_company">
                    Company Name <span className="text-[#9FE059]">*</span>
                  </label>
                  <input
                    id="cmp_company"
                    type="text"
                    placeholder="ABC Logistics"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    required
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass} htmlFor="cmp_name">
                    Customer Name
                  </label>
                  <input
                    id="cmp_name"
                    type="text"
                    placeholder="Optional"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass} htmlFor="cmp_phone">
                    Phone / WhatsApp
                  </label>
                  <input
                    id="cmp_phone"
                    type="tel"
                    placeholder="Optional"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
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
                    Buying Cost (₹) <span className="text-[#9FE059]">*</span>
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
                  <label className={labelClass} htmlFor="cmp_warranty">
                    Their Warranty (Yrs)
                  </label>
                  <input
                    id="cmp_warranty"
                    type="number"
                    step="0.5"
                    min="0.5"
                    placeholder="Optional"
                    value={theirWarranty}
                    onChange={(e) => setTheirWarranty(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              {formError && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-red-500/20 border border-red-400/50 text-red-200 text-xs font-medium">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 text-red-400" />
                  <span>{formError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 sm:py-3.5 px-6 rounded-full bg-gradient-to-r from-[#78AD3E] to-[#91C852] hover:from-[#89C24B] hover:to-[#A4DB66] text-[#0A0C0A] font-black text-xs sm:text-sm uppercase tracking-wider shadow-[0_0_25px_rgba(120,173,62,0.45)] transition-all flex items-center justify-center gap-2"
              >
                <Zap className="w-4 h-4" />
                Compare &amp; Reveal True Cost
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}

        {/* STAGE 2: COMPACT SINGLE-SCREEN GREEN VS RED VERDICT */}
        {submittedInput && activeMetrics && (
          <div className="flex-1 flex flex-col justify-center gap-2.5 sm:gap-4 min-h-0 animate-fadeIn">
            {/* Value Banner */}
            {activeMetrics.annualSavings !== null && activeMetrics.annualSavings > 0 ? (
              <div className="rounded-2xl bg-[#162612]/85 border border-[#78AD3E]/60 backdrop-blur-md px-3.5 py-2.5 sm:p-4 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-[#9FE059] flex-shrink-0" />
                  <p className="text-xs sm:text-base font-black text-white leading-tight">
                    Save <span className="text-[#9FE059]">{formatINR(activeMetrics.annualSavings)}/yr</span> with DC Energy {submittedInput.chemistry}!
                  </p>
                </div>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/10 text-white/85 whitespace-nowrap">
                  {submittedInput.voltage}V {submittedInput.capacity}Ah ×{submittedInput.quantity}
                </span>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#162612]/85 border border-[#78AD3E]/50 backdrop-blur-md px-3.5 py-2.5 flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#9FE059] flex-shrink-0" />
                <p className="text-xs sm:text-sm font-bold text-white leading-tight">
                  {activeMetrics.dcWarrantyYears} Years Warranty at just{' '}
                  <span className="text-[#9FE059]">{formatINR(activeMetrics.dcCostPerYear)}/yr</span> ({submittedInput.voltage}V {submittedInput.capacity}Ah ×{submittedInput.quantity})
                </p>
              </div>
            )}

            {/* Side-by-Side Green (Us) vs Red (Them) — 2 Columns Even on Phone */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-5">
              {/* GREEN: DC ENERGY */}
              <div className="rounded-2xl bg-[#132210]/85 backdrop-blur-md border-2 border-[#78AD3E] p-3 sm:p-6 flex flex-col justify-between gap-3">
                <div>
                  <span className="inline-block px-2 py-0.5 rounded-full bg-[#78AD3E] text-[#0A0C0A] text-[9px] sm:text-[11px] font-black uppercase tracking-wider mb-2">
                    DC Energy {submittedInput.chemistry}
                  </span>
                  <p className="text-[10px] text-white/65 uppercase font-bold">Total Cost</p>
                  <div className="flex items-baseline gap-1 flex-wrap">
                    <span className="text-xl sm:text-4xl font-black text-[#9FE059]">
                      {formatINR(activeMetrics.dcTotalCost)}
                    </span>
                    <span className="text-[9px] sm:text-xs font-bold text-white/65">+ GST</span>
                  </div>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/15">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-white/70 font-medium">Warranty</span>
                    <span className="font-black text-white">{activeMetrics.dcWarrantyYears} Years</span>
                  </div>
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-white/70 font-medium">Cost/Yr</span>
                    <span className="font-black text-[#9FE059]">
                      {formatINR(activeMetrics.dcCostPerYear)}
                      <span className="text-[9px] text-white/60 font-normal">/yr +GST</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* RED: THEIR BATTERY */}
              <div className="rounded-2xl bg-[#271113]/85 backdrop-blur-md border-2 border-red-500/80 p-3 sm:p-6 flex flex-col justify-between gap-3">
                <div>
                  <span className="inline-block px-2 py-0.5 rounded-full bg-red-500/25 border border-red-400/50 text-red-300 text-[9px] sm:text-[11px] font-black uppercase tracking-wider mb-2">
                    Their Battery
                  </span>
                  <p className="text-[10px] text-white/65 uppercase font-bold">Buying Cost</p>
                  <span className="text-xl sm:text-4xl font-black text-red-400 block">
                    {formatINR(activeMetrics.theirTotalCost)}
                  </span>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-white/15">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-white/70 font-medium">Warranty</span>
                    <span className="font-black text-white">
                      {submittedInput.their_warranty_years
                        ? `${submittedInput.their_warranty_years} Yr${submittedInput.their_warranty_years > 1 ? 's' : ''}`
                        : 'Unknown'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="text-white/70 font-medium">Cost/Yr</span>
                    <span className="font-black text-red-300">
                      {activeMetrics.theirCostPerYear !== null
                        ? `${formatINR(activeMetrics.theirCostPerYear)}/yr`
                        : 'N/A'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Action Row */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isDownloadingPdf}
                className="py-2.5 sm:py-3.5 px-3 rounded-full bg-white text-[#0A0C0A] hover:bg-[#9FE059] font-black text-[11px] sm:text-sm uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                {isDownloadingPdf ? 'Saving...' : 'Download PDF'}
              </button>

              <a
                href={`https://wa.me/918956340980?text=${encodeURIComponent(
                  `Hi DC Energy, I just compared a ${submittedInput.voltage}V ${submittedInput.capacity}Ah (${submittedInput.quantity}x) ${submittedInput.chemistry} battery for ${submittedInput.company_name}. Please share a formal quote.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 sm:py-3.5 px-3 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-[#0A0C0A] font-black text-[11px] sm:text-sm uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp Quote
              </a>
            </div>

            {/* Subtle, Small Pro-Rata Fine Print */}
            <p className="text-center text-[9px] sm:text-[10px] text-white/50 leading-tight px-2">
              {activeMetrics.dcWarrantyLabel}:{' '}
              {activeMetrics.proRataSchedule
                .map((p) => `${p.period} (${p.range}): Pays ${p.customerPays}`)
                .join(' • ')}
            </p>
          </div>
        )}

        <div className="h-0.5 flex-shrink-0" />
      </div>
    </div>
  );
};
