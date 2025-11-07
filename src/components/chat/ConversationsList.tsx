"use client";

import { useState } from "react";
import { api } from "~/trpc/react";
import { Button } from "~/components/ui/button";
import { Plus, MessageSquare, Trash2, Loader2 } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

interface ConversationsListProps {
  selectedConversationId: string | null;
  onSelectConversation: (conversationId: string | null) => void;
}

export default function ConversationsList({
  selectedConversationId,
  onSelectConversation,
}: ConversationsListProps) {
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
    // Navigate to chat page without ID
    if (typeof window !== "undefined") {
      window.location.href = "/dashboard/chat";
    }
  };

  const formatTitle = (title: string | null, updatedAt: Date) => {
    if (title) return title;
    return `Conversation ${formatDistanceToNow(new Date(updatedAt), { addSuffix: true })}`;
  };

  return (
    <div className="flex flex-col border-t bg-white">
      {/* Header */}
      <div className="flex items-center justify-between border-b bg-white p-3">
        <h2 className="text-sm font-semibold text-gray-900">My Chats</h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleNewConversation}
          title="New conversation"
          className="h-7 w-7 p-0"
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>

      {/* Conversations List */}
      <div className="h-[376px] overflow-y-auto">
        {isLoading ? (
          <div className="flex h-full items-center justify-center p-4">
            <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
          </div>
        ) : !conversations || conversations.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center p-4 text-center">
            <MessageSquare className="mb-2 h-8 w-8 text-gray-400" />
            <p className="text-xs text-gray-500">No conversations yet</p>
            <p className="mt-1 text-xs text-gray-400">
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
                  className={`group relative cursor-pointer p-3 transition-colors hover:bg-gray-50 ${
                    isSelected ? "bg-blue-50" : ""
                  }`}
                  onClick={() => {
                    onSelectConversation(conversation.id);
                    // Navigate to chat page with conversation ID in URL
                    if (typeof window !== "undefined") {
                      window.location.href = `/dashboard/chat?id=${conversation.id}`;
                    }
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <h3
                        className={`truncate text-xs font-medium ${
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
                      className="h-6 w-6 opacity-0 transition-opacity group-hover:opacity-100"
                      onClick={(e) => handleDelete(conversation.id, e)}
                      disabled={isDeletingThis}
                      title="Delete conversation"
                    >
                      {isDeletingThis ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Trash2 className="h-3 w-3 text-red-500" />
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
  );
}

