import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { TRPCError } from "@trpc/server";
import { supabaseAdmin } from "~/lib/supabase/server";
import { generateEmbeddings, chunkTextWithPages } from "~/lib/ai/embeddings";

export const pdfRouter = createTRPCRouter({
  uploadPdf: protectedProcedure
    .input(
      z.object({
        filename: z.string(),
        fileBase64: z.string(),
        fileSize: z.number(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.user;

      // Convert base64 to buffer
      const fileBuffer = Buffer.from(input.fileBase64, "base64");

      // Upload to Supabase storage using admin client (bypasses RLS)
      const filePath = `${user.companyId}/${Date.now()}-${input.filename}`;
      const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
        .from("pdfs")
        .upload(filePath, fileBuffer, {
          contentType: "application/pdf",
          upsert: false,
        });

      if (uploadError) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Failed to upload file: ${uploadError.message}`,
        });
      }

      // Create database record
      const pdfRecord = await ctx.db.pDF.create({
        data: {
          filename: input.filename,
          filePath: uploadData.path,
          fileSize: input.fileSize,
          companyId: user.companyId,
          uploadedBy: user.id,
        },
      });

      return pdfRecord;
    }),

  getAllPdfs: protectedProcedure.query(async ({ ctx }) => {
    const user = ctx.user;

    const pdfs = await ctx.db.pDF.findMany({
      where: {
        companyId: user.companyId,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return pdfs;
  }),

  getPdfById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const user = ctx.user;

      const pdfRecord = await ctx.db.pDF.findFirst({
        where: {
          id: input.id,
          companyId: user.companyId,
        },
      });

      if (!pdfRecord) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "PDF not found",
        });
      }

      return pdfRecord;
    }),

  deletePdf: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const user = ctx.user;

      const pdfRecord = await ctx.db.pDF.findFirst({
        where: {
          id: input.id,
          companyId: user.companyId,
        },
      });

      if (!pdfRecord) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "PDF not found",
        });
      }

      // Delete from Supabase storage
      console.log(`🗑️  Deleting file from storage: ${pdfRecord.filePath}`);
      const { error: storageError } = await supabaseAdmin.storage
        .from("pdfs")
        .remove([pdfRecord.filePath]);

      if (storageError) {
        console.error(`❌ Storage deletion error:`, storageError);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Failed to delete file from storage: ${storageError.message}`,
        });
      }

      console.log(`✅ File deleted from storage`);

      // Delete from database (embeddings will cascade delete)
      await ctx.db.pDF.delete({
        where: { id: input.id },
      });

      console.log(`✅ PDF and embeddings deleted from database`);

      return { success: true };
    }),

  extractAndEmbedPdf: protectedProcedure
    .input(z.object({ pdfId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      console.log(`🚀 Starting PDF extraction for pdfId: ${input.pdfId}`);
      const user = ctx.user;

      const pdfRecord = await ctx.db.pDF.findFirst({
        where: {
          id: input.pdfId,
          companyId: user.companyId,
        },
      });

      if (!pdfRecord) {
        console.error(`❌ PDF not found: ${input.pdfId}`);
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "PDF not found",
        });
      }

      console.log(`✅ Found PDF: ${pdfRecord.filename}`)

      // Download PDF from Supabase storage
      console.log(`⬇️  Downloading PDF from: ${pdfRecord.filePath}`);
      const { data: fileData, error: downloadError } = await supabaseAdmin.storage
        .from("pdfs")
        .download(pdfRecord.filePath);

      if (downloadError || !fileData) {
        console.error(`❌ Download error:`, downloadError);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Failed to download PDF: ${downloadError?.message ?? "Unknown error"}`,
        });
      }

      console.log(`✅ Downloaded PDF, size: ${fileData.size} bytes`)

      // Extract text from PDF using pdf-parse (server-side friendly)
      console.log(`📄 Extracting text from PDF...`);
      let text = "";
      let numPages = 0;
      try {
        const buffer = await fileData.arrayBuffer();
        console.log(`✅ Converted to buffer, size: ${buffer.byteLength} bytes`);

        // Use pdf-parse v2 API (designed for Node.js)
        console.log(`📄 Parsing PDF with pdf-parse...`);
        const { PDFParse } = await (eval('import("pdf-parse")') as Promise<any>);
        const parser = new PDFParse({ data: Buffer.from(buffer), verbosity: 0 });
        const result = await parser.getText();
        text = result.text;
        numPages = result.numPages || 1;

        console.log(`✅ Extracted ${text.length} characters from ${numPages} pages`);
      } catch (pdfError) {
        console.error("❌ PDF parsing error:", pdfError);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Failed to parse PDF: ${pdfError instanceof Error ? pdfError.message : "Unknown error"}`,
        });
      }

      if (!text || text.trim().length === 0) {
        console.error("❌ PDF contains no extractable text");
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "PDF contains no extractable text",
        });
      }

      // Split text into pages (estimate based on total length)
      // This is an approximation since pdf-parse doesn't provide per-page text
      const pages: Array<{ text: string; pageNumber: number }> = [];
      const words = text.split(/\s+/);
      const wordsPerPage = Math.ceil(words.length / numPages);

      for (let pageNum = 1; pageNum <= numPages; pageNum++) {
        const startIndex = (pageNum - 1) * wordsPerPage;
        const endIndex = pageNum === numPages ? words.length : pageNum * wordsPerPage;
        const pageText = words.slice(startIndex, endIndex).join(" ");
        
        if (pageText.trim()) {
          pages.push({
            text: pageText.trim(),
            pageNumber: pageNum,
          });
        }
      }

      console.log(`📦 Chunking text with page information...`);
      const chunksWithPages = chunkTextWithPages(pages, 500, 50);
      console.log(`✅ Generated ${chunksWithPages.length} chunks from ${pages.length} pages`);

      // Generate embeddings for each chunk
      console.log(`🤖 Generating embeddings with Hugging Face...`);
      const chunkContents = chunksWithPages.map((c) => c.content);
      let embeddings: number[][];
      try {
        embeddings = await generateEmbeddings(chunkContents);
        console.log(`✅ Generated ${embeddings.length} embeddings`);
      } catch (embeddingError) {
        console.error("❌ Embedding generation error:", embeddingError);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Failed to generate embeddings: ${embeddingError instanceof Error ? embeddingError.message : "Unknown error"}`,
        });
      }

      // Store embeddings in database using raw SQL (pgvector requires this)
      try {
        for (let i = 0; i < chunksWithPages.length; i++) {
          const chunk = chunksWithPages[i];
          const embedding = embeddings[i];

          if (!chunk || !embedding) {
            console.warn(`Skipping chunk ${i}: missing data`);
            continue;
          }

          const embeddingString = `[${embedding.join(",")}]`;
          const metadata = JSON.stringify({
            chunkIndex: chunk.chunkIndex,
            totalChunks: chunksWithPages.length,
            pageNumber: chunk.pageNumber,
          });

          // Use raw SQL to insert vector data
          await ctx.db.$executeRaw`
            INSERT INTO "Embedding" (id, "pdfId", content, embedding, metadata, "createdAt")
            VALUES (
              gen_random_uuid()::text,
              ${input.pdfId},
              ${chunk.content},
              ${embeddingString}::vector(384),
              ${metadata}::jsonb,
              NOW()
            )
          `;
        }
        console.log(`✅ Stored ${chunksWithPages.length} embeddings successfully`);
      } catch (dbError) {
        console.error("Database insertion error:", dbError);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Failed to store embeddings: ${dbError instanceof Error ? dbError.message : "Unknown error"}`,
        });
      }

      return { success: true, chunksProcessed: chunksWithPages.length };
    }),

  getStats: protectedProcedure.query(async ({ ctx }) => {
    const user = ctx.user;

    const totalPdfs = await ctx.db.pDF.count({
      where: { companyId: user.companyId },
    });

    const pdfs = await ctx.db.pDF.findMany({
      where: { companyId: user.companyId },
      select: { fileSize: true },
    });

    const totalStorage = pdfs.reduce((sum, pdf) => sum + pdf.fileSize, 0);

    return {
      totalPdfs,
      totalStorage,
      totalStorageMB: (totalStorage / (1024 * 1024)).toFixed(2),
    };
  }),
});
