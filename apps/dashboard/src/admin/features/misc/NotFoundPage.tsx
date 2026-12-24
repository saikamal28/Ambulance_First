import React from 'react';
import { Link } from 'react-router-dom';
import { FileQuestion } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#E6E9EF] flex items-center justify-center p-6 text-center">
      <div className="bg-white rounded-[14px] p-8 max-w-[420px] w-full border border-[#ECEEF3] shadow-[0_8px_24px_rgba(17,24,39,0.08)]">
        <div className="w-12 h-12 rounded-[12px] bg-[#F1F5FD] text-[#4B5563] flex items-center justify-center mx-auto mb-4 border border-[#ECEEF3]">
          <FileQuestion className="w-6 h-6 stroke-[1.5]" />
        </div>
        <h2 className="text-[18px] font-semibold text-[#111827]">
          Page Not Found / Record Unavailable
        </h2>
        <p className="text-[13px] text-[#596273] mt-2 leading-relaxed">
          The requested operational resource does not exist, has been archived, or is restricted under role access policy.
        </p>
        <div className="mt-6">
          <Link
            to="/admin/dashboard"
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-[8px] bg-[#111318] text-white text-[13px] font-medium hover:bg-[#23242B] transition-colors"
          >
            Return to Operations Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
};
