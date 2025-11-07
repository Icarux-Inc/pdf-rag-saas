import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "~/env";

export type QueryIntent = "document-query" | "general-chat";

/**
 * Classify query intent to determine if RAG retrieval is needed
 * Returns "document-query" if the query requires document retrieval
 * Returns "general-chat" for simple greetings and casual conversation
 */
export async function classifyQueryIntent(
  query: string,
): Promise<QueryIntent> {
  const normalizedQuery = query.trim().toLowerCase();

  // Simple keyword-based classification for common cases
  const documentQueryKeywords = [
    "find",
    "search",
    "what is",
    "what are",
    "calculate",
    "total",
    "profit",
    "invoice",
    "report",
    "document",
    "pdf",
    "file",
    "data",
    "information",
    "show me",
    "tell me about",
    "help me",
    "cross reference",
    "compare",
    "analyze",
    "summary",
    "details",
    "how much",
    "how many",
    "when",
    "where",
    "who",
  ];

  // Check if query contains document-related keywords
  const hasDocumentKeywords = documentQueryKeywords.some((keyword) =>
    normalizedQuery.includes(keyword),
  );

  // Simple greetings and casual chat
  const generalChatPatterns = [
    /^hi\s*$/i,
    /^hello\s*$/i,
    /^hey\s*$/i,
    /^how are you\s*$/i,
    /^thanks?\s*$/i,
    /^thank you\s*$/i,
    /^ok\s*$/i,
    /^okay\s*$/i,
    /^yes\s*$/i,
    /^no\s*$/i,
  ];

  const isSimpleGreeting = generalChatPatterns.some((pattern) =>
    pattern.test(query.trim()),
  );

  // If it's a simple greeting, return general-chat
  if (isSimpleGreeting && !hasDocumentKeywords) {
    return "general-chat";
  }

  // If it has document keywords, return document-query
  if (hasDocumentKeywords) {
    return "document-query";
  }

  // For ambiguous cases, use Gemini to classify
  try {
    const apiKey = env.GEMINI_API_KEY ?? process.env.GEMINI_API_KEY;
    if (!apiKey) {
      // Fallback to document-query if no API key
      console.warn("No GEMINI_API_KEY, defaulting to document-query");
      return "document-query";
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    const classificationPrompt = `Classify the following user query into one of two categories:
1. "document-query" - The user is asking about information that might be in documents/PDFs (e.g., "what's our total profit this month?", "find me invoices", "help me cross-reference documents")
2. "general-chat" - The user is just chatting or greeting (e.g., "hi", "how are you?", "thanks")

User query: "${query}"

Respond with ONLY one word: either "document-query" or "general-chat"`;

    const result = await model.generateContent(classificationPrompt);
    const response = result.response.text().trim().toLowerCase();

    if (response.includes("document-query")) {
      return "document-query";
    }
    if (response.includes("general-chat")) {
      return "general-chat";
    }

    // Default to document-query if unclear
    return "document-query";
  } catch (error) {
    console.error("Error classifying query intent:", error);
    // Default to document-query on error
    return "document-query";
  }
}

