import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { StaffRole } from '../../features/customer-care/domain/types';
import { useAuth } from './AuthContext';

interface RequireAuthProps {
  children: React.ReactNode;
  allowedRoles?: StaffRole[];
}

export const RequireAuth: React.FC<RequireAuthProps> = ({ children, allowedRoles }) => {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();

  if (!isAuthenticated || !user) {
    return <Navigate to="/staff/sign-in" state={{ from: location }} replace />;
  }

  if (user.mustChangePassword) {
    return <Navigate to="/staff/change-password" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/staff/access-denied" replace />;
  }

  return <>{children}</>;
};
