/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { RouterProvider } from 'react-router-dom';
import { router } from './app/router';
import { AuthProvider } from './app/auth/AuthContext';
import { ThemeProvider } from './app/theme/ThemeProvider';
import { BusErrorBanner } from './components/BusErrorBanner';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <RouterProvider router={router} />
        <BusErrorBanner />
      </AuthProvider>
    </ThemeProvider>
  );
}
