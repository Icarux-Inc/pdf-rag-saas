"use client";

import { X } from "lucide-react";
import dynamic from "next/dynamic";
import { Button } from "~/components/ui/button";

// Dynamically import PDFViewer to prevent SSR issues with DOMMatrix
const PDFViewer = dynamic(() => import("~/components/pdf/PDFViewer"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center">
      <div className="text-gray-500">Loading PDF viewer...</div>
    </div>
  ),
});

interface PDFViewerSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  pdfUrl: string | null;
  pdfFilename?: string;
  initialPage?: number;
  highlightText?: string;
}

export default function PDFViewerSidebar({
  isOpen,
  onClose,
  pdfUrl,
  pdfFilename,
  initialPage = 1,
  highlightText,
}: PDFViewerSidebarProps) {
  if (!isOpen || !pdfUrl) return null;

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 z-40 bg-black/50 transition-opacity"
        onClick={onClose}
      />

      {/* Sidebar */}
      <div
        className={`fixed right-0 top-0 z-50 h-full w-full max-w-2xl bg-white shadow-2xl transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "translate-x-full lg:translate-x-0"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b bg-gray-50 p-4">
          <div className="flex-1">
            <h3 className="font-semibold text-gray-900">
              {pdfFilename ?? "PDF Viewer"}
            </h3>
            {initialPage && (
              <p className="text-sm text-gray-500">Page {initialPage}</p>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* PDF Viewer */}
        <div className="h-[calc(100vh-80px)]">
          <PDFViewer
            pdfUrl={pdfUrl}
            initialPage={initialPage}
            highlightText={highlightText}
          />
        </div>
      </div>
    </>
  );
}

