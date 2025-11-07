"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useDropzone } from "react-dropzone";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Upload, FileText, X, CheckCircle } from "lucide-react";
import { api } from "~/trpc/react";

export default function UploadPage() {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<
    Record<string, "pending" | "uploading" | "processing" | "done" | "error">
  >({});
  const [error, setError] = useState("");

  const uploadPdfMutation = api.pdf.uploadPdf.useMutation();
  const extractAndEmbedMutation = api.pdf.extractAndEmbedPdf.useMutation();

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const pdfFiles = acceptedFiles.filter(
      (file) => file.type === "application/pdf",
    );
    if (pdfFiles.length !== acceptedFiles.length) {
      setError("Only PDF files are allowed");
    } else {
      setError("");
    }
    setFiles((prev) => [...prev, ...pdfFiles]);
    pdfFiles.forEach((file) => {
      setUploadStatus((prev) => ({ ...prev, [file.name]: "pending" }));
    });
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "application/pdf": [".pdf"],
    },
    maxSize: 10 * 1024 * 1024, // 10MB
  });

  const removeFile = (fileName: string) => {
    setFiles((prev) => prev.filter((f) => f.name !== fileName));
    setUploadStatus((prev) => {
      const newStatus = { ...prev };
      delete newStatus[fileName];
      return newStatus;
    });
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const result = reader.result as string;
        // Remove the data:application/pdf;base64, prefix
        const base64 = result.split(",")[1];
        resolve(base64 ?? "");
      };
      reader.onerror = (error) => reject(error);
    });
  };

  const handleUpload = async () => {
    if (files.length === 0) return;

    setUploading(true);
    setError("");

    try {
      for (const file of files) {
        // Update status to uploading
        setUploadStatus((prev) => ({ ...prev, [file.name]: "uploading" }));

        // Convert file to base64
        const fileBase64 = await fileToBase64(file);

        // Upload via tRPC (server-side with admin permissions)
        const pdfRecord = await uploadPdfMutation.mutateAsync({
          filename: file.name,
          fileBase64,
          fileSize: file.size,
        });

        // Update status to processing
        setUploadStatus((prev) => ({ ...prev, [file.name]: "processing" }));

        // Extract text and generate embeddings
        await extractAndEmbedMutation.mutateAsync({
          pdfId: pdfRecord.id,
        });

        // Update status to done
        setUploadStatus((prev) => ({ ...prev, [file.name]: "done" }));
      }

      // Redirect to PDFs page after successful upload
      setTimeout(() => {
        router.push("/dashboard/pdfs");
      }, 1500);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An error occurred during upload",
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold">Upload PDFs</h1>
        <p className="mt-2 text-gray-600">
          Upload PDF documents to your knowledge base
        </p>
      </div>

      <div className="mx-auto max-w-3xl space-y-6">
        {/* Dropzone */}
        <Card>
          <CardHeader>
            <CardTitle>Select Files</CardTitle>
            <CardDescription>
              Drag and drop PDF files or click to browse (max 10MB per file)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div
              {...getRootProps()}
              className={`cursor-pointer rounded-lg border-2 border-dashed p-12 text-center transition-colors ${
                isDragActive
                  ? "border-blue-500 bg-blue-50"
                  : "border-gray-300 hover:border-gray-400"
              }`}
            >
              <input {...getInputProps()} />
              <Upload className="mx-auto mb-4 h-12 w-12 text-gray-400" />
              <p className="text-lg font-medium text-gray-700">
                {isDragActive
                  ? "Drop the files here..."
                  : "Drag & drop PDF files here"}
              </p>
              <p className="mt-2 text-sm text-gray-500">
                or click to select files
              </p>
            </div>
          </CardContent>
        </Card>

        {/* File list */}
        {files.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Files to Upload ({files.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {files.map((file) => (
                <div
                  key={file.name}
                  className="flex items-center justify-between rounded-lg border p-3"
                >
                  <div className="flex items-center space-x-3">
                    <FileText className="h-5 w-5 text-blue-600" />
                    <div>
                      <p className="font-medium">{file.name}</p>
                      <p className="text-sm text-gray-500">
                        {(file.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    {uploadStatus[file.name] === "done" && (
                      <CheckCircle className="h-5 w-5 text-green-600" />
                    )}
                    {uploadStatus[file.name] === "uploading" && (
                      <span className="text-sm text-blue-600">
                        Uploading...
                      </span>
                    )}
                    {uploadStatus[file.name] === "processing" && (
                      <span className="text-sm text-yellow-600">
                        Processing...
                      </span>
                    )}
                    {uploadStatus[file.name] === "error" && (
                      <span className="text-sm text-red-600">Error</span>
                    )}
                    {!uploading && uploadStatus[file.name] !== "done" && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeFile(file.name)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Error message */}
        {error && (
          <div className="rounded-md bg-red-50 p-4 text-sm text-red-800">
            {error}
          </div>
        )}

        {/* Upload button */}
        {files.length > 0 && (
          <Button
            onClick={handleUpload}
            disabled={uploading}
            className="w-full"
            size="lg"
          >
            {uploading ? "Uploading..." : `Upload ${files.length} file(s)`}
          </Button>
        )}
      </div>
    </div>
  );
}
