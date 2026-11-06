 "use client";

import { FormEvent, useCallback, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { Product, inr } from "@/components/shared";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { ProductLabelScanner } from "@/components/product-label-scanner";

export
function Products({
  products,
  storeId,
  onChanged,
}: {
  products: Product[];
  storeId?: string;
  onChanged: () => void;
}) {
  const client = useMemo(() => createSupabaseBrowserClient(), []);
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [barcode, setBarcode] = useState("");
  const [company, setCompany] = useState("");
  const [batch, setBatch] = useState("");
  const [manufacturingDate, setManufacturingDate] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [category, setCategory] = useState<Product["category"]>("Medical");
  const [gstRate, setGstRate] = useState("5");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const handleLabelDetected = useCallback((result: { batch?: string; manufacturingDate?: string; expiryDate?: string }) => {
    if (result.batch) setBatch(result.batch);
    if (result.manufacturingDate) setManufacturingDate(result.manufacturingDate);
    if (result.expiryDate) setExpiryDate(result.expiryDate);
  }, []);
  const list = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.barcode.includes(search) ||
      p.company?.toLowerCase().includes(search.toLowerCase()) ||
      p.batch?.toLowerCase().includes(search.toLowerCase()),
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
    if (!storeId) {
      alert("Your account is not linked to a store yet.");
      return;
    }
    if (expiryDate < manufacturingDate) {
      alert("Expiry date must be on or after the manufacturing date.");
      return;
    }
    const { error } = await client.from("products").insert({
      store_id: storeId,
      name,
      barcode,
      company,
      batch,
      manufacturing_date: manufacturingDate,
      expiry_date: expiryDate,
      category,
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
      setGstRate("5");
      setPrice("");
      setStock("");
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
            <input required placeholder="Batch number" value={batch} onChange={(e) => setBatch(e.target.value)} className="h-11 min-w-0 flex-1 rounded-lg border px-3 dark:border-slate-700 dark:bg-slate-800" />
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
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-3 text-slate-400" size={17} />
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search name or barcode..."
          className="w-full rounded-xl border bg-white py-2.5 pl-10 dark:border-slate-700 dark:bg-slate-900"
        />
      </div>
      <div className="overflow-auto rounded-2xl border bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50">
            <tr>
              <th className="p-4">Product</th>
              <th className="p-4">Company / Batch</th>
              <th className="p-4">Manufacturing</th>
              <th className="p-4">Expiry</th>
              <th className="p-4">Category</th>
              <th className="p-4">Price</th>
              <th className="p-4">Stock</th>
              <th className="p-4">GST</th>
            </tr>
          </thead>
          <tbody>
            {visibleProducts.map((p) => (
              <tr key={p.id} className="border-t dark:border-slate-800">
                <td className="p-4">
                  <b>{p.name}</b>
                  <small className="block text-slate-500">{p.barcode}</small>
                </td>
                <td className="p-4">
                  <b>{p.company || "-"}</b>
                  <small className="block text-slate-500">{p.batch || "-"}</small>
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
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
        <span>
          Showing {list.length ? (currentPage - 1) * pageSize + 1 : 0}-
          {Math.min(currentPage * pageSize, list.length)} of {list.length} products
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
            onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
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
