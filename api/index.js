import { createRequire } from 'module'; const require = createRequire(import.meta.url);
var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server/app.ts
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";

// server/auth-router.ts
import { TRPCError as TRPCError2 } from "@trpc/server";
import { z as z3 } from "zod";

// contracts/constants.ts
var Session = {
  cookieName: "auth_token",
  maxAgeMs: 7 * 24 * 60 * 60 * 1e3
  // 7 days
};
var ErrorMessages = {
  unauthenticated: "Authentication required",
  insufficientRole: "Insufficient permissions",
  invalidCredentials: "Invalid email or password"
};

// server/middleware.ts
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";

// server/queries/connection.ts
import { AsyncLocalStorage } from "node:async_hooks";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

// server/lib/env.ts
import { z } from "zod";
import dotenv from "dotenv";
dotenv.config({ quiet: true });
var envSchema = z.object({
  // Pooled connection string (runtime). On Neon this is the "-pooler" host.
  databaseUrl: z.string(),
  // Direct connection string (migrations / drizzle-kit push). Falls back to
  // databaseUrl when not provided.
  directUrl: z.string(),
  jwtSecret: z.string(),
  jwtExpiresIn: z.string().default("7d"),
  nodeEnv: z.string().default("development"),
  ownerEmail: z.string().email(),
  ownerPassword: z.string(),
  managerEmail: z.string().email().optional(),
  managerPassword: z.string().optional(),
  // Cloudinary (server-side signed uploads). Optional: receipt upload is
  // disabled gracefully when these are absent.
  cloudinaryCloudName: z.string().optional(),
  cloudinaryApiKey: z.string().optional(),
  cloudinaryApiSecret: z.string().optional()
});
var parsed = envSchema.safeParse({
  databaseUrl: process.env.DATABASE_URL,
  directUrl: process.env.DIRECT_URL || process.env.DATABASE_URL,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN,
  nodeEnv: process.env.NODE_ENV,
  ownerEmail: process.env.OWNER_EMAIL,
  ownerPassword: process.env.OWNER_PASSWORD,
  managerEmail: process.env.MANAGER_EMAIL,
  managerPassword: process.env.MANAGER_PASSWORD,
  cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME,
  cloudinaryApiKey: process.env.CLOUDINARY_API_KEY,
  cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET
});
if (!parsed.success) {
  const fields = parsed.error.issues.map((i) => i.path.join(".") || "(root)").join(", ");
  throw new Error(`Invalid or missing environment variables: ${fields}`);
}
var env = parsed.data;

// db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  activeEnum: () => activeEnum,
  campingSales: () => campingSales,
  discountTypeEnum: () => discountTypeEnum,
  expenseCategoryEnum: () => expenseCategoryEnum,
  expensePaymentMethodEnum: () => expensePaymentMethodEnum,
  expenseQuickPicks: () => expenseQuickPicks,
  expenses: () => expenses,
  menuItems: () => menuItems,
  paymentMethodEnum: () => paymentMethodEnum,
  sales: () => sales,
  salesSourceEnum: () => salesSourceEnum,
  userRoleEnum: () => userRoleEnum,
  users: () => users,
  vendorPayments: () => vendorPayments,
  vendors: () => vendors
});
import {
  pgTable,
  pgEnum,
  serial,
  integer,
  varchar,
  text,
  timestamp,
  numeric,
  jsonb,
  date,
  unique
} from "drizzle-orm/pg-core";
var userRoleEnum = pgEnum("user_role", ["user", "admin", "manager"]);
var activeEnum = pgEnum("active_flag", ["yes", "no"]);
var paymentMethodEnum = pgEnum("payment_method", ["cash", "e_transaction"]);
var expensePaymentMethodEnum = pgEnum("expense_payment_method", [
  "cash",
  "e_transaction",
  "bank_transfer"
]);
var salesSourceEnum = pgEnum("sales_source", ["dine_in", "online_order", "other"]);
var discountTypeEnum = pgEnum("discount_type", ["percentage", "flat"]);
var expenseCategoryEnum = pgEnum("expense_category", [
  "food",
  "supplies",
  "utilities",
  "staff",
  "maintenance",
  "rent",
  "other"
]);
var users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  // Login ID (lowercase, 3–32 chars of a-z 0-9 . _ -). Changeable on /account.
  username: varchar("username", { length: 64 }).notNull().unique(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  // Bumped on every password change/reset; tokens carrying an older value
  // are rejected, which signs the user out on all other devices.
  tokenVersion: integer("token_version").default(0).notNull(),
  name: varchar("name", { length: 255 }),
  avatar: text("avatar"),
  role: userRoleEnum("role").default("user").notNull(),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().notNull().$onUpdate(() => /* @__PURE__ */ new Date()),
  lastSignInAt: timestamp("last_sign_in_at", { mode: "date" }).defaultNow().notNull()
});
var menuItems = pgTable("menu_items", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  category: varchar("category", { length: 100 }).notNull(),
  price: numeric("price", { precision: 12, scale: 2 }).notNull(),
  stockCount: integer("stock_count").default(0),
  active: activeEnum("active").default("yes").notNull(),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().notNull().$onUpdate(() => /* @__PURE__ */ new Date())
});
var sales = pgTable("sales", {
  id: serial("id").primaryKey(),
  customerName: varchar("customer_name", { length: 255 }).default("Walk-in Customer"),
  items: jsonb("items").$type().notNull(),
  totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull(),
  discountType: discountTypeEnum("discount_type").default("flat").notNull(),
  discountValue: numeric("discount_percent", { precision: 12, scale: 2 }).default("0"),
  taxPercent: numeric("tax_percent", { precision: 5, scale: 2 }).default("0"),
  paymentMethod: paymentMethodEnum("payment_method").notNull(),
  source: salesSourceEnum("source").notNull(),
  dateTime: timestamp("date_time", { mode: "date" }).notNull(),
  note: text("note"),
  createdBy: integer("created_by").notNull(),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull()
});
var expenses = pgTable("expenses", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  // Unit price
  quantity: integer("quantity").default(0),
  // Quantity
  total: numeric("total", { precision: 12, scale: 2 }).default("0"),
  // Total = amount × quantity
  category: expenseCategoryEnum("category").notNull(),
  paymentMethod: expensePaymentMethodEnum("payment_method"),
  paidTo: varchar("paid_to", { length: 255 }),
  receiptUrl: text("receipt_url"),
  dateTime: timestamp("date_time", { mode: "date" }).notNull(),
  note: text("note"),
  createdBy: integer("created_by").notNull(),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull()
});
var campingSales = pgTable("camping_sales", {
  id: serial("id").primaryKey(),
  customerName: varchar("customer_name", { length: 255 }).notNull(),
  numberOfCamps: integer("number_of_camps").notNull().default(1),
  checkIn: date("check_in", { mode: "date" }).notNull(),
  checkOut: date("check_out", { mode: "date" }).notNull(),
  peopleCount: integer("people_count").notNull(),
  services: jsonb("services").$type().notNull(),
  nights: integer("nights").notNull(),
  spotTotal: numeric("spot_total", { precision: 12, scale: 2 }).notNull(),
  servicesTotal: numeric("services_total", { precision: 12, scale: 2 }).default("0.00").notNull(),
  totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull(),
  discountType: discountTypeEnum("discount_type").default("flat").notNull(),
  discountValue: numeric("discount_percent", { precision: 12, scale: 2 }).default("0"),
  taxPercent: numeric("tax_percent", { precision: 5, scale: 2 }).default("0"),
  paymentMethod: paymentMethodEnum("payment_method").notNull(),
  dateTime: timestamp("date_time", { mode: "date" }).notNull(),
  note: text("note"),
  createdBy: integer("created_by").notNull(),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull()
});
var vendors = pgTable("vendors", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull().unique(),
  phone: varchar("phone", { length: 32 }),
  note: text("note"),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull()
});
var vendorPayments = pgTable("vendor_payments", {
  id: serial("id").primaryKey(),
  vendorName: varchar("vendor_name", { length: 255 }).notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  // "cash" | "online" — chosen in the pay modal; older rows may be null.
  paymentMethod: varchar("payment_method", { length: 20 }),
  dateTime: timestamp("date_time", { mode: "date" }).notNull(),
  note: text("note"),
  createdBy: integer("created_by").notNull(),
  createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull()
});
var expenseQuickPicks = pgTable(
  "expense_quick_picks",
  {
    id: serial("id").primaryKey(),
    vendorName: varchar("vendor_name", { length: 255 }).notNull(),
    category: expenseCategoryEnum("category").notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
    quantity: integer("quantity").notNull().default(0),
    createdBy: integer("created_by").notNull(),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow().notNull()
  },
  (t2) => [unique("expense_quick_picks_vendor_name_unique").on(t2.vendorName, t2.name)]
);

// server/queries/connection.ts
function cleanUrl(raw) {
  try {
    const u = new URL(raw);
    const keep = new URLSearchParams();
    keep.set("sslmode", "require");
    u.search = keep.toString();
    return u.toString();
  } catch {
    return raw;
  }
}
function createClient(url) {
  return postgres(cleanUrl(url), {
    max: 1,
    prepare: false,
    ssl: "require",
    idle_timeout: 20,
    connect_timeout: 15,
    // Server-side guards so a stuck query becomes a fast error, never a hang.
    connection: {
      statement_timeout: 12e3,
      idle_in_transaction_session_timeout: 12e3
    }
  });
}
var client;
var instance;
var requestDb = new AsyncLocalStorage();
function getDb() {
  const scoped = requestDb.getStore();
  if (scoped) return scoped;
  if (!instance) {
    client = createClient(env.databaseUrl);
    instance = drizzle(client, { schema: schema_exports });
  }
  return instance;
}
var CONNECT_PHASE_ERRORS = [
  "econnrefused",
  "enotfound",
  "getaddrinfo",
  "connect_timeout",
  "connection timeout",
  "timeout expired",
  "the database system is starting up",
  "fetch failed",
  "failed to fetch",
  "und_err",
  "timeouterror",
  "aborted",
  "the operation was aborted",
  "connect timeout",
  "write connect_timeout"
];
var IN_FLIGHT_ERRORS = [
  "econnreset",
  "epipe",
  "connection terminated",
  "connection closed",
  "terminating connection",
  "server closed the connection",
  "connection ended unexpectedly",
  "socket hang up",
  "client has encountered a connection error",
  "terminated",
  "cannot use a pool after calling end"
];
function matches(err, patterns) {
  let cur = err;
  for (let depth = 0; depth < 5 && cur; depth++) {
    const text2 = (cur instanceof Error ? `${cur.name} ${cur.message} ${cur.code ?? ""}` : String(cur)).toLowerCase();
    if (patterns.some((p) => text2.includes(p))) return true;
    cur = cur instanceof Error ? cur.cause : void 0;
  }
  return false;
}
function isTransientDbError(err) {
  return matches(err, [...CONNECT_PHASE_ERRORS, ...IN_FLIGHT_ERRORS]);
}
function isConnectPhaseError(err) {
  return matches(err, CONNECT_PHASE_ERRORS);
}
async function withDbRetry(fn) {
  const backoff = [0, 400, 1200, 2500];
  let lastErr;
  for (let i = 0; i < backoff.length; i++) {
    if (backoff[i]) await new Promise((r) => setTimeout(r, backoff[i]));
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransientDbError(err)) throw err;
    }
  }
  throw lastErr;
}

// server/middleware.ts
var t = initTRPC.context().create({
  transformer: superjson
});
var createRouter = t.router;
var retryColdStart = t.middleware(async ({ next, type }) => {
  const backoff = [0, 500, 1500, 3500];
  let result = await next();
  let i = 1;
  while (i < backoff.length && !result.ok) {
    const retryable = type === "query" ? isTransientDbError(result.error) : isConnectPhaseError(result.error);
    if (!retryable) break;
    await new Promise((r) => setTimeout(r, backoff[i++]));
    result = await next();
  }
  return result;
});
var publicQuery = t.procedure.use(retryColdStart);
var requireAuth = t.middleware(async (opts) => {
  const { ctx, next } = opts;
  if (!ctx.user) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: ErrorMessages.unauthenticated
    });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});
function requireRole(role) {
  return t.middleware(async (opts) => {
    const { ctx, next } = opts;
    if (!ctx.user) {
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: ErrorMessages.unauthenticated
      });
    }
    const roles = Array.isArray(role) ? role : [role];
    if (!roles.includes(ctx.user.role)) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: ErrorMessages.insufficientRole
      });
    }
    return next({ ctx: { ...ctx, user: ctx.user } });
  });
}
var authedQuery = publicQuery.use(requireAuth);
var adminQuery = authedQuery.use(requireRole("admin"));
var managerQuery = authedQuery.use(requireRole(["admin", "manager"]));

// server/queries/users.ts
import { eq, sql } from "drizzle-orm";

// server/lib/auth.ts
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z as z2 } from "zod";
var SALT_ROUNDS = 10;
var usernameSchema = z2.string().trim().toLowerCase().regex(
  /^[a-z0-9._-]{3,32}$/,
  "Username must be 3\u201332 characters: letters, numbers, dot, underscore or hyphen"
);
var newPasswordSchema = z2.string().min(8, "Password must be at least 8 characters").max(128, "Password is too long");
async function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}
async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}
function generateToken(user) {
  const options = {
    expiresIn: env.jwtExpiresIn || "7d"
  };
  return jwt.sign(
    { userId: user.id, role: user.role, tv: user.tokenVersion },
    env.jwtSecret,
    options
  );
}
function verifyToken(token) {
  try {
    return jwt.verify(token, env.jwtSecret);
  } catch {
    return null;
  }
}
function getTokenFromHeaders(headers) {
  const authHeader = headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  return authHeader.substring(7);
}

// server/queries/users.ts
async function findUserByUsername(username) {
  const rows = await getDb().select().from(users).where(eq(users.username, username.trim().toLowerCase())).limit(1);
  return rows.at(0);
}
async function findUserById(id) {
  const rows = await getDb().select().from(users).where(eq(users.id, id)).limit(1);
  return rows.at(0);
}
async function countUsers() {
  const [row] = await getDb().select({ n: sql`COUNT(*)::int` }).from(users);
  return Number(row?.n ?? 0);
}
async function createUser(data) {
  await getDb().insert(users).values(data).onConflictDoNothing();
}
async function bootstrapAccountsIfEmpty() {
  if (await countUsers() > 0) return;
  await createUser({
    email: env.ownerEmail,
    username: "owner",
    passwordHash: await hashPassword(env.ownerPassword),
    name: "Owner",
    role: "admin"
  });
  await createUser({
    email: env.managerEmail || "manager@nativeresort.com",
    username: "manager",
    passwordHash: await hashPassword(env.managerPassword || "Manager@123"),
    name: "Manager",
    role: "manager"
  });
}

// server/auth-router.ts
var loginSchema = z3.object({
  username: z3.string().trim().min(1, "Enter your username"),
  password: z3.string().min(1, "Enter your password")
});
var invalid = () => new TRPCError2({ code: "UNAUTHORIZED", message: "Invalid username or password" });
var authRouter = createRouter({
  login: publicQuery.input(loginSchema).mutation(async ({ input }) => {
    let user = await findUserByUsername(input.username);
    if (!user) {
      await bootstrapAccountsIfEmpty();
      user = await findUserByUsername(input.username);
    }
    if (!user) throw invalid();
    if (!await verifyPassword(input.password, user.passwordHash)) {
      throw invalid();
    }
    return {
      success: true,
      token: generateToken(user),
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role
      }
    };
  }),
  me: authedQuery.query(async ({ ctx }) => {
    if (!ctx.user) {
      throw new TRPCError2({
        code: "UNAUTHORIZED",
        message: ErrorMessages.unauthenticated
      });
    }
    return {
      id: ctx.user.id,
      username: ctx.user.username,
      email: ctx.user.email,
      name: ctx.user.name,
      role: ctx.user.role,
      avatar: ctx.user.avatar
    };
  }),
  logout: authedQuery.mutation(async () => {
    return { success: true };
  })
});

// server/menu-router.ts
import { z as z4 } from "zod";
import { eq as eq2, desc } from "drizzle-orm";
var menuRouter = createRouter({
  list: authedQuery.query(async () => {
    const db = getDb();
    return db.select().from(menuItems).where(eq2(menuItems.active, "yes")).orderBy(desc(menuItems.createdAt));
  }),
  listAll: authedQuery.query(async () => {
    const db = getDb();
    return db.select().from(menuItems).orderBy(desc(menuItems.createdAt));
  }),
  getById: authedQuery.input(z4.object({ id: z4.number() })).query(async ({ input }) => {
    const db = getDb();
    const rows = await db.select().from(menuItems).where(eq2(menuItems.id, input.id)).limit(1);
    return rows.at(0) ?? null;
  }),
  create: authedQuery.input(
    z4.object({
      name: z4.string().trim().min(1),
      category: z4.string().min(1),
      price: z4.string().or(z4.number()),
      stockCount: z4.number().optional()
    })
  ).mutation(async ({ input }) => {
    const db = getDb();
    const price = typeof input.price === "string" ? parseFloat(input.price) : input.price;
    await db.insert(menuItems).values({
      name: input.name,
      category: input.category,
      price: price.toFixed(2),
      stockCount: input.stockCount ?? 0
    });
    return { success: true };
  }),
  update: authedQuery.input(
    z4.object({
      id: z4.number(),
      name: z4.string().trim().min(1),
      category: z4.string().min(1),
      price: z4.string().or(z4.number()),
      stockCount: z4.number().optional(),
      active: z4.enum(["yes", "no"]).optional()
    })
  ).mutation(async ({ input }) => {
    const db = getDb();
    const price = typeof input.price === "string" ? parseFloat(input.price) : input.price;
    await db.update(menuItems).set({
      name: input.name,
      category: input.category,
      price: price.toFixed(2),
      stockCount: input.stockCount ?? 0,
      ...input.active && { active: input.active }
    }).where(eq2(menuItems.id, input.id));
    return { success: true };
  }),
  delete: authedQuery.input(z4.object({ id: z4.number() })).mutation(async ({ input }) => {
    const db = getDb();
    await db.update(menuItems).set({ active: "no" }).where(eq2(menuItems.id, input.id));
    return { success: true };
  }),
  categories: authedQuery.query(async () => {
    const db = getDb();
    const rows = await db.select({ category: menuItems.category }).from(menuItems).where(eq2(menuItems.active, "yes")).groupBy(menuItems.category);
    return rows.map((r) => r.category);
  })
});

// server/sales-router.ts
import { z as z5 } from "zod";

// server/lib/business-time.ts
import { sql as sql2 } from "drizzle-orm";
var BUSINESS_TZ = "Asia/Karachi";
var OFFSET_MS = 5 * 60 * 60 * 1e3;
var DAY_MS = 24 * 60 * 60 * 1e3;
var BARE_DATE = /^\d{4}-\d{2}-\d{2}$/;
function pkDayStartOf(ymd) {
  return new Date(Date.parse(`${ymd}T00:00:00.000Z`) - OFFSET_MS);
}
function pkDayEndOf(ymd) {
  return new Date(pkDayStartOf(ymd).getTime() + DAY_MS - 1);
}
function rangeStart(value) {
  return BARE_DATE.test(value) ? pkDayStartOf(value) : new Date(value);
}
function rangeEnd(value) {
  return BARE_DATE.test(value) ? pkDayEndOf(value) : new Date(value);
}
function pkYmd(at = /* @__PURE__ */ new Date()) {
  return new Date(at.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}
function pkDayStart(at = /* @__PURE__ */ new Date()) {
  return pkDayStartOf(pkYmd(at));
}
function pkWeekStart(at = /* @__PURE__ */ new Date()) {
  const dayStart = pkDayStart(at);
  const weekday = new Date(dayStart.getTime() + OFFSET_MS).getUTCDay();
  return new Date(dayStart.getTime() - weekday * DAY_MS);
}
function pkMonthStart(at = /* @__PURE__ */ new Date()) {
  return pkDayStartOf(`${pkYmd(at).slice(0, 7)}-01`);
}
function pkYearStart(year) {
  return pkDayStartOf(`${year}-01-01`);
}
function pkYearEnd(year) {
  return new Date(pkYearStart(year + 1).getTime() - 1);
}
function pkMonthBounds(month) {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { start: pkDayStartOf(`${month}-01`), end: pkDayStartOf(`${next}-01`) };
}
function pkLocal(column) {
  return sql2`((${column}) AT TIME ZONE 'UTC' AT TIME ZONE ${sql2.raw(`'${BUSINESS_TZ}'`)})`;
}

// server/sales-router.ts
import { eq as eq3, desc as desc2, gte, lte, and, sql as sql3 } from "drizzle-orm";
var salesRouter = createRouter({
  list: authedQuery.query(async () => {
    const db = getDb();
    return db.select().from(sales).orderBy(desc2(sales.dateTime));
  }),
  listByDateRange: authedQuery.input(z5.object({ from: z5.string(), to: z5.string() })).query(async ({ input }) => {
    const db = getDb();
    return db.select().from(sales).where(
      and(
        gte(sales.dateTime, rangeStart(input.from)),
        lte(sales.dateTime, rangeEnd(input.to))
      )
    ).orderBy(desc2(sales.dateTime));
  }),
  create: authedQuery.input(
    z5.object({
      customerName: z5.string().optional().default("Walk-in Customer"),
      items: z5.array(
        z5.object({
          name: z5.string().trim(),
          quantity: z5.number(),
          unitPrice: z5.number(),
          total: z5.number()
        })
      ),
      totalAmount: z5.number(),
      discountType: z5.enum(["percentage", "flat"]).optional().default("flat"),
      discountValue: z5.number().optional().default(0),
      taxPercent: z5.number().optional().default(0),
      paymentMethod: z5.enum(["cash", "e_transaction"]),
      source: z5.enum(["dine_in", "online_order", "other"]),
      dateTime: z5.string(),
      note: z5.string().optional()
    })
  ).mutation(async ({ input, ctx }) => {
    const db = getDb();
    const [row] = await db.insert(sales).values({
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
      createdBy: ctx.user.id
    }).returning({ id: sales.id });
    return { id: row.id, success: true };
  }),
  getById: authedQuery.input(z5.object({ id: z5.number() })).query(async ({ input }) => {
    const db = getDb();
    const rows = await db.select().from(sales).where(eq3(sales.id, input.id)).limit(1);
    return rows.at(0) ?? null;
  }),
  delete: authedQuery.input(z5.object({ id: z5.number() })).mutation(async ({ input }) => {
    const db = getDb();
    await db.delete(sales).where(eq3(sales.id, input.id));
    return { success: true };
  }),
  todaySummary: authedQuery.query(async () => {
    const db = getDb();
    const today = pkDayStart();
    const rows = await db.select({
      total: sql3`COALESCE(SUM(${sales.totalAmount}), 0)::float`,
      count: sql3`COUNT(*)::int`
    }).from(sales).where(gte(sales.dateTime, today));
    return rows[0];
  }),
  summaryByDateRange: authedQuery.input(z5.object({ from: z5.string(), to: z5.string() })).query(async ({ input }) => {
    const db = getDb();
    const rows = await db.select({
      total: sql3`COALESCE(SUM(${sales.totalAmount}), 0)::float`,
      count: sql3`COUNT(*)::int`
    }).from(sales).where(
      and(
        gte(sales.dateTime, rangeStart(input.from)),
        lte(sales.dateTime, rangeEnd(input.to))
      )
    );
    return rows[0];
  }),
  dailyBreakdown: authedQuery.input(z5.object({ from: z5.string(), to: z5.string() })).query(async ({ input }) => {
    const db = getDb();
    const rows = await db.select({
      date: sql3`to_char(${pkLocal(sales.dateTime)}, 'YYYY-MM-DD')`,
      total: sql3`COALESCE(SUM(${sales.totalAmount}), 0)::float`,
      count: sql3`COUNT(*)::int`
    }).from(sales).where(
      and(
        gte(sales.dateTime, rangeStart(input.from)),
        lte(sales.dateTime, rangeEnd(input.to))
      )
    ).groupBy(sql3`to_char(${pkLocal(sales.dateTime)}, 'YYYY-MM-DD')`).orderBy(sql3`to_char(${pkLocal(sales.dateTime)}, 'YYYY-MM-DD')`);
    return rows;
  }),
  update: authedQuery.input(
    z5.object({
      id: z5.number(),
      customerName: z5.string().optional(),
      items: z5.array(
        z5.object({
          name: z5.string().trim(),
          quantity: z5.number(),
          unitPrice: z5.number(),
          total: z5.number()
        })
      ),
      totalAmount: z5.number(),
      discountType: z5.enum(["percentage", "flat"]).optional(),
      discountValue: z5.number().optional(),
      taxPercent: z5.number().optional(),
      paymentMethod: z5.enum(["cash", "e_transaction"]),
      source: z5.enum(["dine_in", "online_order", "other"]),
      dateTime: z5.string(),
      note: z5.string().optional()
    })
  ).mutation(async ({ input }) => {
    const db = getDb();
    await db.update(sales).set({
      customerName: input.customerName || "Walk-in Customer",
      items: input.items,
      totalAmount: input.totalAmount.toString(),
      discountType: input.discountType || "flat",
      discountValue: input.discountValue?.toString() || "0",
      taxPercent: input.taxPercent?.toString() || "0",
      paymentMethod: input.paymentMethod,
      source: input.source,
      dateTime: new Date(input.dateTime),
      note: input.note || null
    }).where(eq3(sales.id, input.id));
    return { success: true };
  }),
  monthlyBreakdown: authedQuery.input(z5.object({ year: z5.number() })).query(async ({ input }) => {
    const db = getDb();
    const from = pkYearStart(input.year);
    const to = pkYearEnd(input.year);
    const rows = await db.select({
      month: sql3`EXTRACT(MONTH FROM ${pkLocal(sales.dateTime)})::int`,
      total: sql3`COALESCE(SUM(${sales.totalAmount}), 0)::float`,
      count: sql3`COUNT(*)::int`
    }).from(sales).where(
      and(
        gte(sales.dateTime, from),
        lte(sales.dateTime, to)
      )
    ).groupBy(sql3`EXTRACT(MONTH FROM ${pkLocal(sales.dateTime)})`).orderBy(sql3`EXTRACT(MONTH FROM ${pkLocal(sales.dateTime)})`);
    return rows;
  }),
  yearlyBreakdown: authedQuery.query(async () => {
    const db = getDb();
    const rows = await db.select({
      year: sql3`EXTRACT(YEAR FROM ${pkLocal(sales.dateTime)})::int`,
      total: sql3`COALESCE(SUM(${sales.totalAmount}), 0)::float`,
      count: sql3`COUNT(*)::int`
    }).from(sales).groupBy(sql3`EXTRACT(YEAR FROM ${pkLocal(sales.dateTime)})`).orderBy(sql3`EXTRACT(YEAR FROM ${pkLocal(sales.dateTime)})`);
    return rows;
  }),
  sellingRankings: authedQuery.input(
    z5.object({
      from: z5.string(),
      to: z5.string(),
      // Omit to get every item (the page shows all of them so the
      // column adds up to the period's gross sales).
      limit: z5.number().optional()
    })
  ).query(async ({ input }) => {
    const db = getDb();
    const rows = await db.select().from(sales).where(
      and(
        gte(sales.dateTime, rangeStart(input.from)),
        lte(sales.dateTime, rangeEnd(input.to))
      )
    );
    const itemMap = /* @__PURE__ */ new Map();
    for (const sale of rows) {
      for (const item of sale.items) {
        const display = item.name.trim().replace(/\s+/g, " ");
        const key = display.toLowerCase();
        const entry = itemMap.get(key) ?? {
          name: display,
          quantity: 0,
          revenue: 0,
          spellings: /* @__PURE__ */ new Map()
        };
        entry.quantity += Number(item.quantity) || 0;
        entry.revenue += Number(item.total) || 0;
        entry.spellings.set(display, (entry.spellings.get(display) ?? 0) + (Number(item.quantity) || 0));
        itemMap.set(key, entry);
      }
    }
    const ranked = Array.from(itemMap.values()).map(({ spellings, ...rest }) => ({
      ...rest,
      name: [...spellings.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? rest.name
    })).sort((a, b) => b.revenue - a.revenue);
    return input.limit ? ranked.slice(0, input.limit) : ranked;
  }),
  // Gross item sales, discounts, tax and net received for a period, so item
  // rankings (gross) reconcile with Income (net).
  salesTotals: authedQuery.input(z5.object({ from: z5.string(), to: z5.string() })).query(async ({ input }) => {
    const db = getDb();
    const rows = await db.select().from(sales).where(
      and(
        gte(sales.dateTime, rangeStart(input.from)),
        lte(sales.dateTime, rangeEnd(input.to))
      )
    );
    let gross = 0;
    let discounts = 0;
    let tax = 0;
    let net = 0;
    for (const sale of rows) {
      const saleGross = sale.items.reduce((s, i) => s + (Number(i.total) || 0), 0);
      const dv = Number(sale.discountValue ?? 0);
      const discount = sale.discountType === "percentage" ? saleGross * dv / 100 : Math.min(dv, saleGross);
      gross += saleGross;
      discounts += discount;
      tax += (saleGross - discount) * Number(sale.taxPercent ?? 0) / 100;
      net += Number(sale.totalAmount);
    }
    const r = (n) => Math.round(n * 100) / 100;
    return { gross: r(gross), discounts: r(discounts), tax: r(tax), net: r(net), count: rows.length };
  })
});

// server/expenses-router.ts
import { z as z6 } from "zod";
import { eq as eq4, desc as desc3, gte as gte2, lte as lte2, and as and2, sql as sql4 } from "drizzle-orm";
var expensesRouter = createRouter({
  list: authedQuery.query(async () => {
    const db = getDb();
    return db.select().from(expenses).orderBy(desc3(expenses.dateTime));
  }),
  delete: authedQuery.input(z6.object({ id: z6.number() })).mutation(async ({ input }) => {
    const db = getDb();
    await db.delete(expenses).where(eq4(expenses.id, input.id));
    return { success: true };
  }),
  listByDateRange: authedQuery.input(z6.object({ from: z6.string(), to: z6.string() })).query(async ({ input }) => {
    const db = getDb();
    return db.select().from(expenses).where(
      and2(
        gte2(expenses.dateTime, rangeStart(input.from)),
        lte2(expenses.dateTime, rangeEnd(input.to))
      )
    ).orderBy(desc3(expenses.dateTime));
  }),
  create: authedQuery.input(
    z6.object({
      name: z6.string().trim().min(1),
      amount: z6.number(),
      quantity: z6.number().int().min(0).default(0),
      total: z6.number().default(0),
      category: z6.enum([
        "food",
        "supplies",
        "utilities",
        "staff",
        "maintenance",
        "rent",
        "other"
      ]),
      // Optional: the expense form no longer records payment info; payment
      // is settled separately via vendorPayments.
      paymentMethod: z6.enum(["cash", "e_transaction", "bank_transfer"]).optional(),
      paidTo: z6.string().optional(),
      receiptUrl: z6.string().optional(),
      dateTime: z6.string(),
      note: z6.string().optional()
    })
  ).mutation(async ({ input, ctx }) => {
    const db = getDb();
    await db.insert(expenses).values({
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
      createdBy: ctx.user.id
    });
    return { success: true };
  }),
  createMultiple: authedQuery.input(
    z6.object({
      expenses: z6.array(
        z6.object({
          name: z6.string().trim().min(1),
          amount: z6.number(),
          quantity: z6.number().int().min(0).default(0),
          total: z6.number().default(0),
          category: z6.enum([
            "food",
            "supplies",
            "utilities",
            "staff",
            "maintenance",
            "rent",
            "other"
          ]),
          paymentMethod: z6.enum(["cash", "e_transaction", "bank_transfer"]).optional(),
          paidTo: z6.string().optional().nullable(),
          receiptUrl: z6.string().optional(),
          dateTime: z6.string(),
          note: z6.string().optional()
        })
      )
    })
  ).mutation(async ({ input, ctx }) => {
    const db = getDb();
    const rows = await db.insert(expenses).values(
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
        createdBy: ctx.user.id
      }))
    ).returning({ id: expenses.id });
    return { success: true, count: rows.length };
  }),
  update: authedQuery.input(
    z6.object({
      id: z6.number(),
      name: z6.string().trim(),
      amount: z6.number(),
      quantity: z6.number().int().min(0).optional(),
      total: z6.number().optional(),
      category: z6.enum([
        "food",
        "supplies",
        "utilities",
        "staff",
        "maintenance",
        "rent",
        "other"
      ]),
      paymentMethod: z6.enum(["cash", "e_transaction", "bank_transfer"]).optional(),
      paidTo: z6.string().nullable().optional(),
      receiptUrl: z6.string().nullable().optional(),
      dateTime: z6.string(),
      note: z6.string().nullable().optional()
    })
  ).mutation(async ({ input }) => {
    const db = getDb();
    const total = input.total || input.amount * (input.quantity || 0);
    await db.update(expenses).set({
      name: input.name,
      amount: input.amount.toString(),
      quantity: input.quantity || 0,
      total: total.toString(),
      category: input.category,
      // Only overwrite when explicitly provided — editing an old expense
      // from the new form must not wipe its recorded payment method.
      paymentMethod: input.paymentMethod === void 0 ? void 0 : input.paymentMethod ?? null,
      paidTo: input.paidTo || null,
      receiptUrl: input.receiptUrl || null,
      dateTime: new Date(input.dateTime),
      note: input.note || null
    }).where(eq4(expenses.id, input.id));
    return { success: true };
  }),
  todaySummary: authedQuery.query(async () => {
    const db = getDb();
    const today = pkDayStart();
    const rows = await db.select({
      total: sql4`COALESCE(SUM(${expenses.total}), 0)::float`,
      count: sql4`COUNT(*)::int`
    }).from(expenses).where(gte2(expenses.dateTime, today));
    return rows[0];
  }),
  summaryByDateRange: authedQuery.input(z6.object({ from: z6.string(), to: z6.string() })).query(async ({ input }) => {
    const db = getDb();
    const rows = await db.select({
      total: sql4`COALESCE(SUM(${expenses.total}), 0)::float`,
      count: sql4`COUNT(*)::int`
    }).from(expenses).where(
      and2(
        gte2(expenses.dateTime, rangeStart(input.from)),
        lte2(expenses.dateTime, rangeEnd(input.to))
      )
    );
    return rows[0];
  }),
  dailyBreakdown: authedQuery.input(z6.object({ from: z6.string(), to: z6.string() })).query(async ({ input }) => {
    const db = getDb();
    const rows = await db.select({
      date: sql4`to_char(${pkLocal(expenses.dateTime)}, 'YYYY-MM-DD')`,
      total: sql4`COALESCE(SUM(${expenses.total}), 0)::float`,
      count: sql4`COUNT(*)::int`
    }).from(expenses).where(
      and2(
        gte2(expenses.dateTime, rangeStart(input.from)),
        lte2(expenses.dateTime, rangeEnd(input.to))
      )
    ).groupBy(sql4`to_char(${pkLocal(expenses.dateTime)}, 'YYYY-MM-DD')`).orderBy(sql4`to_char(${pkLocal(expenses.dateTime)}, 'YYYY-MM-DD')`);
    return rows;
  }),
  monthlyBreakdown: authedQuery.input(z6.object({ year: z6.number() })).query(async ({ input }) => {
    const db = getDb();
    const from = pkYearStart(input.year);
    const to = pkYearEnd(input.year);
    const rows = await db.select({
      month: sql4`EXTRACT(MONTH FROM ${pkLocal(expenses.dateTime)})::int`,
      total: sql4`COALESCE(SUM(${expenses.total}), 0)::float`,
      count: sql4`COUNT(*)::int`
    }).from(expenses).where(
      and2(
        gte2(expenses.dateTime, from),
        lte2(expenses.dateTime, to)
      )
    ).groupBy(sql4`EXTRACT(MONTH FROM ${pkLocal(expenses.dateTime)})`).orderBy(sql4`EXTRACT(MONTH FROM ${pkLocal(expenses.dateTime)})`);
    return rows;
  }),
  yearlyBreakdown: authedQuery.query(async () => {
    const db = getDb();
    const rows = await db.select({
      year: sql4`EXTRACT(YEAR FROM ${pkLocal(expenses.dateTime)})::int`,
      total: sql4`COALESCE(SUM(${expenses.total}), 0)::float`,
      count: sql4`COUNT(*)::int`
    }).from(expenses).groupBy(sql4`EXTRACT(YEAR FROM ${pkLocal(expenses.dateTime)})`).orderBy(sql4`EXTRACT(YEAR FROM ${pkLocal(expenses.dateTime)})`);
    return rows;
  }),
  categoryBreakdown: authedQuery.input(z6.object({ from: z6.string(), to: z6.string() })).query(async ({ input }) => {
    const db = getDb();
    const rows = await db.select({
      category: expenses.category,
      total: sql4`COALESCE(SUM(${expenses.total}), 0)::float`,
      count: sql4`COUNT(*)::int`
    }).from(expenses).where(
      and2(
        gte2(expenses.dateTime, rangeStart(input.from)),
        lte2(expenses.dateTime, rangeEnd(input.to))
      )
    ).groupBy(expenses.category);
    return rows;
  })
});

// server/camping-router.ts
import { z as z7 } from "zod";
import { eq as eq5, desc as desc4, gte as gte3, lte as lte3, and as and3, sql as sql5 } from "drizzle-orm";
var campingRouter = createRouter({
  sales: {
    list: authedQuery.query(async () => {
      const db = getDb();
      return db.select().from(campingSales).orderBy(desc4(campingSales.dateTime));
    }),
    listByDateRange: authedQuery.input(z7.object({ from: z7.string(), to: z7.string() })).query(async ({ input }) => {
      const db = getDb();
      return db.select().from(campingSales).where(
        and3(
          gte3(campingSales.dateTime, rangeStart(input.from)),
          lte3(campingSales.dateTime, rangeEnd(input.to))
        )
      ).orderBy(desc4(campingSales.dateTime));
    }),
    create: authedQuery.input(
      z7.object({
        customerName: z7.string().min(1),
        checkIn: z7.string(),
        checkOut: z7.string(),
        peopleCount: z7.number(),
        numberOfCamps: z7.number(),
        services: z7.array(z7.object({ name: z7.string().trim(), price: z7.number() })),
        nights: z7.number(),
        spotTotal: z7.number(),
        servicesTotal: z7.number(),
        totalAmount: z7.number(),
        discountType: z7.enum(["percentage", "flat"]).optional().default("flat"),
        discountValue: z7.number().optional().default(0),
        taxPercent: z7.number().optional().default(0),
        paymentMethod: z7.enum(["cash", "e_transaction"]),
        dateTime: z7.string(),
        note: z7.string().optional()
      })
    ).mutation(async ({ input, ctx }) => {
      const db = getDb();
      const [row] = await db.insert(campingSales).values({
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
        createdBy: ctx.user.id
      }).returning({ id: campingSales.id });
      return { id: row.id, success: true };
    }),
    delete: authedQuery.input(z7.object({ id: z7.number() })).mutation(async ({ input }) => {
      const db = getDb();
      await db.delete(campingSales).where(eq5(campingSales.id, input.id));
      return { success: true };
    }),
    todaySummary: authedQuery.query(async () => {
      const db = getDb();
      const today = pkDayStart();
      const rows = await db.select({
        total: sql5`COALESCE(SUM(${campingSales.totalAmount}), 0)::float`,
        count: sql5`COUNT(*)::int`
      }).from(campingSales).where(gte3(campingSales.dateTime, today));
      return rows[0];
    }),
    summaryByDateRange: authedQuery.input(z7.object({ from: z7.string(), to: z7.string() })).query(async ({ input }) => {
      const db = getDb();
      const rows = await db.select({
        total: sql5`COALESCE(SUM(${campingSales.totalAmount}), 0)::float`,
        count: sql5`COUNT(*)::int`
      }).from(campingSales).where(
        and3(
          gte3(campingSales.dateTime, rangeStart(input.from)),
          lte3(campingSales.dateTime, rangeEnd(input.to))
        )
      );
      return rows[0];
    }),
    dailyBreakdown: authedQuery.input(z7.object({ from: z7.string(), to: z7.string() })).query(async ({ input }) => {
      const db = getDb();
      const rows = await db.select({
        date: sql5`to_char(${pkLocal(campingSales.dateTime)}, 'YYYY-MM-DD')`,
        total: sql5`COALESCE(SUM(${campingSales.totalAmount}), 0)::float`,
        count: sql5`COUNT(*)::int`
      }).from(campingSales).where(
        and3(
          gte3(campingSales.dateTime, rangeStart(input.from)),
          lte3(campingSales.dateTime, rangeEnd(input.to))
        )
      ).groupBy(sql5`to_char(${pkLocal(campingSales.dateTime)}, 'YYYY-MM-DD')`).orderBy(sql5`to_char(${pkLocal(campingSales.dateTime)}, 'YYYY-MM-DD')`);
      return rows;
    }),
    monthlyBreakdown: authedQuery.input(z7.object({ year: z7.number() })).query(async ({ input }) => {
      const db = getDb();
      const from = pkYearStart(input.year);
      const to = pkYearEnd(input.year);
      const rows = await db.select({
        month: sql5`EXTRACT(MONTH FROM ${pkLocal(campingSales.dateTime)})::int`,
        total: sql5`COALESCE(SUM(${campingSales.totalAmount}), 0)::float`,
        count: sql5`COUNT(*)::int`
      }).from(campingSales).where(
        and3(
          gte3(campingSales.dateTime, from),
          lte3(campingSales.dateTime, to)
        )
      ).groupBy(sql5`EXTRACT(MONTH FROM ${pkLocal(campingSales.dateTime)})`).orderBy(sql5`EXTRACT(MONTH FROM ${pkLocal(campingSales.dateTime)})`);
      return rows;
    }),
    update: authedQuery.input(
      z7.object({
        id: z7.number(),
        customerName: z7.string(),
        checkIn: z7.string(),
        checkOut: z7.string(),
        peopleCount: z7.number(),
        numberOfCamps: z7.number(),
        services: z7.array(z7.object({ name: z7.string().trim(), price: z7.number() })),
        nights: z7.number(),
        spotTotal: z7.number(),
        servicesTotal: z7.number(),
        totalAmount: z7.number(),
        discountType: z7.enum(["percentage", "flat"]).optional(),
        discountValue: z7.number().optional(),
        taxPercent: z7.number().optional(),
        paymentMethod: z7.enum(["cash", "e_transaction"]),
        dateTime: z7.string(),
        note: z7.string().optional()
      })
    ).mutation(async ({ input }) => {
      const db = getDb();
      await db.update(campingSales).set({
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
        note: input.note || null
      }).where(eq5(campingSales.id, input.id));
      return { success: true };
    }),
    yearlyBreakdown: authedQuery.query(async () => {
      const db = getDb();
      const rows = await db.select({
        year: sql5`EXTRACT(YEAR FROM ${pkLocal(campingSales.dateTime)})::int`,
        total: sql5`COALESCE(SUM(${campingSales.totalAmount}), 0)::float`,
        count: sql5`COUNT(*)::int`
      }).from(campingSales).groupBy(sql5`EXTRACT(YEAR FROM ${pkLocal(campingSales.dateTime)})`).orderBy(sql5`EXTRACT(YEAR FROM ${pkLocal(campingSales.dateTime)})`);
      return rows;
    })
  }
});

// server/reports-router.ts
import { z as z8 } from "zod";
import { gte as gte4, lte as lte4, and as and4, desc as desc5, sql as sql6 } from "drizzle-orm";
var reportsRouter = createRouter({
  profitLoss: authedQuery.input(z8.object({ from: z8.string(), to: z8.string() })).query(async ({ input }) => {
    const db = getDb();
    const fromDate = rangeStart(input.from);
    const toDate = rangeEnd(input.to);
    const [salesRows] = await db.select({
      total: sql6`COALESCE(SUM(${sales.totalAmount}), 0)::float`,
      count: sql6`COUNT(*)::int`
    }).from(sales).where(
      and4(
        gte4(sales.dateTime, fromDate),
        lte4(sales.dateTime, toDate)
      )
    );
    const [expenseRows] = await db.select({
      total: sql6`COALESCE(SUM(${expenses.total}), 0)::float`,
      count: sql6`COUNT(*)::int`
    }).from(expenses).where(
      and4(
        gte4(expenses.dateTime, fromDate),
        lte4(expenses.dateTime, toDate)
      )
    );
    const [campingRows] = await db.select({
      total: sql6`COALESCE(SUM(${campingSales.totalAmount}), 0)::float`,
      count: sql6`COUNT(*)::int`
    }).from(campingSales).where(
      and4(
        gte4(campingSales.dateTime, fromDate),
        lte4(campingSales.dateTime, toDate)
      )
    );
    const salesTotal = Number(salesRows?.total ?? 0);
    const expenseTotal = Number(expenseRows?.total ?? 0);
    const campingTotal = Number(campingRows?.total ?? 0);
    const totalIncome = salesTotal + campingTotal;
    const netProfit = totalIncome - expenseTotal;
    const profitMargin = totalIncome > 0 ? netProfit / totalIncome * 100 : 0;
    return {
      salesTotal,
      expenseTotal,
      campingTotal,
      totalIncome,
      netProfit,
      profitMargin,
      salesCount: Number(salesRows?.count ?? 0),
      expenseCount: Number(expenseRows?.count ?? 0),
      campingCount: Number(campingRows?.count ?? 0)
    };
  }),
  dailyProfitLoss: authedQuery.input(z8.object({ from: z8.string(), to: z8.string() })).query(async ({ input }) => {
    const db = getDb();
    const fromDate = rangeStart(input.from);
    const toDate = rangeEnd(input.to);
    const salesRows = await db.select({
      date: sql6`to_char(${pkLocal(sales.dateTime)}, 'YYYY-MM-DD')`,
      total: sql6`COALESCE(SUM(${sales.totalAmount}), 0)::float`
    }).from(sales).where(
      and4(
        gte4(sales.dateTime, fromDate),
        lte4(sales.dateTime, toDate)
      )
    ).groupBy(sql6`to_char(${pkLocal(sales.dateTime)}, 'YYYY-MM-DD')`).orderBy(sql6`to_char(${pkLocal(sales.dateTime)}, 'YYYY-MM-DD')`);
    const expenseRows = await db.select({
      date: sql6`to_char(${pkLocal(expenses.dateTime)}, 'YYYY-MM-DD')`,
      total: sql6`COALESCE(SUM(${expenses.total}), 0)::float`
    }).from(expenses).where(
      and4(
        gte4(expenses.dateTime, fromDate),
        lte4(expenses.dateTime, toDate)
      )
    ).groupBy(sql6`to_char(${pkLocal(expenses.dateTime)}, 'YYYY-MM-DD')`).orderBy(sql6`to_char(${pkLocal(expenses.dateTime)}, 'YYYY-MM-DD')`);
    const campingRows = await db.select({
      date: sql6`to_char(${pkLocal(campingSales.dateTime)}, 'YYYY-MM-DD')`,
      total: sql6`COALESCE(SUM(${campingSales.totalAmount}), 0)::float`
    }).from(campingSales).where(
      and4(
        gte4(campingSales.dateTime, fromDate),
        lte4(campingSales.dateTime, toDate)
      )
    ).groupBy(sql6`to_char(${pkLocal(campingSales.dateTime)}, 'YYYY-MM-DD')`).orderBy(sql6`to_char(${pkLocal(campingSales.dateTime)}, 'YYYY-MM-DD')`);
    const dateMap = /* @__PURE__ */ new Map();
    for (const row of salesRows) {
      const d = dateMap.get(row.date) || {
        date: row.date,
        sales: 0,
        expenses: 0,
        camping: 0,
        profit: 0
      };
      d.sales = Number(row.total);
      dateMap.set(row.date, d);
    }
    for (const row of expenseRows) {
      const d = dateMap.get(row.date) || {
        date: row.date,
        sales: 0,
        expenses: 0,
        camping: 0,
        profit: 0
      };
      d.expenses = Number(row.total);
      dateMap.set(row.date, d);
    }
    for (const row of campingRows) {
      const d = dateMap.get(row.date) || {
        date: row.date,
        sales: 0,
        expenses: 0,
        camping: 0,
        profit: 0
      };
      d.camping = Number(row.total);
      dateMap.set(row.date, d);
    }
    for (const d of dateMap.values()) {
      d.profit = d.sales + d.camping - d.expenses;
    }
    return Array.from(dateMap.values()).sort(
      (a, b) => a.date.localeCompare(b.date)
    );
  }),
  monthlyProfitLoss: authedQuery.input(z8.object({ year: z8.number() })).query(async ({ input }) => {
    const db = getDb();
    const fromDate = pkYearStart(input.year);
    const toDate = pkYearEnd(input.year);
    const salesRows = await db.select({
      month: sql6`EXTRACT(MONTH FROM ${pkLocal(sales.dateTime)})::int`,
      total: sql6`COALESCE(SUM(${sales.totalAmount}), 0)::float`
    }).from(sales).where(
      and4(
        gte4(sales.dateTime, fromDate),
        lte4(sales.dateTime, toDate)
      )
    ).groupBy(sql6`EXTRACT(MONTH FROM ${pkLocal(sales.dateTime)})`).orderBy(sql6`EXTRACT(MONTH FROM ${pkLocal(sales.dateTime)})`);
    const expenseRows = await db.select({
      month: sql6`EXTRACT(MONTH FROM ${pkLocal(expenses.dateTime)})::int`,
      total: sql6`COALESCE(SUM(${expenses.total}), 0)::float`
    }).from(expenses).where(
      and4(
        gte4(expenses.dateTime, fromDate),
        lte4(expenses.dateTime, toDate)
      )
    ).groupBy(sql6`EXTRACT(MONTH FROM ${pkLocal(expenses.dateTime)})`).orderBy(sql6`EXTRACT(MONTH FROM ${pkLocal(expenses.dateTime)})`);
    const campingRows = await db.select({
      month: sql6`EXTRACT(MONTH FROM ${pkLocal(campingSales.dateTime)})::int`,
      total: sql6`COALESCE(SUM(${campingSales.totalAmount}), 0)::float`
    }).from(campingSales).where(
      and4(
        gte4(campingSales.dateTime, fromDate),
        lte4(campingSales.dateTime, toDate)
      )
    ).groupBy(sql6`EXTRACT(MONTH FROM ${pkLocal(campingSales.dateTime)})`).orderBy(sql6`EXTRACT(MONTH FROM ${pkLocal(campingSales.dateTime)})`);
    const monthMap = /* @__PURE__ */ new Map();
    for (let i = 1; i <= 12; i++) {
      monthMap.set(i, {
        month: i,
        sales: 0,
        expenses: 0,
        camping: 0,
        profit: 0
      });
    }
    for (const row of salesRows) {
      const m = monthMap.get(Number(row.month));
      if (m) m.sales = Number(row.total);
    }
    for (const row of expenseRows) {
      const m = monthMap.get(Number(row.month));
      if (m) m.expenses = Number(row.total);
    }
    for (const row of campingRows) {
      const m = monthMap.get(Number(row.month));
      if (m) m.camping = Number(row.total);
    }
    for (const m of monthMap.values()) {
      m.profit = m.sales + m.camping - m.expenses;
    }
    return Array.from(monthMap.values());
  }),
  yearlyProfitLoss: authedQuery.query(async () => {
    const db = getDb();
    const salesRows = await db.select({
      year: sql6`EXTRACT(YEAR FROM ${pkLocal(sales.dateTime)})::int`,
      total: sql6`COALESCE(SUM(${sales.totalAmount}), 0)::float`
    }).from(sales).groupBy(sql6`EXTRACT(YEAR FROM ${pkLocal(sales.dateTime)})`).orderBy(sql6`EXTRACT(YEAR FROM ${pkLocal(sales.dateTime)})`);
    const expenseRows = await db.select({
      year: sql6`EXTRACT(YEAR FROM ${pkLocal(expenses.dateTime)})::int`,
      total: sql6`COALESCE(SUM(${expenses.total}), 0)::float`
    }).from(expenses).groupBy(sql6`EXTRACT(YEAR FROM ${pkLocal(expenses.dateTime)})`).orderBy(sql6`EXTRACT(YEAR FROM ${pkLocal(expenses.dateTime)})`);
    const campingRows = await db.select({
      year: sql6`EXTRACT(YEAR FROM ${pkLocal(campingSales.dateTime)})::int`,
      total: sql6`COALESCE(SUM(${campingSales.totalAmount}), 0)::float`
    }).from(campingSales).groupBy(sql6`EXTRACT(YEAR FROM ${pkLocal(campingSales.dateTime)})`).orderBy(sql6`EXTRACT(YEAR FROM ${pkLocal(campingSales.dateTime)})`);
    const yearMap = /* @__PURE__ */ new Map();
    for (const row of salesRows) {
      const y = yearMap.get(Number(row.year)) || {
        year: Number(row.year),
        sales: 0,
        expenses: 0,
        camping: 0,
        profit: 0
      };
      y.sales = Number(row.total);
      yearMap.set(Number(row.year), y);
    }
    for (const row of expenseRows) {
      const y = yearMap.get(Number(row.year)) || {
        year: Number(row.year),
        sales: 0,
        expenses: 0,
        camping: 0,
        profit: 0
      };
      y.expenses = Number(row.total);
      yearMap.set(Number(row.year), y);
    }
    for (const row of campingRows) {
      const y = yearMap.get(Number(row.year)) || {
        year: Number(row.year),
        sales: 0,
        expenses: 0,
        camping: 0,
        profit: 0
      };
      y.camping = Number(row.total);
      yearMap.set(Number(row.year), y);
    }
    for (const y of yearMap.values()) {
      y.profit = y.sales + y.camping - y.expenses;
    }
    return Array.from(yearMap.values()).sort((a, b) => a.year - b.year);
  }),
  yearByYearComparison: authedQuery.input(z8.object({ year1: z8.number(), year2: z8.number() })).query(async ({ input }) => {
    const db = getDb();
    const getYearData = async (year) => {
      const fromDate = pkYearStart(year);
      const toDate = pkYearEnd(year);
      const [salesResult] = await db.select({
        total: sql6`COALESCE(SUM(${sales.totalAmount}), 0)::float`
      }).from(sales).where(
        and4(
          gte4(sales.dateTime, fromDate),
          lte4(sales.dateTime, toDate)
        )
      );
      const [expenseResult] = await db.select({
        total: sql6`COALESCE(SUM(${expenses.total}), 0)::float`
      }).from(expenses).where(
        and4(
          gte4(expenses.dateTime, fromDate),
          lte4(expenses.dateTime, toDate)
        )
      );
      const [campingResult] = await db.select({
        total: sql6`COALESCE(SUM(${campingSales.totalAmount}), 0)::float`
      }).from(campingSales).where(
        and4(
          gte4(campingSales.dateTime, fromDate),
          lte4(campingSales.dateTime, toDate)
        )
      );
      const sales2 = Number(salesResult?.total ?? 0);
      const expenses2 = Number(expenseResult?.total ?? 0);
      const camping = Number(campingResult?.total ?? 0);
      const income = sales2 + camping;
      const profit = income - expenses2;
      const margin = income > 0 ? profit / income * 100 : 0;
      return { year, sales: sales2, expenses: expenses2, camping, income, profit, margin };
    };
    const year1Data = await getYearData(input.year1);
    const year2Data = await getYearData(input.year2);
    return {
      year1: year1Data,
      year2: year2Data,
      comparison: {
        salesChange: year1Data.sales > 0 ? (year2Data.sales - year1Data.sales) / year1Data.sales * 100 : 0,
        expensesChange: year1Data.expenses > 0 ? (year2Data.expenses - year1Data.expenses) / year1Data.expenses * 100 : 0,
        incomeChange: year1Data.income > 0 ? (year2Data.income - year1Data.income) / year1Data.income * 100 : 0,
        profitChange: year1Data.profit !== 0 ? (year2Data.profit - year1Data.profit) / Math.abs(year1Data.profit) * 100 : 0
      }
    };
  }),
  dashboardSummary: authedQuery.query(async () => {
    const db = getDb();
    const today = pkDayStart();
    const startOfWeek = pkWeekStart();
    const startOfMonth = pkMonthStart();
    const [todaySales] = await db.select({
      total: sql6`COALESCE(SUM(${sales.totalAmount}), 0)::float`
    }).from(sales).where(gte4(sales.dateTime, today));
    const [weekSales] = await db.select({
      total: sql6`COALESCE(SUM(${sales.totalAmount}), 0)::float`
    }).from(sales).where(gte4(sales.dateTime, startOfWeek));
    const [monthSales] = await db.select({
      total: sql6`COALESCE(SUM(${sales.totalAmount}), 0)::float`
    }).from(sales).where(gte4(sales.dateTime, startOfMonth));
    const [todayExpenses] = await db.select({
      total: sql6`COALESCE(SUM(${expenses.total}), 0)::float`
    }).from(expenses).where(gte4(expenses.dateTime, today));
    const [weekExpenses] = await db.select({
      total: sql6`COALESCE(SUM(${expenses.total}), 0)::float`
    }).from(expenses).where(gte4(expenses.dateTime, startOfWeek));
    const [monthExpenses] = await db.select({
      total: sql6`COALESCE(SUM(${expenses.total}), 0)::float`
    }).from(expenses).where(gte4(expenses.dateTime, startOfMonth));
    const [todayCamping] = await db.select({
      total: sql6`COALESCE(SUM(${campingSales.totalAmount}), 0)::float`
    }).from(campingSales).where(gte4(campingSales.dateTime, today));
    const [weekCamping] = await db.select({
      total: sql6`COALESCE(SUM(${campingSales.totalAmount}), 0)::float`
    }).from(campingSales).where(gte4(campingSales.dateTime, startOfWeek));
    const [monthCamping] = await db.select({
      total: sql6`COALESCE(SUM(${campingSales.totalAmount}), 0)::float`
    }).from(campingSales).where(gte4(campingSales.dateTime, startOfMonth));
    return {
      today: {
        sales: Number(todaySales?.total ?? 0),
        expenses: Number(todayExpenses?.total ?? 0),
        camping: Number(todayCamping?.total ?? 0),
        profit: Number(todaySales?.total ?? 0) + Number(todayCamping?.total ?? 0) - Number(todayExpenses?.total ?? 0)
      },
      week: {
        sales: Number(weekSales?.total ?? 0),
        expenses: Number(weekExpenses?.total ?? 0),
        camping: Number(weekCamping?.total ?? 0),
        profit: Number(weekSales?.total ?? 0) + Number(weekCamping?.total ?? 0) - Number(weekExpenses?.total ?? 0)
      },
      month: {
        sales: Number(monthSales?.total ?? 0),
        expenses: Number(monthExpenses?.total ?? 0),
        camping: Number(monthCamping?.total ?? 0),
        profit: Number(monthSales?.total ?? 0) + Number(monthCamping?.total ?? 0) - Number(monthExpenses?.total ?? 0)
      }
    };
  }),
  recentActivity: authedQuery.query(async () => {
    const db = getDb();
    const recentSales = await db.select().from(sales).orderBy(desc5(sales.createdAt)).limit(5);
    const recentExpenses = await db.select().from(expenses).orderBy(desc5(expenses.createdAt)).limit(5);
    const recentCamping = await db.select().from(campingSales).orderBy(desc5(campingSales.createdAt)).limit(5);
    return {
      sales: recentSales,
      expenses: recentExpenses,
      camping: recentCamping
    };
  })
});

// server/data-router.ts
import { sql as sql7 } from "drizzle-orm";
var TABLES = [
  { name: "users", table: users, dateFields: ["createdAt", "updatedAt", "lastSignInAt"] },
  { name: "menu_items", table: menuItems, dateFields: ["createdAt", "updatedAt"] },
  { name: "vendors", table: vendors, dateFields: ["createdAt"] },
  { name: "sales", table: sales, dateFields: ["dateTime", "createdAt"] },
  { name: "expenses", table: expenses, dateFields: ["dateTime", "createdAt"] },
  {
    name: "camping_sales",
    table: campingSales,
    dateFields: ["checkIn", "checkOut", "dateTime", "createdAt"]
  },
  {
    name: "vendor_payments",
    table: vendorPayments,
    dateFields: ["dateTime", "createdAt"]
  },
  {
    name: "expense_quick_picks",
    table: expenseQuickPicks,
    dateFields: ["createdAt"]
  }
];
function reviveDates(row, dateFields) {
  const out = { ...row };
  for (const field of dateFields) {
    if (out[field] != null && typeof out[field] === "string") {
      out[field] = new Date(out[field]);
    }
  }
  return out;
}
var dataRouter = createRouter({
  // Backup: export all application data as JSON
  backup: adminQuery.mutation(async () => {
    try {
      const db = getDb();
      const backupData = {
        exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
        version: "2.0",
        dialect: "postgresql",
        tables: {}
      };
      for (const { name, table } of TABLES) {
        backupData.tables[name] = await db.select().from(table);
      }
      return {
        success: true,
        backupData: JSON.stringify(backupData, null, 2)
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }),
  // Restore: replace all application data from a backup file
  restore: adminQuery.input((val) => val).mutation(async ({ input }) => {
    try {
      const parsed2 = typeof input.backupData === "string" ? JSON.parse(input.backupData) : input.backupData;
      if (!parsed2?.tables) {
        return { success: false, error: "Invalid backup file" };
      }
      const db = getDb();
      for (const { table } of [...TABLES].reverse()) {
        await db.delete(table);
      }
      for (const { name, table, dateFields } of TABLES) {
        const rows = parsed2.tables[name] ?? [];
        if (rows.length === 0) continue;
        let revived = rows.map((r) => reviveDates(r, dateFields));
        if (name === "users") {
          const used = /* @__PURE__ */ new Set();
          revived = revived.map((u) => {
            let username = String(u.username ?? "").trim().toLowerCase();
            if (!username) {
              username = u.role === "admin" ? "owner" : u.role === "manager" ? "manager" : "user";
            }
            let candidate = username;
            for (let i = 2; used.has(candidate); i++) candidate = `${username}${i}`;
            used.add(candidate);
            return { ...u, username: candidate };
          });
        }
        await db.insert(table).values(revived);
      }
      for (const { name } of TABLES) {
        await db.execute(
          sql7`SELECT setval(
                  pg_get_serial_sequence(${name}, 'id'),
                  GREATEST((SELECT COALESCE(MAX(id), 0) FROM ${sql7.identifier(name)}), 1)
                )`
        );
      }
      return {
        success: true,
        message: "Database restored successfully"
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }),
  // Get backup size info
  backupInfo: adminQuery.query(async () => {
    try {
      const db = getDb();
      let totalRows = 0;
      for (const { table } of TABLES) {
        const [row] = await db.select({ count: sql7`COUNT(*)::int` }).from(table);
        totalRows += Number(row?.count ?? 0);
      }
      const sizeResult = await db.execute(
        sql7`SELECT pg_size_pretty(pg_database_size(current_database())) AS size`
      );
      const sizeRows = Array.isArray(sizeResult) ? sizeResult : sizeResult.rows;
      const totalSize = sizeRows?.[0]?.size ?? "Unknown";
      return {
        success: true,
        tableCount: TABLES.length,
        totalRows,
        totalSize
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  })
});

// server/cloudinary-router.ts
import { createHash } from "node:crypto";
import { z as z9 } from "zod";
import { TRPCError as TRPCError3 } from "@trpc/server";
var cloudinaryRouter = createRouter({
  signUpload: authedQuery.input(
    z9.object({
      folder: z9.string().default("native-resort/expense-receipts")
    })
  ).mutation(({ input }) => {
    if (!env.cloudinaryCloudName || !env.cloudinaryApiKey || !env.cloudinaryApiSecret) {
      throw new TRPCError3({
        code: "PRECONDITION_FAILED",
        message: "Image uploads are not configured"
      });
    }
    const timestamp2 = Math.floor(Date.now() / 1e3);
    const toSign = `folder=${input.folder}&timestamp=${timestamp2}`;
    const signature = createHash("sha1").update(toSign + env.cloudinaryApiSecret).digest("hex");
    return {
      cloudName: env.cloudinaryCloudName,
      apiKey: env.cloudinaryApiKey,
      timestamp: timestamp2,
      folder: input.folder,
      signature
    };
  })
});

// server/vendors-router.ts
import { z as z10 } from "zod";
import { asc, eq as eq6 } from "drizzle-orm";
var vendorsRouter = createRouter({
  list: authedQuery.query(async () => {
    const db = getDb();
    return db.select().from(vendors).orderBy(asc(vendors.name));
  }),
  create: authedQuery.input(
    z10.object({
      name: z10.string().trim().min(1).max(255),
      phone: z10.string().trim().max(32).optional(),
      note: z10.string().trim().optional()
    })
  ).mutation(async ({ input }) => {
    const db = getDb();
    const inserted = await db.insert(vendors).values({
      name: input.name,
      phone: input.phone || null,
      note: input.note || null
    }).onConflictDoNothing({ target: vendors.name }).returning({ id: vendors.id });
    return { id: inserted[0]?.id ?? null, success: true };
  }),
  delete: authedQuery.input(z10.object({ id: z10.number() })).mutation(async ({ input }) => {
    const db = getDb();
    await db.delete(vendors).where(eq6(vendors.id, input.id));
    return { success: true };
  })
});

// server/vendor-payments-router.ts
import { z as z11 } from "zod";
import { TRPCError as TRPCError4 } from "@trpc/server";
import { sql as sql8, eq as eq7, desc as desc6, isNotNull, and as and5, gte as gte5, lt } from "drizzle-orm";
async function buildPayableList(db, vendorNames, start, end) {
  const [monthExpenseRows, monthPaymentRows, lifetimeExpenseRows, lifetimePaymentRows] = await Promise.all([
    db.select({
      vendor: expenses.paidTo,
      total: sql8`COALESCE(SUM(${expenses.total}), 0)::float`,
      count: sql8`COUNT(*)::int`
    }).from(expenses).where(
      and5(
        isNotNull(expenses.paidTo),
        gte5(expenses.dateTime, start),
        lt(expenses.dateTime, end)
      )
    ).groupBy(expenses.paidTo),
    db.select({
      vendor: vendorPayments.vendorName,
      total: sql8`COALESCE(SUM(${vendorPayments.amount}), 0)::float`,
      count: sql8`COUNT(*)::int`
    }).from(vendorPayments).where(
      and5(
        gte5(vendorPayments.dateTime, start),
        lt(vendorPayments.dateTime, end)
      )
    ).groupBy(vendorPayments.vendorName),
    db.select({
      vendor: expenses.paidTo,
      total: sql8`COALESCE(SUM(${expenses.total}), 0)::float`
    }).from(expenses).where(isNotNull(expenses.paidTo)).groupBy(expenses.paidTo),
    db.select({
      vendor: vendorPayments.vendorName,
      total: sql8`COALESCE(SUM(${vendorPayments.amount}), 0)::float`
    }).from(vendorPayments).groupBy(vendorPayments.vendorName)
  ]);
  const lifetimeExpense = /* @__PURE__ */ new Map();
  for (const row of lifetimeExpenseRows) {
    if (row.vendor && vendorNames.has(row.vendor)) {
      lifetimeExpense.set(row.vendor, Number(row.total ?? 0));
    }
  }
  const lifetimePaid = /* @__PURE__ */ new Map();
  for (const row of lifetimePaymentRows) {
    lifetimePaid.set(row.vendor, Number(row.total ?? 0));
  }
  const monthExpense = /* @__PURE__ */ new Map();
  for (const row of monthExpenseRows) {
    if (row.vendor && vendorNames.has(row.vendor)) {
      monthExpense.set(row.vendor, { total: Number(row.total ?? 0), count: Number(row.count ?? 0) });
    }
  }
  const monthPaid = /* @__PURE__ */ new Map();
  for (const row of monthPaymentRows) {
    monthPaid.set(row.vendor, { total: Number(row.total ?? 0), count: Number(row.count ?? 0) });
  }
  const list = [];
  for (const vendor of vendorNames) {
    const mExp = monthExpense.get(vendor) ?? { total: 0, count: 0 };
    const mPaid = monthPaid.get(vendor) ?? { total: 0, count: 0 };
    const totalPayable = Math.round(((lifetimeExpense.get(vendor) ?? 0) - (lifetimePaid.get(vendor) ?? 0)) * 100) / 100;
    const monthRemaining = Math.round((mExp.total - mPaid.total) * 100) / 100;
    if (mExp.total > 0 || mPaid.total > 0 || totalPayable > 0) {
      list.push({
        vendor,
        monthExpensesTotal: mExp.total,
        monthExpensesCount: mExp.count,
        monthPaidTotal: mPaid.total,
        monthPaymentsCount: mPaid.count,
        monthRemaining,
        totalPayable
      });
    }
  }
  list.sort((a, b) => b.totalPayable - a.totalPayable || b.monthRemaining - a.monthRemaining);
  return list;
}
async function registeredVendorNames(db) {
  const vendorRows = await db.select({ name: vendors.name }).from(vendors);
  return new Set(vendorRows.map((v) => v.name));
}
var vendorPaymentsRouter = createRouter({
  // Per-vendor ledger: recorded expenses vs. payments actually made.
  list: authedQuery.query(async () => {
    const db = getDb();
    return db.select().from(vendorPayments).orderBy(desc6(vendorPayments.dateTime));
  }),
  summary: authedQuery.query(async () => {
    const db = getDb();
    const vendorRows = await db.select({ name: vendors.name }).from(vendors);
    const vendorNames = new Set(vendorRows.map((v) => v.name));
    const expenseRows = await db.select({
      vendor: expenses.paidTo,
      total: sql8`COALESCE(SUM(${expenses.total}), 0)::float`,
      count: sql8`COUNT(*)::int`
    }).from(expenses).where(isNotNull(expenses.paidTo)).groupBy(expenses.paidTo);
    const paymentRows = await db.select({
      vendor: vendorPayments.vendorName,
      total: sql8`COALESCE(SUM(${vendorPayments.amount}), 0)::float`,
      count: sql8`COUNT(*)::int`
    }).from(vendorPayments).groupBy(vendorPayments.vendorName);
    const byVendor = /* @__PURE__ */ new Map();
    for (const row of expenseRows) {
      if (!row.vendor || !vendorNames.has(row.vendor)) continue;
      byVendor.set(row.vendor, {
        vendor: row.vendor,
        expensesTotal: Number(row.total ?? 0),
        expensesCount: Number(row.count ?? 0),
        paidTotal: 0,
        paymentsCount: 0,
        remaining: 0
      });
    }
    for (const row of paymentRows) {
      const entry = byVendor.get(row.vendor) ?? {
        vendor: row.vendor,
        expensesTotal: 0,
        expensesCount: 0,
        paidTotal: 0,
        paymentsCount: 0,
        remaining: 0
      };
      entry.paidTotal = Number(row.total ?? 0);
      entry.paymentsCount = Number(row.count ?? 0);
      byVendor.set(row.vendor, entry);
    }
    const list = [...byVendor.values()].map((entry) => ({
      ...entry,
      remaining: Math.round((entry.expensesTotal - entry.paidTotal) * 100) / 100
    }));
    list.sort((a, b) => b.remaining - a.remaining);
    return list;
  }),
  // Per-vendor balances scoped to one calendar month (YYYY-MM).
  monthlySummary: authedQuery.input(z11.object({ month: z11.string().regex(/^\d{4}-\d{2}$/, "Month must be YYYY-MM") })).query(async ({ input }) => {
    const db = getDb();
    const { start: monthStart, end: monthEnd } = pkMonthBounds(input.month);
    const vendorNames = await registeredVendorNames(db);
    return buildPayableList(db, vendorNames, monthStart, monthEnd);
  }),
  // Per-vendor balances for a custom inclusive date range (YYYY-MM-DD).
  rangeSummary: authedQuery.input(
    z11.object({
      from: z11.string().regex(/^\d{4}-\d{2}-\d{2}$/, "From must be YYYY-MM-DD"),
      to: z11.string().regex(/^\d{4}-\d{2}-\d{2}$/, "To must be YYYY-MM-DD")
    }).refine((v) => v.from <= v.to, { message: "From date must be on or before To date" })
  ).query(async ({ input }) => {
    const db = getDb();
    const start = pkDayStartOf(input.from);
    const end = new Date(pkDayEndOf(input.to).getTime() + 1);
    const vendorNames = await registeredVendorNames(db);
    return buildPayableList(db, vendorNames, start, end);
  }),
  create: authedQuery.input(
    z11.object({
      vendorName: z11.string().trim().min(1).max(255),
      amount: z11.number().positive(),
      paymentMethod: z11.enum(["cash", "online"]).optional(),
      dateTime: z11.string().optional(),
      note: z11.string().trim().optional()
    })
  ).mutation(async ({ input, ctx }) => {
    const db = getDb();
    const [expenseAgg] = await db.select({
      total: sql8`COALESCE(SUM(${expenses.total}), 0)::float`
    }).from(expenses).where(eq7(expenses.paidTo, input.vendorName));
    const [paidAgg] = await db.select({
      total: sql8`COALESCE(SUM(${vendorPayments.amount}), 0)::float`
    }).from(vendorPayments).where(eq7(vendorPayments.vendorName, input.vendorName));
    const remaining = Math.round((Number(expenseAgg?.total ?? 0) - Number(paidAgg?.total ?? 0)) * 100) / 100;
    if (input.amount > remaining + 0.01) {
      throw new TRPCError4({
        code: "BAD_REQUEST",
        message: `Amount exceeds the remaining payable (${remaining}) for this vendor`
      });
    }
    const [row] = await db.insert(vendorPayments).values({
      vendorName: input.vendorName,
      amount: input.amount.toFixed(2),
      paymentMethod: input.paymentMethod ?? null,
      dateTime: input.dateTime ? new Date(input.dateTime) : /* @__PURE__ */ new Date(),
      note: input.note || null,
      createdBy: ctx.user.id
    }).returning({ id: vendorPayments.id });
    return { id: row.id, success: true };
  }),
  delete: authedQuery.input(z11.object({ id: z11.number() })).mutation(async ({ input }) => {
    const db = getDb();
    await db.delete(vendorPayments).where(eq7(vendorPayments.id, input.id));
    return { success: true };
  })
});

// server/quick-picks-router.ts
import { z as z12 } from "zod";
import { asc as asc2, eq as eq8 } from "drizzle-orm";
var quickPicksRouter = createRouter({
  list: authedQuery.query(async () => {
    const db = getDb();
    return db.select().from(expenseQuickPicks).orderBy(asc2(expenseQuickPicks.vendorName), asc2(expenseQuickPicks.name));
  }),
  // Saving the same vendor + item again updates its price, qty and category.
  save: authedQuery.input(
    z12.object({
      vendorName: z12.string().trim().min(1).max(255),
      category: z12.enum(["food", "supplies", "utilities", "staff", "maintenance", "rent", "other"]),
      name: z12.string().trim().min(1).max(255),
      unitPrice: z12.number().min(0),
      quantity: z12.number().int().min(0)
    })
  ).mutation(async ({ input, ctx }) => {
    const db = getDb();
    const values = {
      category: input.category,
      unitPrice: input.unitPrice.toFixed(2),
      quantity: input.quantity
    };
    const [row] = await db.insert(expenseQuickPicks).values({
      vendorName: input.vendorName,
      name: input.name,
      ...values,
      createdBy: ctx.user.id
    }).onConflictDoUpdate({
      target: [expenseQuickPicks.vendorName, expenseQuickPicks.name],
      set: values
    }).returning({ id: expenseQuickPicks.id });
    return { id: row.id, success: true };
  }),
  delete: authedQuery.input(z12.object({ id: z12.number() })).mutation(async ({ input }) => {
    const db = getDb();
    await db.delete(expenseQuickPicks).where(eq8(expenseQuickPicks.id, input.id));
    return { success: true };
  })
});

// server/account-router.ts
import { TRPCError as TRPCError5 } from "@trpc/server";
import { z as z13 } from "zod";
import { and as and6, asc as asc3, eq as eq9, ne, sql as sql9 } from "drizzle-orm";
async function requireCurrentPassword(userId, password) {
  const user = await findUserById(userId);
  if (!user || !await verifyPassword(password, user.passwordHash)) {
    throw new TRPCError5({ code: "BAD_REQUEST", message: "Current password is incorrect" });
  }
  return user;
}
var accountRouter = createRouter({
  changeUsername: authedQuery.input(z13.object({ currentPassword: z13.string().min(1), newUsername: usernameSchema })).mutation(async ({ input, ctx }) => {
    const user = await requireCurrentPassword(ctx.user.id, input.currentPassword);
    if (input.newUsername === user.username) return { username: user.username };
    const db = getDb();
    const taken = await db.select({ id: users.id }).from(users).where(and6(eq9(users.username, input.newUsername), ne(users.id, user.id))).limit(1);
    if (taken.length > 0) {
      throw new TRPCError5({ code: "CONFLICT", message: "That username is already taken" });
    }
    await db.update(users).set({ username: input.newUsername }).where(eq9(users.id, user.id));
    return { username: input.newUsername };
  }),
  // Changes your own password and signs out every other device. Returns a
  // fresh token so this device stays signed in.
  changePassword: authedQuery.input(z13.object({ currentPassword: z13.string().min(1), newPassword: newPasswordSchema })).mutation(async ({ input, ctx }) => {
    const user = await requireCurrentPassword(ctx.user.id, input.currentPassword);
    const [updated] = await getDb().update(users).set({
      passwordHash: await hashPassword(input.newPassword),
      tokenVersion: sql9`${users.tokenVersion} + 1`
    }).where(eq9(users.id, user.id)).returning({
      id: users.id,
      role: users.role,
      tokenVersion: users.tokenVersion
    });
    return { token: generateToken(updated) };
  }),
  // Owner: the other accounts whose password can be reset.
  listUsers: adminQuery.query(async ({ ctx }) => {
    return getDb().select({
      id: users.id,
      username: users.username,
      name: users.name,
      role: users.role
    }).from(users).where(ne(users.id, ctx.user.id)).orderBy(asc3(users.username));
  }),
  // Owner: set a new password for another account (e.g. a forgotten manager
  // password). That account is signed out everywhere.
  resetPassword: adminQuery.input(z13.object({ userId: z13.number().int(), newPassword: newPasswordSchema })).mutation(async ({ input, ctx }) => {
    if (input.userId === ctx.user.id) {
      throw new TRPCError5({
        code: "BAD_REQUEST",
        message: "Use Change Password for your own account"
      });
    }
    const target = await findUserById(input.userId);
    if (!target) throw new TRPCError5({ code: "NOT_FOUND", message: "User not found" });
    await getDb().update(users).set({
      passwordHash: await hashPassword(input.newPassword),
      tokenVersion: sql9`${users.tokenVersion} + 1`
    }).where(eq9(users.id, target.id));
    return { username: target.username };
  })
});

// server/router.ts
var appRouter = createRouter({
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
  account: accountRouter
});

// server/lib/jwt-auth.ts
async function authenticateRequest(headers) {
  const token = getTokenFromHeaders(headers);
  if (!token) return null;
  const decoded = verifyToken(token);
  if (!decoded || !decoded.userId) return null;
  const user = await withDbRetry(() => findUserById(decoded.userId));
  if (!user) return null;
  if ((decoded.tv ?? 0) !== user.tokenVersion) return null;
  return user;
}

// server/context.ts
async function createContext(opts) {
  const ctx = { req: opts.req, resHeaders: opts.resHeaders };
  try {
    ctx.user = await authenticateRequest(opts.req.headers) ?? void 0;
  } catch {
  }
  return ctx;
}

// server/app.ts
var app = new Hono();
app.use(async (c, next) => {
  await next();
  c.header("X-Robots-Tag", "noindex, nofollow");
});
app.use(bodyLimit({ maxSize: 50 * 1024 * 1024 }));
app.get("/health", (c) => c.json({ status: "ok" }));
app.get("/api/health", (c) => c.json({ status: "ok" }));
app.use(
  "/api/trpc/*",
  (c) => fetchRequestHandler({
    endpoint: "/api/trpc",
    req: c.req.raw,
    router: appRouter,
    createContext
  })
);
app.all("/api/*", (c) => c.json({ error: "Not Found" }, 404));
var app_default = app;

// server/vercel-entry.ts
var config = {
  runtime: "nodejs",
  maxDuration: 30
};
async function readBody(req) {
  if (req.method === "GET" || req.method === "HEAD") return void 0;
  if (req.body != null) {
    if (typeof req.body === "string") return req.body;
    if (Buffer.isBuffer(req.body)) return req.body.toString("utf8");
    return JSON.stringify(req.body);
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw.length ? raw : void 0;
}
async function handler(req, res) {
  try {
    const host = req.headers.host ?? "localhost";
    const proto = (Array.isArray(req.headers["x-forwarded-proto"]) ? req.headers["x-forwarded-proto"][0] : req.headers["x-forwarded-proto"]) || "https";
    const url = `${proto}://${host}${req.url ?? "/"}`;
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
      else if (value != null) headers.set(key, value);
    }
    const body = await readBody(req);
    const response = await app_default.fetch(
      new Request(url, { method: req.method ?? "GET", headers, body })
    );
    res.statusCode = response.status;
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() !== "content-length") res.setHeader(key, value);
    });
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (err) {
    console.error("[api] handler error:", err);
    res.statusCode = 500;
    res.setHeader("content-type", "application/json");
    res.end(
      JSON.stringify({
        error: "Handler error",
        detail: err instanceof Error ? `${err.name}: ${err.message}` : String(err)
      })
    );
  }
}
export {
  config,
  handler as default
};
