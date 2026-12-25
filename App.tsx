import React, { useState, useEffect, useRef } from 'react';
import { ProductIdInput } from './components/ProductIdInput';
import { BatterySpecsForm } from './components/BatterySpecsForm';
import { Dashboard } from './components/Dashboard';
import { Button } from './components/Button';
import { WarrantyRegistrationForm } from './components/WarrantyRegistrationForm';
import { BookCheckupForm } from './components/BookCheckupForm';
import { PartnerPortal } from './components/PartnerPortal';
import { AdminDashboard } from './components/AdminDashboard';
import { BatteryComparison } from './components/BatteryComparison';
import { parseExcelFile } from './services/excelService';
import { generatePDF } from './services/pdfService';
import QRCode from 'qrcode';
import { BatterySpecs, ProcessedData } from './types';
import { DEFAULT_SPECS, LOGO_URL } from './constants';
import { ChevronLeft, FileText, Settings, LayoutDashboard, Wrench } from 'lucide-react';
import { Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom';

const App: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const mode = location.pathname === '/' ? 'home' : location.pathname.substring(1).split('/')[0];
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(false);
  const [specs, setSpecs] = useState<BatterySpecs>(DEFAULT_SPECS);
  const [data, setData] = useState<ProcessedData | null>(null);
  const [reportMode, setReportMode] = useState<'report' | 'datasheet'>('report');
  const [initialSearchTerm, setInitialSearchTerm] = useState('');
  const [savedReportInfo, setSavedReportInfo] = useState<{
    pdfUrl: string;
    qrDataUrl: string;
    unitId: string;
    sizeKb: number;
  } | null>(null);

  const autoSearchedRef = useRef<string | null>(null);

  const handleProductSearch = async (productId: string) => {
    setLoading(true);
    setSavedReportInfo(null);
    setReportMode('report');
    try {
      const [reportRes, traceRes] = await Promise.all([
        fetch(`/api/fetch-report?productId=${encodeURIComponent(productId)}`),
        fetch(`/api/unit-traceability?productId=${encodeURIComponent(productId)}`).catch(() => null),
      ]);

      if (!reportRes.ok) {
        if (reportRes.status === 404) {
          throw new Error('Product ID not found. Please check the ID and try again.');
        }
        throw new Error('Failed to retrieve report data.');
      }
      const blob = await reportRes.blob();
      const parsedData = await parseExcelFile(blob, productId);

      let traceabilityData: any = null;
      if (traceRes && traceRes.ok) {
        try {
          const tJson = await traceRes.json();
          if (tJson && tJson.found) {
            traceabilityData = tJson;
          }
        } catch {}
      }

      if (traceabilityData) {
        parsedData.traceability = traceabilityData;
        const meta = traceabilityData.unitMetadata || {};
        setSpecs(prev => ({
          ...prev,
          chemistry: meta.chemistry === 'NMC' || meta.chemistry === 'LFP' ? meta.chemistry : prev.chemistry,
          nominalVoltage: typeof meta.voltage === 'number' && meta.voltage > 0 ? meta.voltage : prev.nominalVoltage,
          ratedCapacity: typeof meta.capacity === 'number' && meta.capacity > 0 ? meta.capacity : prev.ratedCapacity,
          weight: typeof meta.weight === 'number' && meta.weight > 0 ? `${meta.weight} kg` : prev.weight,
        }));
      }

      setData(parsedData);
      setStep(2);
    } catch (error: any) {
      console.error('Error processing request:', error);
      alert(error.message || 'An error occurred while fetching the report.');
    } finally {
      setLoading(false);
    }
  };

  const handleDatasheetStart = async (customName: string, sampleProductId: string) => {
    setLoading(true);
    setSavedReportInfo(null);
    setReportMode('datasheet');
    try {
      const reportRes = await fetch(`/api/fetch-report?productId=${encodeURIComponent(sampleProductId)}`);
      if (!reportRes.ok) {
        if (reportRes.status === 404) {
          throw new Error('Sample Product ID not found in Google Drive. Please check the ID and try again.');
        }
        throw new Error('Failed to retrieve sample Excel graphs.');
      }
      const blob = await reportRes.blob();
      const parsedData = await parseExcelFile(blob, customName);
      setSpecs({
        ...DEFAULT_SPECS,
        bms: 'Manufactured in India (Hardware)',
        warrantyPeriod: '6 Years (3 Full + 3 Pro rata)',
        applications: ['Inverters', 'UPS', 'Pumps', 'Solar Storage'],
      });
      setData(parsedData);
      setStep(2);
    } catch (error: any) {
      console.error('Error loading sample datasheet graphs:', error);
      alert(error.message || 'An error occurred while loading sample graphs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (mode !== 'report') return;
    const params = new URLSearchParams(location.search);
    const pid = (params.get('productId') || '').trim();
    if (pid && autoSearchedRef.current !== pid) {
      autoSearchedRef.current = pid;
      setInitialSearchTerm(pid);
      handleProductSearch(pid);
    }
  }, [mode, location.search]);

  const handleGeneratePDF = async () => {
    if (!data) return;
    setLoading(true);
    setTimeout(async () => {
      try {
        const result = await generatePDF(
          specs,
          data,
          ['chart-capacity', 'chart-voltage', 'chart-current', 'chart-temperature'],
          reportMode
        );
        if (result?.pdfUrl) {
          let qrDataUrl = '';
          try {
            qrDataUrl = await QRCode.toDataURL(result.pdfUrl, { width: 220, margin: 1 });
          } catch (e) {
            console.warn('QR generation failed:', e);
          }
          setSavedReportInfo({
            pdfUrl: result.pdfUrl,
            qrDataUrl,
            unitId: result.unitId,
            sizeKb: Math.max(1, Math.round((result.sizeBytes || 0) / 1024)),
          });
          try {
            if (window.parent && window.parent !== window) {
              window.parent.postMessage(
                {
                  type: 'DC_REPORT_PDF_SAVED',
                  unitId: result.unitId,
                  pdfUrl: result.pdfUrl,
                  fgId: data.traceability?.finishedGoodId || '',
                  specs: result.specs,
                },
                '*'
              );
            }
          } catch {}
        }
      } catch (error) {
        console.error('PDF Generation failed:', error);
        alert('Failed to generate PDF. Please try again.');
      } finally {
        setLoading(false);
      }
    }, 500);
  };

  const goHome = () => {
    navigate('/');
    setStep(1);
    setData(null);
    setInitialSearchTerm('');
  };

  const isComparePage = mode === 'compare';

  return (
    <div className={`min-h-screen font-sans ${isComparePage ? 'bg-black text-white' : 'bg-[#F8F9F8] text-[#41463F]'}`}>
      {/* Header */}
      {!isComparePage && (
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
          <button onClick={goHome} className="flex flex-shrink-0 items-center gap-3 hover:opacity-80 transition-opacity">
            <img src={LOGO_URL} alt="DC Energy" className="h-10 w-auto object-contain" />
            <div className="hidden lg:block h-6 w-px bg-gray-300 mx-2" />
            <h1 className="hidden lg:block text-xl font-semibold text-gray-700">Support</h1>
          </button>

          <div className="flex flex-1 items-center justify-end gap-6">
            {/* Top Navigation Links */}
            <nav className="hidden md:flex items-center gap-6">
              <Link 
                to="/warranty"
                onClick={() => setStep(1)}
                className={`text-sm font-semibold transition-colors ${mode === 'warranty' ? 'text-[#78AD3E]' : 'text-gray-500 hover:text-gray-900'}`}
              >
                Warranty Registration
              </Link>
              <Link 
                to="/report"
                onClick={() => setStep(1)}
                className={`text-sm font-semibold transition-colors ${mode === 'report' ? 'text-[#78AD3E]' : 'text-gray-500 hover:text-gray-900'}`}
              >
                Report Generation
              </Link>
              <Link 
                to="/booking"
                onClick={() => setStep(1)}
                className={`text-sm font-semibold transition-colors ${mode === 'booking' ? 'text-[#78AD3E]' : 'text-gray-500 hover:text-gray-900'}`}
              >
                Free Checkup
              </Link>
              <Link 
                to="/partner"
                onClick={() => setStep(1)}
                className={`text-sm font-semibold transition-colors ${mode === 'partner' ? 'text-[#78AD3E]' : 'text-gray-500 hover:text-gray-900'}`}
              >
                Partner Network
              </Link>
              <Link 
                to="/compare"
                onClick={() => setStep(1)}
                className={`text-sm font-semibold transition-colors ${mode === 'compare' ? 'text-[#78AD3E]' : 'text-gray-500 hover:text-gray-900'}`}
              >
                Battery Comparison
              </Link>
              <a 
                href="https://cnergy.co.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-semibold text-gray-500 hover:text-[#78AD3E] transition-colors"
              >
                DC Website
              </a>
            </nav>

          <div className="flex items-center gap-4">
            {mode === 'report' && step > 1 && (
              <div className="hidden sm:flex items-center gap-2 text-sm font-medium text-gray-500">
                <span className={`flex items-center gap-1 ${step === 2 ? 'text-[#78AD3E]' : ''}`}>
                  <Settings className="w-4 h-4" /> Specs
                </span>
                <span>&rarr;</span>
                <span className={`flex items-center gap-1 ${step === 3 ? 'text-[#78AD3E]' : ''}`}>
                  <LayoutDashboard className="w-4 h-4" /> Report
                </span>
              </div>
            )}
            
            {/* Mobile Menu Dropdown (Simplified to just modes) */}
            <div className="md:hidden flex gap-2">
               <select 
                 value={mode} 
                 onChange={(e) => { 
                   if (e.target.value === 'website') {
                     window.open('https://cnergy.co.in/', '_blank');
                     e.target.value = mode;
                     return;
                   }
                   navigate(`/${e.target.value === 'home' ? '' : e.target.value}`); 
                   setStep(1); 
                 }}
                 className="bg-gray-50 border border-gray-200 text-sm rounded-lg focus:ring-[#78AD3E] focus:border-[#78AD3E] block w-full p-2.5"
               >
                 <option value="home">Home</option>
                 <option value="warranty">Warranty Registration</option>
                 <option value="report">Report Generation</option>
                 <option value="booking">Free Checkup</option>
                 <option value="partner">Partner Network</option>
                 <option value="compare">Battery Comparison</option>
                 <option value="website">DC Website ↗</option>
               </select>
            </div>
          </div>
          </div>
        </div>
      </header>
      )}

      {/* Main Content */}
      <main className={isComparePage ? '' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8'}>
        <Routes>
          {/* ===== HOME MODE ===== */}
          <Route path="/" element={
            <div className="flex flex-col items-center justify-center min-h-[70vh] animate-fadeIn">
              {/* Hero */}
              <div className="text-center mb-14">
                <div className="inline-flex items-center gap-2 bg-green-50 border border-green-200 text-[#78AD3E] text-sm font-semibold px-4 py-1.5 rounded-full mb-6 uppercase">
                  DC Energy Support
                </div>
                <h2 className="text-4xl md:text-5xl font-bold text-[#41463F] mb-4 leading-tight max-w-3xl mx-auto">
                  Limited time offer: Free checkup for your Inverters and Batteries.
                </h2>
                <p className="text-gray-500 text-lg max-w-xl mx-auto">
                  Register your product warranty or access your battery test reports.
                </p>
              </div>

              {/* Mode Action Cards on Home */}
              <div className="flex flex-col md:flex-row justify-center w-full max-w-4xl px-4 gap-6">
                {/* Free Checkup Card */}
                <button
                  onClick={() => navigate('/booking')}
                  className="w-full group bg-white rounded-3xl p-8 border-2 border-gray-200 shadow-[8px_8px_0_0_#e5e7eb] hover:shadow-[8px_8px_0_0_#1A1C19] hover:-translate-y-1 hover:border-[#1A1C19] transition-all duration-300 text-left relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 p-3 bg-[#78AD3E] text-white text-xs font-bold tracking-wider uppercase rounded-bl-3xl shadow-sm">
                    Free
                  </div>
                  <div className="w-14 h-14 bg-gray-100 group-hover:bg-[#1A1C19] border-2 border-transparent group-hover:border-[#78AD3E] rounded-full flex items-center justify-center mb-5 transition-all duration-300">
                    <Wrench className="w-7 h-7 text-gray-500 group-hover:text-[#78AD3E] transition-colors duration-300" />
                  </div>
                  <h3 className="text-xl font-black text-[#1A1C19] mb-2 uppercase tracking-tight">Book Checkup</h3>
                  <p className="text-gray-500 text-sm leading-relaxed font-medium">
                    Schedule a complimentary diagnostic checkup for your DC Energy inverter and battery units.
                  </p>
                  <div className="mt-5 flex items-center gap-1 text-[#1A1C19] group-hover:text-[#78AD3E] text-sm font-bold uppercase tracking-wider transition-colors">
                    Request Slot <ChevronLeft className="w-4 h-4 rotate-180" />
                  </div>
                </button>

                {/* Partner Network Card */}
                <button
                  onClick={() => navigate('/partner')}
                  className="w-full group bg-[#1A1C19] rounded-3xl p-8 border-2 border-[#1A1C19] shadow-[8px_8px_0_0_#78AD3E] hover:-translate-y-1 hover:shadow-[8px_8px_0_0_rgba(120,173,62,0.5)] transition-all duration-300 text-left relative overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <h3 className="text-2xl font-black text-white mb-2 uppercase tracking-tight">Partner<br/><span className="text-[#78AD3E]">Network</span></h3>
                    <p className="text-gray-400 text-sm leading-relaxed font-medium">
                      Join our lifetime incentive program. Earn a continuous percentage cut on all lifelong orders from your referred customers.
                    </p>
                  </div>
                  <div className="mt-8 flex items-center gap-1 text-[#78AD3E] group-hover:text-white text-sm font-bold uppercase tracking-wider transition-colors">
                    Access Portal <ChevronLeft className="w-4 h-4 rotate-180" />
                  </div>
                </button>
              </div>
            </div>
          } />

          {/* ===== WARRANTY MODE ===== */}
          <Route path="/warranty" element={
            <div className="flex flex-col items-center pt-6 animate-fadeIn">
              <WarrantyRegistrationForm />
            </div>
          } />

          {/* ===== BOOKING MODE ===== */}
          <Route path="/booking" element={
            <div className="flex flex-col items-center pt-6 animate-fadeIn">
              <BookCheckupForm />
            </div>
          } />

          {/* ===== PARTNER MODE ===== */}
          <Route path="/partner" element={
            <div className="flex flex-col items-center pt-6 animate-fadeIn">
              <PartnerPortal />
            </div>
          } />

          {/* ===== ADMIN MODE ===== */}
          <Route path="/admin" element={
            <div className="flex flex-col items-center pt-6 animate-fadeIn">
              <AdminDashboard />
            </div>
          } />

          {/* ===== BATTERY COMPARISON MODE ===== */}
          <Route path="/compare" element={<BatteryComparison />} />

          {/* ===== REPORT MODE ===== */}
          <Route path="/report" element={
            <>
              {/* Step 1: Product Search */}
              {step === 1 && (
              <div className="flex flex-col items-center justify-center min-h-[60vh] animate-fadeIn">
                <div className="text-center mb-10">
                  <h2 className="text-3xl font-bold text-[#41463F] mb-3">Battery Report Generator</h2>
                  <p className="text-gray-500 max-w-lg mx-auto">
                    Enter your Product ID to retrieve official test data and generate your certification report.
                  </p>
                </div>
                <ProductIdInput 
                  initialValue={initialSearchTerm}
                  onSearch={handleProductSearch}
                  onDatasheetStart={handleDatasheetStart}
                  isLoading={loading} 
                />
              </div>
            )}

            {/* Step 2: Configure Specs */}
            {step === 2 && data && (
              <div className="max-w-4xl mx-auto animate-fadeIn">
                <div className="flex items-center justify-between mb-6">
                  <button
                    onClick={() => setStep(1)}
                    className="flex items-center text-gray-500 hover:text-[#78AD3E] transition-colors"
                  >
                    <ChevronLeft className="w-5 h-5 mr-1" /> Back to Search
                  </button>
                  <div className="text-right">
                    <p className="text-sm text-gray-500">
                      {reportMode === 'datasheet' ? 'Datasheet Name:' : 'Product ID:'}{' '}
                      <span className="font-medium text-gray-800">{data.fileName}</span>
                    </p>
                  </div>
                </div>
                <BatterySpecsForm specs={specs} onChange={setSpecs} mode={reportMode} />
                <div className="mt-8 flex justify-end">
                  <Button onClick={() => setStep(3)} className="flex items-center gap-2 px-8 py-3 text-lg">
                    {reportMode === 'datasheet' ? 'Generate Datasheet Preview' : 'Generate Report Preview'} &rarr;
                  </Button>
                </div>
              </div>
            )}

            {/* Step 3: Dashboard & Download */}
            {step === 3 && data && (
              <div className="animate-fadeIn">
                <div className="flex flex-col md:flex-row md:items-center justify-between mb-8 gap-4">
                  <button
                    onClick={() => setStep(2)}
                    className="flex items-center text-gray-500 hover:text-[#78AD3E] transition-colors"
                  >
                    <ChevronLeft className="w-5 h-5 mr-1" /> Edit Specifications
                  </button>
                  <div className="flex items-center gap-3">
                    <Button variant="outline" onClick={() => setStep(1)} className="rounded-full border-2 border-[#1A1C19] text-[#1A1C19] font-bold uppercase tracking-wider">
                      {reportMode === 'datasheet' ? 'Create Another Datasheet' : 'Search Another ID'}
                    </Button>
                    <Button
                      onClick={handleGeneratePDF}
                      disabled={loading}
                      className="flex items-center gap-2 rounded-full font-bold uppercase tracking-wider border-2 border-[#78AD3E] bg-[#78AD3E] hover:bg-[#1A1C19] hover:border-[#1A1C19] shadow-md transition-all text-white"
                    >
                      {loading ? (
                        'Generating...'
                      ) : (
                        <>
                          <FileText className="w-5 h-5" />{' '}
                          {reportMode === 'datasheet' ? 'Download PDF Datasheet' : 'Download PDF Report'}
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {savedReportInfo && (
                  <div className="mb-8 bg-white border-2 border-[#78AD3E] rounded-3xl p-6 shadow-[6px_6px_0_0_#78AD3E] flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="space-y-1.5 text-center sm:text-left">
                      <span className="inline-block px-3 py-0.5 rounded-full bg-green-100 text-[#41463F] text-xs font-black uppercase tracking-wider">
                        ✓ Saved on Server ({savedReportInfo.sizeKb} KB)
                      </span>
                      <h3 className="text-lg font-black text-[#1A1C19]">
                        {reportMode === 'datasheet' ? 'Official Datasheet PDF & QR Ready' : 'Official Report PDF & QR Ready'} — {savedReportInfo.unitId}
                      </h3>
                      <p className="text-xs font-mono text-gray-600 break-all max-w-xl">
                        {savedReportInfo.pdfUrl}
                      </p>
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                        <a
                          href={savedReportInfo.pdfUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-4 py-1.5 rounded-full bg-[#78AD3E] hover:bg-[#1A1C19] text-white text-xs font-bold uppercase tracking-wider transition-colors"
                        >
                          Open Server PDF ↗
                        </a>
                        <button
                          onClick={() => navigator.clipboard?.writeText(savedReportInfo.pdfUrl)}
                          className="px-4 py-1.5 rounded-full border-2 border-[#1A1C19] text-[#1A1C19] hover:bg-[#1A1C19] hover:text-white text-xs font-bold uppercase tracking-wider transition-colors"
                        >
                          Copy PDF Link
                        </button>
                      </div>
                    </div>
                    {savedReportInfo.qrDataUrl && (
                      <div className="flex flex-col items-center bg-gray-50 p-3 rounded-2xl border border-gray-200 shrink-0">
                        <img src={savedReportInfo.qrDataUrl} alt="Report PDF QR" className="w-28 h-28" />
                        <span className="text-[10px] font-bold text-gray-500 uppercase mt-1">Scan for PDF Report</span>
                      </div>
                    )}
                  </div>
                )}

                <Dashboard data={data} hideLoopSummary={reportMode === 'datasheet'} />
              </div>
            )}
            </>
          } />
        </Routes>
      </main>

      {/* Footer */}
      {!isComparePage && (
      <footer className="bg-white border-t border-gray-200 mt-12">
        <div className="max-w-7xl mx-auto px-4 py-8 flex flex-col md:flex-row justify-between items-center text-sm">
          <p className="text-gray-500 font-medium mb-4 md:mb-0">&copy; {new Date().getFullYear()} DC Energy. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link to="/admin" className="text-gray-400 hover:text-[#1A1C19] font-bold uppercase tracking-wider text-xs transition-colors">
              Staff Access
            </Link>
          </div>
        </div>
      </footer>
      )}
    </div>
  );
};

export default App;