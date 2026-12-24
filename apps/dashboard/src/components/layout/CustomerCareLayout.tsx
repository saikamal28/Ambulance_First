import React, { Suspense, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Topbar } from './Topbar';
import { Sidebar } from './Sidebar';
import { SosAlertBar } from './SosAlertBar';
import { HelpGuideModal } from '../feedback/HelpGuideModal';
import { GuidedTour } from '../feedback/GuidedTour';

export const CustomerCareLayout: React.FC = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isTourOpen, setIsTourOpen] = useState(false);

  return (
    <div className="h-dvh min-h-0 overflow-hidden bg-app-bg flex flex-col font-sans text-fg antialiased">
      {/* Topbar: clean, calm, only search, bell, and profile */}
      <Topbar
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        onOpenHelp={() => setIsHelpOpen(true)}
      />
      <SosAlertBar />

      <div className="flex flex-1 min-h-0 w-full max-w-full overflow-hidden">
        {/* Sidebar: 6 streamlined items */}
        <Sidebar
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
        />

        {/* Main content fills the available workspace width. */}
        <main tabIndex={0} className="flex-1 min-w-0 min-h-0 overflow-y-auto focus:outline-none px-3 py-4 sm:px-4 sm:py-5 lg:px-6 lg:py-6 w-full">
          <Suspense fallback={<p className="p-6 text-sm text-fg-muted">Loading…</p>}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      {/* Help Modal */}
      <HelpGuideModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        startTour={() => setIsTourOpen(true)}
      />

      {/* 4-Step Guided Tour */}
      <GuidedTour
        isOpen={isTourOpen}
        onClose={() => setIsTourOpen(false)}
      />
    </div>
  );
};
