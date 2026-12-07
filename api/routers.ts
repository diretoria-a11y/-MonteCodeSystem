import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { contracts, contractStatusEnum } from "../drizzle/schema";
import { getDb } from "./db";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";

async function dbOuErro() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Banco indisponível" });
  return db;
}

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  contratos: router({
    listar: protectedProcedure.query(async () => {
      const db = await dbOuErro();
      return db.select().from(contracts).orderBy(desc(contracts.createdAt)).limit(500);
    }),
    mudarStatus: protectedProcedure
      .input(z.object({ id: z.number().int().positive(), status: z.enum(contractStatusEnum.enumValues) }))
      .mutation(async ({ input }) => {
        const db = await dbOuErro();
        const [c] = await db
          .update(contracts)
          .set({ status: input.status, updatedAt: new Date() })
          .where(eq(contracts.id, input.id))
          .returning();
        if (!c) throw new TRPCError({ code: "NOT_FOUND", message: "Contrato não encontrado" });
        return c;
      }),
  }),

  // TODO: add feature routers here, e.g.
  // todo: router({
  //   list: protectedProcedure.query(({ ctx }) =>
  //     db.getUserTodos(ctx.user.id)
  //   ),
  // }),
});

export type AppRouter = typeof appRouter;
