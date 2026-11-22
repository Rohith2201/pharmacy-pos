"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Truck,
  Download,
  FileSpreadsheet,
  Building2,
  RefreshCw,
  Search,
  Pill,
  AlertOctagon,
  TrendingUp,
  IndianRupee,
  Package,
  CheckSquare,
  Square,
  Lock,
} from "lucide-react";
import { jsPDF } from "jspdf";
import * as XLSX from "xlsx";
import { Branch, inr, Profile } from "@/components/shared";
import { createSupabaseBrowserClient } from "@/lib/supabase";

type ProductRow = {
  id: string;
  name: string;
  barcode: string;
  company: string | null;
  batch: string | null;
  category: "Medical" | "Fancy";
  price: number;
  stock: number;
  low_stock_threshold: number;
  store_id: string;
  store_name: string;
};

type ReorderItem = ProductRow & {
  soldLast7Days: number;
  suggestedQty: number;
  orderQty: number;
  selected: boolean;
};

type StoreInfo = {
  store_name: string;
  address: string;
  phone_number: string;
  drug_licence_no: string;
  gstin: string;
};

export function ReorderPanel({
  profile,
  branches,
  allBranches,
}: {
  profile: Profile | null;
  branches: Branch[];
  allBranches: boolean;
}) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const isAdmin = profile?.role === "admin";

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ReorderItem[]>([]);
  const [selectedCompany, setSelectedCompany] = useState("ALL");
  const [urgencyFilter, setUrgencyFilter] = useState<"ALL" | "OUT" | "FAST">("ALL");
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("");

  const [storeInfo, setStoreInfo] = useState<StoreInfo>({
    store_name: "Sree Rama Medical & Fancy Stores",
    address: "",
    phone_number: "",
    drug_licence_no: "",
    gstin: "",
  });

  const fetchData = useCallback(() => {
    if (!client || !profile) return;
    setLoading(true);

    async function run() {
      // 1. Fetch store settings for DL No, GSTIN, Address
      const activeId =
        profile!.active_store_id || profile!.store_id || (branches[0]?.id ?? "");

      if (activeId) {
        const { data: settings } = await client!
          .from("store_settings")
          .select("store_name, address, phone_number, drug_licence_no, gstin")
          .eq("store_id", activeId)
          .maybeSingle();

        if (settings) {
          setStoreInfo({
            store_name: settings.store_name || "Sree Rama Medical & Fancy Stores",
            address: settings.address || "",
            phone_number: settings.phone_number || "",
            drug_licence_no: settings.drug_licence_no || "",
            gstin: settings.gstin || "",
          });
        }
      }

      // 2. Fetch products
      let prodQuery = client!
        .from("products")
        .select(
          "id, name, barcode, company, batch, category, price, stock, low_stock_threshold, store_id, stores(name)",
        )
        .eq("active", true)
        .order("name");

      if (!isAdmin) {
        const storeIds = branches.map((b) => b.id);
        if (!allBranches && profile!.active_store_id) {
          prodQuery = prodQuery.eq("store_id", profile!.active_store_id);
        } else if (storeIds.length > 0) {
          prodQuery = prodQuery.in("store_id", storeIds);
        }
      }

      const { data: prodData, error: prodErr } = await prodQuery;
      if (prodErr) {
        console.error("Failed to load products for reorder:", prodErr.message);
        setItems([]);
        setLoading(false);
        return;
      }

      // 3. Fetch invoices for the last 7 days to calculate sales velocity
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const { data: recentInvoices } = await client!
        .from("invoices")
        .select("id, store_id, invoice_items(product_id, quantity)")
        .eq("status", "active")
        .gte("created_at", sevenDaysAgo.toISOString());

      const velocityMap = new Map<string, number>();
      for (const inv of (recentInvoices ?? []) as {
        invoice_items?: { product_id: string; quantity: number }[];
      }[]) {
        for (const line of inv.invoice_items || []) {
          if (!line.product_id) continue;
          const current = velocityMap.get(line.product_id) || 0;
          velocityMap.set(line.product_id, current + (line.quantity || 1));
        }
      }

      type RawProduct = {
        id: string;
        name: string;
        barcode: string;
        company: string | null;
        batch: string | null;
        category: "Medical" | "Fancy";
        price: number;
        stock: number;
        low_stock_threshold: number;
        store_id: string;
        stores: { name: string } | { name: string }[] | null;
      };

      const reorderList: ReorderItem[] = [];

      for (const p of (prodData ?? []) as unknown as RawProduct[]) {
        const threshold = p.low_stock_threshold ?? 5;
        const sold7 = velocityMap.get(p.id) || 0;
        const isLow = p.stock <= threshold;
        const isOut = p.stock === 0;
        const isFastMovingLow = sold7 > 0 && p.stock < sold7 * 1.5;

        if (isLow || isOut || isFastMovingLow) {
          const storeObj = Array.isArray(p.stores) ? p.stores[0] : p.stores;
          const branchName =
            storeObj?.name ||
            branches.find((b) => b.id === p.store_id)?.name ||
            "Store";

          // Calculate suggested order quantity (aim for ~14 days supply or at least 2x threshold)
          const targetStock = Math.max(sold7 * 2, threshold * 2, 10);
          const suggested = Math.max(targetStock - p.stock, 5);

          reorderList.push({
            id: p.id,
            name: p.name,
            barcode: p.barcode,
            company: p.company?.trim() || "Unassigned Distributor",
            batch: p.batch,
            category: p.category,
            price: p.price,
            stock: p.stock,
            low_stock_threshold: threshold,
            store_id: p.store_id,
            store_name: branchName,
            soldLast7Days: sold7,
            suggestedQty: suggested,
            orderQty: suggested,
            selected: true,
          });
        }
      }

      // Sort: Zero stock first, then highest 7-day sales
      reorderList.sort((a, b) => {
        if (a.stock === 0 && b.stock > 0) return -1;
        if (b.stock === 0 && a.stock > 0) return 1;
        return b.soldLast7Days - a.soldLast7Days || a.stock - b.stock;
      });

      setItems(reorderList);
      setLoading(false);
    }

    void run();
  }, [client, profile, isAdmin, branches, allBranches]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        fetchData();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchData]);

  // Role guard
  if (profile && profile.role !== "owner" && profile.role !== "admin") {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
        <div className="grid h-16 w-16 place-items-center rounded-2xl bg-rose-100 dark:bg-rose-950/40">
          <Lock size={28} className="text-rose-600 dark:text-rose-400" />
        </div>
        <div>
          <p className="text-lg font-semibold text-rose-700 dark:text-rose-300">
            Access Restricted
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Purchase Order generation is only available to store owners and administrators.
          </p>
        </div>
      </div>
    );
  }

  // Filter items
  const filtered = items.filter((item) => {
    if (branchFilter && item.store_id !== branchFilter) return false;
    if (selectedCompany !== "ALL" && item.company !== selectedCompany) return false;
    if (urgencyFilter === "OUT" && item.stock > 0) return false;
    if (urgencyFilter === "FAST" && item.soldLast7Days === 0) return false;
    if (search) {
      const q = search.trim().toLowerCase();
      const match =
        item.name.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q) ||
        (item.company || "").toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  // Distinct company list with counts
  const companyCounts = new Map<string, number>();
  for (const item of items) {
    const comp = item.company || "Unassigned Distributor";
    companyCounts.set(comp, (companyCounts.get(comp) || 0) + 1);
  }
  const companies = Array.from(companyCounts.entries()).sort(
    (a, b) => b[1] - a[1],
  );

  // Selected items calculations
  const selectedItems = filtered.filter((i) => i.selected);
  const outOfStockCount = filtered.filter((i) => i.stock === 0).length;
  const totalEstCost = selectedItems.reduce(
    (sum, i) => sum + i.orderQty * i.price,
    0,
  );
  const totalOrderUnits = selectedItems.reduce(
    (sum, i) => sum + i.orderQty,
    0,
  );

  // Toggle selection
  function toggleSelect(id: string) {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, selected: !i.selected } : i)),
    );
  }

  function toggleSelectAll(select: boolean) {
    const visibleIds = new Set(filtered.map((i) => i.id));
    setItems((prev) =>
      prev.map((i) =>
        visibleIds.has(i.id) ? { ...i, selected: select } : i,
      ),
    );
  }

  function updateOrderQty(id: string, qty: number) {
    const safeQty = Math.max(0, Math.floor(qty));
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, orderQty: safeQty } : i)),
    );
  }

  // --- 1. Export Excel (.xlsx) ---
  function exportExcel() {
    if (selectedItems.length === 0) {
      alert("No items selected for Purchase Order.");
      return;
    }

    const data = selectedItems.map((item, idx) => ({
      "S.No": idx + 1,
      "Item / Medicine Name": item.name,
      "Company / Distributor": item.company,
      Barcode: item.barcode,
      Category: item.category,
      "Current Stock": item.stock,
      "Sold (Last 7 Days)": item.soldLast7Days,
      "Order Quantity": item.orderQty,
      "Unit Price (₹)": item.price,
      "Estimated Total (₹)": item.orderQty * item.price,
      Branch: item.store_name,
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    const sheetName =
      selectedCompany === "ALL"
        ? "Purchase Order"
        : selectedCompany.slice(0, 25);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);

    const dateStr = new Date().toISOString().slice(0, 10);
    const fileName = `Purchase_Order_${selectedCompany.replace(/[^a-zA-Z0-9]/g, "_")}_${dateStr}.xlsx`;
    XLSX.writeFile(wb, fileName);
  }

  // --- 2. Export Purchase Order PDF (Formal Letter Format) ---
  function exportPDF() {
    if (selectedItems.length === 0) {
      alert("No items selected for Purchase Order.");
      return;
    }

    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 14;
    let y = 16;

    // Header: Store Details
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(
      storeInfo.store_name || "SREE RAMA MEDICAL & FANCY STORES",
      margin,
      y,
    );

    y += 5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    const headerLines = [
      storeInfo.address,
      [
        storeInfo.drug_licence_no ? `D.L. No: ${storeInfo.drug_licence_no}` : "",
        storeInfo.gstin ? `GSTIN: ${storeInfo.gstin}` : "",
        storeInfo.phone_number ? `Phone: ${storeInfo.phone_number}` : "",
      ]
        .filter(Boolean)
        .join("  |  "),
    ].filter(Boolean);

    for (const line of headerLines) {
      doc.text(line, margin, y);
      y += 4;
    }

    y += 2;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageWidth - margin, y);

    y += 7;
    // Document Title & Metadata
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("PURCHASE ORDER (P.O.)", margin, y);

    const poDate = new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const poNumber = `PO-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(100 + Math.random() * 900)}`;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text(`P.O. Number: ${poNumber}`, pageWidth - margin - 50, y - 1);
    doc.text(`Date: ${poDate}`, pageWidth - margin - 50, y + 4);

    y += 6;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(
      `To: ${selectedCompany === "ALL" ? "All Distributors / Stockists" : selectedCompany}`,
      margin,
      y,
    );

    y += 7;

    // Table Header
    const cols = [
      { header: "#", width: 10 },
      { header: "Medicine / Product Name", width: 80 },
      { header: "Company", width: 35 },
      { header: "Stock", width: 16 },
      { header: "Order Qty", width: 22 },
      { header: "Approx (₹)", width: 20 },
    ];

    function drawTableHeader(curY: number) {
      doc.setFillColor(241, 245, 249);
      doc.rect(margin, curY, pageWidth - margin * 2, 7, "F");
      doc.setDrawColor(203, 213, 225);
      doc.rect(margin, curY, pageWidth - margin * 2, 7, "S");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(30, 41, 59);

      let curX = margin;
      for (const col of cols) {
        doc.text(col.header, curX + 2, curY + 4.5);
        curX += col.width;
      }
    }

    drawTableHeader(y);
    y += 7;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);

    for (let i = 0; i < selectedItems.length; i++) {
      const item = selectedItems[i];

      if (y > pageHeight - 25) {
        doc.addPage("a4", "portrait");
        y = 15;
        drawTableHeader(y);
        y += 7;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(51, 65, 85);
      }

      const rowH = 6;
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + rowH, pageWidth - margin, y + rowH);

      let curX = margin;
      // 1. Index
      doc.text(String(i + 1), curX + 2, y + 4.2);
      curX += cols[0].width;

      // 2. Name
      const nameText =
        doc.splitTextToSize(item.name, cols[1].width - 4)[0] || item.name;
      doc.text(nameText, curX + 2, y + 4.2);
      curX += cols[1].width;

      // 3. Company
      const compText =
        doc.splitTextToSize(item.company || "—", cols[2].width - 4)[0] || "—";
      doc.text(compText, curX + 2, y + 4.2);
      curX += cols[2].width;

      // 4. Current Stock
      doc.text(String(item.stock), curX + 2, y + 4.2);
      curX += cols[3].width;

      // 5. Order Qty (Bold)
      doc.setFont("helvetica", "bold");
      doc.text(`${item.orderQty} units`, curX + 2, y + 4.2);
      doc.setFont("helvetica", "normal");
      curX += cols[4].width;

      // 6. Approx Total
      doc.text(inr(item.orderQty * item.price), curX + 2, y + 4.2);

      y += rowH;
    }

    // Totals Box
    y += 4;
    if (y > pageHeight - 30) {
      doc.addPage("a4", "portrait");
      y = 15;
    }

    doc.setFillColor(248, 250, 252);
    doc.rect(pageWidth - margin - 75, y, 75, 14, "F");
    doc.setDrawColor(203, 213, 225);
    doc.rect(pageWidth - margin - 75, y, 75, 14, "S");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text(`Total Items: ${selectedItems.length}`, pageWidth - margin - 71, y + 5);
    doc.text(`Total Units: ${totalOrderUnits}`, pageWidth - margin - 71, y + 10);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text(
      `Est. Value: ${inr(totalEstCost)}`,
      pageWidth - margin - 35,
      y + 8,
    );

    // Signatures
    y += 24;
    if (y > pageHeight - 20) {
      doc.addPage("a4", "portrait");
      y = 20;
    }

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text("Store Pharmacist Signature", margin + 10, y);
    doc.text("Authorized Signatory & Stamp", pageWidth - margin - 60, y);

    const safeName = selectedCompany.replace(/[^a-zA-Z0-9]/g, "_");
    doc.save(`Purchase_Order_${safeName}_${new Date().toISOString().slice(0, 10)}.pdf`);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400">
              <Truck size={22} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                Low-Stock Reorder & Purchase Orders
              </h1>
              <p className="text-xs text-slate-500">
                Identify depleted stock, review 7-day sales velocity, and generate distributor purchase orders.
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-xs hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
          <button
            onClick={exportExcel}
            disabled={loading || selectedItems.length === 0}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 shadow-xs hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <FileSpreadsheet size={14} />
            Export Order to Excel
          </button>
          <button
            onClick={exportPDF}
            disabled={loading || selectedItems.length === 0}
            className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            <Download size={14} />
            Generate Purchase Order PDF
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-5 dark:border-amber-900/40 dark:bg-amber-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-100 dark:bg-amber-900/40">
              <Package size={18} className="text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-amber-600 dark:text-amber-400">
                Low Stock Medicines
              </p>
              <p className="text-2xl font-bold text-amber-950 dark:text-amber-100">
                {loading ? "—" : items.length}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-100 bg-rose-50/70 p-5 dark:border-rose-900/40 dark:bg-rose-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-rose-100 dark:bg-rose-900/40">
              <AlertOctagon size={18} className="text-rose-600 dark:text-rose-400" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-rose-600 dark:text-rose-400">
                Critical (Zero Stock)
              </p>
              <p className="text-2xl font-bold text-rose-950 dark:text-rose-100">
                {loading ? "—" : outOfStockCount}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-5 dark:border-emerald-900/40 dark:bg-emerald-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-100 dark:bg-emerald-900/40">
              <IndianRupee size={18} className="text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                Est. P.O. Value ({selectedItems.length} items)
              </p>
              <p className="text-2xl font-bold text-emerald-950 dark:text-emerald-100">
                {loading ? "—" : inr(totalEstCost)}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-5 dark:border-blue-900/40 dark:bg-blue-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-100 dark:bg-blue-900/40">
              <Building2 size={18} className="text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-blue-600 dark:text-blue-400">
                Distributors / Stockists
              </p>
              <p className="text-2xl font-bold text-blue-950 dark:text-blue-100">
                {loading ? "—" : companies.length}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        {/* Urgency Filter */}
        <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
          <button
            onClick={() => setUrgencyFilter("ALL")}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
              urgencyFilter === "ALL"
                ? "bg-white text-slate-800 shadow-xs dark:bg-slate-900 dark:text-slate-100"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            All Depleted
          </button>
          <button
            onClick={() => setUrgencyFilter("OUT")}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
              urgencyFilter === "OUT"
                ? "bg-rose-500 text-white shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            Out of Stock (Zero)
          </button>
          <button
            onClick={() => setUrgencyFilter("FAST")}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
              urgencyFilter === "FAST"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            High 7-Day Velocity
          </button>
        </div>

        {/* Company Dropdown */}
        <div className="flex items-center gap-2">
          <Building2 size={14} className="text-slate-400" />
          <select
            value={selectedCompany}
            onChange={(e) => setSelectedCompany(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="ALL">All Companies ({items.length})</option>
            {companies.map(([comp, count]) => (
              <option key={comp} value={comp}>
                {comp} ({count})
              </option>
            ))}
          </select>
        </div>

        {/* Search */}
        <div className="relative min-w-[180px] flex-1 sm:flex-initial">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            placeholder="Search medicine or barcode…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1 pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        {/* Branch Filter */}
        {(isAdmin || (branches.length > 1 && allBranches)) && (
          <div className="flex items-center gap-2">
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">All branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Selection Tools */}
        <div className="ml-auto flex items-center gap-2 text-xs">
          <button
            onClick={() => toggleSelectAll(true)}
            className="text-blue-600 hover:underline dark:text-blue-400"
          >
            Select All ({filtered.length})
          </button>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <button
            onClick={() => toggleSelectAll(false)}
            className="text-slate-500 hover:underline"
          >
            Clear Selection
          </button>
        </div>
      </div>

      {/* Main Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Reorder Items List
              {!loading && (
                <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-500 dark:bg-slate-800">
                  {selectedItems.length} of {filtered.length} selected ({totalOrderUnits} units)
                </span>
              )}
            </p>
            <p className="text-xs text-slate-400">
              Adjust order quantities directly before generating the Purchase Order.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex h-44 items-center justify-center text-sm text-slate-400">
            Checking low stock inventory and 7-day velocity…
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center gap-2 text-sm text-slate-400">
            <Truck size={36} className="opacity-30 text-amber-500" />
            <p>All products are adequately stocked!</p>
            <p className="text-xs text-slate-400">
              No items are currently at or below their low-stock threshold.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-left font-medium uppercase tracking-wider text-slate-400 dark:border-slate-800">
                  <th className="w-10 px-4 py-3 text-center">
                    <button
                      onClick={() =>
                        toggleSelectAll(selectedItems.length !== filtered.length)
                      }
                      title="Toggle All"
                      className="text-slate-400 hover:text-blue-600"
                    >
                      {selectedItems.length === filtered.length ? (
                        <CheckSquare size={15} className="text-blue-600" />
                      ) : (
                        <Square size={15} />
                      )}
                    </button>
                  </th>
                  <th className="px-4 py-3">Medicine / Product</th>
                  <th className="px-4 py-3">Distributor / Company</th>
                  <th className="px-3 py-3 text-right">Current Stock</th>
                  <th className="px-3 py-3 text-right">Min Threshold</th>
                  <th className="px-3 py-3 text-right">Sold (7 Days)</th>
                  <th className="px-4 py-3 text-center">Order Quantity</th>
                  <th className="px-4 py-3 text-right">Unit Price</th>
                  <th className="px-4 py-3 text-right">Est. Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    className={`transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                      !item.selected ? "opacity-50" : ""
                    }`}
                  >
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => toggleSelect(item.id)}
                        className="text-slate-400 hover:text-blue-600"
                      >
                        {item.selected ? (
                          <CheckSquare size={15} className="text-blue-600" />
                        ) : (
                          <Square size={15} />
                        )}
                      </button>
                    </td>

                    <td className="px-4 py-3 font-medium text-slate-800 dark:text-slate-200">
                      <div className="flex items-center gap-1.5">
                        <Pill size={12} className="text-blue-500 shrink-0" />
                        <span>{item.name}</span>
                        {item.stock === 0 && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.2 text-[9px] font-bold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                            OUT OF STOCK
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 font-mono">
                        {item.barcode}
                      </p>
                    </td>

                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {item.company}
                      </span>
                    </td>

                    <td className="px-3 py-3 text-right font-bold tabular-nums">
                      <span
                        className={
                          item.stock === 0
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-amber-600 dark:text-amber-400"
                        }
                      >
                        {item.stock}
                      </span>
                    </td>

                    <td className="px-3 py-3 text-right text-slate-500 tabular-nums">
                      {item.low_stock_threshold}
                    </td>

                    <td className="px-3 py-3 text-right tabular-nums">
                      <span
                        className={`inline-flex items-center gap-0.5 font-semibold ${
                          item.soldLast7Days > 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-slate-400"
                        }`}
                      >
                        {item.soldLast7Days > 0 && <TrendingUp size={11} />}
                        {item.soldLast7Days}
                      </span>
                    </td>

                    {/* Order Quantity Stepper Input */}
                    <td className="px-4 py-3 text-center">
                      <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                        <button
                          onClick={() =>
                            updateOrderQty(item.id, Math.max(1, item.orderQty - 5))
                          }
                          className="px-2 py-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                          title="-5 units"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min="1"
                          value={item.orderQty}
                          onChange={(e) =>
                            updateOrderQty(item.id, Number(e.target.value) || 0)
                          }
                          className="w-14 bg-transparent text-center font-bold text-slate-800 focus:outline-none dark:text-slate-100"
                        />
                        <button
                          onClick={() => updateOrderQty(item.id, item.orderQty + 5)}
                          className="px-2 py-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                          title="+5 units"
                        >
                          +
                        </button>
                      </div>
                    </td>

                    <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-slate-400">
                      {inr(item.price)}
                    </td>

                    <td className="px-4 py-3 text-right font-bold tabular-nums text-slate-900 dark:text-slate-100">
                      {inr(item.orderQty * item.price)}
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
