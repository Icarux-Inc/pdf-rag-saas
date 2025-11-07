"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useGeminiChat } from "~/hooks/useGeminiChat";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Send, Bot, User, Loader2 } from "lucide-react";
import { api } from "~/trpc/react";
import SourceCitation from "~/components/chat/SourceCitation";
import PDFViewerSidebar from "~/components/chat/PDFViewerSidebar";

interface Source {
  pdfId: string;
  filename: string;
  pageNumber?: number;
  content?: string;
  chunkId: string;
}

interface MessageWithSources {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
}

export default function ChatPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  
  // Get conversationId from URL params
  const urlConversationId = searchParams.get("id");
  const [conversationId, setConversationId] = useState<string | null>(urlConversationId);
  
  // Sync conversationId with URL
  useEffect(() => {
    if (urlConversationId !== conversationId) {
      setConversationId(urlConversationId);
    }
  }, [urlConversationId, conversationId]);
  
  // Load conversation when selected
  const { data: conversation, refetch: refetchConversation } = api.conversation.get.useQuery(
    { id: conversationId! },
    { enabled: !!conversationId }
  );

  const [input, setInput] = useState("");
  
  // PDF Viewer Sidebar state
  const [sidebarState, setSidebarState] = useState<{
    isOpen: boolean;
    pdfUrl: string | null;
    pdfFilename: string | null;
    pageNumber: number;
    highlightText: string | null;
  }>({
    isOpen: false,
    pdfUrl: null,
    pdfFilename: null,
    pageNumber: 1,
    highlightText: null,
  });

  const [messagesWithSources, setMessagesWithSources] = useState<
    MessageWithSources[]
  >([]);
  
  // Keep a separate map of sources by message ID to preserve them during syncing
  const [sourcesMap, setSourcesMap] = useState<Map<string, Source[]>>(
    new Map(),
  );
  
  // Use ref to access latest messages in onSourcesReceived callback
  const messagesRef = useRef<MessageWithSources[]>([]);

  // Convert conversation messages to useGeminiChat format (memoized to prevent infinite loops)
  const initialMessages = useMemo(() => {
    if (!conversation?.messages) return undefined;
    return conversation.messages.map((msg) => ({
      id: msg.id,
      role: msg.role as "user" | "assistant",
      content: msg.content,
    }));
  }, [conversation?.messages]);

  const { messages, sendMessage, status } = useGeminiChat({
    api: "/api/chat",
    body: {
      conversationId,
    },
    initialMessages,
    onConversationIdReceived: (id: string) => {
      setConversationId(id);
      // Update URL with conversation ID
      router.push(`/dashboard/chat?id=${id}`, { scroll: false });
      // Reset the loaded flag so we can load messages when conversation is fetched
      hasLoadedFromConversationRef.current = false;
      // Refetch conversation to get the new messages after a delay to allow messages to be saved
      setTimeout(() => {
        refetchConversation();
      }, 500);
    },
    onSourcesReceived: (sources: Source[]) => {
      // Get the latest messages from ref
      const latestMessages = messagesRef.current;
      const lastMessage = latestMessages[latestMessages.length - 1];
      
      if (lastMessage && lastMessage.role === "assistant") {
        // Update the sources map to preserve them during message syncing
        setSourcesMap((prev) => {
          const newMap = new Map(prev);
          newMap.set(lastMessage.id, sources);
          return newMap;
        });
        
        // Also update messagesWithSources immediately
        setMessagesWithSources((prev) => {
          const updated = [...prev];
          const lastIndex = updated.length - 1;
          if (lastIndex >= 0 && updated[lastIndex]?.id === lastMessage.id) {
            updated[lastIndex] = {
              ...updated[lastIndex],
              sources,
            };
          }
          return updated;
        });
      }
    },
  });

  // Update messagesRef when messagesWithSources changes
  useEffect(() => {
    messagesRef.current = messagesWithSources;
  }, [messagesWithSources]);

  // Track if we've loaded messages from conversation to prevent overwriting streaming messages
  const hasLoadedFromConversationRef = useRef(false);
  const lastConversationIdRef = useRef<string | null>(null);
  const streamingMessagesRef = useRef<MessageWithSources[]>([]);

  // Load messages from conversation when selected (only on initial load, not on refetch)
  useEffect(() => {
    // NEVER load from conversation while streaming or submitted
    if (status === "streaming" || status === "submitted") {
      return;
    }

    // Only load if conversationId changed or if we haven't loaded yet
    const conversationIdChanged = lastConversationIdRef.current !== conversationId;
    
    if (conversationIdChanged) {
      hasLoadedFromConversationRef.current = false;
      lastConversationIdRef.current = conversationId;
    }

    // Only load messages if:
    // 1. We have conversation messages
    // 2. We haven't already loaded from this conversation OR the conversationId changed
    // OR if streaming just finished and we need to sync with database
    // IMPORTANT: Don't load if conversation has fewer messages than currently displayed (messages are still being saved)
    const conversationHasMessages = conversation?.messages && conversation.messages.length > 0;
    const conversationHasMoreOrEqualMessages = 
      conversation?.messages && 
      conversation.messages.length >= messagesWithSources.length;
    
    const streamingJustFinished = 
      lastConversationIdRef.current === conversationId && 
      status === "ready" && 
      hasLoadedFromConversationRef.current &&
      conversation?.messages &&
      conversation.messages.length > messagesWithSources.length;
    
    // Also check if we have more messages in conversation than currently displayed
    const hasMoreMessages = 
      conversation?.messages && 
      conversation.messages.length > messagesWithSources.length &&
      status === "ready";
    
    // Only load if conversation has messages AND (has more/equal messages OR conversationId changed)
    // This prevents overwriting streaming messages with empty/stale conversation data
    if (
      conversationHasMessages &&
      (conversationHasMoreOrEqualMessages || conversationIdChanged) &&
      (!hasLoadedFromConversationRef.current || conversationIdChanged || streamingJustFinished || hasMoreMessages)
    ) {
      // Check if we have streaming messages that should be preserved
      const hasStreamingMessages = streamingMessagesRef.current.length > 0;
      const currentMessageIds = new Set(messagesWithSources.map(m => m.id));
      
      // If we have streaming messages, merge them with conversation messages
      // Otherwise, just load from conversation
      let loadedMessages: MessageWithSources[];
      
      if (hasStreamingMessages && (conversationIdChanged || hasMoreMessages)) {
        // Merge streaming messages with conversation messages
        const conversationMessageIds = new Set(conversation.messages.map(m => m.id));
        // Keep streaming messages that aren't in conversation yet (they're still being saved)
        const streamingOnly = streamingMessagesRef.current.filter(m => !conversationMessageIds.has(m.id));
        
        loadedMessages = [
          ...conversation.messages.map((msg) => {
            const sources = msg.sources as Source[] | undefined;
            return {
              id: msg.id,
              role: msg.role as "user" | "assistant",
              content: msg.content,
              sources: sources?.map((s) => ({
                pdfId: typeof s.pdfId === "string" ? s.pdfId : "",
                filename: typeof s.filename === "string" ? s.filename : "",
                pageNumber: typeof s.pageNumber === "number" ? s.pageNumber : undefined,
                content: typeof s.content === "string" ? s.content : undefined,
                chunkId: typeof s.chunkId === "string" ? s.chunkId : "",
              })),
            };
          }),
          ...streamingOnly,
        ];
        // Don't clear streaming messages yet if they're still being saved
        if (streamingOnly.length === 0) {
          streamingMessagesRef.current = [];
        }
      } else if (hasStreamingMessages && !conversationIdChanged) {
        // If we have streaming messages but conversationId hasn't changed,
        // preserve the streaming messages and merge with conversation
        const conversationMessageIds = new Set(conversation.messages.map(m => m.id));
        const streamingOnly = streamingMessagesRef.current.filter(m => !conversationMessageIds.has(m.id));
        
        loadedMessages = [
          ...conversation.messages.map((msg) => {
            const sources = msg.sources as Source[] | undefined;
            return {
              id: msg.id,
              role: msg.role as "user" | "assistant",
              content: msg.content,
              sources: sources?.map((s) => ({
                pdfId: typeof s.pdfId === "string" ? s.pdfId : "",
                filename: typeof s.filename === "string" ? s.filename : "",
                pageNumber: typeof s.pageNumber === "number" ? s.pageNumber : undefined,
                content: typeof s.content === "string" ? s.content : undefined,
                chunkId: typeof s.chunkId === "string" ? s.chunkId : "",
              })),
            };
          }),
          ...streamingOnly,
        ];
      } else {
        loadedMessages = conversation.messages.map((msg) => {
          const sources = msg.sources as Source[] | undefined;
          return {
            id: msg.id,
            role: msg.role as "user" | "assistant",
            content: msg.content,
            sources: sources?.map((s) => ({
              pdfId: typeof s.pdfId === "string" ? s.pdfId : "",
              filename: typeof s.filename === "string" ? s.filename : "",
              pageNumber: typeof s.pageNumber === "number" ? s.pageNumber : undefined,
              content: typeof s.content === "string" ? s.content : undefined,
              chunkId: typeof s.chunkId === "string" ? s.chunkId : "",
            })),
          };
        });
      }
      
      setMessagesWithSources(loadedMessages);
      
      // Also update sourcesMap
      const newSourcesMap = new Map<string, Source[]>();
      loadedMessages.forEach((msg) => {
        if (msg.sources && msg.sources.length > 0) {
          newSourcesMap.set(msg.id, msg.sources);
        }
      });
      setSourcesMap(newSourcesMap);
      hasLoadedFromConversationRef.current = true;
    } else if (!conversationId && conversationIdChanged) {
      // Clear messages when no conversation is selected
      setMessagesWithSources([]);
      setSourcesMap(new Map());
      hasLoadedFromConversationRef.current = false;
      streamingMessagesRef.current = [];
    }
  }, [conversation, conversationId, status]);

  // Sync messages with sources - preserve existing sources from sourcesMap
  // This effect takes priority while streaming to ensure messages are always displayed
  useEffect(() => {
    setMessagesWithSources((prev) => {
      // Store streaming messages for potential merge with conversation messages
      if (status === "streaming" || status === "submitted") {
        const streamingMessages: MessageWithSources[] = messages.map((msg) => {
          const existingMsg = prev.find((m) => m.id === msg.id);
          const sources = sourcesMap.get(msg.id) ?? existingMsg?.sources;
          return {
            ...msg,
            sources,
          };
        });
        streamingMessagesRef.current = streamingMessages;
      }
      // Build new messages array from messages, preserving sources
      const orderedMessages = messages.map((msg) => {
        // Get sources from sourcesMap first (most recent), then from existing state
        const existingMsg = prev.find((m) => m.id === msg.id);
        const sources = sourcesMap.get(msg.id) ?? existingMsg?.sources;
        
        return {
          ...msg,
          sources,
        };
      });

      // Check if we need to update
      const prevIds = prev.map((m) => m.id).join(",");
      const newIds = orderedMessages.map((m) => m.id).join(",");
      
      // If message IDs are the same, check if content changed
      if (prevIds === newIds && prevIds.length > 0) {
        const contentChanged = prev.some((prevMsg, index) => {
          const newMsg = orderedMessages[index];
          return newMsg && prevMsg.content !== newMsg.content;
        });
        
        if (!contentChanged) {
          // Nothing changed, return prev to avoid unnecessary re-render
          return prev;
        }
        
        // Content changed, update but preserve sources
        return prev.map((prevMsg) => {
          const newMsg = orderedMessages.find((m) => m.id === prevMsg.id);
          if (!newMsg) return prevMsg;
          
          // Preserve sources from map or existing
          const sources = sourcesMap.get(prevMsg.id) ?? prevMsg.sources;
          
          return {
            ...newMsg,
            sources,
          };
        });
      }

      // New messages added or messages changed, return ordered messages
      return orderedMessages;
    });
  }, [messages, sourcesMap, status]);

  const isLoading = status === "streaming" || status === "submitted";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const message = input;
    setInput("");
    sendMessage({ text: message });
  };

  const handleSourceClick = async (source: Source) => {
    try {
      // Fetch PDF URL
      const response = await fetch(`/api/pdf/${source.pdfId}`);
      if (!response.ok) {
        console.error("Failed to fetch PDF URL");
        return;
      }

      const data = await response.json();
      
      setSidebarState({
        isOpen: true,
        pdfUrl: data.url,
        pdfFilename: source.filename,
        pageNumber: source.pageNumber ?? 1,
        highlightText: source.content ?? null,
      });
    } catch (error) {
      console.error("Error opening PDF:", error);
    }
  };

  const closeSidebar = () => {
    setSidebarState({
      isOpen: false,
      pdfUrl: null,
      pdfFilename: null,
      pageNumber: 1,
      highlightText: null,
    });
  };

  // Listen for conversation selection from sidebar (now handled via URL navigation)
  // No longer needed since we navigate directly via URL

  return (
    <div className="flex h-screen overflow-hidden">

      {/* Main Chat Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="border-b bg-white p-4">
          <h1 className="text-2xl font-bold">Chat with Your PDFs</h1>
          <p className="text-sm text-gray-600">
            Ask questions and get answers from your documents
          </p>
        </div>

        <div className="flex flex-1 flex-col overflow-hidden p-8">
      {/* Messages container */}
      <div className="mb-4 flex-1 space-y-4 overflow-y-auto rounded-lg border bg-white p-6">
        {messagesWithSources.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-gray-500">
            <Bot className="mb-4 h-16 w-16" />
            <p className="text-lg font-medium">
              Ask me anything about your PDFs
            </p>
            <p className="mt-2 text-sm">
              I'll search through your documents to find the answer
            </p>
          </div>
        ) : (
          messagesWithSources.map((message, index) => {
            const sources = message.sources;
            const isLastMessage = index === messagesWithSources.length - 1;
            const isEmptyAssistant = message.role === "assistant" && !message.content.trim();
            const showThinking = isLastMessage && isEmptyAssistant && isLoading;
            
            return (
              <div
                key={message.id}
                className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`flex max-w-3xl space-x-3 ${message.role === "user" ? "flex-row-reverse space-x-reverse" : ""}`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      message.role === "user" ? "bg-blue-600" : "bg-green-600"
                    }`}
                  >
                    {message.role === "user" ? (
                      <User className="h-4 w-4 text-white" />
                    ) : showThinking ? (
                      <Loader2 className="h-4 w-4 animate-spin text-white" />
                    ) : (
                      <Bot className="h-4 w-4 text-white" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div
                      className={`rounded-lg p-4 ${
                        message.role === "user"
                          ? "bg-blue-600 text-white"
                          : "bg-gray-100 text-gray-900"
                      }`}
                    >
                      {showThinking ? (
                        <p className="text-sm text-gray-500">Thinking...</p>
                      ) : (
                        <p className="whitespace-pre-wrap">{message.content}</p>
                      )}
                    </div>
                    {/* Sources for assistant messages */}
                    {message.role === "assistant" && sources && sources.length > 0 && (
                      <div className="mt-3 space-y-2">
                        <p className="text-xs font-semibold text-gray-500">
                          Sources:
                        </p>
                        <div className="space-y-2">
                          {sources.map((source, sourceIndex) => (
                            <SourceCitation
                              key={`${message.id}-source-${source.chunkId || sourceIndex}`}
                              sourceNumber={sourceIndex + 1}
                              filename={source.filename}
                              pageNumber={source.pageNumber}
                              content={source.content}
                              onClick={() => handleSourceClick(source)}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Input area */}
      <form onSubmit={handleSubmit} className="flex space-x-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question about your PDFs..."
          disabled={isLoading}
          className="flex-1"
        />
        <Button type="submit" disabled={isLoading || !input.trim()}>
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          {isLoading ? "Sending..." : "Send"}
        </Button>
      </form>
        </div>
      </div>

      {/* PDF Viewer Sidebar (Right Side) */}
      <PDFViewerSidebar
        isOpen={sidebarState.isOpen}
        onClose={closeSidebar}
        pdfUrl={sidebarState.pdfUrl}
        pdfFilename={sidebarState.pdfFilename ?? undefined}
        initialPage={sidebarState.pageNumber}
        highlightText={sidebarState.highlightText ?? undefined}
      />
    </div>
  );
}
