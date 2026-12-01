// One-off data correction (2026-12-01). Dry run by default; pass --apply to write.
//
// 1. Times: since 12 Nov the expense and vendor-payment forms saved times
//    5 hours early (the form showed UTC clock time and saved it as Pakistan
//    time), and each later edit of an expense shifted it 5 more hours.
//    Records carrying that exact signature are moved forward by 5/10/15 h.
// 2. Names: trailing/duplicate spaces in menu item names and sale line items
//    ("Nan " vs "Nan"), and case variants of a menu item ("Beef burger").
//
// Safety: everything runs in ONE transaction; every changed row's old value
// is written to backups/ before anything is changed; row counts and money
// totals are asserted unchanged; any surprise aborts with no changes.
// Timestamps are stored as UTC wall time; the postgres driver reads them in
// the process timezone, so force UTC (this PC is on Pakistan time).
process.env.TZ = "UTC";
import "dotenv/config";
import fs from "node:fs";
import postgres from "postgres";

const APPLY = process.argv.includes("--apply");
const H = 3600 * 1000;
const pk = (d) => new Date(d.getTime() + 5 * H).toISOString().slice(0, 16).replace("T", " ");
const clean = (s) => s.trim().replace(/\s+/g, " ");
const sql = postgres(process.env.DIRECT_URL || process.env.DATABASE_URL, { ssl: "require", prepare: false, max: 1, onnotice: () => {} });

// Expected signature counts found during the investigation; anything else aborts.
const EXPECT = { exp5: 46, exp10: 2, exp15: 2, pay5: 15 };

async function plan(tx) {
  const offsetRows = async (table) => tx`
    select id, created_at, date_time,
           round((mod(extract(epoch from (created_at - date_time))::numeric, 86400)) / 60)::int as off_min
    from ${tx(table)} where created_at >= '2026-11-01' order by id`;
  const exp = await offsetRows("expenses");
  const pay = await offsetRows("vendor_payments");
  const band = (rows, lo, hi) => rows.filter((r) => r.off_min >= lo && r.off_min <= hi);
  const shifts = [
    ...band(exp, 295, 330).map((r) => ({ table: "expenses", hours: 5, ...r })),
    ...band(exp, 595, 610).map((r) => ({ table: "expenses", hours: 10, ...r })),
    ...band(exp, 895, 910).map((r) => ({ table: "expenses", hours: 15, ...r })),
    ...band(pay, 295, 330).map((r) => ({ table: "vendor_payments", hours: 5, ...r })),
  ];
  const counts = {
    exp5: shifts.filter((s) => s.table === "expenses" && s.hours === 5).length,
    exp10: shifts.filter((s) => s.hours === 10).length,
    exp15: shifts.filter((s) => s.hours === 15).length,
    pay5: shifts.filter((s) => s.table === "vendor_payments").length,
  };

  const menu = await tx`select id, name from menu_items order by id`;
  const canonical = new Map(menu.map((m) => [clean(m.name).toLowerCase(), clean(m.name)]));
  const menuRenames = menu.filter((m) => m.name !== clean(m.name)).map((m) => ({ id: m.id, from: m.name, to: clean(m.name) }));
  const saleRows = await tx`select id, items from sales order by id`;
  const saleRenames = [];
  for (const s of saleRows) {
    const items = s.items.map((i) => ({ ...i, name: canonical.get(clean(i.name).toLowerCase()) ?? clean(i.name) }));
    const changed = s.items.map((i, k) => (i.name !== items[k].name ? `${JSON.stringify(i.name)}→${JSON.stringify(items[k].name)}` : null)).filter(Boolean);
    if (changed.length) saleRenames.push({ id: s.id, oldItems: s.items, newItems: items, changed });
  }
  return { shifts, counts, menu, menuRenames, saleRenames };
}

const totals = async (tx) => (await tx`
  select (select count(*)::int from expenses) e_n, (select coalesce(sum(total),0)::float from expenses) e_sum,
         (select count(*)::int from vendor_payments) p_n, (select coalesce(sum(amount),0)::float from vendor_payments) p_sum,
         (select count(*)::int from sales) s_n, (select coalesce(sum(total_amount),0)::float from sales) s_sum,
         (select coalesce(sum((i->>'total')::float),0)::float from sales, jsonb_array_elements(items) i) s_items,
         (select coalesce(sum((i->>'quantity')::float),0)::float from sales, jsonb_array_elements(items) i) s_qty,
         (select count(*)::int from menu_items) m_n`)[0];

try {
  await sql.begin(async (tx) => {
    const p = await plan(tx);
    console.log(`Time corrections: ${JSON.stringify(p.counts)} (expected ${JSON.stringify(EXPECT)})`);
    for (const s of p.shifts) {
      const after = new Date(s.date_time.getTime() + s.hours * H);
      const dayChange = pk(s.date_time).slice(0, 10) !== pk(after).slice(0, 10) ? "  <-- PK DATE CHANGES" : "";
      if (s.hours !== 5 || dayChange) console.log(`  ${s.table} #${s.id} +${s.hours}h: ${pk(s.date_time)} → ${pk(after)} PKT${dayChange}`);
    }
    const dayChanges = p.shifts.filter((s) => pk(s.date_time).slice(0, 10) !== pk(new Date(s.date_time.getTime() + s.hours * H)).slice(0, 10));
    console.log(`  (${p.shifts.length - dayChanges.length} of ${p.shifts.length} keep their Pakistan date; ${dayChanges.length} move to a different day)`);
    console.log(`Menu names to trim: ${p.menuRenames.length}`);
    for (const m of p.menuRenames) console.log(`  menu #${m.id}: ${JSON.stringify(m.from)} → ${JSON.stringify(m.to)}`);
    const dupMenu = new Set(); for (const m of p.menu) { const k = clean(m.name).toLowerCase(); if (dupMenu.has(k)) throw new Error(`menu would get duplicate name: ${k}`); dupMenu.add(k); }
    console.log(`Sales with item names to fix: ${p.saleRenames.length}`);
    const tally = {}; for (const s of p.saleRenames) for (const c of s.changed) tally[c] = (tally[c] ?? 0) + 1;
    for (const [c, n] of Object.entries(tally)) console.log(`  ${c}  ×${n}`);

    if (!APPLY) { console.log("\nDRY RUN - nothing was changed. Re-run with --apply to write."); throw new Error("__dry__"); }

    for (const k of Object.keys(EXPECT)) if (p.counts[k] !== EXPECT[k]) throw new Error(`count mismatch for ${k}: ${p.counts[k]} != ${EXPECT[k]}`);

    const before = await totals(tx);
    const log = {
      at: new Date().toISOString(),
      note: "Undo: set date_time back to old values; restore menu names and sales.items from this file.",
      timeShifts: p.shifts.map((s) => ({ table: s.table, id: s.id, hours: s.hours, oldDateTime: s.date_time.toISOString() })),
      menuRenames: p.menuRenames,
      saleItems: p.saleRenames.map((s) => ({ id: s.id, oldItems: s.oldItems })),
      totalsBefore: before,
    };
    const logFile = `backups/fix-log-${log.at.replace(/[:.]/g, "-")}.json`;
    fs.writeFileSync(logFile, JSON.stringify(log, null, 1));
    console.log(`\nWrote undo log ${logFile}`);

    let n = 0;
    for (const s of p.shifts) {
      const r = await tx`update ${tx(s.table)} set date_time = date_time + make_interval(hours => ${s.hours}) where id = ${s.id} and date_time = ${s.date_time} returning id`;
      if (r.length !== 1) throw new Error(`${s.table} #${s.id} changed meanwhile`);
      n++;
    }
    for (const m of p.menuRenames) {
      const r = await tx`update menu_items set name = ${m.to} where id = ${m.id} and name = ${m.from} returning id`;
      if (r.length !== 1) throw new Error(`menu #${m.id} changed meanwhile`);
    }
    for (const s of p.saleRenames) {
      const r = await tx`update sales set items = ${tx.json(s.newItems)} where id = ${s.id} returning id`;
      if (r.length !== 1) throw new Error(`sale #${s.id} missing`);
    }

    const after = await totals(tx);
    for (const k of Object.keys(before)) if (Math.abs(before[k] - after[k]) > 0.001) throw new Error(`totals changed for ${k}: ${before[k]} -> ${after[k]}`);
    const again = await plan(tx);
    if (again.menuRenames.length || again.saleRenames.length) throw new Error("names still need fixing after update");
    console.log(`Applied: ${n} time corrections, ${p.menuRenames.length} menu names, ${p.saleRenames.length} sales. Counts and money totals unchanged:`, JSON.stringify(after));
  });
  console.log("COMMITTED.");
} catch (e) {
  if (e.message !== "__dry__") { console.error("ABORTED, nothing changed:", e.message); process.exitCode = 1; }
} finally {
  await sql.end();
}
