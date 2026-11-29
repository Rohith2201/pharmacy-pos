"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ShieldCheck,
  Download,
  FileSpreadsheet,
  Calendar,
  Building2,
  RefreshCw,
  Search,
  Pill,
  Lock,
  Stethoscope,
  Receipt,
  AlertTriangle,
} from "lucide-react";
import { jsPDF } from "jspdf";
import { useRecordsPagination } from "@/components/records-pagination";
import * as XLSX from "xlsx";
import { Branch, Profile } from "@/components/shared";
import { createSupabaseBrowserClient } from "@/lib/supabase";

type RegisterEntry = {
  id: string;
  invoice_id: string;
  invoice_no: string;
  date: string;
  patient_name: string;
  patient_phone: string;
  patient_address: string;
  doctor_name: string;
  medicine_name: string;
  batch_no: string;
  quantity: number;
  price: number;
  line_total: number;
  schedule_type: "H1" | "H";
  store_id: string;
  store_name: string;
};

type StoreInfo = {
  store_name: string;
  address: string;
  drug_licence_no: string;
  gstin: string;
};

export function ScheduleHRegisterPanel({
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
  const [entries, setEntries] = useState<RegisterEntry[]>([]);
  const [storeInfo, setStoreInfo] = useState<StoreInfo>({
    store_name: "Sree Rama Medical & Fancy Stores",
    address: "",
    drug_licence_no: "",
    gstin: "",
  });

  const [scheduleFilter, setScheduleFilter] = useState<"ALL" | "H1" | "H">(
    "ALL",
  );
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );

  const fetchData = useCallback(() => {
    if (!client || !profile) return;
    setLoading(true);

    async function run() {
      // 1. Fetch store settings for DL number & address
      const storeIdForInfo =
        profile!.active_store_id ||
        profile!.store_id ||
        (branches[0]?.id ?? "");

      if (storeIdForInfo) {
        const { data: settings } = await client!
          .from("store_settings")
          .select("store_name, address, drug_licence_no, gstin")
          .eq("store_id", storeIdForInfo)
          .maybeSingle();

        if (settings) {
          setStoreInfo({
            store_name:
              settings.store_name || "Sree Rama Medical & Fancy Stores",
            address: settings.address || "",
            drug_licence_no: settings.drug_licence_no || "",
            gstin: settings.gstin || "",
          });
        }
      }

      // 2. Fetch invoices with doctor prescriptions and line items
      let query = client!
        .from("invoices")
        .select(
          `
          id,
          invoice_no,
          customer_name,
          customer_phone,
          address,
          prescribed_by,
          total,
          created_at,
          store_id,
          stores(name),
          invoice_items(
            id,
            product_id,
            product_name,
            quantity,
            price,
            line_total,
            products(batch, expiry_date, category, schedule_type)
          )
        `,
        )
        .eq("status", "active")
        .not("prescribed_by", "is", null)
        .order("created_at", { ascending: false });

      if (!isAdmin) {
        const storeIds = branches.map((b) => b.id);
        if (!allBranches && profile!.active_store_id) {
          query = query.eq("store_id", profile!.active_store_id);
        } else if (storeIds.length > 0) {
          query = query.in("store_id", storeIds);
        }
      }

      if (fromDate) {
        query = query.gte("created_at", `${fromDate}T00:00:00.000Z`);
      }
      if (toDate) {
        query = query.lte("created_at", `${toDate}T23:59:59.999Z`);
      }

      const { data, error } = await query;
      if (error) {
        console.error("Failed to load Schedule H register:", error.message);
        setEntries([]);
        setLoading(false);
        return;
      }

      type RawInvoiceRow = {
        id: string;
        invoice_no: string;
        customer_name: string | null;
        customer_phone: string | null;
        address: string | null;
        prescribed_by: string | null;
        created_at: string;
        store_id: string;
        stores: { name: string } | { name: string }[] | null;
        invoice_items?: {
          id: string;
          product_name: string;
          quantity: number;
          price: number;
          line_total: number;
          products?: {
            batch: string | null;
            category: string | null;
            schedule_type: string | null;
          } | null;
        }[];
      };

      const rows = (data ?? []) as unknown as RawInvoiceRow[];
      const flatList: RegisterEntry[] = [];

      for (const inv of rows) {
        const storeObj = Array.isArray(inv.stores) ? inv.stores[0] : inv.stores;
        const branchName =
          storeObj?.name ||
          branches.find((b) => b.id === inv.store_id)?.name ||
          "Main Branch";

        const doctor = inv.prescribed_by?.trim() || "Prescribing Doctor";
        const patient = inv.customer_name?.trim() || "Walk-in Patient";
        const patientPhone = inv.customer_phone?.trim() || "";
        const patientAddress = inv.address?.trim() || "";

        for (const item of inv.invoice_items || []) {
          // Strictly only include medicines manually tagged as Schedule H or H1
          const explicitSchedule = item.products?.schedule_type;
          if (explicitSchedule !== "H1" && explicitSchedule !== "H") {
            continue;
          }

          const batch = item.products?.batch?.trim() || "N/A";

          flatList.push({
            id: item.id,
            invoice_id: inv.id,
            invoice_no: inv.invoice_no,
            date: inv.created_at,
            patient_name: patient,
            patient_phone: patientPhone,
            patient_address: patientAddress,
            doctor_name: doctor,
            medicine_name: item.product_name,
            batch_no: batch,
            quantity: item.quantity,
            price: item.price,
            line_total: item.line_total,
            schedule_type: explicitSchedule,
            store_id: inv.store_id,
            store_name: branchName,
          });
        }
      }

      setEntries(flatList);
      setLoading(false);
    }

    void run();
  }, [client, profile, isAdmin, branches, allBranches, fromDate, toDate]);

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

  // Filter entries
  const filtered = entries.filter((e) => {
    if (branchFilter && e.store_id !== branchFilter) return false;
    if (scheduleFilter !== "ALL" && e.schedule_type !== scheduleFilter)
      return false;
    if (search) {
      const q = search.trim().toLowerCase();
      const match =
        e.patient_name.toLowerCase().includes(q) ||
        e.doctor_name.toLowerCase().includes(q) ||
        e.medicine_name.toLowerCase().includes(q) ||
        e.invoice_no.toLowerCase().includes(q) ||
        e.batch_no.toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });
  const { pageItems: pagedEntries, pagination } = useRecordsPagination(filtered);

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
            Schedule H / H1 Regulatory Registers are restricted to store owners
            and administrators.
          </p>
        </div>
      </div>
    );
  }

  // KPI Calculations
  const totalEntries = filtered.length;
  const h1Count = filtered.filter((e) => e.schedule_type === "H1").length;
  const hCount = filtered.filter((e) => e.schedule_type === "H").length;
  const distinctDoctors = new Set(
    filtered.map((e) => e.doctor_name.toLowerCase()),
  ).size;
  const totalUnitsDispensed = filtered.reduce((acc, e) => acc + e.quantity, 0);

  // --- Export Excel (.xlsx) ---
  function exportExcel() {
    const data = filtered.map((e, index) => ({
      "S.No": index + 1,
      "Date of Supply": new Date(e.date).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
      "Bill No": e.invoice_no,
      "Patient Name": e.patient_name,
      "Patient Phone": e.patient_phone || "—",
      "Patient Address": e.patient_address || "—",
      "Name of Drug / Formulation": e.medicine_name,
      "Schedule Class": e.schedule_type === "H1" ? "Schedule H1" : "Schedule H",
      "Batch No": e.batch_no,
      "Quantity Dispensed": e.quantity,
      "Prescriber (Doctor Name & Clinic)": e.doctor_name,
      Branch: e.store_name,
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Schedule H-H1 Register");
    XLSX.writeFile(wb, `Schedule_H_H1_Register_${fromDate}_to_${toDate}.xlsx`);
  }

  // --- Export Regulatory PDF (Landscape A4) ---
  function exportPDF() {
    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 10;
    let y = 14;

    // Header
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(
      storeInfo.store_name || "SREE RAMA MEDICAL & FANCY STORES",
      pageWidth / 2,
      y,
      {
        align: "center",
      },
    );

    y += 5;
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    const addressLine = [
      storeInfo.address,
      storeInfo.drug_licence_no ? `D.L. No: ${storeInfo.drug_licence_no}` : "",
      storeInfo.gstin ? `GSTIN: ${storeInfo.gstin}` : "",
    ]
      .filter(Boolean)
      .join("  |  ");
    doc.text(addressLine, pageWidth / 2, y, { align: "center" });

    y += 6;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(
      "REGISTER OF DRUGS SPECIFIED IN SCHEDULE H & SCHEDULE H1",
      pageWidth / 2,
      y,
      { align: "center" },
    );

    y += 4;
    doc.setFont("helvetica", "italic");
    doc.setFontSize(7.5);
    doc.text(
      `[Maintained under Rule 65(9) & Rule 65(4)(4) of Drugs and Cosmetics Rules, 1945]  ·  Period: ${fromDate} to ${toDate}`,
      pageWidth / 2,
      y,
      { align: "center" },
    );

    y += 6;

    // Table Columns
    const cols = [
      { header: "S.No", width: 12 },
      { header: "Date", width: 22 },
      { header: "Bill No", width: 26 },
      { header: "Patient Name & Address", width: 50 },
      { header: "Drug / Medicine Name", width: 60 },
      { header: "Sch.", width: 14 },
      { header: "Batch No", width: 22 },
      { header: "Qty", width: 14 },
      { header: "Prescriber (Doctor)", width: 57 },
    ];

    function drawTableHeader(curY: number) {
      doc.setFillColor(241, 245, 249);
      doc.rect(margin, curY, pageWidth - margin * 2, 7, "F");
      doc.setDrawColor(203, 213, 225);
      doc.rect(margin, curY, pageWidth - margin * 2, 7, "S");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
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
    doc.setFontSize(7);
    doc.setTextColor(51, 65, 85);

    for (let i = 0; i < filtered.length; i++) {
      const e = filtered[i];

      // Page break check
      if (y > pageHeight - 20) {
        doc.addPage("a4", "landscape");
        y = 12;
        drawTableHeader(y);
        y += 7;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(51, 65, 85);
      }

      const rowH = 6;
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + rowH, pageWidth - margin, y + rowH);

      let curX = margin;
      // 1. S.No
      doc.text(String(i + 1), curX + 2, y + 4);
      curX += cols[0].width;

      // 2. Date
      doc.text(e.date.slice(0, 10), curX + 2, y + 4);
      curX += cols[1].width;

      // 3. Bill No
      doc.text(e.invoice_no, curX + 2, y + 4);
      curX += cols[2].width;

      // 4. Patient
      const patText =
        doc.splitTextToSize(
          `${e.patient_name}${e.patient_address ? ` (${e.patient_address.slice(0, 20)})` : ""}`,
          cols[3].width - 4,
        )[0] || e.patient_name;
      doc.text(patText, curX + 2, y + 4);
      curX += cols[3].width;

      // 5. Drug Name
      const drugText =
        doc.splitTextToSize(e.medicine_name, cols[4].width - 4)[0] ||
        e.medicine_name;
      doc.text(drugText, curX + 2, y + 4);
      curX += cols[4].width;

      // 6. Schedule Type
      doc.setFont("helvetica", e.schedule_type === "H1" ? "bold" : "normal");
      doc.text(e.schedule_type, curX + 2, y + 4);
      doc.setFont("helvetica", "normal");
      curX += cols[5].width;

      // 7. Batch No
      doc.text(e.batch_no.slice(0, 12), curX + 2, y + 4);
      curX += cols[6].width;

      // 8. Qty
      doc.text(String(e.quantity), curX + 2, y + 4);
      curX += cols[7].width;

      // 9. Doctor
      const docText =
        doc.splitTextToSize(e.doctor_name, cols[8].width - 4)[0] ||
        e.doctor_name;
      doc.text(docText, curX + 2, y + 4);

      y += rowH;
    }

    // Signature Block at bottom
    if (y > pageHeight - 25) {
      doc.addPage("a4", "landscape");
      y = 15;
    }

    y += 10;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);

    doc.text("Registered Pharmacist Signature", margin + 15, y);
    doc.text(
      "Competent Authority / Drug Inspector Verification",
      pageWidth - margin - 75,
      y,
    );

    doc.save(`Schedule_H_H1_Register_${fromDate}_to_${toDate}.pdf`);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                Schedule H / H1 Regulatory Register
              </h1>
              <p className="text-xs text-slate-500">
                Official prescription register under Rule 65(9) & Rule 65(4)(4)
                for Drug Control Inspections.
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
            disabled={loading || filtered.length === 0}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 shadow-xs hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <FileSpreadsheet size={14} />
            Excel Export
          </button>
          <button
            onClick={exportPDF}
            disabled={loading || filtered.length === 0}
            className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            <Download size={14} />
            Official Inspection PDF
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 dark:bg-slate-800">
              <Receipt
                size={18}
                className="text-slate-600 dark:text-slate-400"
              />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Total Register Entries
              </p>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {loading ? "—" : totalEntries}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-100 bg-rose-50/70 p-5 dark:border-rose-900/40 dark:bg-rose-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-rose-100 dark:bg-rose-900/40">
              <AlertTriangle
                size={18}
                className="text-rose-600 dark:text-rose-400"
              />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-rose-600 dark:text-rose-400">
                Schedule H1 Antibiotics
              </p>
              <p className="text-2xl font-bold text-rose-950 dark:text-rose-100">
                {loading ? "—" : h1Count}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-5 dark:border-blue-900/40 dark:bg-blue-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-100 dark:bg-blue-900/40">
              <Pill size={18} className="text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-blue-600 dark:text-blue-400">
                Schedule H Prescriptions
              </p>
              <p className="text-2xl font-bold text-blue-950 dark:text-blue-100">
                {loading ? "—" : hCount}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-violet-100 bg-violet-50/70 p-5 dark:border-violet-900/40 dark:bg-violet-950/20">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-violet-100 dark:bg-violet-900/40">
              <Stethoscope
                size={18}
                className="text-violet-600 dark:text-violet-400"
              />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-violet-600 dark:text-violet-400">
                Distinct Prescribers
              </p>
              <p className="text-2xl font-bold text-violet-950 dark:text-violet-100">
                {loading ? "—" : distinctDoctors}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800 dark:bg-slate-900">
        {/* Schedule Filter Pills */}
        <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
          <button
            onClick={() => setScheduleFilter("ALL")}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
              scheduleFilter === "ALL"
                ? "bg-white text-slate-800 shadow-xs dark:bg-slate-900 dark:text-slate-100"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            All Schedules
          </button>
          <button
            onClick={() => setScheduleFilter("H1")}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
              scheduleFilter === "H1"
                ? "bg-rose-500 text-white shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            Schedule H1 Only
          </button>
          <button
            onClick={() => setScheduleFilter("H")}
            className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
              scheduleFilter === "H"
                ? "bg-blue-600 text-white shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            Schedule H Only
          </button>
        </div>

        {/* Search */}
        <div className="relative min-w-[200px] flex-1 sm:flex-initial">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            placeholder="Search patient, doctor, medicine, batch…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        {/* Date Filter */}
        <div className="flex items-center gap-2">
          <Calendar size={13} className="text-slate-400" />
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
          <span className="text-xs text-slate-400">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
        </div>

        {/* Branch Filter */}
        {(isAdmin || (branches.length > 1 && allBranches)) && (
          <div className="flex items-center gap-2">
            <Building2 size={13} className="text-slate-400" />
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
      </div>

      {/* Main Register Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <div>
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Prescription Register Records
              {!loading && (
                <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-500 dark:bg-slate-800">
                  {filtered.length} entries ({totalUnitsDispensed} units)
                </span>
              )}
            </p>
            <p className="text-xs text-slate-400">
              Drug Licence No: {storeInfo.drug_licence_no || "Not configured"} ·
              Showing products manually tagged as Schedule H or H1
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex h-44 items-center justify-center text-sm text-slate-400">
            Loading Schedule H / H1 register…
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex h-48 flex-col items-center justify-center gap-2 text-sm text-slate-400">
            <ShieldCheck size={36} className="opacity-30 text-amber-500" />
            <p>
              No Schedule H / H1 prescription sales recorded for this period.
            </p>
            <p className="text-xs text-slate-400">
              Medicines must be marked as Schedule H or H1 in the Products list
              to appear in this register.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-left font-medium uppercase tracking-wider text-slate-400 dark:border-slate-800">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Bill No</th>
                  <th className="px-5 py-3">Patient Name & Address</th>
                  <th className="px-5 py-3">Drug / Formulation</th>
                  <th className="px-3 py-3 text-center">Class</th>
                  <th className="px-4 py-3">Batch No</th>
                  <th className="px-3 py-3 text-right">Qty</th>
                  <th className="px-5 py-3">Prescriber (Doctor)</th>
                  <th className="px-4 py-3">Branch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {pagedEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                      {new Date(entry.date).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </td>
                    <td className="px-4 py-3 font-mono font-medium text-blue-600 dark:text-blue-400">
                      {entry.invoice_no}
                    </td>
                    <td className="px-5 py-3">
                      <p className="font-semibold text-slate-800 dark:text-slate-200">
                        {entry.patient_name}
                      </p>
                      {(entry.patient_address || entry.patient_phone) && (
                        <p className="text-[11px] text-slate-400">
                          {[entry.patient_address, entry.patient_phone]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-800 dark:text-slate-200">
                      <span className="flex items-center gap-1.5">
                        <Pill
                          size={13}
                          className={
                            entry.schedule_type === "H1"
                              ? "text-rose-500"
                              : "text-blue-500"
                          }
                        />
                        {entry.medicine_name}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span
                        className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          entry.schedule_type === "H1"
                            ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
                            : "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                        }`}
                      >
                        {entry.schedule_type}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-400">
                      {entry.batch_no}
                    </td>
                    <td className="px-3 py-3 text-right font-bold text-slate-800 dark:text-slate-200">
                      {entry.quantity}
                    </td>
                    <td className="px-5 py-3">
                      <span className="flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                        <Stethoscope
                          size={12}
                          className="text-slate-400 shrink-0"
                        />
                        {entry.doctor_name}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {entry.store_name}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pagination}
          </div>
        )}
      </div>
    </div>
  );
}
