import { GoogleGenerativeAI } from "@google/generative-ai";
import { db } from "~/server/db";
import { generateEmbedding, queryVectorDatabase } from "~/lib/ai/embeddings";
import { classifyQueryIntent } from "~/lib/ai/query-classifier";
import { auth } from "~/server/auth";
import { env } from "~/env";

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return new Response("Unauthorized", { status: 401 });
    }

    const { messages, pdfIds, conversationId } = await req.json();
    const lastMessage = messages[messages.length - 1];

    // Extract content from message (handles both content and parts format)
    const getMessageContent = (msg: any) => {
      if (msg.content) return msg.content;
      if (typeof msg.parts === "string") return msg.parts;
      if (Array.isArray(msg.parts)) {
        return msg.parts
          .map((part: any) => (typeof part === "string" ? part : part.text))
          .join("");
      }
      return "";
    };

    const messageContent = getMessageContent(lastMessage);
    if (!messageContent) {
      return new Response("No message provided", { status: 400 });
    }

    // Get user's company PDFs
    const userPdfs = await db.pDF.findMany({
      where: {
        companyId: session.user.companyId,
      },
      select: { id: true, filename: true },
    });

    if (userPdfs.length === 0) {
      return new Response(
        JSON.stringify({
          error: "No PDFs found. Please upload a PDF first.",
        }),
        { status: 400 },
      );
    }

    // Classify query intent
    console.log(`🔍 Classifying query intent: "${messageContent}"`);
    const queryIntent = await classifyQueryIntent(messageContent);
    console.log(`✅ Query intent: ${queryIntent}`);

    let relevantChunks: Array<{
      content: string;
      pdfId: string;
      pageNumber?: number;
      metadata?: any;
      chunkId: string;
    }> = [];
    let contextText = "";
    let systemPrompt = "";

    // Only perform RAG retrieval if it's a document query
    if (queryIntent === "document-query") {
      // Filter PDFs if specific ones were requested
      const targetPdfIds =
        pdfIds && pdfIds.length > 0
          ? userPdfs.filter((pdf) => pdfIds.includes(pdf.id)).map((p) => p.id)
          : userPdfs.map((p) => p.id);

      // Generate embedding for the question
      console.log(`🔍 Searching documents for: "${messageContent}"`);
      const questionEmbedding = await generateEmbedding(messageContent);

      // Query vector database
      relevantChunks = await queryVectorDatabase(
        db,
        questionEmbedding,
        targetPdfIds,
        5,
      );

      console.log(`✅ Found ${relevantChunks.length} relevant chunks`);

      // Build context from relevant chunks with PDF names
      const pdfMap = new Map(
        userPdfs.map((pdf) => [pdf.id, pdf.filename]),
      );
      
      contextText = relevantChunks
        .map((chunk, i) => {
          const pdfName = pdfMap.get(chunk.pdfId) ?? "Unknown PDF";
          const pageInfo = chunk.pageNumber ? ` (Page ${chunk.pageNumber})` : "";
          return `[${pdfName}${pageInfo}]:\n${chunk.content}`;
        })
        .join("\n\n---\n\n");

      // Build system prompt with context
      systemPrompt = `You are a helpful AI assistant that answers questions based on provided document context.

Only use information from the context below to answer questions. If the answer is not in the context, say so clearly.

Context from documents:
${contextText}

Instructions:
- Answer the question based only on the context provided
- Be concise and accurate
- If you're not sure or the context doesn't contain the answer, say so
- When referencing information, cite the PDF name (e.g., "According to Jasper Interim Report.pdf" or "As mentioned in Jasper Student Reflection.pdf")
- If a page number is available, you can mention it (e.g., "as stated on page 5 of Jasper Interim Report.pdf")`;
    } else {
      // General chat - no document retrieval
      systemPrompt = `You are a helpful AI assistant. Answer the user's question naturally and conversationally.

Instructions:
- Be friendly and conversational
- Answer naturally without needing document context
- Keep responses concise and helpful`;
    }

    // Create or get conversation
    let conversation;
    if (conversationId) {
      conversation = await db.chatConversation.findUnique({
        where: { id: conversationId },
      });
    }

    if (!conversation) {
      conversation = await db.chatConversation.create({
        data: {
          userId: session.user.id,
          title: messageContent.substring(0, 100), // First message as title
        },
      });
    }

    // Get PDF info for sources
    const pdfMap = new Map(
      userPdfs.map((pdf) => [pdf.id, { id: pdf.id, filename: pdf.filename }]),
    );

    // Save user message
    await db.chatMessage.create({
      data: {
        conversationId: conversation.id,
        role: "user",
        content: messageContent,
        pdfIds:
          queryIntent === "document-query"
            ? pdfIds && pdfIds.length > 0
              ? userPdfs
                  .filter((pdf) => pdfIds.includes(pdf.id))
                  .map((p) => p.id)
              : userPdfs.map((p) => p.id)
            : [],
        sources:
          queryIntent === "document-query"
            ? (() => {
                // Smart deduplication: Show multiple sources per PDF if from different pages
                // Limit to max 3 sources per PDF
                const sourcesByPdf = new Map<string, Array<{
                  pdfId: string;
                  filename: string;
                  pageNumber?: number;
                  content: string;
                  chunkId: string;
                }>>();
                
                for (const chunk of relevantChunks) {
                  const pdf = pdfMap.get(chunk.pdfId);
                  if (!pdf) continue;
                  
                  // Get or create array for this PDF
                  if (!sourcesByPdf.has(chunk.pdfId)) {
                    sourcesByPdf.set(chunk.pdfId, []);
                  }
                  
                  const pdfSources = sourcesByPdf.get(chunk.pdfId)!;
                  
                  // Check if we already have a source from this page
                  const hasSamePage = pdfSources.some(
                    (source) => source.pageNumber === chunk.pageNumber,
                  );
                  
                  // Add if different page or less than 3 sources for this PDF
                  if (!hasSamePage || pdfSources.length < 3) {
                    if (!hasSamePage) {
                      pdfSources.push({
                        pdfId: chunk.pdfId,
                        filename: pdf.filename,
                        pageNumber: chunk.pageNumber,
                        content: chunk.content.substring(0, 200),
                        chunkId: chunk.chunkId,
                      });
                    }
                  }
                }
                
                // Flatten all sources from all PDFs
                return Array.from(sourcesByPdf.values()).flat();
              })()
            : [],
      },
    });

    // Use Google's official Gemini SDK
    const apiKey = env.GEMINI_API_KEY ?? process.env.GEMINI_API_KEY;

    if (!apiKey) {
      console.error("❌ GEMINI_API_KEY is not set in environment variables");
      return new Response(
        JSON.stringify({
          error: "Gemini API key is not configured. Please set GEMINI_API_KEY in your .env file.",
        }),
        { status: 500 },
      );
    }

    console.log("✅ Using Gemini API key (length:", apiKey.length, ")");

    // Initialize Google Generative AI
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    // Build conversation history for Gemini
    const conversationHistory = messages
      .slice(0, -1)
      .map((msg: any) => {
        const content = getMessageContent(msg);
        return {
          role: msg.role === "user" ? "user" : "model",
          parts: [{ text: content }],
        };
      });

    const lastUserMessage = getMessageContent(messages[messages.length - 1]);

    // Build full prompt with system instruction
    const fullPrompt = `${systemPrompt}\n\nUser: ${lastUserMessage}\n\nAssistant:`;

    // Stream response using Google's official SDK
    let fullResponse = "";
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        try {
          // Send conversationId early in the stream
          const conversationIdData = `data: ${JSON.stringify({ type: "conversationId", conversationId: conversation.id })}\n\n`;
          controller.enqueue(encoder.encode(conversationIdData));

          // Use generateContentStream directly with full prompt including history
          const promptWithHistory = [
            ...conversationHistory.map((msg) => ({
              role: msg.role,
              parts: msg.parts,
            })),
            {
              role: "user",
              parts: [{ text: fullPrompt }],
            },
          ];

          const result = await model.generateContentStream({
            contents: promptWithHistory,
          });

          for await (const chunk of result.stream) {
            const chunkText = chunk.text();
            if (chunkText) {
              fullResponse += chunkText;
              
              // Send chunk as plain text (simple format for custom frontend)
              const data = `data: ${JSON.stringify({ text: chunkText })}\n\n`;
              controller.enqueue(encoder.encode(data));
            }
          }

          // Send sources metadata before done signal
          // Smart deduplication: Show multiple sources per PDF if they're from different pages
          // Limit to max 3 sources per PDF to avoid clutter
          if (queryIntent === "document-query" && relevantChunks.length > 0) {
            const pdfMap = new Map(
              userPdfs.map((pdf) => [
                pdf.id,
                { id: pdf.id, filename: pdf.filename },
              ]),
            );
            
            // Group sources by PDF ID and page number
            // Allow multiple sources per PDF if they're from different pages
            const sourcesByPdf = new Map<string, Array<{
              pdfId: string;
              filename: string;
              pageNumber?: number;
              content: string;
              chunkId: string;
            }>>();
            
            // Process chunks in order (most relevant first)
            for (const chunk of relevantChunks) {
              const pdf = pdfMap.get(chunk.pdfId);
              if (!pdf) continue;
              
              // Get or create array for this PDF
              if (!sourcesByPdf.has(chunk.pdfId)) {
                sourcesByPdf.set(chunk.pdfId, []);
              }
              
              const pdfSources = sourcesByPdf.get(chunk.pdfId)!;
              
              // Check if we already have a source from this page
              const hasSamePage = pdfSources.some(
                (source) => source.pageNumber === chunk.pageNumber,
              );
              
              // Add if:
              // 1. We don't have a source from this page yet, OR
              // 2. We have less than 3 sources for this PDF (allow multiple pages)
              if (!hasSamePage || pdfSources.length < 3) {
                // If same page but less than 3 sources, add it (different chunk, same page)
                // Otherwise, only add if it's a different page
                if (!hasSamePage) {
                  pdfSources.push({
                    pdfId: chunk.pdfId,
                    filename: pdf.filename,
                    pageNumber: chunk.pageNumber,
                    content: chunk.content.substring(0, 200),
                    chunkId: chunk.chunkId,
                  });
                }
              }
            }
            
            // Flatten all sources from all PDFs
            const sources = Array.from(sourcesByPdf.values()).flat();
            
            const sourcesData = `data: ${JSON.stringify({ type: "sources", sources })}\n\n`;
            controller.enqueue(encoder.encode(sourcesData));
          }

          // Send done signal
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();

          // Save assistant response after completion
          if (fullResponse) {
            try {
              const pdfMap = new Map(
                userPdfs.map((pdf) => [
                  pdf.id,
                  { id: pdf.id, filename: pdf.filename },
                ]),
              );

              await db.chatMessage.create({
                data: {
                  conversationId: conversation!.id,
                  role: "assistant",
                  content: fullResponse,
                  pdfIds:
                    queryIntent === "document-query"
                      ? pdfIds && pdfIds.length > 0
                        ? userPdfs
                            .filter((pdf) => pdfIds.includes(pdf.id))
                            .map((p) => p.id)
                        : userPdfs.map((p) => p.id)
                      : [],
                  sources:
                    queryIntent === "document-query"
                      ? (() => {
                          // Smart deduplication: Show multiple sources per PDF if from different pages
                          // Limit to max 3 sources per PDF
                          const sourcesByPdf = new Map<string, Array<{
                            pdfId: string;
                            filename: string;
                            pageNumber?: number;
                            content: string;
                            chunkId: string;
                          }>>();
                          
                          for (const chunk of relevantChunks) {
                            const pdf = pdfMap.get(chunk.pdfId);
                            if (!pdf) continue;
                            
                            // Get or create array for this PDF
                            if (!sourcesByPdf.has(chunk.pdfId)) {
                              sourcesByPdf.set(chunk.pdfId, []);
                            }
                            
                            const pdfSources = sourcesByPdf.get(chunk.pdfId)!;
                            
                            // Check if we already have a source from this page
                            const hasSamePage = pdfSources.some(
                              (source) => source.pageNumber === chunk.pageNumber,
                            );
                            
                            // Add if different page or less than 3 sources for this PDF
                            if (!hasSamePage || pdfSources.length < 3) {
                              if (!hasSamePage) {
                                pdfSources.push({
                                  pdfId: chunk.pdfId,
                                  filename: pdf.filename,
                                  pageNumber: chunk.pageNumber,
                                  content: chunk.content.substring(0, 200),
                                  chunkId: chunk.chunkId,
                                });
                              }
                            }
                          }
                          
                          // Flatten all sources from all PDFs
                          return Array.from(sourcesByPdf.values()).flat();
                        })()
                      : [],
                },
              });
              console.log("✅ Saved assistant message to database");
            } catch (err) {
              console.error("❌ Error saving assistant message:", err);
            }
          }
        } catch (error) {
          console.error("Stream error:", error);
          controller.error(error);
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    console.error("Chat API error:", error);
    return new Response(
      JSON.stringify({
        error: "Failed to generate response. Please try again.",
      }),
      { status: 500 },
    );
  }
}
