import React, { Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { PrototypeProvider } from './lib/prototypeContext';
import { AdminLayout } from './components/layout/AdminLayout';
import { AdminAuthBridge } from './AdminAuthBridge';
import { lazyPage } from '../app/lazyPage';
import { AdminDashboardPage as DashboardPage } from '../app/screens';

// Load each screen only when its route is visited.
const KpiDrilldownPage = lazyPage(() => import('./features/dashboard/KpiDrilldownPage'), 'KpiDrilldownPage');
const BookingsListPage = lazyPage(() => import('./features/bookings/BookingsListPage'), 'BookingsListPage');
const BookingDetailPage = lazyPage(() => import('./features/bookings/BookingDetailPage'), 'BookingDetailPage');
const BookingExceptionPage = lazyPage(() => import('./features/bookings/BookingExceptionPage'), 'BookingExceptionPage');
const StaffListPage = lazyPage(() => import('./features/staff/StaffListPage'), 'StaffListPage');
const StaffOnboardingPage = lazyPage(() => import('./features/staff/StaffOnboardingPage'), 'StaffOnboardingPage');
const StaffResultPage = lazyPage(() => import('./features/staff/StaffResultPage'), 'StaffResultPage');
const StaffDetailPage = lazyPage(() => import('./features/staff/StaffDetailPage'), 'StaffDetailPage');
const StaffEditPage = lazyPage(() => import('./features/staff/StaffEditPage'), 'StaffEditPage');
const FleetListPage = lazyPage(() => import('./features/fleet/FleetListPage'), 'FleetListPage');
const AmbulanceRegistrationPage = lazyPage(() => import('./features/fleet/AmbulanceRegistrationPage'), 'AmbulanceRegistrationPage');
const AmbulanceDetailPage = lazyPage(() => import('./features/fleet/AmbulanceDetailPage'), 'AmbulanceDetailPage');
const AmbulanceEditPage = lazyPage(() => import('./features/fleet/AmbulanceEditPage'), 'AmbulanceEditPage');
const DriverRegistrationPage = lazyPage(() => import('./features/fleet/DriverRegistrationPage'), 'DriverRegistrationPage');
const DriverDetailPage = lazyPage(() => import('./features/fleet/DriverDetailPage'), 'DriverDetailPage');
const VerificationQueuePage = lazyPage(() => import('./features/verification/VerificationQueuePage'), 'VerificationQueuePage');
const VerificationReviewWorkspacePage = lazyPage(() => import('./features/verification/VerificationReviewWorkspacePage'), 'VerificationReviewWorkspacePage');
const VerificationRequirementsPage = lazyPage(() => import('./features/verification/VerificationRequirementsPage'), 'VerificationRequirementsPage');
const ProviderDirectoryPage = lazyPage(() => import('./features/providers/ProviderDirectoryPage'), 'ProviderDirectoryPage');
const ProviderOnboardingPage = lazyPage(() => import('./features/providers/ProviderOnboardingPage'), 'ProviderOnboardingPage');
const ProviderDetailPage = lazyPage(() => import('./features/providers/ProviderDetailPage'), 'ProviderDetailPage');
const ProviderFulfillmentPage = lazyPage(() => import('./features/providers/ProviderFulfillmentPage'), 'ProviderFulfillmentPage');
const ProviderSettlementsPage = lazyPage(() => import('./features/providers/ProviderSettlementsPage'), 'ProviderSettlementsPage');
const QuotationsListPage = lazyPage(() => import('./features/commercial/QuotationsListPage'), 'QuotationsListPage');
const QuotationDetailPage = lazyPage(() => import('./features/commercial/QuotationDetailPage'), 'QuotationDetailPage');
const FinanceOverviewPage = lazyPage(() => import('./features/commercial/FinanceOverviewPage'), 'FinanceOverviewPage');
const PaymentsPage = lazyPage(() => import('./features/commercial/PaymentsPage'), 'PaymentsPage');
const RateCardPage = lazyPage(() => import('./features/pricing/RateCardPage'), 'RateCardPage');
const PricingDraftPage = lazyPage(() => import('./features/pricing/PricingDraftPage'), 'PricingDraftPage');
const PricingPreviewPage = lazyPage(() => import('./features/pricing/PricingPreviewPage'), 'PricingPreviewPage');
const ReportsHubPage = lazyPage(() => import('./features/reports/ReportsHubPage'), 'ReportsHubPage');
const AuditRegistryPage = lazyPage(() => import('./features/oversight/AuditRegistryPage'), 'AuditRegistryPage');
const ExceptionsQueuePage = lazyPage(() => import('./features/oversight/ExceptionsQueuePage'), 'ExceptionsQueuePage');
const NotificationsPage = lazyPage(() => import('./features/oversight/NotificationsPage'), 'NotificationsPage');
const MedicineAuditOverviewPage = lazyPage(() => import('./features/medicine-audit/MedicineAuditOverviewPage'), 'MedicineAuditOverviewPage');
const MedicineAuditSubmissionsPage = lazyPage(() => import('./features/medicine-audit/MedicineAuditSubmissionsPage'), 'MedicineAuditSubmissionsPage');
const MedicineAuditDetailPage = lazyPage(() => import('./features/medicine-audit/MedicineAuditDetailPage'), 'MedicineAuditDetailPage');
const MedicineAuditCatalogPage = lazyPage(() => import('./features/medicine-audit/MedicineAuditCatalogAndSources'), 'MedicineAuditCatalogPage');
const MedicineAuditSourcesPage = lazyPage(() => import('./features/medicine-audit/MedicineAuditCatalogAndSources'), 'MedicineAuditSourcesPage');
const ProfilePage = lazyPage(() => import('./features/settings/ProfilePage'), 'ProfilePage');
const SystemStatusPage = lazyPage(() => import('./features/settings/SystemStatusPage'), 'SystemStatusPage');
const NotFoundPage = lazyPage(() => import('./features/misc/NotFoundPage'), 'NotFoundPage');

export function App() {
  return (
    <PrototypeProvider>
      <AdminAuthBridge>
        <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center text-sm text-gray-500" role="status">Loading page…</div>}>
        <Routes>
          {/* Public Auth */}
          {/* Admin uses the shared staff sign-in; the old admin-only login page is kept in the codebase but not routed. */}
          <Route path="login" element={<Navigate to="/staff/sign-in" replace />} />
<Route index element={<Navigate to="/admin/dashboard" replace />} />

          {/* Protected Workspace Layout */}
          <Route element={<AdminLayout />}>
            {/* Dashboard & KPI */}
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="dashboard/kpi/:metric" element={<KpiDrilldownPage />} />

            {/* Bookings */}
            <Route path="bookings" element={<BookingsListPage />} />
            <Route path="bookings/:bookingId" element={<BookingDetailPage />} />
            <Route path="bookings/:bookingId/timeline" element={<BookingDetailPage />} />
            <Route path="bookings/:bookingId/exception" element={<BookingExceptionPage />} />

            {/* Staff (Doctors, Nurses, Operators) */}
            <Route path="staff" element={<StaffListPage />} />
            <Route path="staff/new" element={<StaffOnboardingPage />} />
            <Route path="staff/new/result" element={<StaffResultPage />} />
            <Route path="staff/:staffId" element={<StaffDetailPage />} />
            <Route path="staff/:staffId/edit" element={<StaffEditPage />} />

            {/* Fleet & Drivers */}
            <Route path="fleet" element={<FleetListPage />} />
            <Route path="fleet/new" element={<AmbulanceRegistrationPage />} />
            <Route path="fleet/drivers/new" element={<DriverRegistrationPage />} />
            <Route path="fleet/drivers/:driverId" element={<DriverDetailPage />} />
            <Route path="fleet/:ambulanceId" element={<AmbulanceDetailPage />} />
            <Route path="fleet/:ambulanceId/edit" element={<AmbulanceEditPage />} />
            <Route path="fleet/:ambulanceId/driver" element={<AmbulanceDetailPage />} />

            {/* Verification Queue & Review Workspace (Update 2) */}
            <Route path="verification" element={<VerificationQueuePage />} />
            <Route path="verification/requirements" element={<VerificationRequirementsPage />} />
            <Route path="verification/:applicationId" element={<VerificationReviewWorkspacePage />} />

            {/* Care Provider Governance (ADM-S41 to ADM-S48) */}
            <Route path="providers" element={<ProviderDirectoryPage />} />
            <Route path="providers/new" element={<ProviderOnboardingPage />} />
            <Route path="providers/fulfillment" element={<ProviderFulfillmentPage />} />
            <Route path="providers/settlements" element={<ProviderSettlementsPage />} />
            <Route path="providers/:providerId" element={<ProviderDetailPage />} />
            <Route path="providers/:providerId/evidence" element={<ProviderDetailPage />} />
            <Route path="providers/:providerId/listing" element={<ProviderDetailPage />} />
            <Route path="providers/:providerId/team" element={<ProviderDetailPage />} />

            {/* Medicine Audit (Admin - Update 1) */}
            <Route path="medicine-audit" element={<MedicineAuditOverviewPage />} />
            <Route path="medicine-audit/submissions" element={<MedicineAuditSubmissionsPage />} />
            <Route path="medicine-audit/submissions/:auditId" element={<MedicineAuditDetailPage />} />
            <Route path="medicine-audit/catalog" element={<MedicineAuditCatalogPage />} />
            <Route path="medicine-audit/sources" element={<MedicineAuditSourcesPage />} />

            {/* Commercial & Finance */}
            <Route path="quotations" element={<QuotationsListPage />} />
            <Route path="quotations/:quotationId" element={<QuotationDetailPage />} />
            <Route path="finance" element={<Navigate to="/admin/finance/overview" replace />} />
            <Route path="finance/overview" element={<FinanceOverviewPage />} />
            <Route path="finance/collections" element={<FinanceOverviewPage />} />
            <Route path="finance/reconciliation" element={<FinanceOverviewPage />} />
            <Route path="finance/payments" element={<PaymentsPage />} />

            {/* Pricing */}
            <Route path="pricing" element={<Navigate to="/admin/pricing/rate-card" replace />} />
            <Route path="pricing/rate-card" element={<RateCardPage />} />
            <Route path="pricing/rate-card/edit" element={<PricingDraftPage />} />
            <Route path="pricing/rate-card/preview" element={<PricingPreviewPage />} />

            {/* Oversight */}
            <Route path="reports" element={<ReportsHubPage />} />
            <Route path="audit" element={<AuditRegistryPage />} />
            <Route path="audit/exceptions" element={<ExceptionsQueuePage />} />
            <Route path="notifications" element={<NotificationsPage />} />

            {/* Settings */}
            <Route path="settings" element={<Navigate to="/admin/settings/profile" replace />} />
            <Route path="settings/profile" element={<ProfilePage />} />
            <Route path="settings/preferences" element={<ProfilePage />} />
            <Route path="settings/system-status" element={<SystemStatusPage />} />
          </Route>

          {/* Fallback 404 */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
        </Suspense>
      </AdminAuthBridge>
    </PrototypeProvider>
  );
}

export default App;
