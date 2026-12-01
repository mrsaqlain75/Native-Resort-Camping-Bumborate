import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import { rangeStart, rangeEnd, pkLocal, pkYearStart, pkYearEnd, pkDayStart } from "./lib/business-time";
import * as schema from "../db/schema";
import { eq, desc, gte, lte, and, sql } from "drizzle-orm";

export const salesRouter = createRouter({
  list: authedQuery.query(async () => {
    const db = getDb();
    return db.select().from(schema.sales).orderBy(desc(schema.sales.dateTime));
  }),

  listByDateRange: authedQuery
    .input(z.object({ from: z.string(), to: z.string() }))
    .query(async ({ input }) => {
      const db = getDb();
      return db
        .select()
        .from(schema.sales)
        .where(
          and(
            gte(schema.sales.dateTime, rangeStart(input.from)),
            lte(schema.sales.dateTime, rangeEnd(input.to))
          )
        )
        .orderBy(desc(schema.sales.dateTime));
    }),

  create: authedQuery
    .input(
      z.object({
        customerName: z.string().optional().default("Walk-in Customer"),
        items: z.array(
          z.object({
            name: z.string().trim(),
            quantity: z.number(),
            unitPrice: z.number(),
            total: z.number(),
          })
        ),
        totalAmount: z.number(),
        discountType: z.enum(["percentage", "flat"]).optional().default("flat"),
        discountValue: z.number().optional().default(0),
        taxPercent: z.number().optional().default(0),
        paymentMethod: z.enum(["cash", "e_transaction"]),
        source: z.enum(["dine_in", "online_order", "other"]),
        dateTime: z.string(),
        note: z.string().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = getDb();
      const [row] = await db
        .insert(schema.sales)
        .values({
          customerName: input.customerName || "Walk-in Customer",
          items: input.items,
          totalAmount: input.totalAmount.toString(),
          discountType: input.discountType || "flat",
          discountValue: input.discountValue?.toString() || "0",
          taxPercent: input.taxPercent?.toString() || "0",
          paymentMethod: input.paymentMethod,
          source: input.source,
          dateTime: new Date(input.dateTime),
          note: input.note || null,
          createdBy: ctx.user.id,
        })
        .returning({ id: schema.sales.id });
      return { id: row.id, success: true };
    }),

  getById: authedQuery
    .input(z.object({ id: z.number() }))
    .query(async ({ input }) => {
      const db = getDb();
      const rows = await db
        .select()
        .from(schema.sales)
        .where(eq(schema.sales.id, input.id))
        .limit(1);
      return rows.at(0) ?? null;
    }),

  delete: authedQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      await db.delete(schema.sales).where(eq(schema.sales.id, input.id));
      return { success: true };
    }),

  todaySummary: authedQuery.query(async () => {
    const db = getDb();
    const today = pkDayStart();
    const rows = await db
      .select({
        total: sql<number>`COALESCE(SUM(${schema.sales.totalAmount}), 0)::float`,
        count: sql<number>`COUNT(*)::int`,
      })
      .from(schema.sales)
      .where(gte(schema.sales.dateTime, today));
    return rows[0];
  }),

  summaryByDateRange: authedQuery
    .input(z.object({ from: z.string(), to: z.string() }))
    .query(async ({ input }) => {
      const db = getDb();
      const rows = await db
        .select({
          total: sql<number>`COALESCE(SUM(${schema.sales.totalAmount}), 0)::float`,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(schema.sales)
        .where(
          and(
            gte(schema.sales.dateTime, rangeStart(input.from)),
            lte(schema.sales.dateTime, rangeEnd(input.to))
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
          date: sql<string>`to_char(${pkLocal(schema.sales.dateTime)}, 'YYYY-MM-DD')`,
          total: sql<number>`COALESCE(SUM(${schema.sales.totalAmount}), 0)::float`,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(schema.sales)
        .where(
          and(
            gte(schema.sales.dateTime, rangeStart(input.from)),
            lte(schema.sales.dateTime, rangeEnd(input.to))
          )
        )
        .groupBy(sql`to_char(${pkLocal(schema.sales.dateTime)}, 'YYYY-MM-DD')`)
        .orderBy(sql`to_char(${pkLocal(schema.sales.dateTime)}, 'YYYY-MM-DD')`);
      return rows;
    }),

  update: authedQuery
    .input(
      z.object({
        id: z.number(),
        customerName: z.string().optional(),
        items: z.array(
          z.object({
            name: z.string().trim(),
            quantity: z.number(),
            unitPrice: z.number(),
            total: z.number(),
          })
        ),
        totalAmount: z.number(),
        discountType: z.enum(["percentage", "flat"]).optional(),
        discountValue: z.number().optional(),
        taxPercent: z.number().optional(),
        paymentMethod: z.enum(["cash", "e_transaction"]),
        source: z.enum(["dine_in", "online_order", "other"]),
        dateTime: z.string(),
        note: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const db = getDb();
      await db
        .update(schema.sales)
        .set({
          customerName: input.customerName || "Walk-in Customer",
          items: input.items,
          totalAmount: input.totalAmount.toString(),
          discountType: input.discountType || "flat",
          discountValue: input.discountValue?.toString() || "0",
          taxPercent: input.taxPercent?.toString() || "0",
          paymentMethod: input.paymentMethod,
          source: input.source,
          dateTime: new Date(input.dateTime),
          note: input.note || null,
        })
        .where(eq(schema.sales.id, input.id));
      return { success: true };
    }),

  monthlyBreakdown: authedQuery
    .input(z.object({ year: z.number() }))
    .query(async ({ input }) => {
      const db = getDb();
      const from = pkYearStart(input.year);
      const to = pkYearEnd(input.year);
      const rows = await db
        .select({
          month: sql<number>`EXTRACT(MONTH FROM ${pkLocal(schema.sales.dateTime)})::int`,
          total: sql<number>`COALESCE(SUM(${schema.sales.totalAmount}), 0)::float`,
          count: sql<number>`COUNT(*)::int`,
        })
        .from(schema.sales)
        .where(
          and(
            gte(schema.sales.dateTime, from),
            lte(schema.sales.dateTime, to)
          )
        )
        .groupBy(sql`EXTRACT(MONTH FROM ${pkLocal(schema.sales.dateTime)})`)
        .orderBy(sql`EXTRACT(MONTH FROM ${pkLocal(schema.sales.dateTime)})`);
      return rows;
    }),

  yearlyBreakdown: authedQuery.query(async () => {
    const db = getDb();
    const rows = await db
      .select({
        year: sql<number>`EXTRACT(YEAR FROM ${pkLocal(schema.sales.dateTime)})::int`,
        total: sql<number>`COALESCE(SUM(${schema.sales.totalAmount}), 0)::float`,
        count: sql<number>`COUNT(*)::int`,
      })
      .from(schema.sales)
      .groupBy(sql`EXTRACT(YEAR FROM ${pkLocal(schema.sales.dateTime)})`)
      .orderBy(sql`EXTRACT(YEAR FROM ${pkLocal(schema.sales.dateTime)})`);
    return rows;
  }),

  sellingRankings: authedQuery
    .input(
      z.object({
        from: z.string(),
        to: z.string(),
        // Omit to get every item (the page shows all of them so the
        // column adds up to the period's gross sales).
        limit: z.number().optional(),
      })
    )
    .query(async ({ input }) => {
      const db = getDb();
      const rows = await db
        .select()
        .from(schema.sales)
        .where(
          and(
            gte(schema.sales.dateTime, rangeStart(input.from)),
            lte(schema.sales.dateTime, rangeEnd(input.to))
          )
        );

      // Merge names that differ only by spacing/capitals ("Nan " / "Nan",
      // "Beef burger" / "Beef Burger"); show the most-used spelling.
      const itemMap = new Map<
        string,
        { name: string; quantity: number; revenue: number; spellings: Map<string, number> }
      >();
      for (const sale of rows) {
        for (const item of sale.items) {
          const display = item.name.trim().replace(/\s+/g, " ");
          const key = display.toLowerCase();
          const entry = itemMap.get(key) ?? {
            name: display,
            quantity: 0,
            revenue: 0,
            spellings: new Map<string, number>(),
          };
          entry.quantity += Number(item.quantity) || 0;
          entry.revenue += Number(item.total) || 0;
          entry.spellings.set(display, (entry.spellings.get(display) ?? 0) + (Number(item.quantity) || 0));
          itemMap.set(key, entry);
        }
      }

      const ranked = Array.from(itemMap.values())
        .map(({ spellings, ...rest }) => ({
          ...rest,
          name: [...spellings.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? rest.name,
        }))
        .sort((a, b) => b.revenue - a.revenue);
      return input.limit ? ranked.slice(0, input.limit) : ranked;
    }),

  // Gross item sales, discounts, tax and net received for a period, so item
  // rankings (gross) reconcile with Income (net).
  salesTotals: authedQuery
    .input(z.object({ from: z.string(), to: z.string() }))
    .query(async ({ input }) => {
      const db = getDb();
      const rows = await db
        .select()
        .from(schema.sales)
        .where(
          and(
            gte(schema.sales.dateTime, rangeStart(input.from)),
            lte(schema.sales.dateTime, rangeEnd(input.to))
          )
        );
      let gross = 0;
      let discounts = 0;
      let tax = 0;
      let net = 0;
      for (const sale of rows) {
        const saleGross = sale.items.reduce((s, i) => s + (Number(i.total) || 0), 0);
        const dv = Number(sale.discountValue ?? 0);
        const discount =
          sale.discountType === "percentage" ? (saleGross * dv) / 100 : Math.min(dv, saleGross);
        gross += saleGross;
        discounts += discount;
        tax += ((saleGross - discount) * Number(sale.taxPercent ?? 0)) / 100;
        net += Number(sale.totalAmount);
      }
      const r = (n: number) => Math.round(n * 100) / 100;
      return { gross: r(gross), discounts: r(discounts), tax: r(tax), net: r(net), count: rows.length };
    }),
});
