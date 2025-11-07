"use client";

import { FileText, ExternalLink } from "lucide-react";
import { Button } from "~/components/ui/button";

interface SourceCitationProps {
  sourceNumber: number;
  filename: string;
  pageNumber?: number;
  content?: string;
  onClick?: () => void;
}

export default function SourceCitation({
  sourceNumber,
  filename,
  pageNumber,
  content,
  onClick,
}: SourceCitationProps) {
  return (
    <div className="group rounded-lg border bg-gray-50 p-3 transition-colors hover:bg-gray-100">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center space-x-2">
            <FileText className="h-4 w-4 text-gray-500" />
            <span className="text-sm font-semibold text-gray-900">
              Source {sourceNumber}
            </span>
          </div>
          <p className="mt-1 text-sm text-gray-700">{filename}</p>
          {pageNumber && (
            <p className="mt-1 text-xs text-gray-500">Page {pageNumber}</p>
          )}
          {content && (
            <p className="mt-2 line-clamp-2 text-xs text-gray-600">
              {content}
            </p>
          )}
        </div>
        {onClick && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onClick}
            className="ml-2 shrink-0"
          >
            <ExternalLink className="h-4 w-4" />
            <span className="ml-1 hidden sm:inline">View</span>
          </Button>
        )}
      </div>
    </div>
  );
}

