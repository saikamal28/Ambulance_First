import React from 'react';
import { createBrowserRouter, Navigate, Outlet, useParams } from 'react-router-dom';
import { RequireAuth } from './auth/RequireAuth';

import { SignInPage } from '../features/customer-care/pages/SignInPage';

import { useAuth } from './auth/AuthContext';
import { AppErrorPage } from './AppErrorPage';
import { lazyPage } from './lazyPage';
import { AdminDashboard, CustomerCareLayout, OpsDashboardPage } from './screens';

// Screens load when they are needed; the first ones are in screens.ts.
const AdminPublicRoutes = React.lazy(() => import('../admin/AdminPublicRoutes'));
const RequestsPage = lazyPage(() => import('../features/customer-care/pages/RequestsPage'), 'RequestsPage');
const IntakeQueuePage = lazyPage(() => import('../features/customer-care/pages/IntakeQueuePage'), 'IntakeQueuePage');
const ContactPendingPage = lazyPage(() => import('../features/customer-care/pages/ContactPendingPage'), 'ContactPendingPage');
const VerificationPendingPage = lazyPage(() => import('../features/customer-care/pages/VerificationPendingPage'), 'VerificationPendingPage');
const VerifiedBookingsPage = lazyPage(() => import('../features/customer-care/pages/VerifiedBookingsPage'), 'VerifiedBookingsPage');
const ReportsPage = lazyPage(() => import('../features/customer-care/pages/ReportsPage'), 'ReportsPage');
const AffectedBookingsPage = lazyPage(() => import('../features/customer-care/pages/AffectedBookingsPage'), 'AffectedBookingsPage');
const ActiveTripsPage = lazyPage(() => import('../features/customer-care/pages/ActiveTripsPage'), 'ActiveTripsPage');
const ResolvedBookingsPage = lazyPage(() => import('../features/customer-care/pages/ResolvedBookingsPage'), 'ResolvedBookingsPage');
const NotificationsPage = lazyPage(() => import('../features/customer-care/pages/NotificationsPage'), 'NotificationsPage');
const BookingDetailsPage = lazyPage(() => import('../features/customer-care/pages/BookingDetailsPage'), 'BookingDetailsPage');
const VerificationPage = lazyPage(() => import('../features/customer-care/pages/VerificationPage'), 'VerificationPage');
const QuoteBuilderPage = lazyPage(() => import('../features/customer-care/pages/QuoteBuilderPage'), 'QuoteBuilderPage');
const ProfilePage = lazyPage(() => import('../features/customer-care/pages/ProfilePage'), 'ProfilePage');
const ChangePasswordPage = lazyPage(() => import('../features/customer-care/pages/PasswordPages'), 'ChangePasswordPage');
const ForgotPasswordPage = lazyPage(() => import('../features/customer-care/pages/PasswordPages'), 'ForgotPasswordPage');
const ResetPasswordPage = lazyPage(() => import('../features/customer-care/pages/PasswordPages'), 'ResetPasswordPage');
const AccessDeniedPage = lazyPage(() => import('../features/customer-care/pages/AccessDeniedPage'), 'AccessDeniedPage');
const NotFoundPage = lazyPage(() => import('../features/customer-care/pages/NotFoundPage'), 'NotFoundPage');
const TelephoneIntakePage = lazyPage(() => import('../features/customer-care/pages/TelephoneIntakePage'), 'TelephoneIntakePage');
const DraftsPage = lazyPage(() => import('../features/customer-care/pages/DraftsPage'), 'DraftsPage');
const ReadyForQuotePage = lazyPage(() => import('../features/customer-care/pages/ReadyForQuotePage'), 'ReadyForQuotePage');
const ReviewChecklistPage = lazyPage(() => import('../features/customer-care/pages/ReviewChecklistPage'), 'ReviewChecklistPage');
const QuoteQueuesPage = lazyPage(() => import('../features/customer-care/pages/QuoteQueuesPage'), 'QuoteQueuesPage');
const AllocationPage = lazyPage(() => import('../features/customer-care/pages/AllocationPage'), 'AllocationPage');
const AllocationWorkspacePage = lazyPage(() => import('../features/customer-care/pages/AllocationWorkspacePage'), 'AllocationWorkspacePage');
const OperationalReadinessPage = lazyPage(() => import('../features/customer-care/pages/OperationalReadinessPage'), 'OperationalReadinessPage');
const TelemetryPage = lazyPage(() => import('../features/customer-care/pages/TelemetryPage'), 'TelemetryPage');
const CareRequestsPage = lazyPage(() => import('../features/customer-care/pages/CareRequestsPage'), 'CareRequestsPage');
const CareBookingDetailsPage = lazyPage(() => import('../features/customer-care/pages/CareBookingDetailsPage'), 'CareBookingDetailsPage');
const ExceptionsPage = lazyPage(() => import('../features/customer-care/pages/ExceptionsPage'), 'ExceptionsPage');
const CrewReportsPage = lazyPage(() => import('../features/customer-care/pages/CrewReportsPage'), 'CrewReportsPage');
const SupportTicketsPage = lazyPage(() => import('../features/customer-care/pages/SupportTicketsPage'), 'SupportTicketsPage');
const DriverReviewsPage = lazyPage(() => import('../features/customer-care/pages/DriverReviewsPage'), 'DriverReviewsPage');
const HelpPage = lazyPage(() => import('../features/customer-care/pages/HelpPage'), 'HelpPage');
const ThemePreviewPage = lazyPage(() => import('../features/customer-care/pages/ThemePreviewPage'), 'ThemePreviewPage');
const DeleteAccountPage = lazyPage(() => import('../features/public/DeleteAccountPage'), 'DeleteAccountPage');
const PrivacyPolicyPage = lazyPage(() => import('../features/public/PolicyPages'), 'PrivacyPolicyPage');
const TermsPage = lazyPage(() => import('../features/public/PolicyPages'), 'TermsPage');

// Shared routes for operations workspace
const opsChildren = [
  { index: true, element: <Navigate to="dashboard" replace /> },
  { path: 'dashboard', element: <OpsDashboardPage /> },
  { path: 'affected-bookings', element: <AffectedBookingsPage /> },
  { path: 'affected-bookings/:caseId', element: <AffectedBookingsPage /> },
  { path: 'live-chat', element: <Navigate to="/ops/dashboard" replace /> },
  { path: 'requests', element: <RequestsPage /> },
  { path: 'reports', element: <ReportsPage /> },
  { path: 'intake', element: <IntakeQueuePage /> },
  { path: 'contact-pending', element: <ContactPendingPage /> },
  { path: 'verification-pending', element: <VerificationPendingPage /> },
  { path: 'verified', element: <VerifiedBookingsPage /> },

  // Specialized Intake & Verification
  { path: 'telephone-intake', element: <TelephoneIntakePage /> },
  { path: 'drafts', element: <DraftsPage /> },

  // Quotation Management
  { path: 'ready-for-quote', element: <ReadyForQuotePage /> },
  { path: 'quotes/preparing', element: <QuoteQueuesPage /> },
  { path: 'quotes/awaiting-customer', element: <QuoteQueuesPage /> },
  { path: 'quotes/accepted', element: <QuoteQueuesPage /> },
  { path: 'quotes/closed', element: <QuoteQueuesPage /> },
  { path: 'price-list', element: <Navigate to="/integration" replace /> },

  // Fleet Allocation & Active Trips (Operations owns allocation)
  { path: 'allocation', element: <AllocationPage /> },
  { path: 'active-trips', element: <ActiveTripsPage /> },

  // Home Care & Rehab (View Only for Customer Care)
  { path: 'care', element: <Navigate to="/ops/care/bookings" replace /> },
  { path: 'care/bookings', element: <CareRequestsPage /> },
  { path: 'care/bookings/:bookingId', element: <CareBookingDetailsPage /> },
  { path: 'care/scheduled', element: <Navigate to="/ops/care/bookings" replace /> },

  // Redirect old care URLs to /ops/care/bookings so no link breaks
  { path: 'care/requests', element: <Navigate to="/ops/care/bookings" replace /> },
  { path: 'care/intake-routing', element: <Navigate to="/ops/care/bookings" replace /> },
  { path: 'care/offers', element: <Navigate to="/ops/care/bookings" replace /> },
  { path: 'care/exceptions', element: <Navigate to="/ops/care/bookings" replace /> },
  { path: 'care/settlements', element: <Navigate to="/ops/care/bookings" replace /> },

  // Operations Control & Resolution
  { path: 'exceptions', element: <ExceptionsPage /> },
  { path: 'crew-reports', element: <CrewReportsPage /> },
  { path: 'support-tickets', element: <SupportTicketsPage /> },
  { path: 'driver-reviews', element: <DriverReviewsPage /> },
  { path: 'resolved', element: <ResolvedBookingsPage /> },
  { path: 'notifications', element: <NotificationsPage /> },
  { path: 'profile', element: <ProfilePage /> },
  { path: 'help', element: <HelpPage /> },
  ...(import.meta.env.DEV
    ? [{ path: 'dev/theme-preview', element: <ThemePreviewPage /> }]
    : []),

  // Scoped Booking Surfaces
  { path: 'bookings', element: <RequestsPage /> },
  { path: 'bookings/:bookingId', element: <BookingDetailsPage /> },
  { path: 'bookings/:bookingId/verify', element: <VerificationPage /> },
  { path: 'bookings/:bookingId/review', element: <ReviewChecklistPage /> },
  { path: 'bookings/:bookingId/quote/new', element: <QuoteBuilderPage /> },
  { path: 'bookings/:bookingId/allocation', element: <AllocationWorkspacePage /> },
  { path: 'bookings/:bookingId/readiness', element: <OperationalReadinessPage /> },
  { path: 'bookings/:bookingId/telemetry', element: <TelemetryPage /> },
  { path: 'bookings/:bookingId/care/intake-routing', element: <Navigate to="/ops/care/bookings" replace /> },
  { path: 'bookings/:bookingId/care/provider', element: <Navigate to="/ops/care/bookings" replace /> },
  { path: 'bookings/:bookingId/care/fee', element: <Navigate to="/ops/care/bookings" replace /> },
  { path: 'quotes/:quoteId', element: <QuoteBuilderPage /> },
];

function LegacyQuoteRedirect() {
  const { bookingId } = useParams();
  return <Navigate to={`/ops/bookings/${bookingId}/quote/new`} replace />;
}

function RoleHomeRedirect() {
  const { isAuthenticated, user } = useAuth();

  if (!isAuthenticated || !user) {
    return <Navigate to="/staff/sign-in" replace />;
  }

  if (user.role === 'UNASSIGNED') {
    return <Navigate to="/staff/access-denied" replace />;
  }

  return <Navigate to={user.role === 'ADMIN' ? '/admin/dashboard' : '/ops/dashboard'} replace />;
}

export const router = createBrowserRouter([
  {
  // Any screen that fails shows a friendly page (details go to the server log, not the console).
  errorElement: <AppErrorPage />,
  element: (
    <React.Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading…</div>}>
      <Outlet />
    </React.Suspense>
  ),
  children: [
  // Legacy integration simulator removed: all Operations screens use the primary workspace.
  { path: '/integration', element: <Navigate to="/ops/dashboard" replace /> },
  {
    path: '/',
    element: <RoleHomeRedirect />,
  },
  {
    path: '/staff/sign-in',
    element: <SignInPage />,
  },
  {
    path: '/staff/forgot-password',
    element: <ForgotPasswordPage />,
  },
  {
    // First sign-in with a one-time password (and any later password change).
    path: '/staff/change-password',
    element: <ChangePasswordPage />,
  },
  {
    // Opened from the password-reset e-mail; serves staff and mobile-app users alike.
    path: '/reset-password',
    element: <ResetPasswordPage />,
  },
  {
    path: '/staff/access-denied',
    element: <AccessDeniedPage />,
  },
  {
    path: '/admin/*',
    element: (
      <RequireAuth allowedRoles={['ADMIN']}>
        <AdminDashboard />
      </RequireAuth>
    ),
  },
  { path: '/verify/*', element: <AdminPublicRoutes /> },
  // Public pages for the store listings (no sign-in).
  { path: '/privacy', element: <PrivacyPolicyPage /> },
  { path: '/terms', element: <TermsPage /> },
  { path: '/delete-account', element: <DeleteAccountPage /> },
  { path: '/crew/*', element: <AdminPublicRoutes /> },

  // Canonical /ops route tree from specification sitemap
  {
    path: '/ops',
    element: (
      <RequireAuth allowedRoles={['OPERATOR', 'SUPERVISOR']}>
        <CustomerCareLayout />
      </RequireAuth>
    ),
    children: opsChildren,
  },

  // Backwards-compatible /staff/customer-care route tree
  {
    path: '/staff/customer-care',
    element: (
      <RequireAuth allowedRoles={['OPERATOR', 'SUPERVISOR']}>
        <CustomerCareLayout />
      </RequireAuth>
    ),
    children: opsChildren,
  },

  // Convenience direct aliases
  {
    path: '/bookings/:bookingId/quote/new',
    element: <LegacyQuoteRedirect />,
  },
  {
    path: '*',
    element: <NotFoundPage />,
  },
  ],
  },
]);
