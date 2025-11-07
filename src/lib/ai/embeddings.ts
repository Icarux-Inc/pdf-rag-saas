import { HfInference } from "@huggingface/inference";
import { env } from "~/env";
import type { PrismaClient } from "~/generated/prisma";

// Initialize Hugging Face client (works without API key for basic usage)
const hf = new HfInference(env.HUGGINGFACE_API_KEY);

/**
 * Chunk text into smaller pieces with overlap
 */
export function chunkText(
  text: string,
  chunkSize: number = 500,
  overlap: number = 50,
): string[] {
  const words = text.split(/\s+/);
  const chunks: string[] = [];

  for (let i = 0; i < words.length; i += chunkSize - overlap) {
    const chunk = words.slice(i, i + chunkSize).join(" ");
    if (chunk.trim()) {
      chunks.push(chunk);
    }
  }

  return chunks;
}

/**
 * Chunk text with page information
 * Returns chunks with their associated page numbers
 */
export interface ChunkWithPage {
  content: string;
  pageNumber: number;
  chunkIndex: number;
}

export function chunkTextWithPages(
  pages: Array<{ text: string; pageNumber: number }>,
  chunkSize: number = 500,
  overlap: number = 50,
): ChunkWithPage[] {
  const chunks: ChunkWithPage[] = [];
  let globalChunkIndex = 0;

  for (const page of pages) {
    const words = page.text.split(/\s+/);
    
    // If page text is shorter than chunk size, use entire page as one chunk
    if (words.length <= chunkSize) {
      if (page.text.trim()) {
        chunks.push({
          content: page.text.trim(),
          pageNumber: page.pageNumber,
          chunkIndex: globalChunkIndex++,
        });
      }
      continue;
    }

    // Otherwise, chunk the page text with overlap
    for (let i = 0; i < words.length; i += chunkSize - overlap) {
      const chunk = words.slice(i, i + chunkSize).join(" ");
      if (chunk.trim()) {
        chunks.push({
          content: chunk.trim(),
          pageNumber: page.pageNumber,
          chunkIndex: globalChunkIndex++,
        });
      }
    }
  }

  return chunks;
}

/**
 * Generate embeddings for multiple text chunks
 * Uses Hugging Face's sentence-transformers/all-MiniLM-L6-v2 (384 dimensions)
 */
export async function generateEmbeddings(
  texts: string[],
): Promise<number[][]> {
  const embeddings: number[][] = [];

  console.log(`🤖 Processing ${texts.length} text chunks for embeddings...`);

  // Process each text individually (HF API requires one at a time)
  for (let i = 0; i < texts.length; i++) {
    const text = texts[i];
    if (!text || text.trim().length === 0) {
      console.warn(`⚠️  Skipping empty text at index ${i}`);
      continue;
    }

    // Retry logic for HuggingFace API (can be flaky on free tier)
    let retries = 3;
    let lastError: Error | null = null;

    while (retries > 0) {
      try {
        const response = await hf.featureExtraction({
          model: "sentence-transformers/all-MiniLM-L6-v2",
          inputs: text, // Use full chunk (model handles ~512 tokens ≈ 2000-3000 chars)
        });

        // Response is already an array of numbers
        const embedding = response as number[];
        if (!Array.isArray(embedding) || embedding.length !== 384) {
          throw new Error(
            `Invalid embedding response: expected array of 384 numbers, got ${typeof embedding}`,
          );
        }

        embeddings.push(embedding);

        // Log progress every 10 chunks
        if ((i + 1) % 10 === 0) {
          console.log(`  ✓ Processed ${i + 1}/${texts.length} chunks`);
        }

        // Success - break retry loop
        break;
      } catch (error) {
        lastError = error as Error;
        retries--;

        if (retries > 0) {
          const waitTime = (4 - retries) * 2000; // 2s, 4s, 6s backoff
          console.warn(
            `⚠️  Retry ${3 - retries}/3 for chunk ${i} after ${waitTime}ms...`,
          );
          await new Promise((resolve) => setTimeout(resolve, waitTime));
        } else {
          console.error(`❌ Failed to generate embedding for chunk ${i}:`, error);
          throw new Error(
            `Embedding generation failed at chunk ${i} after 3 retries: ${lastError.message}`,
          );
        }
      }
    }
  }

  console.log(`✅ Successfully generated ${embeddings.length} embeddings`);
  return embeddings;
}

/**
 * Generate embedding for a single text
 * Uses Hugging Face's sentence-transformers/all-MiniLM-L6-v2 (384 dimensions)
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const response = await hf.featureExtraction({
    model: "sentence-transformers/all-MiniLM-L6-v2",
    inputs: text,
  });

  return response as number[];
}

/**
 * Query vector database using cosine similarity
 * Returns chunks with metadata including page numbers
 */
export async function queryVectorDatabase(
  db: PrismaClient,
  queryEmbedding: number[],
  pdfIds: string[],
  limit: number = 5,
): Promise<Array<{ 
  content: string; 
  pdfId: string; 
  pageNumber?: number;
  metadata?: any;
  chunkId: string;
}>> {
  const embeddingString = `[${queryEmbedding.join(",")}]`;

  // Raw SQL query for vector similarity search
  // This uses pgvector's <-> operator for cosine distance
  const results = await db.$queryRaw<
    Array<{ 
      id: string; 
      content: string; 
      pdf_id: string; 
      distance: number;
      metadata: any;
    }>
  >`
    SELECT id, content, "pdfId" as pdf_id, metadata,
           embedding <-> ${embeddingString}::vector as distance
    FROM "Embedding"
    WHERE "pdfId" = ANY(${pdfIds}::text[])
    ORDER BY distance
    LIMIT ${limit}
  `;

  return results.map((row) => {
    const metadata = row.metadata as { pageNumber?: number } | null;
    return {
      content: row.content,
      pdfId: row.pdf_id,
      pageNumber: metadata?.pageNumber,
      metadata: row.metadata,
      chunkId: row.id,
    };
  });
}
