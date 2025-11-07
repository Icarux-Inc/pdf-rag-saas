import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { TRPCError } from "@trpc/server";
import { generateEmbedding, queryVectorDatabase } from "~/lib/ai/embeddings";
import { generateChatResponse } from "~/lib/ai/chat";

export const chatRouter = createTRPCRouter({
  sendMessage: protectedProcedure
    .input(
      z.object({
        message: z.string(),
        pdfIds: z.array(z.string()).optional(), // If empty, search all PDFs
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.user;

      // Generate embedding for the question
      const questionEmbedding = await generateEmbedding(input.message);

      // Build the PDF filter
      const pdfFilter = input.pdfIds?.length
        ? input.pdfIds
        : (
            await ctx.db.pDF.findMany({
              where: { companyId: user.companyId },
              select: { id: true },
            })
          ).map((pdf) => pdf.id);

      if (pdfFilter.length === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No PDFs available to search",
        });
      }

      // Query vector database for relevant chunks
      const relevantChunks = await queryVectorDatabase(
        ctx.db,
        questionEmbedding,
        pdfFilter,
        5, // top 5 results
      );

      if (relevantChunks.length === 0) {
        return {
          answer:
            "I couldn't find relevant information in your documents to answer this question.",
          sources: [],
        };
      }

      // Generate chat response using LLM
      const answer = await generateChatResponse(
        input.message,
        relevantChunks.map((chunk) => chunk.content),
      );

      // Get PDF info for sources
      const sources = await Promise.all(
        relevantChunks.map(async (chunk) => {
          const pdf = await ctx.db.pDF.findUnique({
            where: { id: chunk.pdfId },
            select: { id: true, filename: true },
          });
          return {
            pdfId: pdf!.id,
            filename: pdf!.filename,
            content: chunk.content.substring(0, 200) + "...",
          };
        }),
      );

      return {
        answer,
        sources,
      };
    }),
});
