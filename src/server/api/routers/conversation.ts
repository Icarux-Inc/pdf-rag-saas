import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "~/server/api/trpc";
import { TRPCError } from "@trpc/server";

export const conversationRouter = createTRPCRouter({
  // Create a new conversation
  create: protectedProcedure
    .input(
      z.object({
        title: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.user;

      const conversation = await ctx.db.chatConversation.create({
        data: {
          userId: user.id,
          title: input.title ?? null,
        },
      });

      return conversation;
    }),

  // List all conversations for the current user
  list: protectedProcedure.query(async ({ ctx }) => {
    const user = ctx.user;

    const conversations = await ctx.db.chatConversation.findMany({
      where: {
        userId: user.id,
      },
      orderBy: {
        updatedAt: "desc",
      },
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            messages: true,
          },
        },
      },
    });

    return conversations;
  }),

  // Get a specific conversation with messages
  get: protectedProcedure
    .input(
      z.object({
        id: z.string(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const user = ctx.user;

      const conversation = await ctx.db.chatConversation.findFirst({
        where: {
          id: input.id,
          userId: user.id,
        },
        include: {
          messages: {
            orderBy: {
              createdAt: "asc",
            },
          },
        },
      });

      if (!conversation) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Conversation not found",
        });
      }

      return conversation;
    }),

  // Delete a conversation
  delete: protectedProcedure
    .input(
      z.object({
        id: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.user;

      // Verify the conversation belongs to the user
      const conversation = await ctx.db.chatConversation.findFirst({
        where: {
          id: input.id,
          userId: user.id,
        },
      });

      if (!conversation) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Conversation not found",
        });
      }

      // Delete the conversation (messages will be cascade deleted)
      await ctx.db.chatConversation.delete({
        where: {
          id: input.id,
        },
      });

      return { success: true };
    }),

  // Update conversation title
  updateTitle: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        title: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const user = ctx.user;

      // Verify the conversation belongs to the user
      const conversation = await ctx.db.chatConversation.findFirst({
        where: {
          id: input.id,
          userId: user.id,
        },
      });

      if (!conversation) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Conversation not found",
        });
      }

      const updated = await ctx.db.chatConversation.update({
        where: {
          id: input.id,
        },
        data: {
          title: input.title,
        },
      });

      return updated;
    }),
});

