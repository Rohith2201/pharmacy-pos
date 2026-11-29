"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Truck,
  Download,
  FileSpreadsheet,
  Building2,
  RefreshCw,
  Pill,
  AlertOctagon,
  TrendingUp,
  IndianRupee,
  Package,
  CheckSquare,
  Square,
  Lock,
  ClipboardList,
} from "lucide-react";
import { jsPDF } from "jspdf";
import { useRecordsPagination } from "@/components/records-pagination";
import { RecordsFilterBar } from "@/components/records-filter-bar";
import * as XLSX from "xlsx";
import { Branch, inr, Profile } from "@/components/shared";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { useApp } from "@/components/app-provider";

type ProductRow = {
  id: string;
  name: string;
  barcode: string;
  company: string | null;
  batch: string | null;
  expiry_date: string | null;
  category: "Medical" | "Fancy";
  price: number;
  stock: number;
  low_stock_threshold: number;
  store_id: string;
  store_name: string;
};

type PurchaseOrder = {
  id: string;
  order_no: string;
  supplier: string;
  status: string;
  created_at: string;
  purchase_order_items: Array<{
    id: string;
    product_name: string;
    ordered_quantity: number;
    received_quantity: number;
    batch: string | null;
    expiry_date: string | null;
  }>;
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
  const { notify, updateNotification } = useApp();
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const isAdmin = profile?.role === "admin";

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ReorderItem[]>([]);
  const [selectedCompany, setSelectedCompany] = useState("ALL");
  const [urgencyFilter, setUrgencyFilter] = useState<"ALL" | "OUT" | "FAST">(
    "ALL",
  );
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [supplierName, setSupplierName] = useState("");
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderMessage, setOrderMessage] = useState("");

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
        profile!.active_store_id ||
        profile!.store_id ||
        (branches[0]?.id ?? "");

      if (activeId) {
        const { data: settings } = await client!
          .from("store_settings")
          .select("store_name, address, phone_number, drug_licence_no, gstin")
          .eq("store_id", activeId)
          .maybeSingle();

        if (settings) {
          setStoreInfo({
            store_name:
              settings.store_name || "Sree Rama Medical & Fancy Stores",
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
          "id, name, barcode, company, batch, expiry_date, category, price, stock, low_stock_threshold, store_id, stores(name)",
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

      const { data: orderData } = await client!
        .from("purchase_orders")
        .select(
          "id,order_no,supplier,status,created_at,purchase_order_items(id,product_name,ordered_quantity,received_quantity,batch,expiry_date)",
        )
        .order("created_at", { ascending: false })
        .limit(20);
      setPurchaseOrders((orderData || []) as unknown as PurchaseOrder[]);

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
        expiry_date: string | null;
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
            expiry_date: p.expiry_date,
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

  // Filter items
  const filtered = items.filter((item) => {
    if (branchFilter && item.store_id !== branchFilter) return false;
    if (selectedCompany !== "ALL" && item.company !== selectedCompany)
      return false;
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
  const { pageItems: pagedItems, pagination } = useRecordsPagination(filtered);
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
            Purchase Order generation is only available to store owners and
            administrators.
          </p>
        </div>
      </div>
    );
  }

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
  const totalOrderUnits = selectedItems.reduce((sum, i) => sum + i.orderQty, 0);

  async function savePurchaseOrder() {
    const activeStoreId = profile?.active_store_id || profile?.store_id;
    const orderItems = selectedItems.filter(
      (item) => item.store_id === activeStoreId && item.orderQty > 0,
    );
    const supplier =
      supplierName.trim() || (selectedCompany !== "ALL" ? selectedCompany : "");
    if (!client || !supplier || orderItems.length === 0) {
      setOrderMessage(
        "Choose a supplier and select products from the active branch.",
      );
      return;
    }
    setSavingOrder(true);
    setOrderMessage("");
    const notificationId = notify({ type: "loading", title: "Saving purchase order", message: "Creating the supplier order…" });
    try {
      const { error: saveError } = await client.rpc("create_purchase_order", {
        supplier_input: supplier,
        items_input: orderItems.map((item) => ({
          product_id: item.id,
          quantity: item.orderQty,
          unit_cost: item.price,
          batch: item.batch,
          expiry_date: item.expiry_date,
        })),
      });
      if (saveError) throw saveError;
      updateNotification(notificationId, { type: "success", title: "Purchase order saved", message: "Receive stock against it when the delivery arrives." });
      setSupplierName("");
      await fetchData();
    } catch (err) {
      const detail = err instanceof Error ? err.message : "Could not save the purchase order.";
      setOrderMessage(detail);
      updateNotification(notificationId, { type: "error", title: "Purchase order not saved", message: detail });
    } finally {
      setSavingOrder(false);
    }
  }

  async function receivePurchaseOrderItem(
    item: PurchaseOrder["purchase_order_items"][number],
  ) {
    if (!client) return;
    const outstanding = item.ordered_quantity - item.received_quantity;
    const input = window.prompt(
      `Quantity received for ${item.product_name} (up to ${outstanding})`,
      String(outstanding),
    );
    if (input === null) return;
    const quantity = Number(input);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > outstanding) {
      setOrderMessage(`Enter a whole quantity from 1 to ${outstanding}.`);
      return;
    }
    const notificationId = notify({ type: "loading", title: "Receiving stock", message: `Adding ${quantity} units of ${item.product_name}…` });
    try {
      const { error: receiveError } = await client.rpc(
        "receive_purchase_order_item",
        {
          order_item_id_input: item.id,
          received_quantity_input: quantity,
          batch_input: item.batch,
          expiry_date_input: item.expiry_date,
        },
      );
      if (receiveError) throw receiveError;
      updateNotification(notificationId, { type: "success", title: "Stock received", message: `${quantity} units received for ${item.product_name}.` });
      await fetchData();
    } catch (err) {
      const detail = err instanceof Error ? err.message : "Could not receive the stock.";
      setOrderMessage(detail);
      updateNotification(notificationId, { type: "error", title: "Stock not received", message: detail });
    }
  }

  // Toggle selection
  function toggleSelect(id: string) {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, selected: !i.selected } : i)),
    );
  }

  function toggleSelectAll(select: boolean) {
    const visibleIds = new Set(filtered.map((i) => i.id));
    setItems((prev) =>
      prev.map((i) => (visibleIds.has(i.id) ? { ...i, selected: select } : i)),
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

    const pageWidth = doc.internal.pageSize.getWidth(); // 210 mm
    const pageHeight = doc.internal.pageSize.getHeight(); // 297 mm
    const margin = 12;
    const printableWidth = pageWidth - margin * 2; // 186 mm
    let y = 12;

    // Header: Store Details Banner
    doc.setFillColor(15, 23, 42); // slate-900
    doc.rect(margin, y, printableWidth, 26, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(255, 255, 255);
    doc.text(
      storeInfo.store_name || "SREE RAMA MEDICAL & FANCY STORES",
      margin + 5,
      y + 7,
    );

    doc.setFontSize(8.5);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(226, 232, 240);
    const activeStoreId =
      profile?.active_store_id || profile?.store_id || (branches[0]?.id ?? "");
    const branchName =
      branches.find((b) => b.id === activeStoreId)?.name || "Main Store";
    doc.text(`Branch: ${branchName}`, margin + 5, y + 12.5);

    doc.setFontSize(7);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(203, 213, 225);
    const addressStr = storeInfo.address || "Medical & Fancy General Stores";
    const addressLines = doc.splitTextToSize(addressStr, 95);
    doc.text(addressLines[0] || addressStr, margin + 5, y + 17.5);
    if (storeInfo.phone_number) {
      doc.text(`Phone: ${storeInfo.phone_number}`, margin + 5, y + 21.5);
    }

    // Right Header Information
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(245, 158, 11); // amber-500
    doc.text("PURCHASE ORDER", pageWidth - margin - 5, y + 7, {
      align: "right",
    });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(226, 232, 240);
    if (storeInfo.gstin) {
      doc.text(`GSTIN: ${storeInfo.gstin}`, pageWidth - margin - 5, y + 13, {
        align: "right",
      });
    }
    if (storeInfo.drug_licence_no) {
      doc.text(
        `D.L. No: ${storeInfo.drug_licence_no}`,
        pageWidth - margin - 5,
        y + 18,
        { align: "right" },
      );
    }

    y += 29;

    // Metadata Box
    doc.setFillColor(248, 250, 252);
    doc.rect(margin, y, printableWidth, 18, "F");
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, y, printableWidth, 18, "S");

    const poDate = new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const poNumber = `PO-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(100 + Math.random() * 900)}`;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text("P.O. Number:", margin + 5, y + 6);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(30, 41, 59);
    doc.text(poNumber, margin + 28, y + 6);

    doc.setFont("helvetica", "bold");
    doc.setTextColor(51, 65, 85);
    doc.text("P.O. Date:", margin + 5, y + 12);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(30, 41, 59);
    doc.text(poDate, margin + 28, y + 12);

    doc.setFont("helvetica", "bold");
    doc.setTextColor(51, 65, 85);
    doc.text("Distributor / Supplier:", margin + 85, y + 6);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    const distText =
      selectedCompany === "ALL"
        ? "All Distributors / Stockists"
        : selectedCompany;
    doc.text(
      doc.splitTextToSize(distText, 80)[0] || distText,
      margin + 120,
      y + 6,
    );

    doc.setFont("helvetica", "bold");
    doc.setTextColor(51, 65, 85);
    doc.text("Total Order Quantity:", margin + 85, y + 12);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(30, 41, 59);
    doc.text(
      `${selectedItems.length} items (${totalOrderUnits} units)`,
      margin + 120,
      y + 12,
    );

    y += 22;

    // Table Column Layout (Total printableWidth = 186mm)
    // Cell boundaries:
    // #: 12-20 (8mm) | Name: 20-88 (68mm) | Comp: 88-122 (34mm)
    // Stock: 122-138 (16mm) | Qty: 138-156 (18mm) | Rate: 156-174 (18mm) | Amt: 174-198 (24mm)
    const colSNo = 16; // center in 12-20
    const colName = 22; // left in 20-88
    const colComp = 90; // left in 88-122
    const colStock = 130; // center in 122-138
    const colQty = 147; // center in 138-156
    const colRate = 172; // right in 156-174
    const colAmt = 195; // right in 174-198
    const headerHeight = 9.5;

    function drawTableHeader(curY: number) {
      doc.setFillColor(241, 245, 249);
      doc.rect(margin, curY, printableWidth, headerHeight, "F");
      doc.setDrawColor(203, 213, 225);
      doc.rect(margin, curY, printableWidth, headerHeight, "S");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.8);
      doc.setTextColor(30, 41, 59);

      // S.No (vertically centered)
      doc.text("#", colSNo, curY + 5.8, { align: "center" });

      // Medicine / Product Name (2 lines)
      doc.text("MEDICINE /", colName, curY + 3.9);
      doc.text("PRODUCT NAME", colName, curY + 7.2);

      // Manufacturer / Company (2 lines)
      doc.text("MANUFACTURER /", colComp, curY + 3.9);
      doc.text("COMPANY", colComp, curY + 7.2);

      // Current Stock (2 lines)
      doc.text("CURRENT", colStock, curY + 3.9, { align: "center" });
      doc.text("STOCK", colStock, curY + 7.2, { align: "center" });

      // Order Qty (2 lines)
      doc.text("ORDER", colQty, curY + 3.9, { align: "center" });
      doc.text("QTY", colQty, curY + 7.2, { align: "center" });

      // Unit Rate (2 lines)
      doc.text("UNIT RATE", colRate, curY + 3.9, { align: "right" });
      doc.text("(Rs.)", colRate, curY + 7.2, { align: "right" });

      // Est. Amount (2 lines)
      doc.text("EST. AMOUNT", colAmt, curY + 3.9, { align: "right" });
      doc.text("(Rs.)", colAmt, curY + 7.2, { align: "right" });
    }

    drawTableHeader(y);
    y += headerHeight;

    for (let i = 0; i < selectedItems.length; i++) {
      const item = selectedItems[i];
      const nameLines = doc.splitTextToSize(item.name, 65);
      const compLines = doc.splitTextToSize(item.company || "—", 30);
      const maxTextLines = Math.max(nameLines.length, compLines.length);
      const rowH = Math.max(7, maxTextLines * 3.4 + 2.5);

      if (y + rowH > pageHeight - 35) {
        doc.addPage("a4", "portrait");
        y = 15;
        drawTableHeader(y);
        y += headerHeight;
      }

      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      doc.setTextColor(51, 65, 85);

      // 1. #
      doc.text(String(i + 1), colSNo, y + 4, { align: "center" });

      // 2. Name (multiline)
      doc.text(nameLines, colName, y + 4);

      // 3. Company
      doc.text(compLines, colComp, y + 4);

      // 4. Current Stock
      doc.text(String(item.stock), colStock, y + 4, { align: "center" });

      // 5. Order Qty (Bold & Centered in column)
      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text(`${item.orderQty} units`, colQty, y + 4, {
        align: "center",
      });
      doc.setFont("helvetica", "normal");
      doc.setTextColor(51, 65, 85);

      // 6. Unit Rate (Right-aligned in Rate column)
      doc.text(
        Number(item.price).toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
        colRate,
        y + 4,
        { align: "right" },
      );

      // 7. Approx Total (Right-aligned in Amount column)
      const lineTotal = item.orderQty * item.price;
      doc.setFont("helvetica", "bold");
      doc.text(
        Number(lineTotal).toLocaleString("en-IN", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }),
        colAmt,
        y + 4,
        { align: "right" },
      );
      doc.setFont("helvetica", "normal");

      y += rowH;

      // Divider line
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y, margin + printableWidth, y);
    }

    // Totals Box
    y += 3;
    if (y > pageHeight - 45) {
      doc.addPage("a4", "portrait");
      y = 15;
    }

    doc.setFillColor(254, 243, 199); // amber-100
    doc.rect(margin, y, printableWidth, 9, "F");
    doc.setDrawColor(252, 211, 77); // amber-300
    doc.rect(margin, y, printableWidth, 9, "S");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(146, 64, 14); // amber-900

    doc.text(
      `TOTAL ITEMS: ${selectedItems.length}   |   TOTAL ORDER UNITS: ${totalOrderUnits}`,
      margin + 5,
      y + 5.8,
    );

    const estCostFormatted = Number(totalEstCost).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    doc.setFontSize(9);
    doc.text(
      `ESTIMATED VALUE: Rs. ${estCostFormatted}`,
      margin + printableWidth - 5,
      y + 5.8,
      { align: "right" },
    );

    y += 14;

    // Delivery Terms & Conditions
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      "* Delivery Instructions: Please supply fresh stock with minimum 18-24 months expiry validity.",
      margin,
      y,
    );
    doc.text(
      "* Invoicing: Mention Batch Number, Expiry Date, HSN Code, and GST tax breakup on invoice & delivery challan.",
      margin,
      y + 3.8,
    );

    y += 16;
    if (y > pageHeight - 20) {
      doc.addPage("a4", "portrait");
      y = 20;
    }

    // Signatures
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);

    doc.setDrawColor(203, 213, 225);
    doc.line(margin + 5, y, margin + 55, y);
    doc.text("Store Pharmacist Signature", margin + 8, y + 4.5);

    doc.line(margin + printableWidth - 55, y, margin + printableWidth - 5, y);
    doc.text(
      "Authorized Signatory & Stamp",
      margin + printableWidth - 52,
      y + 4.5,
    );

    const safeName = selectedCompany.replace(/[^a-zA-Z0-9]/g, "_");
    doc.save(
      `Purchase_Order_${safeName}_${new Date().toISOString().slice(0, 10)}.pdf`,
    );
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
                Identify depleted stock, review 7-day sales velocity, and
                generate distributor purchase orders.
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            aria-label="Purchase order supplier"
            value={supplierName}
            onChange={(event) => setSupplierName(event.target.value)}
            placeholder={
              selectedCompany === "ALL" ? "Supplier name" : selectedCompany
            }
            className="w-40 rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
          <button
            type="button"
            onClick={() => void savePurchaseOrder()}
            disabled={savingOrder || selectedItems.length === 0}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <ClipboardList size={14} />
            {savingOrder ? "Saving…" : "Save Purchase Order"}
          </button>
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

      {orderMessage && (
        <p
          role="status"
          className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:bg-blue-950/30 dark:text-blue-200"
        >
          {orderMessage}
        </p>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-5 dark:border-amber-900/40 dark:bg-amber-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-100 dark:bg-amber-900/40">
              <Package
                size={18}
                className="text-amber-600 dark:text-amber-400"
              />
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
              <AlertOctagon
                size={18}
                className="text-rose-600 dark:text-rose-400"
              />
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
              <IndianRupee
                size={18}
                className="text-emerald-600 dark:text-emerald-400"
              />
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
              <Building2
                size={18}
                className="text-blue-600 dark:text-blue-400"
              />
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
      <RecordsFilterBar
        fields={[
          {
            key: "search",
            type: "search",
            placeholder: "Search medicine or barcode...",
          },
          {
            key: "urgencyFilter",
            type: "select",
            label: "Stock urgency",
            emptyOption: "All depleted items",
            options: [
              { value: "OUT", label: "Out of stock" },
              { value: "FAST", label: "High 7-day velocity" },
            ],
          },
          {
            key: "selectedCompany",
            type: "select",
            label: "Distributor",
            emptyOption: `All companies (${items.length})`,
            options: companies.map(([company, count]) => ({
              value: company,
              label: `${company} (${count})`,
            })),
          },
          ...(isAdmin || (branches.length > 1 && allBranches)
            ? [
                {
                  key: "branchFilter",
                  type: "select" as const,
                  label: "Branch",
                  emptyOption: "All branches",
                  options: branches.map((branch) => ({
                    value: branch.id,
                    label: branch.name,
                  })),
                },
              ]
            : []),
        ]}
        values={{
          search,
          urgencyFilter: urgencyFilter === "ALL" ? "" : urgencyFilter,
          selectedCompany: selectedCompany === "ALL" ? "" : selectedCompany,
          branchFilter,
        }}
        onChange={(key, value) => {
          if (key === "search") setSearch(value);
          if (key === "urgencyFilter")
            setUrgencyFilter((value || "ALL") as typeof urgencyFilter);
          if (key === "selectedCompany") setSelectedCompany(value || "ALL");
          if (key === "branchFilter") setBranchFilter(value);
        }}
        onClear={() => {
          setSearch("");
          setUrgencyFilter("ALL");
          setSelectedCompany("ALL");
          setBranchFilter("");
        }}
      ></RecordsFilterBar>

      {/* Main Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Reorder Items List
              {!loading && (
                <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-500 dark:bg-slate-800">
                  {selectedItems.length} of {filtered.length} selected (
                  {totalOrderUnits} units)
                </span>
              )}
            </p>
            <p className="text-xs text-slate-400">
              Adjust order quantities directly before generating the Purchase
              Order.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => toggleSelectAll(true)}
              className="text-blue-600 hover:underline dark:text-blue-400"
            >
              Select All ({filtered.length})
            </button>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <button
              type="button"
              onClick={() => toggleSelectAll(false)}
              className="text-slate-500 hover:underline"
            >
              Clear Selection
            </button>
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
                        toggleSelectAll(
                          selectedItems.length !== filtered.length,
                        )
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
                {pagedItems.map((item) => (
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
                            updateOrderQty(
                              item.id,
                              Math.max(1, item.orderQty - 5),
                            )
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
                          onClick={() =>
                            updateOrderQty(item.id, item.orderQty + 5)
                          }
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
      {filtered.length > 0 && pagination}

      {purchaseOrders.length > 0 && (
        <section className="space-y-3 rounded-2xl bg-white p-5 shadow-sm dark:bg-slate-900">
          <div>
            <h2 className="font-semibold">Purchase order receiving</h2>
            <p className="text-xs text-slate-500">
              Record full or partial deliveries. Received units update stock and
              its movement history.
            </p>
          </div>
          <div className="space-y-3">
            {purchaseOrders.map((order) => (
              <div
                key={order.id}
                className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {order.order_no}{" "}
                      <span className="ml-2 text-xs font-normal text-slate-500">
                        {order.supplier}
                      </span>
                    </p>
                    <p className="text-xs capitalize text-slate-500">
                      {order.status.replaceAll("_", " ")} ·{" "}
                      {new Date(order.created_at).toLocaleDateString("en-IN")}
                    </p>
                  </div>
                </div>
                <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-700">
                  {order.purchase_order_items.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm"
                    >
                      <span>
                        {item.product_name}{" "}
                        <span className="text-xs text-slate-500">
                          {item.received_quantity}/{item.ordered_quantity}{" "}
                          received{item.batch ? ` · batch ${item.batch}` : ""}
                          {item.expiry_date ? ` · exp ${item.expiry_date}` : ""}
                        </span>
                      </span>
                      {item.received_quantity < item.ordered_quantity &&
                        order.status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() => void receivePurchaseOrderItem(item)}
                            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            Receive
                          </button>
                        )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
