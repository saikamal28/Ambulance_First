import { PaymentsPanel } from '../../../components/booking/PaymentsPanel';
import { currentStaffName } from '../../../shared/opsServer';
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  HeartHandshake,
  Clock,
  Phone,
  ShieldCheck,
  RefreshCw,
  User,
  Building,
  HelpCircle,
} from 'lucide-react';
import { customerCareApi } from '../api/customerCareApi';
import {
  CustomerCareBooking,
  ProviderDirectoryItem,
  ProviderOffer,
} from '../domain/types';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { ErrorState } from '../../../components/feedback/ErrorState';
import { useLiveRefresh } from '../../../shared/useLiveRefresh';

const CLINICIAN_LABEL: Record<string, string> = {
  doctor: 'Doctor', nurse: 'Nurse', physiotherapist: 'Physiotherapist', lab_technician: 'Lab technician',
  caregiver: 'Attendant', dietitian: 'Dietitian', equipment_delivery: 'Delivery',
};

export const CareBookingDetailsPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const navigate = useNavigate();

  const [booking, setBooking] = useState<CustomerCareBooking | null>(null);
  const [offers, setOffers] = useState<ProviderOffer[]>([]);
  const [providers, setProviders] = useState<ProviderDirectoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [replacementProviderId, setReplacementProviderId] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  const loadData = async (manual = false, quiet = false) => {
    if (!bookingId) return;
    if (manual) setIsRefreshing(true);
    else if (!quiet) setLoading(true);
    setError(null);

    try {
      const [b, ofrs, directory] = await Promise.all([
        customerCareApi.getBookingDetails(bookingId),
        customerCareApi.getProviderOffers(bookingId).catch(() => []),
        customerCareApi.getProviderDirectory(),
      ]);

      const isCare =
        b.serviceType === 'HOME_SERVICE' ||
        b.serviceType === 'REHABILITATION' ||
        Boolean(b.careRequest);

      if (!isCare) {
        setBooking(null);
      } else {
        setBooking(b);
        setOffers(ofrs || []);
        setProviders(directory);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load care booking details.');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useLiveRefresh(() => loadData(false, true));
  useEffect(() => {
    loadData();
  }, [bookingId]);


  const handleReplacementDecision = async (accepted: boolean) => {
    if (!booking || !replacementProviderId) return;
    setRecoveryBusy(true);
    setRecoveryError(null);
    try {
      await customerCareApi.recordCareProviderReplacementDecision({
        bookingId: booking.id,
        providerId: replacementProviderId,
        customerName: booking.caller.name,
        notes: `Operations called and confirmed the customer ${accepted ? 'accepts' : 'declines'} this replacement provider.`,
        accepted,
        operatorName: currentStaffName(),
      });
      await loadData(true);
    } catch (err) {
      setRecoveryError(err instanceof Error ? err.message : 'Failed to save customer decision.');
    } finally {
      setRecoveryBusy(false);
    }
  };

  const handleSendReplacementOffer = async () => {
    const recovery = booking?.careRequest?.providerRecovery;
    if (!booking || !recovery?.proposedProviderId) return;
    const provider = providers.find((item) => item.id === recovery.proposedProviderId);
    if (!provider) {
      setRecoveryError('The approved provider is no longer available in the directory.');
      return;
    }
    setRecoveryBusy(true);
    setRecoveryError(null);
    try {
      await customerCareApi.offerCareToProvider({
        bookingId: booking.id,
        providerId: provider.id,
        operatorName: currentStaffName(),
        proposedSlot: provider.availableSlots[0],
      });
      await loadData(true);
    } catch (err) {
      setRecoveryError(err instanceof Error ? err.message : 'Failed to send provider offer.');
    } finally {
      setRecoveryBusy(false);
    }
  };

  if (loading) {
    return <LoadingState message="Loading care booking details..." rows={6} />;
  }

  if (error) {
    return (
      <ErrorState
        message={error}
        onRetry={() => loadData(true)}
        isRetrying={isRefreshing}
      />
    );
  }

  if (!booking) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-8 space-y-4">
        <HelpCircle size={40} className="mx-auto text-slate-500 dark:text-slate-400" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          Care booking not found
        </h2>
        <p className="text-xs text-slate-500">
          The requested reference does not exist or is not a Home Care or Rehabilitation booking.
        </p>
        <Link
          to="/ops/care/bookings"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Back to Care Bookings</span>
        </Link>
      </div>
    );
  }

  const care = booking.careRequest;
  const isHomeCare = booking.serviceType === 'HOME_SERVICE' || care?.category === 'HOME_SERVICE';
  const isRehab = booking.serviceType === 'REHABILITATION' || care?.category === 'REHABILITATION';
  const hasConsent = Boolean(care?.consent?.hasExplicitConsent);
  const providerRecovery = care?.providerRecovery?.cancelledProviderType === 'INDEPENDENT_DOCTOR'
    ? care.providerRecovery
    : undefined;
  const replacementProviders = providerRecovery
    ? providers.filter(
        (provider) =>
          provider.verified &&
          provider.id !== providerRecovery.cancelledProviderId &&
          provider.type === providerRecovery.cancelledProviderType &&
          provider.city.toLowerCase().includes(booking.route.pickupCity.toLowerCase()) &&
          !(
            providerRecovery.customerDecision === 'DECLINED' &&
            provider.id === providerRecovery.proposedProviderId
          )
      )
    : [];
  const approvedReplacementOffer = providerRecovery?.proposedProviderId
    ? offers.find((offer) => offer.providerId === providerRecovery.proposedProviderId)
    : undefined;

  // Status mapping
  const careStatus = care?.status;
  let statusText = providerRecovery ? 'Provider cancelled' : 'Status under review';
  let statusDotClass = 'bg-slate-400';

  if (careStatus === 'PENDING_VERIFICATION') {
    statusText = 'Being verified';
    statusDotClass = 'bg-amber-500';
  } else if (careStatus === 'READY_FOR_OFFER') {
    statusText = 'Provider-direct workflow';
    statusDotClass = 'bg-teal-500';
  } else if (careStatus === 'OFFERED') {
    statusText = 'Waiting for provider reply';
    statusDotClass = 'bg-amber-500';
  } else if (careStatus === 'SCHEDULED') {
    statusText = 'Visit scheduled';
    statusDotClass = 'bg-emerald-500';
  } else if (careStatus === 'COMPLETED') {
    statusText = 'Completed';
    statusDotClass = 'bg-emerald-600';
  } else if (careStatus === 'EXCEPTION') {
    statusText = providerRecovery ? 'Provider cancelled' : 'Needs attention';
    statusDotClass = 'bg-red-500';
  }

  // Provider offer details
  const activeOffer = offers[0];
  let offerStatusText = 'Routine Home Care provider matching and scheduling are handled directly by the Provider workflow. Operations only monitors an exception alert.';
  if (providerRecovery) {
    const replacementOffer = providerRecovery.proposedProviderId
      ? offers.find((offer) => offer.providerId === providerRecovery.proposedProviderId)
      : undefined;
    offerStatusText = providerRecovery.customerDecision === 'ACCEPTED'
      ? replacementOffer?.status === 'ACCEPTED'
        ? 'Replacement provider accepted'
        : replacementOffer
          ? 'Replacement provider offer sent'
          : 'Customer approved replacement · send provider offer'
      : providerRecovery.customerDecision === 'DECLINED'
        ? 'Customer declined replacement · choose another'
        : 'Provider cancellation alert · customer follow-up required';
  } else if (care?.selectedProviderName) {
    if (careStatus === 'OFFERED') {
      offerStatusText = 'Waiting for provider reply';
    } else if (careStatus === 'SCHEDULED') {
      offerStatusText = 'Provider accepted';
    } else if (careStatus === 'COMPLETED') {
      offerStatusText = 'Visit completed';
    } else if (careStatus === 'EXCEPTION') {
      offerStatusText = 'Provider declined · awaiting provider workflow update';
    } else {
      offerStatusText = 'Provider matched';
    }
  }

  // Fee calculation
  let feeDisplay = 'Fee to be confirmed';
  if (isRehab) {
    feeDisplay = 'Fees are agreed directly between the customer and the centre.';
  } else {
    const feeAmount = activeOffer?.serviceFee || booking.quoteSummary?.total;
    if (feeAmount) {
      feeDisplay = `Service fee ₹${feeAmount.toLocaleString('en-IN')}`;
    }
  }

  return (
    <div className="max-w-[1100px] mx-auto space-y-6 pb-16">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="space-y-1">
          <Link
            to="/ops/care/bookings"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline mb-1"
          >
            <ArrowLeft size={14} />
            <span>Care Bookings</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {booking.patient.name}
            </h1>
            <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold">
              {booking.reference}
            </span>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800">
              {isHomeCare ? 'Home Care' : 'Rehab'}
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span className={`w-2 h-2 rounded-full ${statusDotClass}`} />
              <span>{statusText}</span>
            </span>
          </div>
        </div>

        <button
          onClick={() => loadData(true)}
          disabled={isRefreshing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {providerRecovery ? (
        <section id="provider-cancellation-recovery" className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50/60 dark:bg-red-950/20 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-red-800 dark:text-red-300">Doctor cancellation alert</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {providerRecovery.cancelledProviderName} cancelled this visit. Operations may coordinate a replacement only after customer approval.
              </p>
            </div>
            <a
              href={`tel:${booking.caller.phone.replace(/[^\d+]/g, '')}`}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 hover:bg-teal-800 px-4 py-2 text-xs font-bold text-white"
            >
              <Phone size={14} />
              Call {booking.caller.name} · {booking.caller.phone}
            </a>
          </div>

          {providerRecovery.customerDecision === 'ACCEPTED' ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white dark:bg-slate-900 p-4">
              <p className="text-xs text-slate-700 dark:text-slate-200">
                Customer accepted <strong>{providerRecovery.proposedProviderName}</strong>.
                {approvedReplacementOffer && <> Offer status: <strong>{approvedReplacementOffer.status}</strong>.</>}
              </p>
              {!approvedReplacementOffer && (
                <button
                  onClick={handleSendReplacementOffer}
                  disabled={recoveryBusy}
                  className="rounded-lg bg-teal-700 hover:bg-teal-800 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  {recoveryBusy ? 'Sending offer…' : 'Send approved replacement offer'}
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3 rounded-xl bg-white dark:bg-slate-900 p-4 sm:flex-row sm:items-end">
              <label className="flex-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Replacement provider
                <select
                  value={replacementProviderId}
                  onChange={(event) => setReplacementProviderId(event.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs"
                >
                  <option value="">Choose an available provider</option>
                  {replacementProviders.map((provider) => (
                    <option key={provider.id} value={provider.id}>
                      {provider.name} · ₹{provider.baseFee.toLocaleString('en-IN')}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex gap-2">
                <button
                  onClick={() => handleReplacementDecision(true)}
                  disabled={recoveryBusy || !replacementProviderId}
                  className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  Customer accepts
                </button>
                <button
                  onClick={() => handleReplacementDecision(false)}
                  disabled={recoveryBusy || !replacementProviderId}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-50"
                >
                  Declines
                </button>
              </div>
            </div>
          )}
          {providerRecovery.customerDecision === 'DECLINED' && (
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Customer declined the last provider. Choose another option and call again.
            </p>
          )}
          {recoveryError && <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-300">{recoveryError}</p>}
        </section>
      ) : null}

      <PaymentsPanel bookingId={booking.id} />

      {/* 2-Column Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Card 1: Customer & Patient */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <User size={16} className="text-teal-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Customer & Patient
            </h3>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800/50">
              <span className="text-slate-500">Patient:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {booking.patient.name} ({booking.patient.age}y · {booking.patient.gender})
              </span>
            </div>

            <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800/50">
              <span className="text-slate-500">Requester:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {booking.caller.name} ({booking.caller.relationship})
              </span>
            </div>

            <div className="flex items-center justify-between py-1 border-b border-slate-50 dark:border-slate-800/50">
              <span className="text-slate-500">Contact Phone:</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {booking.caller.phone}
                </span>
                <a
                  href={`tel:${booking.caller.phone.replace(/[^0-9+]/g, '')}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-md border border-teal-200 transition-colors"
                >
                  <Phone size={11} />
                  <span>Call</span>
                </a>
              </div>
            </div>

            <div className="py-1">
              <span className="text-slate-500 block mb-0.5">Address:</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {booking.route.pickupAddress}, {booking.route.pickupCity}
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Service Requested */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <HeartHandshake size={16} className="text-teal-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Service Requested
            </h3>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800/50">
              <span className="text-slate-500">Category:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {isHomeCare ? 'Home Health Care' : 'Rehabilitation Facility'}
              </span>
            </div>

            <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800/50">
              <span className="text-slate-500">Specialty / Service:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {care?.preferredSpecialty || (isHomeCare ? 'General Home Care' : 'Rehabilitation Centre Connection')}
              </span>
            </div>

            <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800/50">
              <span className="text-slate-500">Preferred Date & Time:</span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {care?.visitDate ? `${care.visitDate} (${care.visitSlot || 'Slot TBD'})` : 'To be scheduled'}
              </span>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl space-y-1">
              <span className="text-slate-500 block font-medium">Customer-Visible Summary:</span>
              <p className="text-slate-700 dark:text-slate-300 italic">
                {care?.customerVisibleSummary ||
                  'Care consultation requested. Detailed requirements confirmed during intake.'}
              </p>
            </div>
          </div>
        </div>

        {/* Card 3: Customer Consent */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <ShieldCheck size={16} className="text-teal-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Customer Consent
            </h3>
          </div>

          <div className="text-xs space-y-2.5">
            {hasConsent ? (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>
                    Consent recorded{' '}
                    {care?.consent?.recordedAt
                      ? `on ${new Date(care.consent.recordedAt).toLocaleDateString('en-IN')}`
                      : 'and verified'}
                  </span>
                </div>
                {care?.consent?.consentScope && (
                  <p className="text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                    <strong>Scope:</strong> {care.consent.consentScope}
                  </p>
                )}
                {care?.consent?.customerName && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Recorded by customer: {care.consent.customerName}
                  </p>
                )}
              </div>
            ) : (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-900/50 space-y-1">
                <div className="flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-semibold">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <span>Consent not recorded yet</span>
                </div>
                <p className="text-[11px] text-amber-700 dark:text-amber-400">
                  Customer consent must be recorded before Operations coordinates with external providers.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Card 4: Provider & Visit */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <Building size={16} className="text-teal-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Provider & Visit
            </h3>
          </div>

          <div className="space-y-2 text-xs">
            {care?.selectedProviderName ? (
              <>
                {care.clinicianName && (
                  <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800/50">
                    <span className="text-slate-500">{CLINICIAN_LABEL[care.clinicianType ?? ''] ?? 'Provider'}:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{care.clinicianName}</span>
                  </div>
                )}
                {care.visitHours != null && (
                  <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800/50">
                    <span className="text-slate-500">Hours booked:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{care.visitHours}</span>
                  </div>
                )}
                <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800/50">
                  <span className="text-slate-500">Provider:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {care.selectedProviderName}
                  </span>
                </div>

                <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800/50">
                  <span className="text-slate-500">Offer Status:</span>
                  <span className={`font-semibold ${providerRecovery ? 'text-red-700 dark:text-red-400' : 'text-teal-700 dark:text-teal-400'}`}>
                    {offerStatusText}
                  </span>
                </div>

                {providerRecovery && (
                  <div className="flex flex-wrap gap-3 py-2">
                    <a
                      href={`tel:${booking.caller.phone.replace(/[^\d+]/g, '')}`}
                      className="inline-flex items-center gap-1.5 font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                    >
                      <Phone size={13} />
                      Call customer
                    </a>
                    <a
                      href="#provider-cancellation-recovery"
                      className="font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                    >
                      Find replacement provider
                    </a>
                  </div>
                )}

                <div className="flex justify-between py-1 border-b border-slate-50 dark:border-slate-800/50">
                  <span className="text-slate-500">Visit Date & Slot:</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {care.visitDate || 'Date TBD'} · {care.visitSlot || 'Slot TBD'}
                  </span>
                </div>

                <div className="py-1">
                  <span className="text-slate-500 block mb-0.5">Visit Location:</span>
                  <span className="text-slate-700 dark:text-slate-300">
                    {booking.route.pickupAddress}
                  </span>
                </div>
              </>
            ) : (
              <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl text-slate-500">
                Routine Home Care provider matching and scheduling are handled directly by the Provider workflow. Operations only monitors an exception alert.
              </div>
            )}
          </div>
        </div>

        {/* Card 5: Fee */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <Clock size={16} className="text-teal-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Fee Information
            </h3>
          </div>

          <div className="text-xs space-y-2">
            <p className="font-semibold text-slate-800 dark:text-slate-200 text-sm">
              {feeDisplay}
            </p>
            <p className="text-slate-500 text-[11px]">
              {isHomeCare
                ? 'Standard agreed home consultation pricing. Collected as per booking terms.'
                : 'Facility inpatient and outpatient fees are arranged with the rehabilitation centre.'}
            </p>
          </div>
        </div>

      </div>

    </div>
  );
};
