import { z } from "zod";
import { createRouter, authedQuery } from "./middleware";
import { getDb } from "./queries/connection";
import * as schema from "../db/schema";
import { asc, eq } from "drizzle-orm";

// Expense quick picks: saved by hand (the ☆ button on an Add Expense line),
// shown as one-click chips at the top of the form. Never auto-generated.
export const quickPicksRouter = createRouter({
  list: authedQuery.query(async () => {
    const db = getDb();
    return db
      .select()
      .from(schema.expenseQuickPicks)
      .orderBy(asc(schema.expenseQuickPicks.vendorName), asc(schema.expenseQuickPicks.name));
  }),

  // Saving the same vendor + item again updates its price, qty and category.
  save: authedQuery
    .input(
      z.object({
        vendorName: z.string().trim().min(1).max(255),
        category: z.enum(["food", "supplies", "utilities", "staff", "maintenance", "rent", "other"]),
        name: z.string().trim().min(1).max(255),
        unitPrice: z.number().min(0),
        quantity: z.number().int().min(0),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const db = getDb();
      const values = {
        category: input.category,
        unitPrice: input.unitPrice.toFixed(2),
        quantity: input.quantity,
      };
      const [row] = await db
        .insert(schema.expenseQuickPicks)
        .values({
          vendorName: input.vendorName,
          name: input.name,
          ...values,
          createdBy: ctx.user.id,
        })
        .onConflictDoUpdate({
          target: [schema.expenseQuickPicks.vendorName, schema.expenseQuickPicks.name],
          set: values,
        })
        .returning({ id: schema.expenseQuickPicks.id });
      return { id: row.id, success: true };
    }),

  delete: authedQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      await db
        .delete(schema.expenseQuickPicks)
        .where(eq(schema.expenseQuickPicks.id, input.id));
      return { success: true };
    }),
});
