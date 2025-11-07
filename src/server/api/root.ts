import { postRouter } from "@/server/api/routers/post";
import { authRouter } from "@/server/api/routers/auth";
import { pdfRouter } from "@/server/api/routers/pdf";
import { chatRouter } from "@/server/api/routers/chat";
import { conversationRouter } from "@/server/api/routers/conversation";
import { createCallerFactory, createTRPCRouter } from "@/server/api/trpc";

/**
 * This is the primary router for your server.
 *
 * All routers added in /api/routers should be manually added here.
 */
export const appRouter = createTRPCRouter({
  post: postRouter,
  auth: authRouter,
  pdf: pdfRouter,
  chat: chatRouter,
  conversation: conversationRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;

/**
 * Create a server-side caller for the tRPC API.
 * @example
 * const trpc = createCaller(createContext);
 * const res = await trpc.post.all();
 *       ^? Post[]
 */
export const createCaller = createCallerFactory(appRouter);
