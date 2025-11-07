"use client";

import { useState, useCallback, useRef, useEffect } from "react";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
}

interface Source {
  pdfId: string;
  filename: string;
  pageNumber?: number;
  content?: string;
  chunkId: string;
}

interface UseGeminiChatOptions {
  api: string;
  body?: Record<string, any>;
  onSourcesReceived?: (sources: Source[]) => void;
  onConversationIdReceived?: (conversationId: string) => void;
  initialMessages?: Message[];
}

export function useGeminiChat({ api, body, onSourcesReceived, onConversationIdReceived, initialMessages }: UseGeminiChatOptions) {
  const [messages, setMessages] = useState<Message[]>(initialMessages ?? []);
  const [status, setStatus] = useState<"idle" | "streaming" | "submitted" | "ready">("ready");
  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<Message[]>([]);
  
  // Keep messagesRef in sync with messages
  messagesRef.current = messages;
  
  // Track the last conversationId to avoid infinite loops
  const lastInitialMessagesRef = useRef<string | null>(null);
  
  // Update messages when initialMessages changes (only if it's actually different)
  // BUT don't overwrite messages while streaming or submitted
  useEffect(() => {
    // Don't update messages from initialMessages while streaming or submitted
    if (status === "streaming" || status === "submitted") {
      return;
    }
    
    if (initialMessages) {
      // Create a stable key from the messages to detect actual changes
      const messagesKey = initialMessages.map(m => `${m.id}-${m.content.substring(0, 50)}`).join('|');
      
      // Only update if the messages actually changed
      if (lastInitialMessagesRef.current !== messagesKey) {
        lastInitialMessagesRef.current = messagesKey;
        setMessages(initialMessages);
      }
    } else if (lastInitialMessagesRef.current !== null) {
      // Clear messages if initialMessages becomes undefined (but not while streaming)
      lastInitialMessagesRef.current = null;
      setMessages([]);
    }
  }, [initialMessages, status]);

  // Generate unique message ID
  const generateMessageId = () => {
    return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  };

  const sendMessage = useCallback(
    async (message: { text: string }) => {
      if (!message.text.trim() || status === "streaming" || status === "submitted") {
        return;
      }

      // Add user message with unique ID
      const userMessageId = generateMessageId();
      const userMessage: Message = {
        id: userMessageId,
        role: "user",
        content: message.text,
      };

      // Create assistant message placeholder with unique ID
      const assistantMessageId = generateMessageId();
      const assistantMessage: Message = {
        id: assistantMessageId,
        role: "assistant",
        content: "",
      };

      setStatus("submitted");

      // Add both messages at once to prevent duplicates
      setMessages((prev) => {
        // Check if user message already exists to prevent duplicates
        const userExists = prev.some((msg) => msg.id === userMessageId);
        if (userExists) {
          return prev;
        }
        return [...prev, userMessage, assistantMessage];
      });

      // Create abort controller
      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      // Send request
      (async () => {
        try {
          setStatus("streaming");

          // Use messagesRef to get current messages and avoid stale closure
          const currentMessages = messagesRef.current;
          const response = await fetch(api, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              messages: [...currentMessages, userMessage].map((m) => ({
                role: m.role,
                content: m.content,
              })),
              ...body,
            }),
            signal: abortController.signal,
          });

          if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
          }

          if (!response.body) {
            throw new Error("No response body");
          }

          // Read the stream
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";

          while (true) {
            const { done, value } = await reader.read();

            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split("\n\n");
            buffer = lines.pop() || "";

            for (const line of lines) {
              if (line.startsWith("data: ")) {
                const data = line.slice(6);

                if (data === "[DONE]") {
                  setStatus("ready");
                  break;
                }

                  try {
                    const parsed = JSON.parse(data);
                    // Handle conversationId
                    if (parsed.type === "conversationId" && parsed.conversationId && onConversationIdReceived) {
                      onConversationIdReceived(parsed.conversationId);
                    }
                    // Handle text chunks
                    if (parsed.text) {
                      setMessages((prev) => {
                        // Find the assistant message and update it
                        const assistantIndex = prev.findIndex(
                          (msg) => msg.id === assistantMessageId,
                        );
                        if (assistantIndex === -1) {
                          // Assistant message not found, don't update
                          return prev;
                        }
                        // Update the assistant message content
                        const updated = [...prev];
                        updated[assistantIndex] = {
                          ...updated[assistantIndex],
                          content: updated[assistantIndex].content + parsed.text,
                        };
                        return updated;
                      });
                    }
                    // Handle sources metadata
                    if (parsed.type === "sources" && parsed.sources && onSourcesReceived) {
                      onSourcesReceived(parsed.sources);
                    }
                  } catch (e) {
                    // Skip invalid JSON
                  }
              }
            }
          }

          setStatus("ready");
        } catch (error: any) {
          if (error.name === "AbortError") {
            console.log("Request aborted");
          } else {
            console.error("Error sending message:", error);
            setMessages((prev) => {
              const assistantIndex = prev.findIndex(
                (msg) => msg.id === assistantMessageId,
              );
              if (assistantIndex === -1) {
                return prev;
              }
              const updated = [...prev];
              updated[assistantIndex] = {
                ...updated[assistantIndex],
                content: updated[assistantIndex].content || "Error: Failed to get response",
              };
              return updated;
            });
          }
          setStatus("ready");
        }
      })();
    },
    [api, body, status, onSourcesReceived, onConversationIdReceived],
  );

  return {
    messages,
    sendMessage,
    status,
  };
}
