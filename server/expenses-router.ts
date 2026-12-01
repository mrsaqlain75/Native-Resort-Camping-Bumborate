import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { rangeStart, rangeEnd, pkLocal, pkYearStart, pkYearEnd, pkDayStart } from "./lib/business-time";
import * as schema from "../db/schema";
import { eq, desc, gte, lte, and, sql } from "drizzle-orm";

export const expensesRouter = createRouter({
  list: authedQuery.query(async () => {
    const db = getDb();
    return db
      .select()
      .from(schema.expenses)
      .orderBy(desc(schema.expenses.dateTime));
  }),

  delete: authedQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      await db.delete(schema.expenses).where(eq(schema.expenses.id, input.id));
      return { success: true };
    }),

  listByDateRange: authedQuery
    .input(z.object({ from: z.string(), to: z.string() }))
    .query(async ({ input }) => {
      const db = getDb();
      return db
        .select()
        .from(schema.expenses)
        .where(
          and(
            gte(schema.expenses.dateTime, rangeStart(input.from)),
            lte(schema.expenses.dateTime, rangeEnd(input.to))
          )
        )
        .orderBy(desc(schema.expenses.dateTime));
    }),

  create: authedQuery
    .input(
      z.object({
        name: z.string().trim().min(1),
        amount: z.number(),
        quantity: z.number().int().min(0).default(0),
        total: z.number().default(0),
        category: z.enum([
          "food",
          "supplies",
          "utilities",
          "staff",
          "maintenance",
          "rent",
          "other",
        ]),
        // Optional: the expense form no longer records payment info; payment
        // is settled separately via vendorPayments.
        paymentMethod: z.enum(["cash", "e_transaction", "bank_transfer"]).optional(),
        paidTo: z.string().optional(),
        receiptUrl: z.string().optional(),
        dateTime: z.string(),
        note: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = getDb();
      await db.insert(schema.expenses).values({
        name: input.name,
        amount: input.amount.toFixed(2),
        quantity: input.quantity || 0,
        total: input.total.toFixed(2),
        category: input.category,
        paymentMethod: input.paymentMethod ?? null,
        paidTo: input.paidTo || null,
        receiptUrl: input.receiptUrl || null,
        dateTime: new Date(input.dateTime),
        note: input.note || null,
        createdBy: ctx.user.id,
      });
      return { success: true };
    }),

  createMultiple: authedQuery
    .input(
      z.object({
        expenses: z.array(
          z.object({
            name: z.string().trim().min(1),
            amount: z.number(),
            quantity: z.number().int().min(0).default(0),
            total: z.number().default(0),
            category: z.enum([
              "food",
              "supplies",
              "utilities",
              "staff",
              "maintenance",
              "rent",
              "other",
            ]),
            paymentMethod: z.enum(["cash", "e_transaction", "bank_transfer"]).optional(),
            paidTo: z.string().optional().nullable(),
            receiptUrl: z.string().optional(),
            dateTime: z.string(),
            note: z.string().optional(),
          })
        ),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = getDb();

      // One multi-row INSERT — atomic on its own, no explicit transaction
      // needed (and neon-http has no interactive transactions).
      const rows = await db
        .insert(schema.expenses)
        .values(
          input.expenses.map((expense) => ({
            name: expense.name,
            amount: expense.amount.toString(),
            quantity: expense.quantity || 0,
            total: expense.total.toString(),
            category: expense.category,
            paymentMethod: expense.paymentMethod ?? null,
            paidTo: expense.paidTo || null,
            receiptUrl: expense.receiptUrl || null,
            dateTime: new Date(expense.dateTime),
            note: expense.note || null,
            createdBy: ctx.user.id,
          }))
        )
        .returning({ id: schema.expenses.id });

      return { success: true, count: rows.length };
    }),

  update: authedQuery
    .input(
      z.object({
        id: z.number(),
        name: z.string().trim(),
        amount: z.number(),
        quantity: z.number().int().min(0).optional(),
        total: z.number().optional(),
        category: z.enum([
          "food",
          "supplies",
          "utilities",
          "staff",
          "maintenance",
          "rent",
          "other",
        ]),
        paymentMethod: z.enum(["cash", "e_transaction", "bank_transfer"]).optional(),
        paidTo: z.string().nullable().optional(),
        receiptUrl: z.string().nullable().optional(),
        dateTime: z.string(),
        note: z.string().nullable().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      const total = input.total || input.amount * (input.quantity || 0);
      await db
        .update(schema.expenses)
        .set({
          name: input.name,
          amount: input.amount.toString(),
          quantity: input.quantity || 0,
          total: total.toString(),
          category: input.category,
          // Only overwrite when explicitly provided — editing an old expense
          // from the new form must not wipe its recorded payment method.
          paymentMethod: input.paymentMethod === undefined ? undefined : input.paymentMethod ?? null,
          paidTo: input.paidTo || null,
          receiptUrl: input.receiptUrl || null,
          dateTime: new Date(input.dateTime),
          note: input.note || null,
        })
        .where(eq(schema.expenses.id, input.id));
      return { success: true };
    }),

  todaySummary: authedQuery.query(async () => {
    const db = getDb();
    const today = pkDayStart();
    const rows = await db
      .select({
        total: sql<number>`COALESCE(SUM(${schema.expenses.total}), 0)::float`,
        count: sql<number>`COUNT(*)::int`,
      })
      .from(schema.expenses)
      .where(gte(schema.expenses.dateTime, today));
    return rows[0];
  }),

  summaryByDateRange: authedQuery
    .input(z.object({ from: z.string(), to: z.string() }))
    .query(async ({ input }) => {
      const db = getDb();
      const rows = await db
        .select({
          total: sql<number>`COALESCE(SUM(${schema.expenses.total}), 0)::float`,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(schema.expenses)
        .where(
          and(
            gte(schema.expenses.dateTime, rangeStart(input.from)),
            lte(schema.expenses.dateTime, rangeEnd(input.to))
          )
        );
      return rows[0];
    }),

  dailyBreakdown: authedQuery
    .input(z.object({ from: z.string(), to: z.string() }))
    .query(async ({ input }) => {
      const db = getDb();
      const rows = await db
        .select({
          date: sql<string>`to_char(${pkLocal(schema.expenses.dateTime)}, 'YYYY-MM-DD')`,
          total: sql<number>`COALESCE(SUM(${schema.expenses.total}), 0)::float`,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(schema.expenses)
        .where(
          and(
            gte(schema.expenses.dateTime, rangeStart(input.from)),
            lte(schema.expenses.dateTime, rangeEnd(input.to))
          )
        )
        .groupBy(sql`to_char(${pkLocal(schema.expenses.dateTime)}, 'YYYY-MM-DD')`)
        .orderBy(sql`to_char(${pkLocal(schema.expenses.dateTime)}, 'YYYY-MM-DD')`);
      return rows;
    }),

  monthlyBreakdown: authedQuery
    .input(z.object({ year: z.number() }))
    .query(async ({ input }) => {
      const db = getDb();
      const from = pkYearStart(input.year);
      const to = pkYearEnd(input.year);
      const rows = await db
        .select({
          month: sql<number>`EXTRACT(MONTH FROM ${pkLocal(schema.expenses.dateTime)})::int`,
          total: sql<number>`COALESCE(SUM(${schema.expenses.total}), 0)::float`,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(schema.expenses)
        .where(
          and(
            gte(schema.expenses.dateTime, from),
            lte(schema.expenses.dateTime, to)
          )
        )
        .groupBy(sql`EXTRACT(MONTH FROM ${pkLocal(schema.expenses.dateTime)})`)
        .orderBy(sql`EXTRACT(MONTH FROM ${pkLocal(schema.expenses.dateTime)})`);
      return rows;
    }),

  yearlyBreakdown: authedQuery.query(async () => {
    const db = getDb();
    const rows = await db
      .select({
        year: sql<number>`EXTRACT(YEAR FROM ${pkLocal(schema.expenses.dateTime)})::int`,
        total: sql<number>`COALESCE(SUM(${schema.expenses.total}), 0)::float`,
        count: sql<number>`COUNT(*)::int`,
      })
      .from(schema.expenses)
      .groupBy(sql`EXTRACT(YEAR FROM ${pkLocal(schema.expenses.dateTime)})`)
      .orderBy(sql`EXTRACT(YEAR FROM ${pkLocal(schema.expenses.dateTime)})`);
    return rows;
  }),

  categoryBreakdown: authedQuery
    .input(z.object({ from: z.string(), to: z.string() }))
    .query(async ({ input }) => {
      const db = getDb();
      const rows = await db
        .select({
          category: schema.expenses.category,
          total: sql<number>`COALESCE(SUM(${schema.expenses.total}), 0)::float`,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(schema.expenses)
        .where(
          and(
            gte(schema.expenses.dateTime, rangeStart(input.from)),
            lte(schema.expenses.dateTime, rangeEnd(input.to))
          )
        )
        .groupBy(schema.expenses.category);
      return rows;
    }),
});
