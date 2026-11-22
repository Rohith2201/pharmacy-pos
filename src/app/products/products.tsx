"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { Product, inr } from "@/components/shared";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { ProductLabelScanner } from "@/components/product-label-scanner";

export function Products({
  products,
  storeId,
  allBranches,
  branches,
  onChanged,
}: {
  products: Product[];
  storeId?: string;
  allBranches: boolean;
  branches: { id: string; name: string }[];
  onChanged: () => void;
}) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [stockFilter, setStockFilter] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [editName, setEditName] = useState("");
  const [editBarcode, setEditBarcode] = useState("");
  const [editCompany, setEditCompany] = useState("");
  const [editBatch, setEditBatch] = useState("");
  const [editManufacturingDate, setEditManufacturingDate] = useState("");
  const [editExpiryDate, setEditExpiryDate] = useState("");
  const [editCategory, setEditCategory] =
    useState<Product["category"]>("Medical");
  const [editGstRate, setEditGstRate] = useState("");
  const [editHsnCode, setEditHsnCode] = useState("");
  const [editPrice, setEditPrice] = useState("");
  const [editStock, setEditStock] = useState("");
  const [editScheduleType, setEditScheduleType] = useState<"H1" | "H" | "">("");
  const [name, setName] = useState("");
  const [barcode, setBarcode] = useState("");
  const [company, setCompany] = useState("");
  const [batch, setBatch] = useState("");
  const [manufacturingDate, setManufacturingDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [category, setCategory] = useState<Product["category"]>("Medical");
  const [scheduleType, setScheduleType] = useState<"H1" | "H" | "">("");
  const [gstRate, setGstRate] = useState("5");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [targetStoreId, setTargetStoreId] = useState(storeId || "");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const handleLabelDetected = useCallback(
    (result: {
      batch?: string;
      manufacturingDate?: string;
      expiryDate?: string;
    }) => {
      if (result.batch) setBatch(result.batch);
      if (result.manufacturingDate)
        setManufacturingDate(result.manufacturingDate);
      if (result.expiryDate) setExpiryDate(result.expiryDate);
    },
    [],
  );
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled && storeId) {
        setTargetStoreId(storeId);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [storeId]);
  const list = products.filter(
    (p) =>
      (p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.barcode.includes(search) ||
        p.company?.toLowerCase().includes(search.toLowerCase()) ||
        p.batch?.toLowerCase().includes(search.toLowerCase())) &&
      (!categoryFilter || p.category === categoryFilter) &&
      (!stockFilter ||
        (stockFilter === "low" ? p.stock <= 10 : p.stock > 10)) &&
      (!allBranches || !branchFilter || p.store_id === branchFilter),
  );
  const pageCount = Math.max(1, Math.ceil(list.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleProducts = list.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  async function add(e: FormEvent) {
    e.preventDefault();
    if (!client) return;
    const selectedStoreId = allBranches ? targetStoreId : storeId;
    if (!selectedStoreId) {
      alert("Your account is not linked to a store yet.");
      return;
    }
    if (expiryDate < manufacturingDate) {
      alert("Expiry date must be on or after the manufacturing date.");
      return;
    }
    const { error } = await client.from("products").insert({
      store_id: selectedStoreId,
      name,
      barcode,
      company,
      batch,
      manufacturing_date: manufacturingDate,
      expiry_date: expiryDate,
      category,
      schedule_type: scheduleType || null,
      hsn_code: "30049099",
      gst_rate: Number(gstRate),
      price: Number(price),
      stock: Number(stock),
      low_stock_threshold: 5,
    });
    if (error) alert(error.message);
    else {
      setShowAdd(false);
      setName("");
      setBarcode("");
      setCompany("");
      setBatch("");
      setManufacturingDate("");
      setExpiryDate("");
      setCategory("Medical");
      setScheduleType("");
      setGstRate("5");
      setPrice("");
      setStock("");
      setTargetStoreId(storeId || "");
      onChanged();
    }
  }

  async function remove(product: Product) {
    if (
      !client ||
      !window.confirm(`Remove ${product.name} from this product list?`)
    )
      return;
    const { error } = await client
      .from("products")
      .update({ active: false })
      .eq("id", product.id);
    if (error) alert(error.message);
    else onChanged();
  }

  async function update(e: FormEvent) {
    e.preventDefault();
    if (!client || !editing) return;
    if (editExpiryDate < editManufacturingDate || Number(editStock) < 0) {
      alert("Check the dates and stock value.");
      return;
    }
    const { error } = await client
      .from("products")
      .update({
        name: editName.trim(),
        barcode: editBarcode.trim(),
        company: editCompany.trim(),
        batch: editBatch.trim(),
        manufacturing_date: editManufacturingDate,
        expiry_date: editExpiryDate,
        category: editCategory,
        schedule_type: editScheduleType || null,
        gst_rate: Number(editGstRate),
        hsn_code: editHsnCode.trim(),
        price: Number(editPrice),
        stock: Number(editStock),
      })
      .eq("id", editing.id);
    if (error) alert(error.message);
    else {
      setEditing(null);
      onChanged();
    }
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">Live inventory</p>
          <h1 className="text-2xl font-bold">Products</h1>
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
        >
          <Plus size={17} /> Add product
        </button>
      </div>
      {showAdd && (
        <form
          onSubmit={add}
          className="grid gap-3 rounded-2xl border bg-white p-5 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-900"
        >
          {allBranches && (
            <label className="text-sm text-slate-500">
              Branch
              <select
                required
                value={targetStoreId}
                onChange={(event) => setTargetStoreId(event.target.value)}
                className="mt-1 h-11 w-full rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
              >
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <input
            required
            placeholder="Product name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
          />
          <input
            required
            placeholder="Company / manufacturer"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            className="h-11 rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="flex gap-2">
            <input
              required
              placeholder="Batch number"
              value={batch}
              onChange={(e) => setBatch(e.target.value)}
              className="h-11 min-w-0 flex-1 rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
            />
            <ProductLabelScanner onDetected={handleLabelDetected} />
          </div>
          <label className="text-sm text-slate-500">
            Manufacturing date
            <input
              required
              type="date"
              value={manufacturingDate}
              onChange={(e) => setManufacturingDate(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border px-3 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <label className="text-sm text-slate-500">
            Expiry date
            <input
              required
              type="date"
              min={manufacturingDate}
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border px-3 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <select
            value={category}
            onChange={(e) => {
              const nextCategory = e.target.value as Product["category"];
              setCategory(nextCategory);
              setGstRate(nextCategory === "Medical" ? "5" : "18");
            }}
            className="h-11 rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="Medical">Medical</option>
            <option value="Fancy">Fancy</option>
          </select>
          {category === "Medical" && (
            <select
              value={scheduleType}
              onChange={(e) => setScheduleType(e.target.value as "H1" | "H" | "")}
              className="h-11 rounded-lg border px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              title="Regulatory Drug Schedule"
            >
              <option value="">None / OTC (Not Scheduled)</option>
              <option value="H">Schedule H (Prescription)</option>
              <option value="H1">Schedule H1 (Monitored Antibiotic)</option>
            </select>
          )}
          <input
            required
            min="0"
            max="100"
            step="0.01"
            type="number"
            placeholder="GST %"
            value={gstRate}
            onChange={(e) => setGstRate(e.target.value)}
            className="h-11 rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="flex gap-2">
            <input
              required
              placeholder="Barcode"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              className="h-11 min-w-0 flex-1 rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
            />
            <BarcodeScanner onDetected={setBarcode} />
          </div>
          <input
            required
            type="number"
            placeholder="Price"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="h-11 rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
          />
          <input
            required
            type="number"
            placeholder="Stock"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            className="h-11 rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
          />
          <button className="h-11 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white sm:col-span-2 lg:col-span-4 dark:bg-white dark:text-slate-900">
            Save product
          </button>
        </form>
      )}
      {editing && (
        <form
          onSubmit={update}
          className="grid gap-3 rounded-2xl border border-blue-200 bg-blue-50/50 p-5 sm:grid-cols-2 lg:grid-cols-4 dark:border-blue-900 dark:bg-blue-950/20"
        >
          <label className="text-sm text-slate-500">
            Product name
            <input
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <label className="text-sm text-slate-500">
            Barcode
            <input
              required
              value={editBarcode}
              onChange={(e) => setEditBarcode(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <label className="text-sm text-slate-500">
            Company
            <input
              value={editCompany}
              onChange={(e) => setEditCompany(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <label className="text-sm text-slate-500">
            Batch
            <input
              value={editBatch}
              onChange={(e) => setEditBatch(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <label className="text-sm text-slate-500">
            Manufacturing date
            <input
              required
              type="date"
              value={editManufacturingDate}
              onChange={(e) => setEditManufacturingDate(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <label className="text-sm text-slate-500">
            Expiry date
            <input
              required
              type="date"
              min={editManufacturingDate}
              value={editExpiryDate}
              onChange={(e) => setEditExpiryDate(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <select
            value={editCategory}
            onChange={(e) => {
              const value = e.target.value as Product["category"];
              setEditCategory(value);
              setEditGstRate(value === "Medical" ? "5" : "18");
            }}
            className="h-11 rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
          >
            <option>Medical</option>
            <option>Fancy</option>
          </select>
          {editCategory === "Medical" && (
            <label className="text-sm text-slate-500">
              Drug Schedule
              <select
                value={editScheduleType}
                onChange={(e) =>
                  setEditScheduleType(e.target.value as "H1" | "H" | "")
                }
                className="mt-1 h-11 w-full rounded-lg border px-3 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">None / OTC (Not Scheduled)</option>
                <option value="H">Schedule H (Prescription)</option>
                <option value="H1">Schedule H1 (Monitored Antibiotic)</option>
              </select>
            </label>
          )}
          <label className="text-sm text-slate-500">
            GST %
            <input
              required
              min="0"
              max="100"
              step="0.01"
              type="number"
              value={editGstRate}
              onChange={(e) => setEditGstRate(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <label className="text-sm text-slate-500">
            HSN code
            <input
              required
              value={editHsnCode}
              onChange={(e) => setEditHsnCode(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <label className="text-sm text-slate-500">
            Price
            <input
              required
              min="0"
              step="0.01"
              type="number"
              value={editPrice}
              onChange={(e) => setEditPrice(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <label className="text-sm text-slate-500">
            Stock
            <input
              required
              min="0"
              type="number"
              value={editStock}
              onChange={(e) => setEditStock(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <div className="flex items-end gap-2">
            <button className="h-11 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white">
              Save update
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="h-11 rounded-lg border px-4 text-sm font-semibold dark:border-slate-700"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/70 p-2 dark:bg-slate-900/60">
        <div className="relative min-w-56 flex-1">
          <Search className="absolute left-3 top-3 text-slate-400" size={17} />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name or barcode..."
            className="w-full rounded-xl bg-slate-100 py-2.5 pl-10 dark:bg-slate-800"
          />
        </div>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
        >
          <option value="">All categories</option>
          <option value="Medical">Medical</option>
          <option value="Fancy">Fancy</option>
        </select>
        <select
          aria-label="Filter by stock"
          value={stockFilter}
          onChange={(e) => {
            setStockFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
        >
          <option value="">All stock</option>
          <option value="low">Low stock (10 or less)</option>
          <option value="available">In stock (more than 10)</option>
        </select>
        {allBranches && (
          <select
            aria-label="Filter by branch"
            value={branchFilter}
            onChange={(e) => {
              setBranchFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl bg-slate-100 px-3 py-2.5 text-sm dark:bg-slate-800"
          >
            <option value="">All branches</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="overflow-auto rounded-2xl border bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50">
            <tr>
              {allBranches && <th className="p-4">Branch</th>}
              <th className="p-4">Product</th>
              <th className="p-4">Company / Batch</th>
              <th className="p-4">Manufacturing</th>
              <th className="p-4">Expiry</th>
              <th className="p-4">Category</th>
              <th className="p-4">Price</th>
              <th className="p-4">Stock</th>
              <th className="p-4">GST</th>
              <th className="p-4">Action</th>
            </tr>
          </thead>
          <tbody>
            {visibleProducts.map((p) => (
              <tr key={p.id} className="border-t dark:border-slate-800">
                {allBranches && (
                  <td className="p-4">{p.store_name || "Unknown branch"}</td>
                )}
                <td className="p-4">
                  <div className="flex items-center gap-1.5">
                    <b>{p.name}</b>
                    {p.schedule_type === "H1" && (
                      <span className="rounded bg-rose-100 px-1.5 py-0.2 text-[10px] font-bold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                        H1
                      </span>
                    )}
                    {p.schedule_type === "H" && (
                      <span className="rounded bg-blue-100 px-1.5 py-0.2 text-[10px] font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                        H
                      </span>
                    )}
                  </div>
                  <small className="block text-slate-500">{p.barcode}</small>
                </td>
                <td className="p-4">
                  <b>{p.company || "-"}</b>
                  <small className="block text-slate-500">
                    {p.batch || "-"}
                  </small>
                </td>
                <td className="p-4">{p.manufacturing_date || "-"}</td>
                <td className="p-4">{p.expiry_date || "-"}</td>
                <td className="p-4">{p.category}</td>
                <td className="p-4">{inr(p.price)}</td>
                <td
                  className={`p-4 ${p.stock <= 10 ? "font-bold text-red-600" : ""}`}
                >
                  {p.stock}
                </td>
                <td className="p-4">{p.gst_rate}%</td>
                <td className="p-4">
                  <button
                    onClick={() => {
                      setEditing(p);
                      setEditName(p.name);
                      setEditBarcode(p.barcode);
                      setEditCompany(p.company || "");
                      setEditBatch(p.batch || "");
                      setEditManufacturingDate(p.manufacturing_date || "");
                      setEditExpiryDate(p.expiry_date || "");
                      setEditCategory(p.category);
                      setEditScheduleType(p.schedule_type || "");
                      setEditGstRate(String(p.gst_rate));
                      setEditHsnCode(p.hsn_code);
                      setEditPrice(String(p.price));
                      setEditStock(String(p.stock));
                    }}
                    className="p-1 text-blue-600 hover:text-blue-800"
                    aria-label={`Update ${p.name}`}
                    title="Update product"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    onClick={() => void remove(p)}
                    className="ml-2 p-1 text-red-600 hover:text-red-800"
                    aria-label={`Delete ${p.name}`}
                    title="Delete product"
                  >
                    <Trash2 size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
        <span>
          Showing {list.length ? (currentPage - 1) * pageSize + 1 : 0}-
          {Math.min(currentPage * pageSize, list.length)} of {list.length}{" "}
          products
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2">
            Per page
            <span className="relative">
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="w-16 appearance-none rounded-lg border bg-white py-2 pl-3 pr-7 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="10">10</option>
                <option value="50">50</option>
                <option value="100">100</option>
              </select>
              <ChevronDown
                size={15}
                className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
              />
            </span>
          </label>
          <button
            disabled={currentPage === 1}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            className="rounded-lg border p-2 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700"
            aria-label="Previous products page"
          >
            <ChevronLeft size={17} />
          </button>
          <span className="min-w-20 text-center">
            Page {currentPage} of {pageCount}
          </span>
          <button
            disabled={currentPage === pageCount}
            onClick={() =>
              setPage((current) => Math.min(pageCount, current + 1))
            }
            className="rounded-lg border p-2 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700"
            aria-label="Next products page"
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}
