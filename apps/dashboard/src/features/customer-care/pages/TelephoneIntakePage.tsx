import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  PhoneCall,
  User,
  MapPin,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Car,
  HeartPulse,
  Send,
  ArrowLeft,
  Search,
} from 'lucide-react';
import { TelephoneIntakePayload, ServiceType } from '../domain/types';
import { customerCareApi } from '../api/customerCareApi';
import { currentStaffName } from '../../../shared/opsServer';

export const TelephoneIntakePage: React.FC = () => {
  const navigate = useNavigate();

  const [formData, setFormData] = useState<TelephoneIntakePayload>({
    callerName: '',
    callerPhone: '',
    relationship: 'Family Member',
    patientName: '',
    patientAge: 0,
    patientGender: 'Male',
    conditionSummary: '',
    pickupAddress: '',
    pickupCity: '',
    destinationHospital: '',
    destinationCity: '',
    serviceType: 'ALS',
    isImmediate: true,
    scheduledTime: '',
    oxygenRequired: false,
    ventilatorRequired: false,
    doctorRequired: false,
  });

  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdBookingRef, setCreatedBookingRef] = useState<string | null>(null);
  const [createdBookingId, setCreatedBookingId] = useState<string | null>(null);

  const handlePhoneBlur = async () => {
    if (!formData.callerPhone || formData.callerPhone.length < 8) return;
    setCheckingDuplicate(true);
    try {
      const dup = await customerCareApi.checkDuplicateBooking(
        formData.callerPhone,
        formData.pickupAddress
      );
      if (dup) {
        setDuplicateWarning(
          `Existing active booking found (${dup.reference} · ${dup.patient.name} · ${dup.status}). Avoid creating duplicates unless this is a distinct concurrent case.`
        );
      } else {
        setDuplicateWarning(null);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setCheckingDuplicate(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!formData.callerPhone || !formData.patientName || !formData.pickupAddress) {
      setError('Please provide at least Caller Phone, Patient Name, and Pickup Address.');
      return;
    }

    setSubmitting(true);
    try {
      const newBooking = await customerCareApi.createTelephoneIntake(
        formData,
        currentStaffName()
      );
      setCreatedBookingRef(newBooking.reference);
      setCreatedBookingId(newBooking.id);
    } catch (err: any) {
      setError(err.message || 'Failed to create telephone intake');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div>
        <button
          onClick={() => navigate('/ops/intake')}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 mb-2 cursor-pointer"
        >
          <ArrowLeft size={14} /> Back to Intake Queue
        </button>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Telephone-Originated Intake Console
          </h1>
          <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200">
            OPS-S12
          </span>
        </div>
        <p className="text-xs text-slate-500 mt-1">
          Atomic find-or-create intake for inbound emergency helpline calls (108 / Operations Hotline).
        </p>
      </div>

      {createdBookingRef && createdBookingId ? (
        <div className="p-6 bg-white dark:bg-slate-800 rounded-2xl border border-emerald-200 shadow-sm space-y-4 text-center">
          <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
            <CheckCircle2 size={24} />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Telephone Intake Booking Created!
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Canonical reference: <strong className="font-mono text-emerald-700">{createdBookingRef}</strong>.
            Request added to the Intake Queue and verified from call intake notes.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              onClick={() => navigate(`/ops/bookings/${createdBookingId}`)}
              className="px-4 py-2 text-xs font-bold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-xs cursor-pointer"
            >
              Open Booking 360
            </button>
            <button
              onClick={() => navigate(`/ops/bookings/${createdBookingId}/allocation`)}
              className="px-4 py-2 text-xs font-bold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs cursor-pointer"
            >
              Allocate Ambulance
            </button>
            <button
              onClick={() => {
                setCreatedBookingRef(null);
                setCreatedBookingId(null);
              }}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
            >
              New Telephone Call Intake
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 space-y-6">
          {error && (
            <div className="p-3.5 bg-red-50 text-red-800 border border-red-200 rounded-xl text-xs flex items-center gap-2">
              <AlertTriangle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {duplicateWarning && (
            <div className="p-3.5 bg-amber-50 text-amber-900 border border-amber-200 rounded-xl text-xs flex items-start gap-2">
              <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
              <span>{duplicateWarning}</span>
            </div>
          )}

          {/* Caller Details */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
              <PhoneCall size={14} className="text-teal-600" />
              1. Inbound Caller Identity
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Caller Phone Number *
                </label>
                <input
                  type="text"
                  required
                  placeholder="+91 98450 12345"
                  value={formData.callerPhone}
                  onChange={(e) => setFormData({ ...formData, callerPhone: e.target.value })}
                  onBlur={handlePhoneBlur}
                  className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Caller Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Suresh Kumar"
                  value={formData.callerName}
                  onChange={(e) => setFormData({ ...formData, callerName: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Relationship to Patient
                </label>
                <select
                  aria-label="Relationship to Patient"
                  value={formData.relationship}
                  onChange={(e) => setFormData({ ...formData, relationship: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="Self">Self</option>
                  <option value="Spouse">Spouse</option>
                  <option value="Child / Son / Daughter">Child / Son / Daughter</option>
                  <option value="Parent">Parent</option>
                  <option value="Doctor / Hospital Staff">Doctor / Hospital Staff</option>
                  <option value="Bystander / Colleague">Bystander / Colleague</option>
                </select>
              </div>
            </div>
          </div>

          {/* Patient Details */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-700 space-y-3">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
              <User size={14} className="text-teal-600" />
              2. Patient Medical Condition as Reported
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Patient Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rajesh Kumar"
                  value={formData.patientName}
                  onChange={(e) => setFormData({ ...formData, patientName: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Age
                </label>
                <input
                  aria-label="Age"
                  type="number"
                  value={formData.patientAge}
                  onChange={(e) => setFormData({ ...formData, patientAge: parseInt(e.target.value, 10) || 0 })}
                  className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Gender
                </label>
                <select
                  aria-label="Gender"
                  value={formData.patientGender}
                  onChange={(e) => setFormData({ ...formData, patientGender: e.target.value as any })}
                  className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Reported Symptoms / Clinical Condition *
              </label>
              <textarea
                rows={2}
                required
                placeholder="e.g. Acute breathlessness, chest discomfort for 30 mins, history of diabetes and hypertension"
                value={formData.conditionSummary}
                onChange={(e) => setFormData({ ...formData, conditionSummary: e.target.value })}
                className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Route & Destination */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-700 space-y-3">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
              <MapPin size={14} className="text-teal-600" />
              3. Route & Destination Hospital
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Exact Pickup Address & Landmark *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Flat 302, Palm Heights, 12th Main Indiranagar"
                  value={formData.pickupAddress}
                  onChange={(e) => setFormData({ ...formData, pickupAddress: e.target.value })}
                  onBlur={handlePhoneBlur}
                  className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Destination Hospital *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Manipal Hospital Old Airport Rd"
                  value={formData.destinationHospital}
                  onChange={(e) => setFormData({ ...formData, destinationHospital: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Ambulance Tier & Equipment */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-700 space-y-3">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
              <Car size={14} className="text-teal-600" />
              4. Service Category & Equipment Mandates
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Service Category
                </label>
                <select
                  aria-label="Service Category"
                  value={formData.serviceType}
                  onChange={(e) => setFormData({ ...formData, serviceType: e.target.value as ServiceType })}
                  className="w-full text-xs p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="ALS">Advanced Life Support (ALS)</option>
                  <option value="BLS">Basic Life Support (BLS)</option>
                  <option value="PEDIATRIC">Pediatric / Neonatal</option>
                  <option value="PATIENT_TRANSPORT">Patient Transport</option>
                </select>
              </div>

              <div className="sm:col-span-2 flex items-center gap-4 pt-4">
                <label className="flex items-center gap-2 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={formData.oxygenRequired}
                    onChange={(e) => setFormData({ ...formData, oxygenRequired: e.target.checked })}
                    className="rounded text-teal-600"
                  />
                  <span>Oxygen Support</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={formData.ventilatorRequired}
                    onChange={(e) => setFormData({ ...formData, ventilatorRequired: e.target.checked })}
                    className="rounded text-purple-600"
                  />
                  <span>ICU Ventilator</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={formData.doctorRequired}
                    onChange={(e) => setFormData({ ...formData, doctorRequired: e.target.checked })}
                    className="rounded text-rose-600"
                  />
                  <span>Doctor Onboard</span>
                </label>
              </div>
            </div>
          </div>

          {/* Submit */}
          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => navigate('/ops/intake')}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold rounded-xl bg-teal-600 hover:bg-teal-700 text-white shadow-xs disabled:opacity-50 cursor-pointer"
            >
              <Send size={14} />
              <span>{submitting ? 'Creating Intake...' : 'Register Telephone Intake'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
