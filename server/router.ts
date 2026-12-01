import { authRouter } from "./auth-router.js";
import { menuRouter } from "./menu-router.js";
import { salesRouter } from "./sales-router.js";
import { expensesRouter } from "./expenses-router.js";
import { campingRouter } from "./camping-router.js";
import { reportsRouter } from "./reports-router.js";
import { createRouter, publicQuery } from "./middleware.js";
import { dataRouter } from "./data-router.js";
import { cloudinaryRouter } from "./cloudinary-router.js";
import { vendorsRouter } from "./vendors-router.js";
import { vendorPaymentsRouter } from "./vendor-payments-router.js";
import { quickPicksRouter } from "./quick-picks-router.js";
import { accountRouter } from "./account-router.js";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  menu: menuRouter,
  sales: salesRouter,
  expenses: expensesRouter,
  camping: campingRouter,
  reports: reportsRouter,
  data: dataRouter,
  cloudinary: cloudinaryRouter,
  vendors: vendorsRouter,
  vendorPayments: vendorPaymentsRouter,
  quickPicks: quickPicksRouter,
  account: accountRouter,
});

export type AppRouter = typeof appRouter;
