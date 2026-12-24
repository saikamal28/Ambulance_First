import { lazyPage } from './lazyPage';

// The first screens of both dashboards. The sign-in page fetches them while the person types the password.
export const CustomerCareLayout = lazyPage(() => import('../components/layout/CustomerCareLayout'), 'CustomerCareLayout');
export const OpsDashboardPage = lazyPage(() => import('../features/customer-care/pages/DashboardPage'), 'DashboardPage');
export const AdminDashboard = lazyPage(() => import('../admin/App'), 'default');
export const AdminDashboardPage = lazyPage(() => import('../admin/features/dashboard/DashboardPage'), 'DashboardPage');

export function preloadScreens() {
  for (const screen of [CustomerCareLayout, OpsDashboardPage, AdminDashboard, AdminDashboardPage]) screen.preload();
}
