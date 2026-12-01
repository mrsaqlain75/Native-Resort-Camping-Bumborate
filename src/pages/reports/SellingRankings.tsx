import { useState } from "react";
import { trpc } from "@/providers/trpc";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Download, Award } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { pkToday, addDaysYmd, weekStartYmd, monthStartYmd, monthEndYmd } from "@/lib/pk-time";
import * as XLSX from "xlsx";

function exportToExcel(data: unknown[], filename: string) {
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Report");
  XLSX.writeFile(wb, filename);
}

export default function SellingRankings() {
  const [period, setPeriod] = useState<"weekly" | "monthly" | "yearly">("monthly");
  const [offset, setOffset] = useState(0);

  // Whole Pakistan days, first and last day inclusive.
  const today = pkToday();
  let from = "";
  let to = "";

  if (period === "weekly") {
    from = weekStartYmd(addDaysYmd(today, -7 * offset));
    to = addDaysYmd(from, 6);
  } else if (period === "monthly") {
    from = monthStartYmd(today, -offset);
    to = monthEndYmd(today, -offset);
  } else {
    const year = Number(today.slice(0, 4)) - offset;
    from = `${year}-01-01`;
    to = `${year}-12-31`;
  }

  // Every item sold in the period (no top-N cut), so the column adds up.
  const { data: rankings } = trpc.sales.sellingRankings.useQuery({ from, to });
  const { data: totals } = trpc.sales.salesTotals.useQuery({ from, to });
  const itemsTotal = (rankings || []).reduce((sum, r) => sum + r.revenue, 0);
  const rs = (n: number) => `Rs. ${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

  const chartData = (rankings || []).slice(0, 10).map((r) => ({
    name: r.name.length > 20 ? r.name.slice(0, 20) + "..." : r.name,
    revenue: r.revenue,
    quantity: r.quantity,
  }));

  const handleExport = () => {
    const rows: Record<string, string | number>[] = (rankings || []).map((r, i) => ({
      rank: i + 1,
      name: r.name,
      quantity: r.quantity,
      revenue: r.revenue,
    }));
    if (totals) {
      rows.push({ rank: "", name: "Gross item sales", quantity: "", revenue: totals.gross });
      rows.push({ rank: "", name: "Discounts", quantity: "", revenue: -totals.discounts });
      if (totals.tax) rows.push({ rank: "", name: "Tax", quantity: "", revenue: totals.tax });
      rows.push({ rank: "", name: "Net received (matches Total Income)", quantity: "", revenue: totals.net });
    }
    exportToExcel(rows, `Selling_Rankings_${from}_to_${to}.xlsx`);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold font-serif flex items-center gap-2">
            <Award className="h-6 w-6 text-[var(--primary)]" />
            Selling Rankings
          </h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Items sold by revenue, {from} to {to}. Revenue is before discounts.
          </p>
        </div>
        <div className="flex gap-2">
          <Select value={period} onValueChange={(v) => { setPeriod(v as typeof period); setOffset(0); }}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="yearly">Yearly</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={() => setOffset((p) => p + 1)}>Previous</Button>
          {offset > 0 && <Button variant="outline" size="sm" onClick={() => setOffset(0)}>Current</Button>}
          <Button variant="outline" size="sm" onClick={handleExport}><Download className="h-4 w-4 mr-1" /> Export</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="text-lg font-serif">Top 10 by Revenue</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={350}>
              <BarChart data={chartData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis type="number" stroke="var(--muted-foreground)" fontSize={12} tickFormatter={(v) => `Rs.${v}`} />
                <YAxis type="category" dataKey="name" stroke="var(--muted-foreground)" fontSize={11} width={120} />
                <Tooltip formatter={(v: number) => `Rs. ${v.toLocaleString()}`} contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--border)" }} />
                <Bar dataKey="revenue" fill="var(--chart-1)" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-lg font-serif">Rankings Table</CardTitle></CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">#</TableHead>
                    <TableHead>Item</TableHead>
                    <TableHead className="text-right">Qty Sold</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(rankings || []).map((r, i) => (
                    <TableRow key={r.name}>
                      <TableCell className="font-bold text-[var(--primary)]">{i + 1}</TableCell>
                      <TableCell className="font-medium">{r.name}</TableCell>
                      <TableCell className="text-right">{r.quantity}</TableCell>
                      <TableCell className="text-right font-semibold">Rs. {r.revenue.toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                  {(!rankings || rankings.length === 0) && (
                    <TableRow><TableCell colSpan={4} className="text-center text-[var(--muted-foreground)]">No sales data for this period</TableCell></TableRow>
                  )}
                  {rankings && rankings.length > 0 && totals && (
                    <>
                      <TableRow className="border-t-2">
                        <TableCell />
                        <TableCell className="font-semibold">Gross item sales</TableCell>
                        <TableCell />
                        <TableCell className="text-right font-semibold">{rs(itemsTotal)}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell />
                        <TableCell className="text-[var(--muted-foreground)]">Discounts given</TableCell>
                        <TableCell />
                        <TableCell className="text-right text-[var(--negative)]">− {rs(totals.discounts)}</TableCell>
                      </TableRow>
                      {totals.tax > 0 && (
                        <TableRow>
                          <TableCell />
                          <TableCell className="text-[var(--muted-foreground)]">Tax</TableCell>
                          <TableCell />
                          <TableCell className="text-right">+ {rs(totals.tax)}</TableCell>
                        </TableRow>
                      )}
                      <TableRow>
                        <TableCell />
                        <TableCell className="font-bold">Net received <span className="font-normal text-xs text-[var(--muted-foreground)]">(same as Total Income)</span></TableCell>
                        <TableCell />
                        <TableCell className="text-right font-bold text-[var(--primary)]">{rs(totals.net)}</TableCell>
                      </TableRow>
                    </>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
