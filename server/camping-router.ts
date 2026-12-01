import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { rangeStart, rangeEnd, pkLocal, pkYearStart, pkYearEnd, pkDayStart } from "./lib/business-time";
import * as schema from "../db/schema";
import { eq, desc, gte, lte, and, sql } from "drizzle-orm";

export const campingRouter = createRouter({
  sales: {
    list: authedQuery.query(async () => {
      const db = getDb();
      return db
        .select()
        .from(schema.campingSales)
        .orderBy(desc(schema.campingSales.dateTime));
    }),

    listByDateRange: authedQuery
      .input(z.object({ from: z.string(), to: z.string() }))
      .query(async ({ input }) => {
        const db = getDb();
        return db
          .select()
          .from(schema.campingSales)
          .where(
            and(
              gte(schema.campingSales.dateTime, rangeStart(input.from)),
              lte(schema.campingSales.dateTime, rangeEnd(input.to))
            )
          )
          .orderBy(desc(schema.campingSales.dateTime));
      }),

    create: authedQuery
      .input(
        z.object({
          customerName: z.string().min(1),
          checkIn: z.string(),
          checkOut: z.string(),
          peopleCount: z.number(),
          numberOfCamps: z.number(),
          services: z.array(z.object({ name: z.string().trim(), price: z.number() })),
          nights: z.number(),
          spotTotal: z.number(),
          servicesTotal: z.number(),
          totalAmount: z.number(),
          discountType: z.enum(["percentage", "flat"]).optional().default("flat"),
          discountValue: z.number().optional().default(0),
          taxPercent: z.number().optional().default(0),
          paymentMethod: z.enum(["cash", "e_transaction"]),
          dateTime: z.string(),
          note: z.string().optional(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        const db = getDb();
        const [row] = await db
          .insert(schema.campingSales)
          .values({
            customerName: input.customerName,
            checkIn: new Date(input.checkIn),
            checkOut: new Date(input.checkOut),
            peopleCount: input.peopleCount,
            numberOfCamps: input.numberOfCamps,
            services: input.services,
            nights: input.nights,
            spotTotal: input.spotTotal.toString(),
            servicesTotal: input.servicesTotal.toString(),
            totalAmount: input.totalAmount.toString(),
            discountType: input.discountType || "flat",
            discountValue: input.discountValue?.toString() || "0",
            taxPercent: input.taxPercent?.toString() || "0",
            paymentMethod: input.paymentMethod,
            dateTime: new Date(input.dateTime),
            note: input.note || null,
            createdBy: ctx.user.id,
          })
          .returning({ id: schema.campingSales.id });
        return { id: row.id, success: true };
      }),

    delete: authedQuery
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        const db = getDb();
        await db
          .delete(schema.campingSales)
          .where(eq(schema.campingSales.id, input.id));
        return { success: true };
      }),

    todaySummary: authedQuery.query(async () => {
      const db = getDb();
      const today = pkDayStart();
      const rows = await db
        .select({
          total: sql<number>`COALESCE(SUM(${schema.campingSales.totalAmount}), 0)::float`,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(schema.campingSales)
        .where(gte(schema.campingSales.dateTime, today));
      return rows[0];
    }),

    summaryByDateRange: authedQuery
      .input(z.object({ from: z.string(), to: z.string() }))
      .query(async ({ input }) => {
        const db = getDb();
        const rows = await db
          .select({
            total: sql<number>`COALESCE(SUM(${schema.campingSales.totalAmount}), 0)::float`,
            count: sql<number>`COUNT(*)::int`,
          })
          .from(schema.campingSales)
          .where(
            and(
              gte(schema.campingSales.dateTime, rangeStart(input.from)),
              lte(schema.campingSales.dateTime, rangeEnd(input.to))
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
            date: sql<string>`to_char(${pkLocal(schema.campingSales.dateTime)}, 'YYYY-MM-DD')`,
            total: sql<number>`COALESCE(SUM(${schema.campingSales.totalAmount}), 0)::float`,
            count: sql<number>`COUNT(*)::int`,
          })
          .from(schema.campingSales)
          .where(
            and(
              gte(schema.campingSales.dateTime, rangeStart(input.from)),
              lte(schema.campingSales.dateTime, rangeEnd(input.to))
            )
          )
          .groupBy(sql`to_char(${pkLocal(schema.campingSales.dateTime)}, 'YYYY-MM-DD')`)
          .orderBy(sql`to_char(${pkLocal(schema.campingSales.dateTime)}, 'YYYY-MM-DD')`);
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
            month: sql<number>`EXTRACT(MONTH FROM ${pkLocal(schema.campingSales.dateTime)})::int`,
            total: sql<number>`COALESCE(SUM(${schema.campingSales.totalAmount}), 0)::float`,
            count: sql<number>`COUNT(*)::int`,
          })
          .from(schema.campingSales)
          .where(
            and(
              gte(schema.campingSales.dateTime, from),
              lte(schema.campingSales.dateTime, to)
            )
          )
          .groupBy(sql`EXTRACT(MONTH FROM ${pkLocal(schema.campingSales.dateTime)})`)
          .orderBy(sql`EXTRACT(MONTH FROM ${pkLocal(schema.campingSales.dateTime)})`);
        return rows;
      }),

    update: authedQuery
      .input(
        z.object({
          id: z.number(),
          customerName: z.string(),
          checkIn: z.string(),
          checkOut: z.string(),
          peopleCount: z.number(),
          numberOfCamps: z.number(),
          services: z.array(z.object({ name: z.string().trim(), price: z.number() })),
          nights: z.number(),
          spotTotal: z.number(),
          servicesTotal: z.number(),
          totalAmount: z.number(),
          discountType: z.enum(["percentage", "flat"]).optional(),
          discountValue: z.number().optional(),
          taxPercent: z.number().optional(),
          paymentMethod: z.enum(["cash", "e_transaction"]),
          dateTime: z.string(),
          note: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const db = getDb();
        await db
          .update(schema.campingSales)
          .set({
            customerName: input.customerName,
            checkIn: new Date(input.checkIn),
            checkOut: new Date(input.checkOut),
            peopleCount: input.peopleCount,
            numberOfCamps: input.numberOfCamps,
            services: input.services,
            nights: input.nights,
            spotTotal: input.spotTotal.toString(),
            servicesTotal: input.servicesTotal.toString(),
            totalAmount: input.totalAmount.toString(),
            discountType: input.discountType || "flat",
            discountValue: input.discountValue?.toString() || "0",
            taxPercent: input.taxPercent?.toString() || "0",
            paymentMethod: input.paymentMethod,
            dateTime: new Date(input.dateTime),
            note: input.note || null,
          })
          .where(eq(schema.campingSales.id, input.id));
        return { success: true };
      }),

    yearlyBreakdown: authedQuery.query(async () => {
      const db = getDb();
      const rows = await db
        .select({
          year: sql<number>`EXTRACT(YEAR FROM ${pkLocal(schema.campingSales.dateTime)})::int`,
          total: sql<number>`COALESCE(SUM(${schema.campingSales.totalAmount}), 0)::float`,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(schema.campingSales)
        .groupBy(sql`EXTRACT(YEAR FROM ${pkLocal(schema.campingSales.dateTime)})`)
        .orderBy(sql`EXTRACT(YEAR FROM ${pkLocal(schema.campingSales.dateTime)})`);
      return rows;
    }),
  },
});
