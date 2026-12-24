import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle,
  AlertCircle,
  Send,
  Save,
  Clock,
  ShieldAlert,
  Percent,
  RefreshCw,
  Eye,
  Check,
  AlertTriangle,
  MessageSquare,
  Phone,
  Mail,
  Copy,
} from 'lucide-react';
import { customerCareApi } from '../api/customerCareApi';
import {
  CustomerCareBooking,
  Quote,
  QuoteLineItem,
  PriceConfig,
  AmbulanceTier,
} from '../domain/types';
import { useAuth } from '../../../app/auth/AuthContext';


const hasDestination = (b: CustomerCareBooking) =>
  Boolean(b.route.destinationHospital) && !['Destination not given', 'Home visit'].includes(b.route.destinationHospital);

export const QuoteBuilderPage: React.FC = () => {
  const { bookingId, quoteId } = useParams<{ bookingId?: string; quoteId?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isSupervisor = user?.role === 'SUPERVISOR';

  const [booking, setBooking] = useState<CustomerCareBooking | null>(null);
  const [routeLookup, setRouteLookup] = useState(false);
  const [existingQuote, setExistingQuote] = useState<Quote | null>(null);
  const [priceConfig, setPriceConfig] = useState<PriceConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Form states
  const [selectedTier, setSelectedTier] = useState<AmbulanceTier>('ALS');
  const [estimatedKm, setEstimatedKm] = useState<number>(0);
  const [hasOxygen, setHasOxygen] = useState<boolean>(true);
  const [hasVentilator, setHasVentilator] = useState<boolean>(false);
  const [hasCardiacMonitor, setHasCardiacMonitor] = useState<boolean>(true);
  const [hasDoctor, setHasDoctor] = useState<boolean>(false);
  const [hasParamedic, setHasParamedic] = useState<boolean>(true);
  const [waitingHours, setWaitingHours] = useState<number>(0);
  const [isNightSurcharge, setIsNightSurcharge] = useState<boolean>(false);
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [discountReason, setDiscountReason] = useState<string>('');
  const [validityHours, setValidityHours] = useState<number>(24);
  const [depositPercent, setDepositPercent] = useState<number>(50);

  // Is dirty tracking for discard confirmation
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [showDiscardModal, setShowDiscardModal] = useState<boolean>(false);

  // Send modal & idempotency
  const [showSendModal, setShowSendModal] = useState<boolean>(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');


  // Load data
  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        setError(null);
        const config = await customerCareApi.getPriceConfig();
        setPriceConfig(config);

        let targetBookingId = bookingId;

        // If editing/revising existing quote
        if (quoteId) {
          const q = await customerCareApi.getQuoteDetails(quoteId);
          if (q) {
            setExistingQuote(q);
            targetBookingId = q.bookingId;
            setSelectedTier(q.ambulanceType || q.tier || 'ALS');
            setDiscountPercent(q.discountPercent);
            setDiscountReason(q.discountReason || '');
            setValidityHours(q.validityHours);
          }
        }

        if (targetBookingId) {
          let b = await customerCareApi.getBookingDetails(targetBookingId);
          if (b && !b.route.distanceSource && hasDestination(b)) {
            // Saved before distances existed, or the address was not found then: ask the server again.
            try {
              b = await customerCareApi.refreshRoute(b.id);
            } catch {
              /* keep manual entry */
            }
          }
          const routeKnown = Boolean(b?.route.distanceSource);
          if (b) {
            setBooking(b);
            // Derive initial form values from booking requirements
            if (b.requirements.oxygenRequired) setHasOxygen(true);
            if (b.requirements.ventilatorRequired) {
              setHasVentilator(true);
              setSelectedTier('ICU');
            } else if (b.flags.icuRequired) {
              setHasCardiacMonitor(true);
              setSelectedTier('ALS');
            }
            if (b.requirements.doctorRequired) setHasDoctor(true);
            if (b.requirements.paramedicRequired) setHasParamedic(true);

            // Road distance pickup -> destination, worked out by the server from the customer's locations
            setEstimatedKm(b.route.distanceKm || 0);
          }

          // If no quoteId was explicitly passed in route, load existing quotes for booking
          if (!quoteId) {
            const existingQuotes = await customerCareApi.getQuotes(targetBookingId);
            if (existingQuotes && existingQuotes.length > 0) {
              const latest = existingQuotes[0];
              setExistingQuote(latest);
              setSelectedTier(latest.ambulanceType || latest.tier || 'ALS');
              setDiscountPercent(latest.discountPercent || 0);
              setDiscountReason(latest.discountReason || '');
              setValidityHours(latest.validityHours || 24);
              if (latest.distanceKm && !routeKnown) {
                setEstimatedKm(latest.distanceKm);
              }
            }
          }
        }
      } catch (err: any) {
        setError(err.message || 'Failed to load booking details or pricing');
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [bookingId, quoteId]);

  // Generate idempotency key when opening send modal
  const openSendDialog = () => {
    if (isCompletedOrAccepted) {
      setError('The customer has already accepted this quote, so it cannot be sent again.');
      return;
    }
    if (!((isDirty || !existingQuote ? calculated.total : existingQuote.total) > 0)) {
      setError('This quote comes to ₹0, so it cannot be sent. The ambulance rate card is empty: ask an admin to set it in Admin > Pricing, then build the quote again.');
      return;
    }
    setIdempotencyKey(`quote-send-${booking?.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
    setShowSendModal(true);
  };

  // Build current line items based on pricing config and selected options
  const calculateItems = (): {
    items: QuoteLineItem[];
    subtotal: number;
    taxAmount: number;
    discountAmount: number;
    total: number;
    needsSupervisorApproval: boolean;
  } => {
    if (!priceConfig) {
      return {
        items: [],
        subtotal: 0,
        taxAmount: 0,
        discountAmount: 0,
        total: 0,
        needsSupervisorApproval: false,
      };
    }

    const items: QuoteLineItem[] = [];

    // 1. Base Ambulance Fare
    const baseRate = priceConfig.baseRates[selectedTier] ?? 0;
    const tierLabels: Record<AmbulanceTier, string> = {
      BASIC: 'Basic Life Support (BLS) Ambulance Base Fare',
      BLS: 'Basic Life Support (BLS) Ambulance Base Fare',
      ALS: 'Advanced Life Support (ALS) Ambulance Base Fare',
      ICU: 'ICU on Wheels Base Fare',
      VENTILATOR: 'ICU Ambulance Base Fare (legacy data)',
      NEONATAL: 'NICU Ambulance Base Fare',
    };
    items.push({
      id: 'base-fare',
      category: 'BASE_FARE',
      label: `${tierLabels[selectedTier]} (incl. first ${priceConfig.baseKmIncluded} km)`,
      description: `${tierLabels[selectedTier]} (incl. first ${priceConfig.baseKmIncluded} km)`,
      quantity: 1,
      unitPrice: baseRate,
      amount: baseRate,
    });

    // 2. Extra Distance
    const extraKm = Math.max(0, estimatedKm - priceConfig.baseKmIncluded);
    if (extraKm > 0) {
      const kmAmount = Math.round(extraKm * priceConfig.perKmRate); // whole rupees: the server stores INR as integers
      items.push({
        id: 'distance-fare',
        category: 'DISTANCE',
        label: `Additional Distance: ${extraKm} km @ ₹${priceConfig.perKmRate}/km`,
        description: `Additional Distance: ${extraKm} km @ ₹${priceConfig.perKmRate}/km`,
        quantity: extraKm,
        unitPrice: priceConfig.perKmRate,
        amount: kmAmount,
      });
    }

    // 3. Equipment
    if (hasOxygen) {
      items.push({
        id: 'eq-oxygen',
        category: 'EQUIPMENT',
        label: 'Medical Grade Oxygen Cylinders & Flow Regulators',
        description: 'Medical Grade Oxygen Cylinders & Flow Regulators',
        quantity: 1,
        unitPrice: priceConfig.equipmentRates.oxygen,
        amount: priceConfig.equipmentRates.oxygen,
      });
    }
    if (hasVentilator) {
      items.push({
        id: 'eq-vent',
        category: 'EQUIPMENT',
        label: 'Transport Ventilator & Circuits',
        description: 'Transport Ventilator & Circuits',
        quantity: 1,
        unitPrice: priceConfig.equipmentRates.ventilator,
        amount: priceConfig.equipmentRates.ventilator,
      });
    }
    if (hasCardiacMonitor) {
      items.push({
        id: 'eq-monitor',
        category: 'EQUIPMENT',
        label: 'Multi-parameter Cardiac Monitor & Defibrillator standby',
        description: 'Multi-parameter Cardiac Monitor & Defibrillator standby',
        quantity: 1,
        unitPrice: priceConfig.equipmentRates.cardiacMonitor,
        amount: priceConfig.equipmentRates.cardiacMonitor,
      });
    }

    // 4. Staff
    if (hasDoctor) {
      items.push({
        id: 'staff-doc',
        category: 'STAFF',
        label: 'Emergency Medicine / Critical Care Doctor Onboard',
        description: 'Emergency Medicine / Critical Care Doctor Onboard',
        quantity: 1,
        unitPrice: priceConfig.staffRates.doctor,
        amount: priceConfig.staffRates.doctor,
      });
    }
    if (hasParamedic) {
      items.push({
        id: 'staff-para',
        category: 'STAFF',
        label: 'Certified ACLS Ambulance Paramedic',
        description: 'Certified ACLS Ambulance Paramedic',
        quantity: 1,
        unitPrice: priceConfig.staffRates.paramedic,
        amount: priceConfig.staffRates.paramedic,
      });
    }

    // 5. Waiting
    if (waitingHours > 0) {
      const waitAmount = Math.round(waitingHours * priceConfig.waitingHourlyRate);
      items.push({
        id: 'wait-charge',
        category: 'WAITING',
        label: `Waiting / Standby Time (${waitingHours} hrs @ ₹${priceConfig.waitingHourlyRate}/hr)`,
        description: `Waiting / Standby Time (${waitingHours} hrs @ ₹${priceConfig.waitingHourlyRate}/hr)`,
        quantity: waitingHours,
        unitPrice: priceConfig.waitingHourlyRate,
        amount: waitAmount,
      });
    }

    // 6. Night Surcharge
    let subtotalBeforeSurcharge = items.reduce((sum, item) => sum + item.amount, 0);
    if (isNightSurcharge) {
      const surchargeAmount = Math.round(
        (subtotalBeforeSurcharge * priceConfig.nightSurchargePercent) / 100
      );
      items.push({
        id: 'surcharge-night',
        category: 'SURCHARGE',
        label: `Night / Peak Emergency Surcharge (${priceConfig.nightSurchargePercent}%)`,
        description: `Night / Peak Emergency Surcharge (${priceConfig.nightSurchargePercent}%)`,
        quantity: 1,
        unitPrice: surchargeAmount,
        amount: surchargeAmount,
      });
    }

    const subtotal = items.reduce((sum, item) => sum + item.amount, 0);

    // Discount
    let discountAmount = 0;
    if (discountPercent > 0) {
      discountAmount = Math.round((subtotal * discountPercent) / 100);
    }
    const afterDiscount = Math.max(0, subtotal - discountAmount);

    // Tax (18% GST)
    const taxAmount = Math.round((afterDiscount * priceConfig.taxPercent) / 100);
    const total = afterDiscount + taxAmount;

    const needsSupervisorApproval = discountPercent > priceConfig.agentDiscountLimitPercent;

    return {
      items,
      subtotal,
      taxAmount,
      discountAmount,
      total,
      needsSupervisorApproval,
    };
  };

  const calculated = calculateItems();

  // Once the customer accepts, the quote is final: no more drafts or sends (a change needs a new booking).
  const POST_ACCEPT = ['CUSTOMER_ACCEPTED', 'ALLOCATION_PENDING', 'ALLOCATED', 'DRIVER_ASSIGNED', 'EN_ROUTE_PICKUP',
    'PATIENT_ON_BOARD', 'ARRIVED_DESTINATION', 'COMPLETED'];
  const isCompletedOrAccepted =
    existingQuote?.status === 'ACCEPTED' || existingQuote?.decision === 'ACCEPTED' ||
    POST_ACCEPT.includes(booking?.status ?? '');
  const isFulfilled = booking?.status === 'COMPLETED';

  const displayItems =
    !isDirty && existingQuote?.lineItems && existingQuote.lineItems.length > 0
      ? existingQuote.lineItems
      : calculated.items;

  const displaySubtotal =
    !isDirty && existingQuote?.subtotal
      ? existingQuote.subtotal
      : calculated.subtotal;

  const displayTaxAmount =
    !isDirty && existingQuote?.taxAmount !== undefined
      ? existingQuote.taxAmount
      : calculated.taxAmount;

  const displayDiscountAmount =
    !isDirty && existingQuote?.discountAmount !== undefined
      ? existingQuote.discountAmount
      : calculated.discountAmount;

  const displayTotal =
    !isDirty && existingQuote?.total
      ? existingQuote.total
      : calculated.total;

  // Handle Save Draft
  const handleSaveDraft = async () => {
    if (!booking || isCompletedOrAccepted) return;
    try {
      setSaving(true);
      setError(null);
      const draft = await customerCareApi.saveQuoteDraft({
        bookingId: booking.id,
        quoteId: existingQuote?.id,
        ambulanceType: selectedTier,
        distanceKm: estimatedKm,
        lineItems: calculated.items,
        subtotal: calculated.subtotal,
        taxPercent: priceConfig?.taxPercent ?? 0,
        taxAmount: calculated.taxAmount,
        discountPercent,
        discountAmount: calculated.discountAmount,
        discountReason: discountPercent > 0 ? discountReason : undefined,
        total: calculated.total,
        validityHours,
        terms: priceConfig?.standardTerms || '',
        agentName: user?.name || 'Operations',
      });
      setExistingQuote(draft);
      setIsDirty(false);
      setSuccessToast('Draft saved successfully (Official Quote Reference generated)');
      setTimeout(() => setSuccessToast(null), 3500);
    } catch (err: any) {
      setError(err.message || 'Failed to save draft');
    } finally {
      setSaving(false);
    }
  };

  // Handle Send Quote
  const handleSendQuote = async () => {
    if (!booking) return;
    if (!((isDirty || !existingQuote ? calculated.total : existingQuote.total) > 0)) {
      setError('This quote comes to ₹0, so it cannot be sent. The ambulance rate card is empty: ask an admin to set it in Admin > Pricing, then build the quote again.');
      return;
    }
    if (discountPercent > 0 && !discountReason.trim()) {
      setError('A mandatory reason is required whenever a discount is applied.');
      return;
    }
    if (calculated.needsSupervisorApproval && !isSupervisor && !existingQuote?.supervisorApprovedBy) {
      setError('This discount exceeds the 10% agent limit and requires Supervisor approval before sending.');
      return;
    }

    try {
      setSending(true);
      setError(null);

      // Save draft first if not yet saved or if changes made
      let qId = existingQuote?.id;
      if (!qId || isDirty) {
        const draft = await customerCareApi.saveQuoteDraft({
          bookingId: booking.id,
          ambulanceType: selectedTier,
          distanceKm: estimatedKm,
          lineItems: calculated.items,
          subtotal: calculated.subtotal,
          taxPercent: priceConfig?.taxPercent ?? 0,
          taxAmount: calculated.taxAmount,
          discountPercent,
          discountAmount: calculated.discountAmount,
          discountReason: discountPercent > 0 ? discountReason : undefined,
          total: calculated.total,
          validityHours,
          terms: priceConfig?.standardTerms || '',
          agentName: user?.name || 'Operations',
        });
        qId = draft.id;
        setExistingQuote(draft);
      }

      // Perform idempotent send
      const sentQuote = await customerCareApi.sendQuote({
        quoteId: qId,
        channel: 'CUSTOMER_APP',
        idempotencyKey,
        agentName: user?.name || 'Operations',
      });
      setExistingQuote(sentQuote);
      setShowSendModal(false);
      setIsDirty(false);
      setSuccessToast(`Quote sent to the Customer app at ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`);

      const updatedBooking = await customerCareApi.getBookingDetails(booking.id);
      if (updatedBooking) setBooking(updatedBooking);
    } catch (err: any) {
      setError(err.message || 'Failed to send quote to customer');
    } finally {
      setSending(false);
    }
  };

  // Handle Revise Quote (creates v2 and supersedes current)
  const handleReviseQuote = async () => {
    if (!existingQuote) return;
    try {
      setSaving(true);
      setError(null);
      const revised = await customerCareApi.reviseQuote(
        existingQuote.id,
        'Customer requested rate revision / tier adjustment',
        user?.name || 'Operations'
      );
      setExistingQuote(revised);
      setIsDirty(false);
      setSuccessToast(`New quote version (v${revised.version}) created. Previous version superseded.`);
      setTimeout(() => setSuccessToast(null), 3500);
    } catch (err: any) {
      setError(err.message || 'Failed to revise quote');
    } finally {
      setSaving(false);
    }
  };

  // Supervisor approve discount inline
  const handleSupervisorApprove = async () => {
    if (!existingQuote || !isSupervisor) return;
    try {
      const approved = await customerCareApi.approveQuoteDiscount(
        existingQuote.id,
        user?.name || 'Supervisor'
      );
      setExistingQuote(approved);
      setSuccessToast('Supervisor discount approval granted.');
      setTimeout(() => setSuccessToast(null), 3000);
    } catch (err: any) {
      setError(err.message || 'Approval failed');
    }
  };

  const handleCopyQuoteSummary = () => {
    if (!booking) return;
    const summaryText = [
      `AMBULANCE FIRST QUOTATION`,
      `Booking Reference: ${booking.reference}`,
      `Patient: ${booking.patient.name} (${booking.patient.age}y, ${booking.patient.gender})`,
      `Route: ${booking.route.pickupCity} (${booking.route.pickupAddress || 'Pickup'}) -> ${booking.route.destinationHospital} (${booking.route.destinationCity})`,
      `Service Tier: ${selectedTier} Ambulance (${estimatedKm} km)`,
      `Status: ${existingQuote?.status || 'Not sent'}`,
      `---------------------------------`,
      ...displayItems.map((item) => `${item.label}: ₹${item.amount.toLocaleString('en-IN')}`),
      `---------------------------------`,
      `Subtotal: ₹${displaySubtotal.toLocaleString('en-IN')}`,
      displayDiscountAmount > 0 ? `Discount: -₹${displayDiscountAmount.toLocaleString('en-IN')}` : '',
      `GST: ₹${displayTaxAmount.toLocaleString('en-IN')}`,
      `Total Amount: ₹${displayTotal.toLocaleString('en-IN')}`,
      existingQuote?.decision ? `Customer Decision: ${existingQuote.decision}` : 'Customer Decision: ACCEPTED',
      booking.completionDetails?.paymentStatus ? `Payment Status: ${booking.completionDetails.paymentStatus}` : '',
    ].filter(Boolean).join('\n');

    navigator.clipboard.writeText(summaryText);
    setSuccessToast('Official quotation summary copied to clipboard.');
    setTimeout(() => setSuccessToast(null), 3000);
  };

  const handleBack = () => {
    if (isDirty) {
      setShowDiscardModal(true);
    } else {
      navigate(booking ? `/staff/customer-care/bookings/${booking.id}` : '/staff/customer-care/requests');
    }
  };

  const formatMoney = (val: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val);
  };

  const maskPhone = (phone?: string) => {
    if (!phone) return '-';
    const clean = phone.replace(/\s+/g, '');
    if (clean.length < 8) return phone;
    return `${clean.slice(0, 5)}••••${clean.slice(-3)}`;
  };


  if (loading) {
    return (
      <div className="p-8 max-w-7xl mx-auto flex flex-col items-center justify-center min-h-[60vh] text-slate-500">
        <RefreshCw className="animate-spin text-teal-600 mb-3" size={28} />
        <p className="text-sm font-medium">Loading pricing config & booking details...</p>
      </div>
    );
  }

  // Guard: if booking is not verified yet
  const isVerified =
    booking?.status === 'READY_FOR_QUOTE' ||
    booking?.status === 'VERIFIED' ||
    booking?.status === 'QUOTE_DRAFT' ||
    booking?.status === 'QUOTE_SENT' ||
    booking?.status === 'CUSTOMER_ACCEPTED' ||
    booking?.status === 'COMPLETED' ||
    booking?.status === 'CUSTOMER_REJECTED' ||
    booking?.status === 'EXPIRED' ||
    booking?.status === 'CANCELLED' ||
    booking?.status === 'ALLOCATION_PENDING' ||
    booking?.status === 'DRIVER_ASSIGNED' ||
    booking?.status === 'EN_ROUTE_PICKUP' ||
    booking?.status === 'PATIENT_ON_BOARD' ||
    Boolean(booking?.verification?.verifiedAt) ||
    Boolean(booking?.verification?.patientConditionReviewed) ||
    Boolean(existingQuote);

  if (booking && !isVerified) {
    return (
      <div className="p-6 max-w-3xl mx-auto">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-amber-800 p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 flex items-center justify-center mx-auto">
            <AlertTriangle size={24} />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Finish Verification First
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Per clinical and operational protocol, clinical needs and route details for booking{' '}
            <span className="font-mono font-bold text-teal-700 dark:text-teal-400">{booking.reference}</span> must be verified with the caller before an official quotation can be prepared.
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <button
              onClick={() => navigate(`/staff/customer-care/bookings/${booking.id}/verify`)}
              className="px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm rounded-xl cursor-pointer"
            >
              Go to Verification Flow
            </button>
            <button
              onClick={() => navigate(`/staff/customer-care/bookings/${booking.id}`)}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium text-sm rounded-xl cursor-pointer"
            >
              Back to Booking
            </button>
          </div>
        </div>
      </div>
    );
  }

  const rateCardMissing = Boolean(priceConfig) && Object.values(priceConfig!.baseRates).every((v) => !v) && !priceConfig!.perKmRate;
  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {rateCardMissing && (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          The ambulance rate card has not been set up yet, so every amount below is 0 and the quote cannot be sent. An admin can set it in Admin, Pricing.
        </div>
      )}
      {/* Top sticky banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <button
            onClick={handleBack}
            className="p-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold text-slate-900 dark:text-white">
                {isCompletedOrAccepted
                  ? (isFulfilled ? 'Official Quotation (Accepted & Fulfilled)' : 'Official Quotation (Accepted by customer)')
                  : existingQuote?.version && existingQuote.version > 1
                  ? `Revise Quote (v${existingQuote.version})`
                  : 'Prepare Quotation'}
              </span>
              {existingQuote && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
                  {existingQuote.quoteReference || existingQuote.bookingReference}
                </span>
              )}
              {isCompletedOrAccepted ? (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                  <Check size={12} /> {isFulfilled ? 'Accepted & Fulfilled' : 'Accepted by customer'}
                </span>
              ) : existingQuote?.status ? (
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {existingQuote.status.replace(/_/g, ' ')}
                </span>
              ) : null}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Booking: <span className="font-mono font-semibold">{booking?.reference}</span> · Patient:{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-300">{booking?.patient.name}</span>
            </p>
          </div>
        </div>

        {/* Action bar */}
        {isCompletedOrAccepted ? (
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              onClick={handleCopyQuoteSummary}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Copy size={13} />
              <span>Copy quotation</span>
            </button>
            <button
              onClick={() => navigate(booking ? `/staff/customer-care/bookings/${booking.id}` : '/staff/customer-care/resolved')}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft size={13} />
              <span>Back to Booking</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 self-end sm:self-auto">
            {existingQuote?.status === 'SENT' && (
              <button
                onClick={handleReviseQuote}
                disabled={saving}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw size={13} />
                <span>Revise quote (v2)</span>
              </button>
            )}

            <button
              onClick={handleSaveDraft}
              disabled={saving || sending}
              className="px-3.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Save size={14} />
              <span>{saving ? 'Saving...' : 'Save draft'}</span>
            </button>

            <button
              onClick={openSendDialog}
              disabled={sending || saving}
              className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Send size={14} />
              <span>Send to customer</span>
            </button>
          </div>
        )}
      </div>

      {/* Success Toast */}
      {successToast && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-xl text-xs font-medium flex items-center gap-2">
          <CheckCircle size={16} className="shrink-0 text-emerald-600" />
          <span>{successToast}</span>
        </div>
      )}

      {/* Error alert */}
      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 rounded-xl text-xs font-medium flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Booking Summary Strip with Verified badge */}
      {booking && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Check size={14} />
            </span>
            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                Verified Clinical & Route Details
              </div>
              <div className="text-[11px] text-slate-500">
                {booking.route.pickupCity} ({booking.route.pickupAddress || 'Pickup'}) → {booking.route.destinationHospital} ({booking.route.destinationCity})
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 text-slate-600 dark:text-slate-400">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Condition: </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{booking.patient.conditionSummary || 'Not recorded'}</span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400">Target Time: </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {booking.timing.isImmediate ? 'Immediate (ASAP)' : booking.timing.scheduledTime || 'Not set'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Form Builder (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Completed / Accepted Info Banner */}
          {isCompletedOrAccepted && (
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 rounded-2xl border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-3 text-xs shadow-2xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <CheckCircle size={18} />
                </div>
                <div>
                  <span className="font-bold text-emerald-900 dark:text-emerald-200 block text-sm">
                    Accepted & Fulfilled Official Quotation
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-400 text-xs">
                    This quotation was officially accepted by the customer and fulfilled. View itemized tariffs and payment records below.
                  </span>
                </div>
              </div>
              <div className="text-right shrink-0 bg-white dark:bg-slate-900 px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800">
                <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400 block">Final Billed</span>
                <span className="text-sm font-bold font-mono text-slate-900 dark:text-white">
                  ₹{displayTotal.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          )}

          {/* 1. Ambulance Tier Selection */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                1. Ambulance Category & Base Fare
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Pick one category</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    tier: 'BLS' as AmbulanceTier,
                    label: 'Basic Life Support (BLS)',
                    sub: 'Oxygen, standard stretcher, EMT',
                    rate: priceConfig?.baseRates.BLS ?? priceConfig?.baseRates.BASIC ?? 0,
                  },
                  {
                    tier: 'ALS' as AmbulanceTier,
                    label: 'Advanced Life Support (ALS)',
                    sub: 'Cardiac monitor, defibrillator, ACLS paramedic',
                    rate: priceConfig?.baseRates.ALS ?? 0,
                  },
                  {
                    tier: 'ICU' as AmbulanceTier,
                    label: 'ICU on Wheels',
                    sub: 'Syringe pumps, multi-para monitor, critical team',
                    rate: priceConfig?.baseRates.ICU ?? 0,
                  },
                  {
                    tier: 'NEONATAL' as AmbulanceTier,
                    label: 'Neonatal Intensive Care (NICU)',
                    sub: 'Transport incubator & specialized neonatal team',
                    rate: priceConfig?.baseRates.NEONATAL ?? 0,
                  },
                ]
              ).map((item) => (
                <button
                  key={item.tier}
                  type="button"
                  onClick={() => {
                    setSelectedTier(item.tier);
                    setIsDirty(true);
                  }}
                  className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    selectedTier === item.tier
                      ? 'border-teal-500 bg-teal-50/60 dark:bg-teal-950/40 ring-1 ring-teal-500'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-slate-900 dark:text-slate-100">
                      {item.label}
                    </span>
                    <span className="font-bold text-xs text-teal-700 dark:text-teal-400 font-mono">
                      {formatMoney(item.rate)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                    {item.sub}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* 2. Route Distance */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                2. Distance & Mileage
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                First {priceConfig?.baseKmIncluded ?? 0} km included in base
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Estimated Distance (km)
                </label>
{booking?.route.distanceSource ? (
                  <>
                    <div className="w-full px-3 py-2 text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-semibold">
                      {estimatedKm} km
                      {booking.route.durationMinutes ? <span className="text-slate-500 dark:text-slate-400 font-normal"> · about {Math.floor(booking.route.durationMinutes / 60) ? `${Math.floor(booking.route.durationMinutes / 60)} h ` : ''}{booking.route.durationMinutes % 60} min drive</span> : null}
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                      {booking.route.distanceSource === 'STRAIGHT_LINE'
                        ? 'Estimated from the pickup and destination (road routing was unavailable).'
                        : 'Road distance worked out from the customer\'s pickup and destination.'}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="relative">
                      <input
                        aria-label="Distance in km"
                        type="number"
                        min="0"
                        max="1500"
                        value={estimatedKm}
                        onChange={(e) => {
                          setEstimatedKm(Number(e.target.value) || 0);
                          setIsDirty(true);
                        }}
                        className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-semibold"
                      />
                      <span className="absolute right-3 top-2 text-xs text-slate-500 dark:text-slate-400 font-mono">km</span>
                    </div>
                    <p className="text-[10px] text-amber-600 mt-1">
                      The pickup or destination could not be found on the map, so enter the distance, or{' '}
                      <button
                        type="button"
                        className="underline font-semibold"
                        disabled={routeLookup}
                        onClick={async () => {
                          if (!booking) return;
                          setRouteLookup(true);
                          try {
                            const fresh = await customerCareApi.refreshRoute(booking.id);
                            setBooking(fresh);
                            if (fresh.route.distanceSource) setEstimatedKm(fresh.route.distanceKm);
                          } catch (e: any) {
                            setError(e.message || 'Could not look the addresses up');
                          } finally {
                            setRouteLookup(false);
                          }
                        }}
                      >
                        {routeLookup ? 'looking up…' : 'look the addresses up again'}
                      </button>
                      .
                    </p>
                  </>
                )}
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800 text-xs space-y-1">
                <div className="flex justify-between text-slate-500">
                  <span>Additional distance:</span>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {Math.max(0, estimatedKm - (priceConfig?.baseKmIncluded ?? 0))} km
                  </span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Rate:</span>
                  <span className="font-mono">₹{priceConfig?.perKmRate ?? 0}/km</span>
                </div>
                <div className="flex justify-between text-teal-700 dark:text-teal-400 font-semibold pt-1 border-t border-slate-200 dark:border-slate-700">
                  <span>Mileage total:</span>
                  <span className="font-mono">
                    {formatMoney(
                      Math.max(0, estimatedKm - (priceConfig?.baseKmIncluded ?? 0)) *
                        (priceConfig?.perKmRate ?? 0)
                    )}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Clinical Add-ons & Escorting Personnel */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              3. Clinical Equipment & Medical Escorts
            </h3>

            <div className="space-y-2.5">
              <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={hasOxygen}
                    onChange={(e) => {
                      setHasOxygen(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Medical Oxygen Cylinders & Regulators
                    </div>
                    <div className="text-[11px] text-slate-500">High flow O2 support during transit</div>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                  +{formatMoney(priceConfig?.equipmentRates.oxygen ?? 0)}
                </span>
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={hasVentilator}
                    onChange={(e) => {
                      setHasVentilator(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Transport Ventilator & Patient Circuit
                    </div>
                    <div className="text-[11px] text-slate-500">Advanced pressure/volume modes</div>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                  +{formatMoney(priceConfig?.equipmentRates.ventilator ?? 0)}
                </span>
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={hasCardiacMonitor}
                    onChange={(e) => {
                      setHasCardiacMonitor(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="w-4 h-4 rounded text-teal-600 focus:ring-teal-500"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Multi-parameter Monitor & Defibrillator Standby
                    </div>
                    <div className="text-[11px] text-slate-500">Continuous ECG, SpO2, NIBP tracking</div>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                  +{formatMoney(priceConfig?.equipmentRates.cardiacMonitor ?? 0)}
                </span>
              </label>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={hasDoctor}
                      onChange={(e) => {
                        setHasDoctor(e.target.checked);
                        setIsDirty(true);
                      }}
                      className="w-4 h-4 rounded text-teal-600"
                    />
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      ER Doctor Onboard
                    </span>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                    +{formatMoney(priceConfig?.staffRates.doctor ?? 0)}
                  </span>
                </label>

                <label className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={hasParamedic}
                      onChange={(e) => {
                        setHasParamedic(e.target.checked);
                        setIsDirty(true);
                      }}
                      className="w-4 h-4 rounded text-teal-600"
                    />
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      ACLS Paramedic
                    </span>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                    +{formatMoney(priceConfig?.staffRates.paramedic ?? 0)}
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* 4. Standby, Night Surcharge & Discounts */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              4. Operational Surcharges & Discount
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Waiting / Standby Hours
                </label>
                <input
                  aria-label="Waiting / Standby Hours"
                  type="number"
                  min="0"
                  max="24"
                  value={waitingHours}
                  onChange={(e) => {
                    setWaitingHours(Number(e.target.value) || 0);
                    setIsDirty(true);
                  }}
                  className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-semibold"
                />
                <span className="text-[10px] text-slate-500 dark:text-slate-400">@ ₹{priceConfig?.waitingHourlyRate ?? 0}/hr</span>
              </div>

              <div className="flex flex-col justify-center">
                <label className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <input
                    type="checkbox"
                    checked={isNightSurcharge}
                    onChange={(e) => {
                      setIsNightSurcharge(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="w-4 h-4 rounded text-teal-600"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Night / Peak Surcharge
                    </div>
                    <div className="text-[10px] text-slate-500">
                      +{priceConfig?.nightSurchargePercent ?? 0}% emergency standby
                    </div>
                  </div>
                </label>
              </div>
            </div>

            {/* Discount Section with Agent Limit Check & Supervisor Approval */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Percent size={14} className="text-teal-600" />
                  Discretionary Discount (Optional)
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  Agent limit: {priceConfig?.agentDiscountLimitPercent ?? 0}%
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] text-slate-500 mb-1">Discount %</label>
                  <input
                    aria-label="Discount %"
                    type="number"
                    min="0"
                    max="50"
                    value={discountPercent}
                    onChange={(e) => {
                      setDiscountPercent(Number(e.target.value) || 0);
                      setIsDirty(true);
                    }}
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-mono font-semibold"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-slate-500 mb-1">
                    Mandatory Reason (Required if discount applied)
                  </label>
                  <input
                    type="text"
                    value={discountReason}
                    onChange={(e) => {
                      setDiscountReason(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="e.g. Return patient courtesy / BPL certificate"
                    className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              {/* Supervisor Warning / Approval Banner */}
              {calculated.needsSupervisorApproval && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200">
                    <ShieldAlert size={16} className="text-amber-600 shrink-0" />
                    <span>
                      Discount exceeds agent limit (10%). Requires Supervisor approval.
                    </span>
                  </div>

                  {isSupervisor ? (
                    <button
                      type="button"
                      onClick={handleSupervisorApprove}
                      className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] rounded-lg cursor-pointer shrink-0"
                    >
                      Approve as Supervisor
                    </button>
                  ) : (
                    <span className="text-[10px] text-amber-700 dark:text-amber-300 font-semibold shrink-0">
                      (Switch role to Supervisor in top profile to approve)
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Action options at bottom of quotation preparation form */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xs">
            <div className="text-xs text-slate-500">
              <span>Prepared Total: </span>
              <strong className="text-sm font-mono text-teal-700 dark:text-teal-400">
                {formatMoney(displayTotal)}
              </strong>
            </div>
            {isCompletedOrAccepted ? (
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <Check size={14} /> The customer accepted this quote. It can no longer be changed or sent again.
              </div>
            ) : (
            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={saving || sending}
                className="flex-1 sm:flex-none px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Save size={14} />
                <span>{saving ? 'Saving...' : 'Save draft'}</span>
              </button>
              <button
                type="button"
                onClick={openSendDialog}
                disabled={sending || saving}
                className="flex-1 sm:flex-none px-5 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Send size={14} />
                <span>Send to customer</span>
              </button>
            </div>
            )}
          </div>
        </div>

        {/* Right Column: Live Customer Preview (5 cols) */}
        <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-md overflow-hidden">
            {/* Header with preview indicator */}
            <div className="bg-slate-900 text-white p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Eye size={15} className="text-teal-400" />
                  <span className="text-xs font-bold uppercase tracking-wider text-teal-400">
                    Customer Live View Preview
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-300">
                  {existingQuote?.isOfficialTotal ? 'Official Total' : 'Estimate'}
                </span>
              </div>
              <h2 className="text-base font-bold mt-2">Ambulance First Transport Quote</h2>
              <p className="text-[11px] text-slate-400">
                Prepared for: {booking?.patient.name} · {booking?.caller.name}
              </p>
            </div>

            {/* Quotation Details */}
            <div className="p-4 space-y-4 text-xs">
              {/* Route snippet */}
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 flex justify-between items-center text-[11px]">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Transfer:</span>{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {booking?.route.pickupCity || 'Pickup'} → {booking?.route.destinationHospital || booking?.route.destinationCity}
                  </span>
                </div>
                <span className="font-mono text-slate-500 font-semibold">{estimatedKm} km</span>
              </div>

              {/* Line items list */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {displayItems.map((item) => (
                  <div key={item.id} className="py-2 flex items-start justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300">
                      {item.label}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                      {formatMoney(item.amount)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Totals summary calculation */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatMoney(displaySubtotal)}</span>
                </div>

                {displayDiscountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span>Discount ({discountPercent}%)</span>
                    <span className="font-mono">-{formatMoney(displayDiscountAmount)}</span>
                  </div>
                )}

                <div className="flex justify-between text-slate-500">
                  <span>GST ({priceConfig?.taxPercent ?? 0}%)</span>
                  <span className="font-mono">{formatMoney(displayTaxAmount)}</span>
                </div>

                <div className="flex justify-between text-sm font-bold text-slate-900 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-700">
                  <span>Total Amount</span>
                  <span className="text-base text-teal-700 dark:text-teal-400 font-mono font-bold">
                    {formatMoney(displayTotal)}
                  </span>
                </div>

                <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                  <span>Advance Deposit Required ({depositPercent}%):</span>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                    {formatMoney(Math.round((displayTotal * depositPercent) / 100))}
                  </span>
                </div>
              </div>

              {/* Validity tag */}
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 bg-amber-50/70 dark:bg-amber-950/30 p-2 rounded-lg border border-amber-200/60 dark:border-amber-900/40">
                <Clock size={13} className="text-amber-600 shrink-0" />
                <span>
                  Quote valid for <strong>{validityHours} hours</strong> from issuance.
                </span>
              </div>

              {/* Terms snippet */}
              <div className="text-[10px] text-slate-500 dark:text-slate-400 space-y-1 border-t border-slate-100 dark:border-slate-800 pt-2">
                <p>• Emergency vehicle dispatch is subject to bed confirmation and deposit.</p>
                <p>• Toll charges and inter-state permits included as per standard protocol.</p>
                <p>• Payment and ambulance assignment are handled outside this dashboard.</p>
              </div>

              {/* Option under prepared quotation: Send to customer (not after acceptance) */}
              {!isCompletedOrAccepted && (
              <div className="pt-3.5 border-t border-slate-200 dark:border-slate-700 space-y-2">
                <button
                  type="button"
                  onClick={openSendDialog}
                  disabled={sending || saving}
                  className="w-full py-3 px-4 bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-50"
                >
                  <Send size={16} />
                  <span>Send to customer</span>
                </button>
                <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                  <span>Recipient: {booking?.caller.name} ({maskPhone(booking?.caller.phone)})</span>
                  <span className="font-semibold text-teal-700 dark:text-teal-400">Customer app</span>
                </div>
              </div>
              )}

              {/* Customer decisions are authoritative only when received from the Customer app. */}
              {!isCompletedOrAccepted && existingQuote && (
                <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-xl border border-blue-200 dark:border-blue-900 mt-2 text-xs text-blue-800 dark:text-blue-200">
                  <strong>Awaiting customer response</strong>
                  <p className="mt-1">Accept, reject, or question actions are completed by the customer in the Customer app. Operations cannot record a simulated customer decision here.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Idempotent Send Dialog */}
      {showSendModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Send size={16} className="text-teal-600" />
                <span>Send Quotation to Customer</span>
              </h3>
              <button
                onClick={() => setShowSendModal(false)}
                className="text-slate-500 dark:text-slate-400 hover:text-slate-600 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* Masked recipient */}
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="flex justify-between items-center text-slate-500">
                  <span>Recipient:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {booking?.caller.name} ({booking?.caller.relationship})
                  </span>
                </div>
                <div className="flex justify-between items-center text-slate-500 mt-1">
                  <span>Phone on the booking:</span>
                  <span className="font-mono font-bold text-teal-700 dark:text-teal-400">
                    {maskPhone(booking?.caller.phone)}
                  </span>
                </div>
              </div>

              {/* Message preview */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  What the customer gets
                </label>
                <div className="p-3 bg-slate-100 dark:bg-slate-800 rounded-xl font-mono text-[11px] text-slate-700 dark:text-slate-300 space-y-1 leading-relaxed">
                  <p>Dear {booking?.caller.name},</p>
                  <p>
                    Here is your verified ambulance quotation for {booking?.patient.name} ({booking?.route.pickupCity} → {booking?.route.destinationHospital}).
                  </p>
                  <p>
                    <strong>Category:</strong> {selectedTier} Ambulance
                  </p>
                  <p>
                    <strong>Total Amount:</strong> {formatMoney(calculated.total)} (tax included)
                  </p>
                  <p>
                    Valid for {validityHours} hours. The customer accepts or declines it in the Customer app.
                  </p>
                </div>
              </div>

              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                Pressing send twice does not create a second quote.
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowSendModal(false)}
                className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={handleSendQuote}
                className="px-4 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Send size={13} />
                <span>{sending ? 'Sending...' : 'Confirm & Send'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Discard changes modal */}
      {showDiscardModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-5 space-y-3 shadow-xl border border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Discard Changes?</h3>
            <p className="text-xs text-slate-500">
              You have unsaved changes to this quote draft. If you leave now, your latest rate adjustments will be lost.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowDiscardModal(false)}
                className="px-3 py-1.5 text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold rounded-xl cursor-pointer"
              >
                Keep editing
              </button>
              <button
                onClick={() => {
                  setShowDiscardModal(false);
                  navigate(booking ? `/staff/customer-care/bookings/${booking.id}` : '/staff/customer-care/requests');
                }}
                className="px-3 py-1.5 text-xs bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl cursor-pointer"
              >
                Discard & leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
