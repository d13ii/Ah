import React, { useMemo, useState } from 'react';
import {
  Edit3,
  Plus,
  Printer,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  REPAIR_STATUS_LABELS,
  RepairPartItem,
  RepairStatus,
  RepairTicket,
  convertFromBase,
  convertToBase,
  formatMoney,
  parseArabicNumber,
  timestampToDate,
} from '../types/erp';
import { PrintableInvoiceModal } from './PrintableInvoiceModal';
import { BackToHomeButton } from './BackToHomeButton';

interface RepairsViewProps {
  onBack: () => void;
}

export const RepairsView: React.FC<RepairsViewProps> = ({ onBack }) => {
  const { profile, hasPermission } = useAuth();
  const {
    settings,
    activeCurrency,
    products,
    customers,
    repairs,
    saveRepair,
    saveCustomer,
  } = useData();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | RepairStatus>('all');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<RepairTicket | null>(null);
  const [printableRepair, setPrintableRepair] = useState<RepairTicket | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form states
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deviceBrand, setDeviceBrand] = useState('Apple');
  const [deviceModel, setDeviceModel] = useState('');
  const [imei, setImei] = useState('');
  const [passcode, setPasscode] = useState('');
  const [issueDescription, setIssueDescription] = useState('');
  const [diagnosisNotes, setDiagnosisNotes] = useState('');
  const [status, setStatus] = useState<RepairStatus>('received');
  const [currency, setCurrency] = useState(activeCurrency);
  const [partsUsed, setPartsUsed] = useState<RepairPartItem[]>([]);
  const [laborFeeInput, setLaborFeeInput] = useState('0');
  const [depositInput, setDepositInput] = useState('0');
  const [selectedPartId, setSelectedPartId] = useState('');

  const canManage = hasPermission('repairs_manage');
  const sparePartProducts = useMemo(
    () => products.filter((p) => p.category === 'parts' || p.category === 'accessories'),
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return repairs.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.ticketNumber.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.customerPhone.toLowerCase().includes(q) ||
        r.deviceModel.toLowerCase().includes(q) ||
        r.imei.toLowerCase().includes(q)
      );
    });
  }, [repairs, search, statusFilter]);

  const openCreate = () => {
    setFormError(null);
    setEditing(null);
    setCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setDeviceBrand('Apple');
    setDeviceModel('');
    setImei('');
    setPasscode('');
    setIssueDescription('');
    setDiagnosisNotes('');
    setStatus('received');
    setCurrency(activeCurrency);
    setPartsUsed([]);
    setLaborFeeInput('0');
    setDepositInput('0');
    setSelectedPartId(sparePartProducts[0]?.id || '');
    setShowModal(true);
  };

  const openEdit = (ticket: RepairTicket) => {
    setFormError(null);
    setEditing(ticket);
    setCustomerId(ticket.customerId);
    setCustomerName(ticket.customerName);
    setCustomerPhone(ticket.customerPhone);
    setDeviceBrand(ticket.deviceBrand);
    setDeviceModel(ticket.deviceModel);
    setImei(ticket.imei);
    setPasscode(ticket.passcode);
    setIssueDescription(ticket.issueDescription);
    setDiagnosisNotes(ticket.diagnosisNotes);
    setStatus(ticket.status);
    setCurrency(ticket.currency);
    setPartsUsed(ticket.partsUsed);
    setLaborFeeInput(String(convertFromBase(ticket.laborFeeBase, ticket.currency, settings.currencies)));
    setDepositInput(String(convertFromBase(ticket.depositBase, ticket.currency, settings.currencies)));
    setSelectedPartId(sparePartProducts[0]?.id || '');
    setShowModal(true);
  };

  const handleSelectCustomer = (id: string) => {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (c) {
      setCustomerName(c.name);
      setCustomerPhone(c.phone);
    }
  };

  const handleAddPart = () => {
    const prod = products.find((p) => p.id === selectedPartId);
    if (!prod || prod.stock <= 0) return;
    setPartsUsed((prev) => {
      const idx = prev.findIndex((x) => x.productId === prod.id);
      if (idx >= 0) {
        return prev.map((x, i) => (i === idx ? { ...x, qty: x.qty + 1 } : x));
      }
      return [
        ...prev,
        {
          productId: prod.id,
          name: prod.name,
          qty: 1,
          costPriceBase: prod.costPrice,
          salePriceBase: prod.salePrice,
        },
      ];
    });
  };

  const handleRemovePart = (prodId: string) => {
    setPartsUsed((prev) => prev.filter((p) => p.productId !== prodId));
  };

  const partsCostBase = useMemo(
    () => partsUsed.reduce((sum, p) => sum + p.costPriceBase * p.qty, 0),
    [partsUsed]
  );

  const partsSaleBase = useMemo(
    () => partsUsed.reduce((sum, p) => sum + p.salePriceBase * p.qty, 0),
    [partsUsed]
  );

  const laborFeeBase = useMemo(
    () => convertToBase(Math.max(0, parseArabicNumber(laborFeeInput) || 0), currency, settings.currencies),
    [laborFeeInput, currency, settings.currencies]
  );

  const depositBase = useMemo(
    () => convertToBase(Math.max(0, parseArabicNumber(depositInput) || 0), currency, settings.currencies),
    [depositInput, currency, settings.currencies]
  );

  const totalBase = Number((partsSaleBase + laborFeeBase).toFixed(2));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || saving) return;
    setSaving(true);
    setFormError(null);
    try {
      let resolvedCustomerId = customerId;
      if (!resolvedCustomerId && customerName.trim() && customerPhone.trim()) {
        resolvedCustomerId = await saveCustomer({
          name: customerName,
          phone: customerPhone,
          email: '',
          address: '',
          notes: 'أضيف من قسم الصيانة',
          totalSpentBase: 0,
          balanceBase: 0,
        });
      }

      const currObj = settings.currencies.find((c) => c.code === currency) || settings.currencies[0];

      const saved = await saveRepair(
        {
          ticketNumber: editing?.ticketNumber || `REP-${Date.now().toString().slice(-6)}`,
          customerId: resolvedCustomerId,
          customerName,
          customerPhone,
          deviceBrand,
          deviceModel,
          imei,
          passcode,
          issueDescription,
          diagnosisNotes,
          status,
          currency,
          exchangeRate: currObj.rateToBase || 1,
          partsUsed,
          partsCostBase,
          laborFeeBase,
          totalBase,
          depositBase,
          technicianId: profile?.uid || '',
          technicianName: profile?.displayName || 'فني',
        },
        editing || undefined
      );

      setShowModal(false);
      if (!editing) {
        setPrintableRepair(saved);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر حفظ تذكرة الصيانة');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <BackToHomeButton onBack={onBack} />

        {canManage && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] text-xs font-bold transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>استلام جهاز للصيانة</span>
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[240px] max-w-md">
          <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم التذكرة، العميل، الموديل، أو IMEI..."
            className="w-full pr-10 pl-4 py-2.5 rounded-xl border border-[#E6DFCE] dark:border-[#D4AF37]/25 bg-white dark:bg-[#111115] text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'received', 'diagnosing', 'waiting_parts', 'repairing', 'ready', 'delivered'] as const).map(
            (st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#09090B] text-white dark:bg-[#D4AF37] dark:text-[#09090B]'
                    : 'border border-[#E6DFCE] dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {st === 'all' ? 'الكل' : REPAIR_STATUS_LABELS[st]}
              </button>
            )
          )}
        </div>
      </div>

      {/* Tickets Grid */}
      {filtered.length === 0 ? (
        <div className="border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115] rounded-2xl p-12 text-center text-sm text-zinc-500">
          لا توجد تذاكر صيانة مطابقة للعرض.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((ticket) => {
            const isTerminal = ticket.status === 'delivered' || ticket.status === 'cancelled';
            const canEditTicket =
              canManage && (!isTerminal || profile?.role === 'admin');
            return (
              <div
                key={ticket.id}
                className="border border-[#E6DFCE] dark:border-[#D4AF37]/20 bg-white dark:bg-[#111115] rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono-num font-bold text-[#B8860B] dark:text-[#D4AF37] inline-flex items-center gap-1">
                      <Wrench className="w-3.5 h-3.5" />
                      {ticket.ticketNumber}
                    </span>
                    <span className="font-semibold">
                      {REPAIR_STATUS_LABELS[ticket.status]}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold">
                      {ticket.deviceBrand} {ticket.deviceModel}
                    </h3>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">
                      {ticket.customerName} · <span className="font-mono-num">{ticket.customerPhone}</span>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-700 dark:text-zinc-300 line-clamp-2 leading-relaxed">
                    {ticket.issueDescription}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#E6DFCE]/70 dark:border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-500">
                      {timestampToDate(ticket.createdAt).toLocaleDateString('en-GB')}
                    </span>
                    <span className="font-mono-num font-bold text-sm text-[#B8860B] dark:text-[#D4AF37]">
                      {formatMoney(ticket.totalBase, ticket.currency, settings.currencies)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setPrintableRepair(ticket)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 hover:border-[#D4AF37] text-xs font-semibold cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>طباعة الإيصال</span>
                    </button>
                    {canEditTicket && (
                      <button
                        onClick={() => openEdit(ticket)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#D4AF37]/15 text-[#B8860B] dark:text-[#D4AF37] hover:bg-[#D4AF37]/25 text-xs font-bold cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>تحديث / قطع غيار</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Repair Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-2xl border border-[#E6DFCE] dark:border-[#D4AF37]/30 bg-white dark:bg-[#111115] p-6 space-y-5 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6DFCE] dark:border-zinc-800">
              <h2 className="text-lg font-bold font-display">
                {editing ? `تحديث تذكرة الصيانة #${editing.ticketNumber}` : 'استلام جهاز صيانة جديد'}
              </h2>
              <button onClick={() => setShowModal(false)} className="p-1.5 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              {!editing && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">اختيار عميل مسجل (أو أدخل بياناته أدناه)</label>
                  <select
                    value={customerId}
                    onChange={(e) => handleSelectCustomer(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                  >
                    <option value="">عميل جديد</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} — {c.phone}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">اسم العميل *</label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editing)}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">رقم الجوال *</label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editing)}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">الشركة المصنعة *</label>
                <input
                  type="text"
                  required
                  value={deviceBrand}
                  onChange={(e) => setDeviceBrand(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">موديل الجهاز *</label>
                <input
                  type="text"
                  required
                  value={deviceModel}
                  onChange={(e) => setDeviceModel(e.target.value)}
                  placeholder="مثال: iPhone 15 Pro Max"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">IMEI / السيريال</label>
                <input
                  type="text"
                  value={imei}
                  onChange={(e) => setImei(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">رمز القفل (اختياري)</label>
                <input
                  type="text"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">وصف العطل *</label>
                <textarea
                  required
                  rows={2}
                  value={issueDescription}
                  onChange={(e) => setIssueDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">تقرير الفحص الفني</label>
                <textarea
                  rows={2}
                  value={diagnosisNotes}
                  onChange={(e) => setDiagnosisNotes(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">مرحلة الصيانة</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as RepairStatus)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                >
                  {(Object.keys(REPAIR_STATUS_LABELS) as RepairStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {REPAIR_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">العملة</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B]"
                >
                  {settings.currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.nameAr}
                    </option>
                  ))}
                </select>
              </div>

              {/* Spare Parts Selection */}
              <div className="sm:col-span-2 p-4 rounded-xl border border-[#E6DFCE] dark:border-zinc-800 bg-[#FAF8F4] dark:bg-[#09090B] space-y-3">
                <div className="text-xs font-bold">ربط قطع الغيار من المخزون</div>
                <div className="flex gap-2">
                  <select
                    value={selectedPartId}
                    onChange={(e) => setSelectedPartId(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg border border-[#E6DFCE] dark:border-zinc-700 bg-white dark:bg-[#111115] text-xs"
                  >
                    <option value="">اختر قطعة غيار...</option>
                    {sparePartProducts.map((p) => (
                      <option key={p.id} value={p.id} disabled={p.stock <= 0}>
                        {p.name} (متاح: {p.stock}) — {formatMoney(p.salePrice, currency, settings.currencies)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddPart}
                    className="px-4 py-2 rounded-lg bg-[#D4AF37] text-[#09090B] text-xs font-bold shrink-0 cursor-pointer"
                  >
                    إضافة قطعة
                  </button>
                </div>

                {partsUsed.length > 0 && (
                  <div className="space-y-1.5">
                    {partsUsed.map((part) => (
                      <div key={part.productId} className="flex items-center justify-between text-xs py-1">
                        <span>
                          {part.name} × <strong className="font-mono-num">{part.qty}</strong>
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="font-mono-num font-semibold">
                            {formatMoney(part.salePriceBase * part.qty, currency, settings.currencies)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemovePart(part.productId)}
                            className="text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">أجرة اليد / الصيانة ({currency})</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={laborFeeInput}
                  onChange={(e) => setLaborFeeInput(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">العربون / المدفوع مقدماً ({currency})</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={depositInput}
                  onChange={(e) => setDepositInput(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 bg-[#FAF8F4] dark:bg-[#09090B] font-mono-num"
                />
              </div>

              {formError && (
                <div className="sm:col-span-2 p-3 rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div className="sm:col-span-2 flex items-center justify-between pt-3 border-t border-[#E6DFCE] dark:border-zinc-800">
                <div className="text-sm font-bold">
                  الإجمالي:{' '}
                  <span className="font-mono-num text-[#B8860B] dark:text-[#D4AF37]">
                    {formatMoney(totalBase, currency, settings.currencies)}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 rounded-xl border border-[#E6DFCE] dark:border-zinc-700 text-xs font-semibold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-[#09090B] text-xs font-bold cursor-pointer"
                  >
                    {saving ? 'جاري الحفظ...' : 'حفظ التذكرة'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {printableRepair && (
        <PrintableInvoiceModal
          repair={printableRepair}
          onClose={() => setPrintableRepair(null)}
        />
      )}
    </div>
  );
};
