"use client";

import { useState } from "react";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { FileText, Trash2, Calendar, HardDrive } from "lucide-react";
import { api } from "~/trpc/react";

export default function PDFsPage() {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const { data: pdfs, isLoading, refetch } = api.pdf.getAllPdfs.useQuery();
  const deletePdfMutation = api.pdf.deletePdf.useMutation({
    onSuccess: () => {
      void refetch();
      setDeletingId(null);
    },
  });

  const handleDelete = async (id: string) => {
    if (confirm("Are you sure you want to delete this PDF?")) {
      setDeletingId(id);
      await deletePdfMutation.mutateAsync({ id });
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + " KB";
    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  };

  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <div className="p-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">My PDFs</h1>
          <p className="mt-2 text-gray-600">
            Manage your uploaded PDF documents
          </p>
        </div>
        <Button onClick={() => (window.location.href = "/dashboard/upload")}>
          Upload New PDF
        </Button>
      </div>

      {isLoading ? (
        <div className="text-center">
          <p className="text-gray-500">Loading PDFs...</p>
        </div>
      ) : pdfs && pdfs.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No PDFs yet</CardTitle>
            <CardDescription>
              Upload your first PDF to get started with AI-powered document
              search
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => (window.location.href = "/dashboard/upload")}>
              Upload PDF
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {pdfs?.map((pdf) => (
            <Card key={pdf.id} className="transition-shadow hover:shadow-lg">
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-2">
                    <FileText className="h-5 w-5 text-blue-600" />
                    <CardTitle className="line-clamp-2 text-base">
                      {pdf.filename}
                    </CardTitle>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 text-sm text-gray-600">
                  <div className="flex items-center space-x-2">
                    <HardDrive className="h-4 w-4" />
                    <span>{formatFileSize(pdf.fileSize)}</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Calendar className="h-4 w-4" />
                    <span>Uploaded {formatDate(pdf.createdAt)}</span>
                  </div>
                </div>
                <div className="mt-4 flex space-x-2">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleDelete(pdf.id)}
                    disabled={deletingId === pdf.id}
                  >
                    <Trash2 className="h-4 w-4" />
                    {deletingId === pdf.id ? "Deleting..." : "Delete"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
