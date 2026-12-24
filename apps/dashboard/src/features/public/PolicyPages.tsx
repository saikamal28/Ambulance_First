import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getPublicContact, type PublicContact } from './publicApi';
import { PublicShell } from './PublicShell';

// Public privacy policy and terms of use, linked from the store listings and the apps.
// The wording describes what the apps and the server actually do (see backend/ and the privacy manifest). It is a
// starting text: have it reviewed by your legal adviser and fill the company details in POLICY below before launch.
const POLICY = {
  updated: '16 December 2026',
  // Your registered company name and address, as on your incorporation papers. Shown in both pages.
  company: 'Ambulance First',
  address: '',
};

function useContact() {
  const [c, setC] = useState<PublicContact | null>(null);
  useEffect(() => {
    getPublicContact().then(setC).catch(() => setC(null));
  }, []);
  return c;
}

const H: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h2 className="mt-7 text-lg font-semibold text-slate-900">{children}</h2>
);

const Contact: React.FC<{ c: PublicContact | null }> = ({ c }) => (
  <p>
    {POLICY.company}
    {POLICY.address && <>, {POLICY.address}</>}
    {c?.operationsEmail && (
      <>
        {' '}· E-mail <a className="underline" href={`mailto:${c.operationsEmail}`}>{c.operationsEmail}</a>
      </>
    )}
    {c?.operationsPhone && <> · Phone {c.operationsPhone}</>}
  </p>
);

export const PrivacyPolicyPage: React.FC = () => {
  const c = useContact();
  useEffect(() => {
    document.title = 'Privacy policy - Ambulance First';
  }, []);
  return (
    <PublicShell title="Privacy policy" updated={POLICY.updated}>
      <div className="space-y-3 text-sm leading-6 text-slate-700">
        <p>
          This policy explains what personal data the Ambulance First apps and website collect, why, who sees it and
          the choices you have. It covers customers, family members who book for a patient, ambulance drivers and care
          providers (doctors, nurses, lab technicians, caregivers, dietitians and equipment delivery staff). We process
          personal data under India&apos;s Digital Personal Data Protection Act, 2023.
        </p>
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
          In a life-threatening emergency, call 112 first. Ambulance First helps arrange transport and care; it does
          not replace emergency services.
        </p>

        <H>What we collect</H>
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Account details:</b> name, e-mail, phone number and a password (stored only as a one-way hash).</li>
          <li><b>Patient details you give for a booking:</b> name, age, gender, relationship to you, the medical condition
            and needs (for example oxygen or a stretcher) and the hospital to go to.</li>
          <li><b>Addresses and location:</b> pickup and drop addresses you enter or choose on the map. For drivers, the
            phone&apos;s location while on duty and every few seconds during a trip, so the customer and our operations team
            can follow the ambulance.</li>
          <li><b>Payments:</b> amounts, payment status and references. Card and UPI details are handled by our payment
            partner (Razorpay); we never see or store your full card number.</li>
          <li><b>Documents from drivers and providers:</b> licences, registrations and ID documents uploaded for
            verification.</li>
          <li><b>Messages and records:</b> support tickets, call notes made by our operations team, ratings and reviews.</li>
          <li><b>Technical data:</b> sign-in times, the device&apos;s push notification token and the IP address of
            requests, used for security.</li>
        </ul>
        <p>We do not use your data for advertising, we do not track you across other apps or websites, and we do not sell
          personal data.</p>

        <H>Why we use it</H>
        <ul className="list-disc space-y-1 pl-5">
          <li>To take, quote, dispatch and complete your ambulance or home care booking.</li>
          <li>To show you, and the people helping you, where the ambulance is and when it will arrive.</li>
          <li>To verify drivers and care providers before they can take bookings.</li>
          <li>To take payments, issue invoices and handle refunds.</li>
          <li>To send you booking updates by notification or e-mail.</li>
          <li>To keep accounts secure (for example limiting repeated wrong passwords) and to meet legal duties.</li>
        </ul>

        <H>Who can see it</H>
        <ul className="list-disc space-y-1 pl-5">
          <li>Our operations staff, to manage your booking.</li>
          <li>The driver or care provider assigned to your booking, who sees only what they need for that trip or visit.</li>
          <li>Service providers who run parts of the service for us: cloud hosting, e-mail delivery, push notifications
            (Google Firebase), maps (OpenStreetMap-based services) and payments (Razorpay). They may use the data only to
            provide that service.</li>
          <li>Hospitals you choose as a destination, when needed for the handover.</li>
          <li>Authorities, when the law requires it.</li>
        </ul>

        <H>How long we keep it</H>
        <p>
          Account details are kept while your account is open. Bookings, payments and invoices are kept for as long as
          Indian tax and health-record laws require, without your personal details once you delete your account.
          Driver location points are kept for 90 days, then removed or kept only in summary form.
        </p>

        <H>Your rights and choices</H>
        <ul className="list-disc space-y-1 pl-5">
          <li>See and correct your details in the app profile.</li>
          <li>Download a copy of your data in the app (Profile, then Download my data).</li>
          <li>Delete your account in the app or on <Link className="underline" to="/delete-account">this page</Link>.</li>
          <li>Turn off location or notifications in your phone&apos;s settings. Without location, live tracking and
            driver dispatch will not work.</li>
          <li>Withdraw consent or raise a complaint with us (below). If you are not satisfied, you can complain to the
            Data Protection Board of India.</li>
        </ul>

        <H>Security</H>
        <p>
          Data travels over encrypted connections (HTTPS). Passwords are stored as one-way hashes. Staff access is limited
          by role, and important actions are recorded in an audit log.
        </p>

        <H>Children</H>
        <p>Accounts are for adults (18 or over). A parent or guardian can book for a child as the patient.</p>

        <H>Changes</H>
        <p>We will update the date at the top when this policy changes, and tell you in the app about important changes.</p>

        <H>Contact and grievance officer</H>
        <Contact c={c} />
      </div>
    </PublicShell>
  );
};

export const TermsPage: React.FC = () => {
  const c = useContact();
  useEffect(() => {
    document.title = 'Terms of use - Ambulance First';
  }, []);
  return (
    <PublicShell title="Terms of use" updated={POLICY.updated}>
      <div className="space-y-3 text-sm leading-6 text-slate-700">
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
          In a life-threatening emergency, call 112 first. Ambulance First arranges ambulance transport and home care; it
          is not an emergency service and does not give medical advice in the app.
        </p>
        <H>The service</H>
        <p>
          You can request an ambulance or a home care visit, see a quote or estimated fare, and follow your booking. A
          booking is confirmed when you accept the quote or when our team confirms the visit. Arrival times are
          estimates and depend on traffic and availability.
        </p>
        <H>Your account</H>
        <p>Give true details, keep your password private and tell us if you think someone else used your account.</p>
        <H>Prices, payment and refunds</H>
        <p>
          Prices are shown before you confirm. Home care visits are priced per visit (first hour plus each extra hour).
          If you cancel a paid booking, our team reviews it and refunds what is due to the original payment method.
        </p>
        <H>Drivers and care providers</H>
        <p>
          Drivers and providers must be verified before taking bookings and must keep their documents valid. Care is
          given by the provider, who is responsible for their professional conduct.
        </p>
        <H>Acceptable use</H>
        <p>Do not make false bookings, misuse the service or abuse our staff, drivers or providers. We may close accounts
          that do.</p>
        <H>Privacy</H>
        <p>See our <Link className="underline" to="/privacy">privacy policy</Link>.</p>
        <H>Contact</H>
        <Contact c={c} />
      </div>
    </PublicShell>
  );
};
