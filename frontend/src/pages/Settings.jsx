import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyRound, CheckCircle2, Building2, Image as ImageIcon,
  Upload, Save, Printer, Play, Search, Check,
  CreditCard, FileText, Minus, Plus, RotateCcw
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';
import useVenueStore, { getInitialReceiptFontScale } from '../store/venueStore';

export default function Settings() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const {
    venueName, footerText, loginBackground,
    printerTarget, autoPrintReceipt, autoSettleOrders, printPriceOnKot,
    receiptFontScale, fontScale, setReceiptFontScale, setVenueDetails
  } = useVenueStore();

  const isSuperAdmin = user?.role === 'superadmin' || user?.is_superuser === true;
  const canManageVenue = isSuperAdmin;

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinLoading, setPinLoading] = useState(false);

  const activeScale = receiptFontScale || fontScale || getInitialReceiptFontScale();

  const [formVenueName, setFormVenueName] = useState(venueName || '');
  const [formFooterText, setFormFooterText] = useState(footerText || '');
  const [formPrinterTarget, setFormPrinterTarget] = useState(printerTarget || '');
  const [formAutoPrint, setFormAutoPrint] = useState(autoPrintReceipt || false);
  const [formAutoSettle, setFormAutoSettle] = useState(autoSettleOrders || false);
  const [formPrintKotPrice, setFormPrintKotPrice] = useState(printPriceOnKot !== undefined ? printPriceOnKot : true);
  const [formReceiptFontScale, setFormReceiptFontScale] = useState(activeScale);
  const [newBgFile, setNewBgFile] = useState(null);
  const [bgPreview, setBgPreview] = useState(loginBackground || null);
  const [venueLoading, setVenueLoading] = useState(false);
  const [testPrintLoading, setTestPrintLoading] = useState(false);

  const [detecting, setDetecting] = useState(false);
  const [detectedPrinters, setDetectedPrinters] = useState([]);

  useEffect(() => {
    setFormVenueName(venueName || '');
    setFormFooterText(footerText || '');
    setFormPrinterTarget(printerTarget || '');
    setFormAutoPrint(autoPrintReceipt || false);
    setFormAutoSettle(autoSettleOrders || false);
    setFormPrintKotPrice(printPriceOnKot !== undefined ? printPriceOnKot : true);
    setFormReceiptFontScale(receiptFontScale || fontScale || getInitialReceiptFontScale());
    setBgPreview(loginBackground || null);
  }, [venueName, footerText, loginBackground, printerTarget, autoPrintReceipt, autoSettleOrders, printPriceOnKot, receiptFontScale, fontScale]);

  const handleScaleStep = async (delta) => {
    const next = Math.max(70, Math.min(150, formReceiptFontScale + delta));
    setFormReceiptFontScale(next);
    setReceiptFontScale(next);
    try {
      await api.patch('setup/settings/', { font_scale: next });
    } catch (e) { }
  };

  const handleSelectPreset = async (preset) => {
    setFormReceiptFontScale(preset);
    setReceiptFontScale(preset);
    try {
      await api.patch('setup/settings/', { font_scale: preset });
    } catch (e) { }
  };

  const handleResetScale = async () => {
    setFormReceiptFontScale(100);
    setReceiptFontScale(100);
    try {
      await api.patch('setup/settings/', { font_scale: 100 });
    } catch (e) { }
  };

  const handlePinSubmit = async (e) => {
    e.preventDefault();
    if (pin !== confirmPin) return toast.error('PINs do not match!');
    if (pin.length !== 4) return toast.error('PIN must be exactly 4 digits.');

    setPinLoading(true);
    try {
      await api.post('auth/change-pin/', { pin });
      toast.success('PIN successfully updated!');
      setPin('');
      setConfirmPin('');
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to change PIN.');
    } finally {
      setPinLoading(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setNewBgFile(file);
      setBgPreview(URL.createObjectURL(file));
    }
  };

  const handleVenueSubmit = async (e) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      return toast.error('Permission Denied: Only Super-Admin can update system settings.');
    }
    if (!formVenueName.trim()) return toast.error('Establishment name is required.');

    setVenueLoading(true);
    try {
      const payload = new FormData();
      payload.append('venue_name', formVenueName.trim());
      payload.append('footer_text', formFooterText.trim());
      payload.append('printer_target', formPrinterTarget.trim());
      payload.append('auto_print_receipt', formAutoPrint ? 'true' : 'false');
      payload.append('auto_settle_orders', formAutoSettle ? 'true' : 'false');
      payload.append('print_price_on_kot', formPrintKotPrice ? 'true' : 'false');
      payload.append('font_scale', formReceiptFontScale.toString());

      if (newBgFile instanceof File) {
        payload.append('login_background', newBgFile);
      }

      const res = await api.patch('setup/settings/', payload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setVenueDetails({
        venueName: res.data.venue_name,
        footerText: res.data.footer_text,
        loginBackground: res.data.login_background,
        printerTarget: res.data.printer_target,
        autoPrintReceipt: res.data.auto_print_receipt,
        autoSettleOrders: res.data.auto_settle_orders,
        printPriceOnKot: res.data.print_price_on_kot,
        receiptFontScale: res.data.font_scale,
        fontScale: res.data.font_scale,
        isSetupCompleted: res.data.is_setup_completed
      });
      setNewBgFile(null);
      toast.success('Hardware & venue settings updated successfully!');
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to update venue configuration.');
    } finally {
      setVenueLoading(false);
    }
  };

  const handleAutoDetectPrinters = async () => {
    setDetecting(true);
    try {
      const res = await api.get('printers/detect/');
      const list = res.data.printers || [];
      setDetectedPrinters(list);

      if (list.length === 0) {
        toast('No local USB or CUPS printers detected. Ensure your printer is plugged in and turned on.', { icon: '🔍' });
      } else {
        toast.success(`Found ${list.length} printer device(s)!`);
        if (!formPrinterTarget && list[0]) {
          setFormPrinterTarget(list[0].target);
        }
      }
    } catch (err) {
      toast.error('Failed to query local printer devices.');
    } finally {
      setDetecting(false);
    }
  };

  const handleTestPrint = async () => {
    const target = formPrinterTarget.trim() || printerTarget;
    if (!target) {
      return toast.error('Please enter a printer target or click Auto-Detect.');
    }

    setTestPrintLoading(true);
    try {
      const res = await api.post('printers/test-print/', { target });
      toast.success(res.data.message || 'Test slip sent to thermal printer!');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to connect to printer.');
    } finally {
      setTestPrintLoading(false);
    }
  };

  // Preview multiplier for the simulated 80mm thermal receipt
  const previewRatio = formReceiptFontScale / 100;
  const simulatedBaseFont = 11 * previewRatio;
  const simulatedHeaderFont = 13.5 * previewRatio;
  const simulatedSubFont = 9.5 * previewRatio;
  const simulatedTotalFont = 13 * previewRatio;

  return (
    <div className="flex-1 flex flex-col items-center p-4 sm:p-8 overflow-y-auto">
      <div className="w-full max-w-2xl space-y-8">

        {/* SECTION 1: SYSTEM SETTINGS (STRICTLY SUPER-ADMIN) */}
        {canManageVenue && (
          <div className="bg-surface p-6 sm:p-8 rounded-[2.5rem] shadow-sm border border-border-light">
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-light">
              <div className="w-12 h-12 bg-amber-500/10 text-brand-orange rounded-2xl flex items-center justify-center shrink-0 border border-brand-orange/20">
                <Building2 size={24} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-text-main">{t('venue_appearance') || 'Venue, Hardware & Operations'}</h2>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                    Super Admin
                  </span>
                </div>
                <p className="text-text-muted text-xs mt-0.5">Configure your receipt typography, print preview simulation, printer, and service flow.</p>
              </div>
            </div>

            <form onSubmit={handleVenueSubmit} className="space-y-5">
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                  Establishment / Place Name *
                </label>
                <input
                  type="text"
                  required
                  value={formVenueName}
                  onChange={(e) => setFormVenueName(e.target.value)}
                  className="w-full p-3.5 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange font-bold text-sm text-text-main"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                  Receipt Footer Message
                </label>
                <input
                  type="text"
                  value={formFooterText}
                  onChange={(e) => setFormFooterText(e.target.value)}
                  className="w-full p-3.5 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-xs text-text-main font-mono"
                />
              </div>

              {/* RECEIPT FONT SIZE & LIVE 80MM SLIP SIMULATION PREVIEW */}
              <div className="p-4 bg-bg-main border border-border-light rounded-2xl space-y-4">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-text-main flex items-center gap-2">
                      <FileText size={16} className="text-brand-orange" />
                      {t('receipt_font_size') || 'Receipt Font Size'}
                    </h3>
                    <p className="text-[11px] text-text-muted mt-0.5 leading-relaxed">
                      {t('receipt_font_size_desc') || 'Adjust font size for printed receipts and kitchen tickets in 10% increments (100% is standard).'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleResetScale}
                    className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono font-bold text-text-muted hover:text-brand-orange border border-border-light rounded-lg bg-surface hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors shrink-0"
                    title="Reset to 100% standard font size"
                  >
                    <RotateCcw size={12} />
                    <span>100%</span>
                  </button>
                </div>

                {/* 10% Stepper & Preset Pills */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 bg-surface border border-border-light rounded-xl">
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleScaleStep(-10)}
                      disabled={formReceiptFontScale <= 70}
                      className="w-9 h-9 rounded-xl bg-bg-main hover:bg-brand-orange hover:text-white border border-border-light flex items-center justify-center font-bold transition-all active:scale-95 disabled:opacity-40"
                      title="Decrease receipt font size by 10%"
                    >
                      <Minus size={16} />
                    </button>

                    <div className="flex flex-col items-center justify-center px-3 min-w-[75px]">
                      <span className="text-lg font-black font-mono text-brand-orange leading-none">
                        {formReceiptFontScale}%
                      </span>
                      <span className="text-[9px] font-mono text-text-muted uppercase tracking-wider mt-0.5">
                        {formReceiptFontScale === 100 ? 'Standard' : formReceiptFontScale < 100 ? 'Compact' : 'Large'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleScaleStep(10)}
                      disabled={formReceiptFontScale >= 150}
                      className="w-9 h-9 rounded-xl bg-bg-main hover:bg-brand-orange hover:text-white border border-border-light flex items-center justify-center font-bold transition-all active:scale-95 disabled:opacity-40"
                      title="Increase receipt font size by 10%"
                    >
                      <Plus size={16} />
                    </button>
                  </div>

                  {/* 1-Click Percentage Preset Pills */}
                  <div className="flex flex-wrap items-center justify-center sm:justify-end gap-1">
                    {[80, 90, 100, 110, 120, 130].map((preset) => {
                      const isActive = formReceiptFontScale === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleSelectPreset(preset)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold transition-all border ${isActive
                              ? 'bg-brand-orange text-white border-brand-orange shadow-sm'
                              : 'bg-bg-main text-text-muted border-border-light hover:text-text-main'
                            }`}
                        >
                          {preset}%
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* SIMULATED 80MM RECEIPT SLIP PREVIEW */}
                <div className="space-y-1.5">
                  <div className="flex justify-between items-center px-1">
                    <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider">
                      {t('simulated_receipt_preview') || 'Simulated 80mm Receipt Slip Preview'}:
                    </span>
                    <span className="text-[10px] font-mono font-bold text-brand-orange">
                      Scale: {formReceiptFontScale}%
                    </span>
                  </div>

                  <div className="w-full bg-white text-black p-4 rounded-2xl shadow-md border border-stone-300 font-mono transition-all mx-auto max-w-[320px] select-none">
                    {/* Header */}
                    <div className="text-center pb-2 border-b-2 border-dashed border-black">
                      <div style={{ fontSize: `${simulatedHeaderFont}px`, fontWeight: 900, letterSpacing: '1px' }}>
                        {(formVenueName || 'ZEMEN POS').toUpperCase()}
                      </div>
                      <div style={{ fontSize: `${simulatedSubFont}px`, color: '#444' }}>Asmara, Eritrea</div>
                    </div>

                    <div className="text-center py-1.5 border-b border-dashed border-black font-bold tracking-wider" style={{ fontSize: `${simulatedSubFont}px` }}>
                      *** CUSTOMER RECEIPT ***
                    </div>

                    {/* Metadata with Prominent Table # */}
                    <div className="py-2 border-b border-dashed border-black space-y-0.5" style={{ fontSize: `${simulatedSubFont}px` }}>
                      <div className="flex justify-between">
                        <span>Date:</span>
                        <span>2026-12-28 18:30</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Server:</span>
                        <span className="font-bold">@amanuel</span>
                      </div>
                      <div className="flex justify-between font-bold" style={{ fontSize: `${simulatedBaseFont}px` }}>
                        <span>Table #:</span>
                        <span>TABLE 4</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Payment:</span>
                        <span className="uppercase">CASH</span>
                      </div>
                    </div>

                    {/* Items Section */}
                    <div className="py-2 border-b border-dashed border-black space-y-2">
                      <div>
                        <div className="flex justify-between font-bold" style={{ fontSize: `${simulatedBaseFont}px` }}>
                          <span>2x Zigni Beef with Injera</span>
                          <span>360.00 Nfk</span>
                        </div>
                        <div style={{ fontSize: `${simulatedSubFont}px`, color: '#555', paddingLeft: '8px' }}>
                          @ 180.00 Nfk each
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between font-bold" style={{ fontSize: `${simulatedBaseFont}px` }}>
                          <span>3x Asmara Draft Beer (0.5L)</span>
                          <span>120.00 Nfk</span>
                        </div>
                        <div style={{ fontSize: `${simulatedSubFont}px`, color: '#555', paddingLeft: '8px' }}>
                          @ 40.00 Nfk each
                        </div>
                      </div>
                    </div>

                    {/* Total Box */}
                    <div className="py-2">
                      <div className="border-2 border-black p-1.5 my-1 flex justify-between font-black" style={{ fontSize: `${simulatedTotalFont}px` }}>
                        <span>TOTAL DUE:</span>
                        <span>480.00 Nfk</span>
                      </div>
                    </div>

                    {/* Footer */}
                    <div className="text-center border-t-2 border-dashed border-black pt-2 font-bold tracking-wider" style={{ fontSize: `${simulatedSubFont}px` }}>
                      <p className="m-0">{formFooterText || 'Thank you for dining with us!'}</p>
                      <p className="m-0 mt-0.5 font-bold">*** THANK YOU & COME AGAIN ***</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Operational Workflow Settings: Pay-as-you-go & KOT Prices */}
              <div className="p-4 bg-bg-main border border-border-light rounded-2xl space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-text-main flex items-center gap-2">
                  <CreditCard size={16} className="text-brand-orange" />
                  Order & Payment Workflow
                </h3>

                <div className="flex items-start gap-3 p-3 bg-surface border border-border-light rounded-xl">
                  <input
                    type="checkbox"
                    id="auto-settle-orders-toggle"
                    checked={formAutoSettle}
                    onChange={(e) => setFormAutoSettle(e.target.checked)}
                    className="w-5 h-5 accent-brand-orange cursor-pointer mt-0.5"
                  />
                  <div>
                    <label htmlFor="auto-settle-orders-toggle" className="text-xs font-bold text-text-main cursor-pointer block">
                      Pay-as-You-Go Mode (Instant Settlement on Order)
                    </label>
                    <p className="text-[11px] text-text-muted mt-0.5 leading-relaxed">
                      When enabled, waitstaff collect payment upfront when ordering. Orders are immediately marked paid, KOTs print with prices, tables remain seated, and the final consolidated bill is printed only when freeing the table.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 bg-surface border border-border-light rounded-xl">
                  <input
                    type="checkbox"
                    id="print-kot-price-toggle"
                    checked={formPrintKotPrice}
                    onChange={(e) => setFormPrintKotPrice(e.target.checked)}
                    className="w-5 h-5 accent-brand-orange cursor-pointer mt-0.5"
                  />
                  <div>
                    <label htmlFor="print-kot-price-toggle" className="text-xs font-bold text-text-main cursor-pointer block">
                      Print Item Prices and Round Total on Kitchen Tickets (KOT)
                    </label>
                    <p className="text-[11px] text-text-muted mt-0.5 leading-relaxed">
                      Prints item prices and total sum on KOTs so waitstaff immediately know how much to charge when delivering food and drinks.
                    </p>
                  </div>
                </div>
              </div>

              {/* Nigachi NC-TP300 Thermal Printer Configuration */}
              <div className="p-4 bg-bg-main border border-border-light rounded-2xl space-y-3">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <div className="flex items-center gap-2">
                    <Printer size={18} className="text-brand-orange shrink-0" />
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-text-main">
                        Front Desk Receipt Printer (Nigachi NC-TP300)
                      </h3>
                      <p className="text-[11px] text-text-muted">
                        Supports USB URI, CUPS queue name (e.g. POS-80), Windows name, or IP address.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={handleAutoDetectPrinters}
                      disabled={detecting}
                      className="flex-1 sm:flex-initial px-3 py-1.5 bg-surface hover:bg-stone-100 dark:hover:bg-stone-800 border border-border-light text-text-main rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-50"
                      title="Scan system for connected USB and CUPS thermal printers"
                    >
                      <Search size={12} className="text-brand-orange" />
                      {detecting ? 'Scanning...' : 'Detect Printers'}
                    </button>

                    <button
                      type="button"
                      onClick={handleTestPrint}
                      disabled={testPrintLoading}
                      className="flex-1 sm:flex-initial px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-50"
                      title="Send a test slip to verify hardware connection"
                    >
                      <Play size={12} className="fill-white" />
                      {testPrintLoading ? 'Testing...' : 'Test Print Slip'}
                    </button>
                  </div>
                </div>

                {detectedPrinters.length > 0 && (
                  <div className="p-2.5 bg-surface border border-brand-orange/30 rounded-xl space-y-1.5">
                    <span className="text-[10px] font-bold text-brand-orange uppercase tracking-wider block">
                      Found Connected Printer(s) - Click to Select:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {detectedPrinters.map((p, idx) => {
                        const isSelected = formPrinterTarget === p.target;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setFormPrinterTarget(p.target)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 transition-all border ${isSelected
                              ? 'bg-brand-orange text-white border-brand-orange shadow-sm'
                              : 'bg-bg-main text-text-main border-border-light hover:border-brand-orange/50'
                              }`}
                          >
                            {isSelected && <Check size={12} />}
                            <span>{p.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  placeholder="e.g. POS-80 or usb://Printer/POS-80?serial=00FCE8ACDFBD or 192.168.1.200:9100"
                  value={formPrinterTarget}
                  onChange={(e) => setFormPrinterTarget(e.target.value)}
                  className="w-full p-3 bg-surface border border-border-light rounded-xl outline-none focus:border-brand-orange font-mono text-xs text-text-main"
                />

                <div className="flex items-center gap-2.5 pt-1">
                  <input
                    type="checkbox"
                    id="auto-print-receipt-toggle"
                    checked={formAutoPrint}
                    onChange={(e) => setFormAutoPrint(e.target.checked)}
                    className="w-4 h-4 accent-brand-orange cursor-pointer"
                  />
                  <label htmlFor="auto-print-receipt-toggle" className="text-xs font-semibold text-text-main cursor-pointer">
                    Automatically print thermal receipt whenever a walk-in order or table is settled
                  </label>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                  {t('login_background') || 'Login Screen Wallpaper'}
                </label>
                <div className="flex items-center gap-4 p-4 bg-bg-main border border-dashed border-border-light rounded-2xl">
                  <div className="w-24 h-16 rounded-xl bg-stone-800 border border-border-light overflow-hidden flex items-center justify-center shrink-0 shadow-sm relative">
                    {bgPreview ? (
                      <img src={bgPreview} alt="Wallpaper Preview" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon size={24} className="text-stone-500" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <input
                      type="file"
                      accept="image/*"
                      id="settings-bg-upload"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <label
                      htmlFor="settings-bg-upload"
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface hover:bg-gray-100 dark:hover:bg-stone-800 text-xs font-bold border border-border-light cursor-pointer transition-colors text-text-main shadow-sm"
                    >
                      <Upload size={14} /> {t('upload_background') || 'Upload New Wallpaper'}
                    </label>
                    <p className="text-[11px] text-text-muted mt-1 truncate">
                      {newBgFile ? newBgFile.name : 'Upload high-resolution landscape photo for the login screen.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={venueLoading}
                  className="px-6 py-3.5 bg-brand-orange hover:bg-brand-orange-hover text-white rounded-xl font-bold flex items-center gap-2 shadow-md shadow-brand-orange/20 transition-all active:scale-95 text-xs disabled:opacity-50"
                >
                  <Save size={16} /> {venueLoading ? 'Saving...' : (t('save_settings') || 'Save Venue Settings')}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* SECTION 2: PERSONAL PIN CHANGE (ALL LOGGED-IN STAFF) */}
        <div className="bg-surface p-6 sm:p-8 rounded-[2.5rem] shadow-sm border border-border-light">
          <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-light">
            <div className="w-12 h-12 bg-brand-orange-light text-brand-orange rounded-2xl flex items-center justify-center shrink-0 border border-brand-orange/20">
              <KeyRound size={24} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-text-main">{t('change_pin')}</h2>
              <p className="text-text-muted text-xs mt-0.5">{t('change_pin_desc')}</p>
            </div>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-4 max-w-md mx-auto">
            <div>
              <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                {t('new_pin')}
              </label>
              <input
                type="password"
                maxLength="4"
                pattern="\d{4}"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className="w-full p-3.5 bg-bg-main border-2 border-border-light rounded-2xl outline-none focus:border-brand-orange tracking-[1em] text-center font-bold text-xl text-text-main shadow-inner transition-colors"
                required
              />
            </div>

            <div>
              <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                {t('confirm_new_pin')}
              </label>
              <input
                type="password"
                maxLength="4"
                pattern="\d{4}"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
                className="w-full p-3.5 bg-bg-main border-2 border-border-light rounded-2xl outline-none focus:border-brand-orange tracking-[1em] text-center font-bold text-xl text-text-main shadow-inner transition-colors"
                required
              />
            </div>

            <button
              type="submit"
              disabled={pinLoading}
              className="w-full bg-brand-orange hover:bg-brand-orange-hover text-white py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-all active:scale-95 shadow-md mt-4 text-xs disabled:opacity-50"
            >
              <CheckCircle2 size={16} /> {pinLoading ? 'Updating...' : t('update_pin')}
            </button>
          </form>
        </div>

      </div>
    </div>
  );
}