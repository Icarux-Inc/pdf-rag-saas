"use client";

import { useState } from "react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { X, Plus, MessageSquare, Trash2, Loader2, FileText } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import dynamic from "next/dynamic";

// Dynamically import PDFViewer to prevent SSR issues
const PDFViewer = dynamic(() => import("~/components/pdf/PDFViewer"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center">
      <div className="text-gray-500">Loading PDF viewer...</div>
    </div>
  ),
});

interface ConversationSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  selectedConversationId: string | null;
  onSelectConversation: (conversationId: string | null) => void;
  // PDF Viewer props
  pdfViewerState?: {
    isOpen: boolean;
    pdfUrl: string | null;
    pdfFilename: string | null;
    pageNumber: number;
    highlightText: string | null;
  };
  onClosePdfViewer?: () => void;
}

export default function ConversationSidebar({
  isOpen,
  onClose,
  selectedConversationId,
  onSelectConversation,
  pdfViewerState,
  onClosePdfViewer,
}: ConversationSidebarProps) {
  const [isDeleting, setIsDeleting] = useState<string | null>(null);

  const { data: conversations, isLoading, refetch } = api.conversation.list.useQuery();

  const deleteMutation = api.conversation.delete.useMutation({
    onSuccess: () => {
      refetch();
      // If we deleted the selected conversation, clear selection
      if (selectedConversationId === isDeleting) {
        onSelectConversation(null);
      }
      setIsDeleting(null);
    },
    onError: () => {
      setIsDeleting(null);
    },
  });

  const handleDelete = async (conversationId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Are you sure you want to delete this conversation?")) {
      setIsDeleting(conversationId);
      deleteMutation.mutate({ id: conversationId });
    }
  };

  const handleNewConversation = () => {
    onSelectConversation(null);
  };

  const formatTitle = (title: string | null, updatedAt: Date) => {
    if (title) return title;
    return `Conversation ${formatDistanceToNow(new Date(updatedAt), { addSuffix: true })}`;
  };

  const showPdfViewer = pdfViewerState?.isOpen && pdfViewerState?.pdfUrl;

  return (
    <>
      {/* Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 transition-opacity lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar Container */}
      <div
        className={`fixed left-0 top-0 z-50 h-full transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        } ${showPdfViewer ? "w-[calc(100vw-2rem)] lg:w-[calc(100vw-50%)]" : "w-80"}`}
      >
        <div className="flex h-full">
          {/* Conversations Panel */}
          <div className="flex h-full w-80 flex-shrink-0 flex-col bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b bg-gray-50 p-4">
          <h2 className="text-lg font-semibold text-gray-900">Conversations</h2>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleNewConversation}
              title="New conversation"
            >
              <Plus className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="lg:hidden"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
        </div>

        {/* Conversations List */}
        <div className="h-[calc(100vh-80px)] overflow-y-auto">
          {isLoading ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
            </div>
          ) : !conversations || conversations.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center">
              <MessageSquare className="mb-4 h-12 w-12 text-gray-400" />
              <p className="text-sm text-gray-500">No conversations yet</p>
              <p className="mt-2 text-xs text-gray-400">
                Start a new conversation to get started
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {conversations.map((conversation) => {
                const isSelected = conversation.id === selectedConversationId;
                const isDeletingThis = isDeleting === conversation.id;

                return (
                  <div
                    key={conversation.id}
                    className={`group relative cursor-pointer p-4 transition-colors hover:bg-gray-50 ${
                      isSelected ? "bg-blue-50" : ""
                    }`}
                    onClick={() => onSelectConversation(conversation.id)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <h3
                          className={`truncate text-sm font-medium ${
                            isSelected ? "text-blue-900" : "text-gray-900"
                          }`}
                        >
                          {formatTitle(conversation.title, conversation.updatedAt)}
                        </h3>
                        <div className="mt-1 flex items-center gap-2 text-xs text-gray-500">
                          <span>
                            {conversation._count.messages}{" "}
                            {conversation._count.messages === 1
                              ? "message"
                              : "messages"}
                          </span>
                          <span>•</span>
                          <span>
                            {formatDistanceToNow(new Date(conversation.updatedAt), {
                              addSuffix: true,
                            })}
                          </span>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="opacity-0 transition-opacity group-hover:opacity-100"
                        onClick={(e) => handleDelete(conversation.id, e)}
                        disabled={isDeletingThis}
                        title="Delete conversation"
                      >
                        {isDeletingThis ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4 text-red-500" />
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
          </div>

          {/* PDF Viewer Panel */}
          {showPdfViewer && (
            <div className="flex h-full flex-1 flex-col border-l bg-white shadow-xl">
              {/* PDF Viewer Header */}
              <div className="flex items-center justify-between border-b bg-gray-50 p-4">
                <div className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-gray-600" />
                  <div className="flex-1">
                    <h3 className="font-semibold text-gray-900">
                      {pdfViewerState.pdfFilename ?? "PDF Viewer"}
                    </h3>
                    {pdfViewerState.pageNumber && (
                      <p className="text-sm text-gray-500">
                        Page {pdfViewerState.pageNumber}
                      </p>
                    )}
                  </div>
                </div>
                {onClosePdfViewer && (
                  <Button variant="ghost" size="sm" onClick={onClosePdfViewer}>
                    <X className="h-5 w-5" />
                  </Button>
                )}
              </div>

              {/* PDF Viewer Content */}
              <div className="h-[calc(100vh-80px)]">
                <PDFViewer
                  pdfUrl={pdfViewerState.pdfUrl}
                  initialPage={pdfViewerState.pageNumber}
                  highlightText={pdfViewerState.highlightText ?? undefined}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

