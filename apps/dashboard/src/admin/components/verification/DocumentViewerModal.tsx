/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { X, ZoomIn, ZoomOut, FileText, Download, ShieldCheck } from 'lucide-react';
import { DocumentVersion } from '../../types';
import { loadDocument } from '../../data/documentStorage';

interface DocumentViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentTitle: string;
  documentType: string;
  version: DocumentVersion | undefined;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  isOpen,
  onClose,
  documentTitle,
  documentType,
  version,
}) => {
  const [zoom, setZoom] = useState<number>(100);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mime, setMime] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !version?.fileUrl) return undefined;
    let url: string | null = null;
    let cancelled = false;
    setBlobUrl(null);
    setError(null);
    loadDocument(version.fileUrl)
      .then(async (u) => {
        url = u;
        if (cancelled) return URL.revokeObjectURL(u);
        const blob = await fetch(u).then((r) => r.blob());
        setMime(blob.type);
        setBlobUrl(u);
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : 'Could not open the file.'));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [isOpen, version?.fileUrl]);

  if (!isOpen) return null;

  const isPdf = mime === 'application/pdf' || Boolean(version?.fileName?.toLowerCase().endsWith('.pdf'));

  const handleZoomIn = () => setZoom((z) => Math.min(z + 25, 200));
  const handleZoomOut = () => setZoom((z) => Math.max(z - 25, 50));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="bg-white w-full max-w-4xl h-[85vh] rounded-[16px] shadow-2xl flex flex-col overflow-hidden border border-[#ECEEF3]">
        {/* Top Header */}
        <div className="px-6 py-4 bg-[#14151A] text-white flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[8px] bg-[#2ED88A] text-[#14151A] flex items-center justify-center font-bold">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-white truncate max-w-md">{documentTitle}</h2>
              <div className="text-[11px] text-[#667085] flex items-center gap-2">
                <span>Type: {documentType}</span>
                <span>·</span>
                <span>Version: v{version?.versionNumber || 1}{version?.fileSizeMb ? ` (${version.fileSizeMb} MB)` : ''}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center bg-[#23242B] rounded-[8px] px-2 py-1 text-[12px] gap-2 text-[#E5E7EB]">
              <button onClick={handleZoomOut} className="p-1 hover:text-white" title="Zoom Out">
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-[11px]">{zoom}%</span>
              <button onClick={handleZoomIn} className="p-1 hover:text-white" title="Zoom In">
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              aria-label="Close"
              onClick={onClose}
              className="p-2 text-[#667085] hover:text-white hover:bg-[#23242B] rounded-[8px] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Viewer Content Body */}
        <div className="flex-1 bg-[#2C2D35] overflow-auto flex items-center justify-center p-6 relative">
          {error ? (
            <div className="bg-white rounded-[10px] p-6 text-center max-w-md space-y-2">
              <FileText className="w-8 h-8 mx-auto text-[#596273]" />
              <p className="text-[14px] font-semibold text-[#111827]">{error}</p>
              <p className="text-[12px] text-[#596273]">
                {version?.documentNumber ? `Document number: ${version.documentNumber}` : 'No document number recorded'}
              </p>
            </div>
          ) : !blobUrl ? (
            <p className="text-[13px] text-[#E5E7EB]">Opening the document…</p>
          ) : isPdf ? (
            <iframe title={documentTitle} src={blobUrl} className="bg-white rounded-[8px] h-full"
                    style={{ width: `${zoom}%`, minHeight: '100%' }} />
          ) : (
            <img src={blobUrl} alt={documentTitle} className="rounded-[8px] shadow-2xl bg-white"
                 style={{ width: `${zoom}%`, maxWidth: 'none' }} />
          )}
        </div>

        {/* Footer Controls */}
        <div className="px-6 py-3 bg-white border-t border-[#ECEEF3] flex items-center justify-between max-sm:flex-wrap max-sm:gap-y-2 shrink-0">
          <div className="flex items-center gap-2 text-[12px] text-[#4B5563]">
            <ShieldCheck className="w-4 h-4 text-[#166534]" />
            <span>Private file · opened with your sign-in · not cached</span>
            {blobUrl && (
              <a href={blobUrl} download={version?.fileName || documentTitle}
                 className="ml-3 inline-flex items-center gap-1 px-3 py-1.5 bg-[#F3F4F6] hover:bg-[#E5E7EB] rounded-[6px] font-medium">
                <Download className="w-3.5 h-3.5" /> Download
              </a>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-5 py-2 bg-[#1565F0] hover:bg-[#1351D0] text-white rounded-[8px] text-[13px] font-medium shadow-sm transition-colors"
            >
              Close Viewer &amp; Return to Review
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
