"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip as RTooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  BarChart,
  Bar,
} from "recharts";
import {
  Download,
  Upload,
  Plus,
  Trash2,
  Edit3,
  Check,
  X,
  Wallet,
  Calendar,
  Layers,
  PieChart as PieChartIcon,
  Users,
  UserPlus,
  SplitSquareHorizontal,
  DollarSign,
  ShieldCheck,
} from "lucide-react";

// -------------------- Types --------------------
type TxType = "income" | "expense";

type Tx = {
  id: string;
  type: TxType;
  amount: number;
  category: string;
  note?: string;
  date: string; // ISO string
};

type Budget = Record<string, number>; // category -> monthly budget

type GroupTx = {
  id: string;
  groupId: string;
  amount: number;
  category: string;
  note?: string;
  date: string; // ISO
  paidBy: string; // member name
  split: "equal"; // simple split
};

type Group = {
  id: string;
  name: string;
  members: string[];
};

// -------------------- Defaults --------------------
const DEFAULT_CATEGORIES = [
  "Salary",
  "Food",
  "Transport",
  "Shopping",
  "Bills",
  "Health",
  "Entertainment",
  "Other",
];

const STORAGE_KEYS = {
  tx: "btx_transactions_v2",
  cats: "btx_categories_v2",
  budgets: "btx_budgets_v2",
  username: "btx_username_v1",
  groups: "btx_groups_v1",
  gtx: "btx_group_txs_v1",
  settlements: "btx_group_settlements_v1", // reserved (not used in v1)
};

// Utility: format currency (₹ by default)
const formatMoney = (n: number, currency = "₹") =>
  `${currency}${Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

// Simple ID
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

// -------------------- Main App --------------------
export default function BudgetTrackerApp() {
  const [username, setUsername] = useState<string>("");
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [budgets, setBudgets] = useState<Budget>({});
  const [currency, setCurrency] = useState("₹");
  const [search, setSearch] = useState("");
  const [monthFilter, setMonthFilter] = useState<string>(monthKey(new Date()));
  const [tab, setTab] = useState<"personal" | "groups" | "reports">("personal");

  // Groups state
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupTxs, setGroupTxs] = useState<GroupTx[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);

  // Load from localStorage once
  useEffect(() => {
    try {
      const t = localStorage.getItem(STORAGE_KEYS.tx);
      if (t) setTransactions(JSON.parse(t));
      const c = localStorage.getItem(STORAGE_KEYS.cats);
      if (c) setCategories(JSON.parse(c));
      const b = localStorage.getItem(STORAGE_KEYS.budgets);
      if (b) setBudgets(JSON.parse(b));
      const u = localStorage.getItem(STORAGE_KEYS.username);
      if (u) setUsername(u);
      const g = localStorage.getItem(STORAGE_KEYS.groups);
      if (g) setGroups(JSON.parse(g));
      const gx = localStorage.getItem(STORAGE_KEYS.gtx);
      if (gx) setGroupTxs(JSON.parse(gx));
    } catch {}
  }, []);

  // Persist changes
  useEffect(() => { localStorage.setItem(STORAGE_KEYS.tx, JSON.stringify(transactions)); }, [transactions]);
  useEffect(() => { localStorage.setItem(STORAGE_KEYS.cats, JSON.stringify(categories)); }, [categories]);
  useEffect(() => { localStorage.setItem(STORAGE_KEYS.budgets, JSON.stringify(budgets)); }, [budgets]);
  useEffect(() => { localStorage.setItem(STORAGE_KEYS.username, username); }, [username]);
  useEffect(() => { localStorage.setItem(STORAGE_KEYS.groups, JSON.stringify(groups)); }, [groups]);
  useEffect(() => { localStorage.setItem(STORAGE_KEYS.gtx, JSON.stringify(groupTxs)); }, [groupTxs]);

  // Derived stats for selected month (personal)
  const selectedMonthDate = useMemo(() => {
    const [y, m] = monthFilter.split("-").map(Number);
    return new Date(y, (m || 1) - 1, 1);
  }, [monthFilter]);

  const monthTransactions = useMemo(() => {
    const mk = monthKey(selectedMonthDate);
    return transactions.filter((t) => monthKey(new Date(t.date)) === mk);
  }, [transactions, selectedMonthDate]);

  const filteredTransactions = useMemo(() => {
    if (!search.trim()) return monthTransactions;
    const q = search.toLowerCase();
    return monthTransactions.filter(
      (t) =>
        t.category.toLowerCase().includes(q) ||
        (t.note || "").toLowerCase().includes(q) ||
        t.type.toLowerCase().includes(q)
    );
  }, [search, monthTransactions]);

  const totals = useMemo(() => {
    let income = 0, expense = 0;
    for (const t of monthTransactions) {
      if (t.type === "income") income += t.amount; else expense += t.amount;
    }
    return { income, expense, balance: income - expense };
  }, [monthTransactions]);

  const savingsPct = useMemo(() => {
    return totals.income > 0 ? Math.max(0, ((totals.income - totals.expense) / totals.income) * 100) : 0;
  }, [totals]);

  const byCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of monthTransactions) {
      if (t.type === "expense") map[t.category] = (map[t.category] || 0) + t.amount;
    }
    return map;
  }, [monthTransactions]);

  const monthlyTrend = useMemo(() => {
    const now = startOfMonth(new Date());
    const months: string[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(monthKey(d));
    }
    const rows = months.map((mk) => ({ month: mk, income: 0, expense: 0 }));
    for (const t of transactions) {
      const mk = monthKey(new Date(t.date));
      const row = rows.find((r) => r.month === mk);
      if (!row) continue;
      if (t.type === "income") row.income += t.amount; else row.expense += t.amount;
    }
    return rows;
  }, [transactions]);

  // -------------------- Personal Handlers --------------------
  const addTx = (tx: Omit<Tx, "id">) => setTransactions((prev) => [{ id: uid(), ...tx }, ...prev]);
  const deleteTx = (id: string) => setTransactions((prev) => prev.filter((t) => t.id !== id));
  const updateTx = (id: string, patch: Partial<Tx>) => setTransactions((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));

  const addCategory = (name: string) => {
    const n = name.trim();
    if (!n) return;
    if (!categories.includes(n)) setCategories((c) => [...c, n]);
  };

  const setBudget = (cat: string, amount: number) =>
  setBudgets((b) => ({ ...b, [cat]: Math.max(0, amount) }));

// ✅ Export CSV
const exportCSV = () => {
  const headers = ["id", "type", "amount", "category", "note", "date"];
  const rows = transactions.map((t) => [
    t.id,
    t.type,
    t.amount,
    t.category,
    t.note || "",
    t.date,
  ]);

  // Join rows into CSV text, replace commas in fields with semicolons
  const csv = [
    headers.join(","),
    ...rows.map((r) =>
      r.map((x) => `${x}`.replace(/,/g, ";")).join(",")
    ),
  ].join("\n");

  // Create blob and trigger download
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "transactions.csv";
  a.click();
  URL.revokeObjectURL(url);
};

// ✅ Import CSV
const importCSV = (file: File) => {
  const reader = new FileReader();
  reader.onload = () => {
    const text = String(reader.result || "");
    // Split into lines (handles Windows and Unix newlines)
    const [headerLine, ...lines] = text.split(/\r?\n/).filter(Boolean);
    const headers = headerLine.split(",");

    const idx = (k: string) => headers.indexOf(k);
    const list: Tx[] = [];

    for (const line of lines) {
      const cols = line.split(",").map((c) => c.replace(/;/g, ","));
      const tx: Tx = {
        id: cols[idx("id")] || uid(),
        type: cols[idx("type")] as "income" | "expense",
        amount: parseFloat(cols[idx("amount")]),
        category: cols[idx("category")],
        note: cols[idx("note")] || "",
        date: cols[idx("date")] || new Date().toISOString().slice(0, 10),
      };
      list.push(tx);
    }
    setTransactions(list);
  };
  reader.readAsText(file);
};

  // -------------------- Groups Logic --------------------
  const activeGroup = useMemo(() => groups.find((g) => g.id === activeGroupId) || null, [groups, activeGroupId]);
  const groupTxForActive = useMemo(() => groupTxs.filter((t) => t.groupId === activeGroupId), [groupTxs, activeGroupId]);

  // Compute per-member net balance for a group: positive => others owe them; negative => they owe
  const groupBalances = useMemo(() => {
    if (!activeGroup) return {} as Record<string, number>;
    const membs = activeGroup.members;
    const balances: Record<string, number> = Object.fromEntries(membs.map((m) => [m, 0]));
    for (const tx of groupTxForActive) {
      const share = tx.amount / Math.max(1, membs.length);
      // payer gets credit of (amount - own share); everyone owes their share
      for (const m of membs) {
        if (m === tx.paidBy) balances[m] += tx.amount - share; else balances[m] -= share;
      }
    }
    return balances;
  }, [activeGroup, groupTxForActive]);

  type SettlementEdge = { from: string; to: string; amount: number };
  const settlementSuggestions = useMemo(() => {
    if (!activeGroup) return [] as SettlementEdge[];
    const b = { ...groupBalances };
    const debtors: { name: string; amt: number }[] = [];
    const creditors: { name: string; amt: number }[] = [];
    Object.entries(b).forEach(([name, amt]) => {
      if (amt < -0.01) debtors.push({ name, amt: -amt });
      else if (amt > 0.01) creditors.push({ name, amt });
    });
    debtors.sort((a, z) => z.amt - a.amt);
    creditors.sort((a, z) => z.amt - a.amt);
    const edges: SettlementEdge[] = [];
    let i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      const pay = Math.min(debtors[i].amt, creditors[j].amt);
      edges.push({ from: debtors[i].name, to: creditors[j].name, amount: Number(pay.toFixed(2)) });
      debtors[i].amt -= pay; creditors[j].amt -= pay;
      if (debtors[i].amt <= 0.01) i++;
      if (creditors[j].amt <= 0.01) j++;
    }
    return edges;
  }, [groupBalances, activeGroup]);

  const createGroup = (name: string) => {
    const g: Group = { id: uid(), name: name.trim(), members: [] };
    if (!g.name) return;
    setGroups((prev) => [g, ...prev]);
    setActiveGroupId(g.id);
    setTab("groups");
  };

  const addMember = (groupId: string, member: string) => {
    const m = member.trim(); if (!m) return;
    setGroups((prev) => prev.map((g) => g.id === groupId ? { ...g, members: Array.from(new Set([...g.members, m])) } : g));
  };

  const addGroupTx = (tx: Omit<GroupTx, "id">) => setGroupTxs((prev) => [{ id: uid(), ...tx }, ...prev]);
  const deleteGroupTx = (id: string) => setGroupTxs((prev) => prev.filter((t) => t.id !== id));

  // Pie data
  const pieData = Object.entries(byCategory).map(([k, v]) => ({ name: k, value: +v.toFixed(2) }));

  // -------------------- UI --------------------
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white text-slate-900">
      <header className="sticky top-0 z-10 backdrop-blur bg-white/60 border-b">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Wallet className="w-7 h-7" />
            <h1 className="text-2xl font-semibold">Budget Tracker</h1>
          </div>
          <div className="flex items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes, category, type..."
              className="px-3 py-2 rounded-xl border w-56"
            />
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border"
            />
            <div className="hidden md:flex items-center gap-2">
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Your name (optional)"
                className="px-3 py-2 rounded-xl border w-44"
              />
            </div>
          </div>
        </div>
        <div className="max-w-6xl mx-auto px-4 pb-3 flex gap-2">
          <TabBtn active={tab === "personal"} onClick={() => setTab("personal")}>Personal</TabBtn>
          <TabBtn active={tab === "groups"} onClick={() => setTab("groups")}>Groups</TabBtn>
          <TabBtn active={tab === "reports"} onClick={() => setTab("reports")}>Reports</TabBtn>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 grid gap-6">
        {tab === "personal" && (
          <>
            {/* Summary Cards */}
            <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card>
                <div className="flex items-center gap-3">
                  <Layers className="w-5 h-5" />
                  <div className="text-sm text-slate-500">Income</div>
                </div>
                <div className="text-2xl font-semibold mt-1">{formatMoney(totals.income, currency)}</div>
              </Card>
              <Card>
                <div className="flex items-center gap-3">
                  <PieChartIcon className="w-5 h-5" />
                  <div className="text-sm text-slate-500">Expense</div>
                </div>
                <div className="text-2xl font-semibold mt-1">{formatMoney(totals.expense, currency)}</div>
              </Card>
              <Card>
                <div className="flex items-center gap-3">
                  <Calendar className="w-5 h-5" />
                  <div className="text-sm text-slate-500">Balance</div>
                </div>
                <div className={`text-2xl font-semibold mt-1 ${totals.balance >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                  {formatMoney(totals.balance, currency)}
                </div>
                {totals.income > 0 && (
                  <div className="mt-2 text-sm text-slate-600">Savings: {savingsPct.toFixed(1)}%</div>
                )}
              </Card>
              <Card>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5" />
                  <div className="text-sm font-medium">Alerts</div>
                </div>
                <ul className="mt-2 space-y-1 text-sm">
                  {Object.entries(budgets).map(([cat, limit]) => {
                    const spent = byCategory[cat] || 0;
                    if (limit > 0 && spent > limit)
                      return (
                        <li key={cat} className="text-rose-600">Over budget in {cat} by {formatMoney(spent - limit, currency)}</li>
                      );
                    return null;
                  })}
                  {totals.income > 0 && totals.expense > totals.income && (
                    <li className="text-rose-600">Overall overspending this month.</li>
                  )}
                  {totals.balance > 0 && (
                    <li className="text-emerald-600">You are on track. Keep saving!</li>
                  )}
                  {totals.income === 0 && <li className="text-slate-500">Add income to see savings insights.</li>}
                </ul>
              </Card>
            </section>

            {/* Add Transaction + Pie */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <TxForm onAdd={addTx} categories={categories} onAddCategory={addCategory} currency={currency} />

              {/* Category Breakdown */}
              <Card className="lg:col-span-2">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold">Expense by Category</h3>
                </div>
                {pieData.length ? (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={pieData} dataKey="value" nameKey="name" outerRadius={100}>
                          {pieData.map((_, idx) => (
                            <Cell key={idx} />
                          ))}
                        </Pie>
                        <RTooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <Empty hint="No expenses this month yet." />
                )}
              </Card>
            </section>

            {/* Budgets + Trend */}
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="lg:col-span-2">
                <h3 className="font-semibold mb-4">Budgets (Monthly)</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {categories.map((cat) => {
                    const spent = byCategory[cat] || 0;
                    const budget = budgets[cat] || 0;
                    const ratio = budget ? Math.min(1, spent / budget) : 0;
                    return (
                      <div key={cat} className="p-3 border rounded-xl">
                        <div className="flex items-center justify-between mb-2">
                          <div className="font-medium">{cat}</div>
                          <div className="text-sm text-slate-500">{formatMoney(spent, currency)} / {formatMoney(budget, currency)}</div>
                        </div>
                        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${ratio < 0.7 ? "bg-emerald-500" : ratio < 1 ? "bg-amber-500" : "bg-rose-500"}`}
                            style={{ width: `${ratio * 100}%` }}
                          />
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            className="px-2 py-1 border rounded-lg w-32"
                            value={budget}
                            onChange={(e) => setBudget(cat, Number(e.target.value))}
                          />
                          <span className="text-sm text-slate-500">per month</span>
                        </div>
                        {budget > 0 && spent > budget && (
                          <div className="mt-2 text-sm text-rose-600">Over by {formatMoney(spent - budget, currency)}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>

              <Card>
                <h3 className="font-semibold mb-4">6‑Month Trend</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={monthlyTrend}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="month" />
                      <YAxis />
                      <RTooltip />
                      <Legend />
                      <Line type="monotone" dataKey="income" />
                      <Line type="monotone" dataKey="expense" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </section>

            {/* Table + CSV */}
            <section className="grid grid-cols-1 gap-4">
              <Card>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold">Transactions ({filteredTransactions.length})</h3>
                  <div className="flex items-center gap-2">
                    <button onClick={exportCSV} className="inline-flex items-center px-3 py-2 rounded-xl border shadow-sm bg-white hover:bg-slate-50">
                      <Download className="w-4 h-4 mr-1" /> Export CSV
                    </button>
                    <label className="inline-flex items-center px-3 py-2 rounded-xl border shadow-sm bg-white hover:bg-slate-50 cursor-pointer">
                      <Upload className="w-4 h-4 mr-1" /> Import CSV
                      <input type="file" accept=".csv" className="hidden" onChange={(e) => {
                        const f = e.target.files?.[0]; if (f) importCSV(f); e.currentTarget.value = "";
                      }} />
                    </label>
                  </div>
                </div>
                <TxTable rows={filteredTransactions} onDelete={deleteTx} onUpdate={updateTx} currency={currency} />
              </Card>
            </section>

            {/* Category manager */}
            <section>
              <Card>
                <h3 className="font-semibold mb-3">Categories</h3>
                <CategoryManager list={categories} onAdd={addCategory} />
              </Card>
            </section>
          </>
        )}

        {tab === "groups" && (
          <>
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card>
                <h3 className="font-semibold mb-3 flex items-center gap-2"><Users className="w-5 h-5" /> Groups</h3>
                <GroupList groups={groups} activeId={activeGroupId} onSelect={setActiveGroupId} onCreate={createGroup} />
              </Card>

              <Card className="lg:col-span-2">
                {!activeGroup ? (
                  <Empty hint="Select or create a group to begin." />
                ) : (
                  <GroupDetail
                    group={activeGroup}
                    onAddMember={(m) => addMember(activeGroup.id, m)}
                    txs={groupTxForActive}
                    onAddTx={(tx) => addGroupTx({ ...tx, groupId: activeGroup.id })}
                    onDeleteTx={deleteGroupTx}
                    balances={groupBalances}
                    suggestions={settlementSuggestions}
                    categories={categories}
                  />
                )}
              </Card>
            </section>
          </>
        )}

        {tab === "reports" && (
          <section className="grid grid-cols-1 gap-6">
            <Card>
              <h3 className="font-semibold mb-2 flex items-center gap-2"><DollarSign className="w-5 h-5" /> Income vs Expense (Bar)</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={[{ name: monthFilter, income: totals.income, expense: totals.expense }]}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <RTooltip />
                    <Legend />
                    <Bar dataKey="income" />
                    <Bar dataKey="expense" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </section>
        )}

        <footer className="py-8 text-center text-sm text-slate-500">
          {username ? <span>Hi {username}! </span> : null}Built with React + Tailwind + Recharts. Data stays in your browser.
        </footer>
      </main>
    </div>
  );
}

// -------------------- Reusable Components --------------------
function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl border bg-white p-4 shadow-sm ${className}`}>{children}</div>;
}

function Empty({ hint }: { hint?: string }) {
  return <div className="text-center py-10 text-slate-500">{hint || "Nothing here yet."}</div>;
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`px-3 py-1.5 rounded-xl border text-sm ${active ? "bg-slate-900 text-white border-slate-900" : "bg-white hover:bg-slate-50"}`}
    >
      {children}
    </button>
  );
}

function TxForm({ onAdd, categories, onAddCategory, currency }: { onAdd: (tx: Omit<Tx, "id">) => void; categories: string[]; onAddCategory: (name: string) => void; currency: string; }) {
  const [type, setType] = useState<TxType>("expense");
  const [amount, setAmount] = useState<string>("");
  const [category, setCategory] = useState<string>(categories[0] || "Other");
  const [note, setNote] = useState("");
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [newCat, setNewCat] = useState("");

  useEffect(() => { if (!categories.includes(category)) setCategory(categories[0] || "Other"); }, [categories]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    const iso = new Date(date).toISOString();
    onAdd({ type, amount: amt, category, note, date: iso });
    setAmount(""); setNote("");
  };

  return (
    <Card>
      <h3 className="font-semibold mb-3">Add Transaction</h3>
      <form onSubmit={submit} className="grid grid-cols-2 gap-3">
        <select value={type} onChange={(e) => setType(e.target.value as TxType)} className="col-span-2 md:col-span-1 px-3 py-2 border rounded-xl">
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
        <input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`${currency} Amount`} className="col-span-2 md:col-span-1 px-3 py-2 border rounded-xl" />
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="col-span-2 md:col-span-1 px-3 py-2 border rounded-xl">
          {categories.map((c) => (<option key={c} value={c}>{c}</option>))}
        </select>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" className="col-span-2 md:col-span-1 px-3 py-2 border rounded-xl" />
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="col-span-2 md:col-span-1 px-3 py-2 border rounded-xl" />
        <button className="col-span-2 md:col-span-1 inline-flex items-center px-3 py-2 rounded-xl border shadow-sm bg-white hover:bg-slate-50">
          <Plus className="w-4 h-4 mr-1" /> Add
        </button>
      </form>

      <div className="mt-4 border-t pt-4">
        <h4 className="text-sm font-medium mb-2">Add a new category</h4>
        <div className="flex gap-2">
          <input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="e.g., Education" className="px-3 py-2 border rounded-xl flex-1" />
          <button className="inline-flex items-center px-3 py-2 rounded-xl border shadow-sm bg-white hover:bg-slate-50" onClick={() => { if (newCat.trim()) { onAddCategory(newCat.trim()); setNewCat(""); } }}>
            <Plus className="w-4 h-4 mr-1" /> Add Category
          </button>
        </div>
      </div>
    </Card>
  );
}

function TxTable({ rows, onDelete, onUpdate, currency }: { rows: Tx[]; onDelete: (id: string) => void; onUpdate: (id: string, patch: Partial<Tx>) => void; currency: string; }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<Tx>>({});

  const startEdit = (row: Tx) => { setEditing(row.id); setDraft({ ...row, date: row.date.slice(0, 10) }); };
  const cancel = () => { setEditing(null); setDraft({}); };
  const save = (id: string) => {
    const patch: Partial<Tx> = {
      type: draft.type as TxType,
      amount: Number(draft.amount),
      category: draft.category,
      note: draft.note,
      date: draft.date ? new Date(String(draft.date)).toISOString() : undefined,
    };
    onUpdate(id, patch); cancel();
  };

  if (!rows.length) return <Empty hint="No transactions found." />;

  return (
    <div className="overflow-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="text-left text-slate-500">
            <th className="p-2">Type</th>
            <th className="p-2">Amount</th>
            <th className="p-2">Category</th>
            <th className="p-2">Note</th>
            <th className="p-2">Date</th>
            <th className="p-2 w-28">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t">
              <td className="p-2">{editing === r.id ? (
                <select value={draft.type as TxType} onChange={(e) => setDraft((d) => ({ ...d, type: e.target.value as TxType }))} className="px-2 py-1 border rounded-lg">
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              ) : (
                <span className={`px-2 py-1 rounded-full text-xs ${r.type === "income" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>{r.type}</span>
              )}</td>
              <td className="p-2 font-medium">{editing === r.id ? (
                <input type="number" step="0.01" className="px-2 py-1 border rounded-lg w-28" value={String(draft.amount)} onChange={(e) => setDraft((d) => ({ ...d, amount: Number(e.target.value) }))} />
              ) : (
                formatMoney(r.amount, currency)
              )}</td>
              <td className="p-2">{editing === r.id ? (
                <input className="px-2 py-1 border rounded-lg" value={String(draft.category)} onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))} />
              ) : (r.category)}</td>
              <td className="p-2">{editing === r.id ? (
                <input className="px-2 py-1 border rounded-lg w-full" value={String(draft.note || "")} onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} />
              ) : (r.note)}</td>
              <td className="p-2">{editing === r.id ? (
                <input type="date" className="px-2 py-1 border rounded-lg" value={String(draft.date)} onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value }))} />
              ) : (new Date(r.date).toLocaleDateString())}</td>
              <td className="p-2">
                {editing === r.id ? (
                  <div className="flex items-center gap-2">
                    <button className="p-1 rounded-lg border hover:bg-slate-50 text-emerald-600" onClick={() => save(r.id)} title="Save"><Check className="w-4 h-4" /></button>
                    <button className="p-1 rounded-lg border hover:bg-slate-50 text-slate-500" onClick={cancel} title="Cancel"><X className="w-4 h-4" /></button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button className="p-1 rounded-lg border hover:bg-slate-50" onClick={() => startEdit(r)} title="Edit"><Edit3 className="w-4 h-4" /></button>
                    <button className="p-1 rounded-lg border hover:bg-slate-50 text-rose-600" onClick={() => onDelete(r.id)} title="Delete"><Trash2 className="w-4 h-4" /></button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CategoryManager({ list, onAdd }: { list: string[]; onAdd: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <div>
      <div className="flex items-center gap-2 mb-3">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category name" className="px-3 py-2 border rounded-xl" />
        <button className="inline-flex items-center px-3 py-2 rounded-xl border shadow-sm bg-white hover:bg-slate-50" onClick={() => { if (name.trim()) { onAdd(name.trim()); setName(""); } }}>
          <Plus className="w-4 h-4 mr-1" /> Add
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {list.map((c) => (<span key={c} className="px-3 py-1 rounded-full border bg-slate-50 text-slate-700 text-sm">{c}</span>))}
      </div>
    </div>
  );
}

// -------------------- Groups UI --------------------
function GroupList({ groups, activeId, onSelect, onCreate }: { groups: Group[]; activeId: string | null; onSelect: (id: string) => void; onCreate: (name: string) => void; }) {
  const [name, setName] = useState("");
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New group name" className="px-3 py-2 border rounded-xl flex-1" />
        <button className="inline-flex items-center px-3 py-2 rounded-xl border shadow-sm bg-white hover:bg-slate-50" onClick={() => { if (name.trim()) { onCreate(name.trim()); setName(""); } }}>
          <UserPlus className="w-4 h-4 mr-1" /> Create
        </button>
      </div>
      <div className="divide-y">
        {groups.length === 0 && <div className="text-sm text-slate-500 py-2">No groups yet.</div>}
        {groups.map((g) => (
          <button key={g.id} onClick={() => onSelect(g.id)} className={`w-full text-left px-3 py-2 hover:bg-slate-50 rounded-xl ${activeId === g.id ? "border bg-slate-50" : ""}`}>
            <div className="font-medium">{g.name}</div>
            <div className="text-xs text-slate-500">{g.members.length} member(s)</div>
          </button>
        ))}
      </div>
    </div>
  );
}

function GroupDetail({ group, onAddMember, txs, onAddTx, onDeleteTx, balances, suggestions, categories }: {
  group: Group;
  onAddMember: (m: string) => void;
  txs: GroupTx[];
  onAddTx: (tx: Omit<GroupTx, "id" | "groupId"> & { groupId?: string }) => void;
  onDeleteTx: (id: string) => void;
  balances: Record<string, number>;
  suggestions: { from: string; to: string; amount: number }[];
  categories: string[];
}) {
  const [member, setMember] = useState("");
  const [amount, setAmount] = useState<string>("");
  const [category, setCategory] = useState<string>(categories[0] || "Other");
  const [note, setNote] = useState("");
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [paidBy, setPaidBy] = useState<string>("");

  useEffect(() => {
    if (!group.members.includes(paidBy)) setPaidBy(group.members[0] || "");
  }, [group.members]);

  const addTx = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0 || !paidBy) return;
    onAddTx({ amount: amt, category, note, date: new Date(date).toISOString(), paidBy, split: "equal" });
    setAmount(""); setNote("");
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold flex items-center gap-2"><Users className="w-5 h-5" /> {group.name}</h3>
      </div>

      {/* Members */}
      <div className="p-3 border rounded-xl">
        <div className="font-medium mb-2">Members</div>
        <div className="flex flex-wrap gap-2 mb-3">
          {group.members.map((m) => (
            <span key={m} className="px-3 py-1 rounded-full border bg-slate-50 text-slate-700 text-sm">{m}</span>
          ))}
          {group.members.length === 0 && <span className="text-sm text-slate-500">No members yet.</span>}
        </div>
        <div className="flex gap-2">
          <input value={member} onChange={(e) => setMember(e.target.value)} placeholder="Add member name" className="px-3 py-2 border rounded-xl flex-1" />
          <button className="inline-flex items-center px-3 py-2 rounded-xl border shadow-sm bg-white hover:bg-slate-50" onClick={() => { if (member.trim()) { onAddMember(member.trim()); setMember(""); } }}>
            <Plus className="w-4 h-4 mr-1" /> Add Member
          </button>
        </div>
      </div>

      {/* Add Group Transaction */}
      <div className="p-3 border rounded-xl">
        <div className="font-medium mb-3 flex items-center gap-2"><SplitSquareHorizontal className="w-5 h-5" /> Add Group Expense</div>
        <form onSubmit={addTx} className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <input type="number" step="0.01" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" className="px-3 py-2 border rounded-xl" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 border rounded-xl">
            {categories.map((c) => (<option key={c} value={c}>{c}</option>))}
          </select>
          <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)} className="px-3 py-2 border rounded-xl">
            {group.members.map((m) => (<option key={m} value={m}>{m}</option>))}
          </select>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" className="px-3 py-2 border rounded-xl md:col-span-2" />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-2 border rounded-xl" />
          <button className="inline-flex items-center px-3 py-2 rounded-xl border shadow-sm bg-white hover:bg-slate-50">
            <Plus className="w-4 h-4 mr-1" /> Add Expense
          </button>
        </form>
      </div>

      {/* Balances */}
      <div className="p-3 border rounded-xl">
        <div className="font-medium mb-2">Balances</div>
        {Object.keys(balances).length === 0 ? (
          <div className="text-sm text-slate-500">No balances yet.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {Object.entries(balances).map(([m, amt]) => (
              <div key={m} className="px-3 py-2 rounded-xl border flex items-center justify-between">
                <span className="font-medium">{m}</span>
                <span className={`${amt >= 0 ? "text-emerald-600" : "text-rose-600"}`}>{amt >= 0 ? "+" : ""}{formatMoney(amt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Suggested Settlements */}
      <div className="p-3 border rounded-xl">
        <div className="font-medium mb-2">Suggested Settlements</div>
        {suggestions.length === 0 ? (
          <div className="text-sm text-slate-500">All settled or not enough data.</div>
        ) : (
          <ul className="space-y-2">
            {suggestions.map((s, i) => (
              <li key={i} className="px-3 py-2 rounded-xl border">
                <span className="font-medium">{s.from}</span> should pay <span className="font-medium">{s.to}</span> {formatMoney(s.amount)}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Group Transactions Table */}
      <div className="p-3 border rounded-xl">
        <div className="font-medium mb-2">Group Transactions ({txs.length})</div>
        {txs.length === 0 ? (
          <div className="text-sm text-slate-500">No group transactions yet.</div>
        ) : (
          <div className="overflow-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="p-2">Amount</th>
                  <th className="p-2">Category</th>
                  <th className="p-2">Paid By</th>
                  <th className="p-2">Note</th>
                  <th className="p-2">Date</th>
                  <th className="p-2 w-20">Actions</th>
                </tr>
              </thead>
              <tbody>
                {txs.map((r) => (
                  <tr key={r.id} className="border-t">
                    <td className="p-2 font-medium">{formatMoney(r.amount)}</td>
                    <td className="p-2">{r.category}</td>
                    <td className="p-2">{r.paidBy}</td>
                    <td className="p-2">{r.note}</td>
                    <td className="p-2">{new Date(r.date).toLocaleDateString()}</td>
                    <td className="p-2">
                      <button className="p-1 rounded-lg border hover:bg-slate-50 text-rose-600" onClick={() => onDeleteTx(r.id)} title="Delete"><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
