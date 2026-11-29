"use client";

import { FormEvent, useEffect, useState } from "react";
import { Pencil, Trash2, X } from "lucide-react";
import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";
import { Product, inr } from "@/components/shared";
import { useRecordsPagination } from "@/components/records-pagination";
import { RecordsFilterBar } from "@/components/records-filter-bar";

type AdminProduct = Product & { store_id: string; store_name: string };

export default function AdminProductsPage() {
  const { client, branches, profile, notify, updateNotification } = useApp();
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [branchFilter, setBranchFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [stockFilter, setStockFilter] = useState("");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [editPrice, setEditPrice] = useState("");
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
  const [editStock, setEditStock] = useState("");
  const [editScheduleType, setEditScheduleType] = useState<"H1" | "H" | "">("");
  const [addBranch, setAddBranch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    if (!client || profile?.role !== "admin") return;
    const { data, error: queryError } = await client
      .from("products")
      .select("*,store_id,stores(name)")
      .eq("active", true)
      .order("name");
    if (queryError) {
      setError(queryError.message);
      return;
    }
    setProducts(
      (data || []).map((product) => ({
        ...product,
        store_name:
          (Array.isArray(product.stores) ? product.stores[0] : product.stores)
            ?.name || "Unknown branch",
      })) as AdminProduct[],
    );
  }

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void load();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [client, profile?.role]);

  const matchingProducts = products.filter(
    (product) =>
      (!branchFilter || product.store_id === branchFilter) &&
      (!categoryFilter || product.category === categoryFilter) &&
      (!stockFilter ||
        (stockFilter === "low" ? product.stock <= 10 : product.stock > 10)) &&
      `${product.name} ${product.company || ""} ${product.barcode} ${product.batch || ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const { pageItems: pagedProducts, pagination } =
    useRecordsPagination(matchingProducts);
  const selectedProduct = products.find((product) => product.id === selectedId);

  function chooseProduct(name: string) {
    const first = products.find((product) => product.name === name);
    setSelectedId(first?.id || "");
    setEditName(first?.name || "");
    setEditPrice(first ? String(first.price) : "");
    setEditScheduleType(first?.schedule_type || "");
  }

  async function remove(product: AdminProduct) {
    if (
      !client ||
      !window.confirm(`Remove ${product.name} from ${product.store_name}?`)
    )
      return;
    const notificationId = notify({ type: "loading", title: "Removing product", message: `Archiving ${product.name}…` });
    const { error: deleteError } = await client
      .from("products")
      .update({ active: false })
      .eq("id", product.id);
    if (deleteError) {
      setError(deleteError.message);
      updateNotification(notificationId, { type: "error", title: "Product not removed", message: deleteError.message });
    }
    else {
      setMessage("Product removed.");
      updateNotification(notificationId, { type: "success", title: "Product removed", message: `${product.name} was archived.` });
      if (selectedId === product.id) setSelectedId("");
      await load();
    }
  }

  async function adjustStock(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    const delta = Number(quantity);
    if (
      !client ||
      !selectedProduct ||
      !Number.isInteger(delta) ||
      delta === 0 ||
      reason.trim().length < 3
    ) {
      setError("Select a product and enter a non-zero quantity with a reason.");
      return;
    }
    const notificationId = notify({ type: "loading", title: "Adjusting stock", message: "Recording the inventory change…" });
    const { error: rpcError } = await client.rpc("admin_adjust_stock", {
      target_product_id: selectedProduct.id,
      quantity_change_input: delta,
      reason_input: reason,
    });
    if (rpcError) {
      setError(rpcError.message);
      updateNotification(notificationId, { type: "error", title: "Stock adjustment failed", message: rpcError.message });
    }
    else {
      setMessage("Stock adjusted successfully.");
      updateNotification(notificationId, { type: "success", title: "Stock adjusted", message: "The inventory movement was recorded." });
      setQuantity("");
      setReason("");
      await load();
    }
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (
      !client ||
      !selectedProduct ||
      !editName.trim() ||
      Number(editPrice) < 0
    ) {
      setError("Choose a product and enter valid details.");
      return;
    }

    if (editExpiryDate < editManufacturingDate || Number(editStock) < 0) {
      setError("Check the dates and stock value.");
      return;
    }
    const notificationId = notify({ type: "loading", title: "Updating product", message: "Saving product changes…" });
    const { error: updateError } = await client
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
      .eq("id", selectedProduct.id);
    if (updateError) {
      setError(updateError.message);
      updateNotification(notificationId, { type: "error", title: "Product not updated", message: updateError.message });
    }
    else {
      setMessage("Product details updated.");
      updateNotification(notificationId, { type: "success", title: "Product updated", message: `${editName} was saved.` });
      await load();
      chooseProduct(editName.trim());
    }
  }

  async function addProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    const form = new FormData(event.currentTarget);
    if (!client || !addBranch) {
      setError("Choose a branch before adding a product.");
      return;
    }
    const notificationId = notify({ type: "loading", title: "Adding product", message: "Saving product to the selected branch…" });
    const { error: insertError } = await client.from("products").insert({
      store_id: addBranch,
      name: String(form.get("name") || "").trim(),
      barcode: String(form.get("barcode") || "").trim(),
      company: String(form.get("company") || "").trim(),
      batch: String(form.get("batch") || "").trim(),
      manufacturing_date: String(form.get("manufacturing_date") || ""),
      expiry_date: String(form.get("expiry_date") || ""),
      category: String(form.get("category") || "Medical"),
      schedule_type: String(form.get("schedule_type") || "") || null,
      hsn_code: "30049099",
      gst_rate: Number(form.get("category") === "Fancy" ? 18 : 5),
      price: Number(form.get("price") || 0),
      stock: Number(form.get("stock") || 0),
      low_stock_threshold: 5,
    });
    if (insertError) {
      setError(insertError.message);
      updateNotification(notificationId, { type: "error", title: "Product not added", message: insertError.message });
    }
    else {
      setMessage("Product added to the selected branch.");
      updateNotification(notificationId, { type: "success", title: "Product added", message: "Product is now available in the selected branch." });
      event.currentTarget.reset();
      await load();
    }
  }

  if (!profile || profile.role !== "admin")
    return (
      <AdminOnly>
        <div />
      </AdminOnly>
    );

  return (
    <AdminOnly>
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-emerald-600 dark:text-emerald-300">
              All branches
            </p>
            <h1 className="mt-1 text-2xl font-bold">Product supervision</h1>
            <p className="mt-1 text-sm text-slate-500">
              View all products or choose one product to compare its
              availability across every branch.
            </p>
          </div>
          <button
            onClick={() => setShowAdd((value) => !value)}
            className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            {showAdd ? "Close add product" : "Add product"}
          </button>
        </div>
        <RecordsFilterBar
          fields={[
            {
              key: "search",
              type: "search",
              placeholder: "Search products...",
            },
            {
              key: "branchFilter",
              type: "select",
              label: "Branch",
              emptyOption: "All branches",
              options: branches.map((branch) => ({
                value: branch.id,
                label: branch.name,
              })),
            },
            {
              key: "categoryFilter",
              type: "select",
              label: "Category",
              emptyOption: "All categories",
              options: [
                { value: "Medical", label: "Medical" },
                { value: "Fancy", label: "Fancy" },
              ],
            },
            {
              key: "stockFilter",
              type: "select",
              label: "Stock level",
              emptyOption: "All stock",
              options: [
                { value: "low", label: "Low stock (10 or less)" },
                { value: "available", label: "In stock (more than 10)" },
              ],
            },
          ]}
          values={{ search, branchFilter, categoryFilter, stockFilter }}
          onChange={(key, value) => {
            if (key === "search") setSearch(value);
            if (key === "branchFilter") setBranchFilter(value);
            if (key === "categoryFilter") setCategoryFilter(value);
            if (key === "stockFilter") setStockFilter(value);
          }}
          onClear={() => {
            setSearch("");
            setBranchFilter("");
            setCategoryFilter("");
            setStockFilter("");
          }}
        />
        {showAdd && (
          <form
            onSubmit={addProduct}
            className="grid gap-3 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/50 p-5 dark:border-emerald-900 dark:bg-emerald-950/20"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Add product to a branch</h2>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-white dark:hover:bg-slate-800"
                aria-label="Close add product form"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>
            <select
              required
              value={addBranch}
              onChange={(event) => setAddBranch(event.target.value)}
              className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">Select branch</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                required
                name="name"
                placeholder="Product name"
                className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                required
                name="barcode"
                placeholder="Barcode"
                className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                name="company"
                placeholder="Company"
                className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                name="batch"
                placeholder="Batch"
                className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                required
                name="manufacturing_date"
                type="date"
                className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                required
                name="expiry_date"
                type="date"
                className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
              />
              <select
                name="category"
                className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
              >
                <option>Medical</option>
                <option>Fancy</option>
              </select>
              <select
                name="schedule_type"
                className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                title="Drug Schedule"
              >
                <option value="">None / OTC (Not Scheduled)</option>
                <option value="H">Schedule H (Rx)</option>
                <option value="H1">Schedule H1 (Antibiotic)</option>
              </select>
              <input
                required
                name="price"
                type="number"
                min="0"
                step="0.01"
                placeholder="Price"
                className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                required
                name="stock"
                type="number"
                min="0"
                placeholder="Opening stock"
                className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <button className="w-fit rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white dark:bg-white dark:text-slate-900">
              Add product
            </button>
          </form>
        )}
        {selectedProduct && (
          <div className="grid gap-5 lg:grid-cols-2">
            <form
              onSubmit={adjustStock}
              className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <h2 className="font-semibold">
                Adjust stock · {selectedProduct.store_name}
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <input
                  required
                  type="number"
                  step="1"
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  placeholder="Change (+/-)"
                  className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  required
                  minLength={3}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Reason"
                  className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <button className="mt-3 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">
                Adjust stock
              </button>
            </form>
            <form
              onSubmit={saveEdit}
              className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-semibold">Edit product details</h2>
                <button
                  type="button"
                  onClick={() => setSelectedId("")}
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Close product update form"
                  title="Close"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <input
                  required
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  placeholder="Product name"
                  className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  required
                  value={editBarcode}
                  onChange={(event) => setEditBarcode(event.target.value)}
                  placeholder="Barcode"
                  className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  value={editCompany}
                  onChange={(event) => setEditCompany(event.target.value)}
                  placeholder="Company"
                  className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  value={editBatch}
                  onChange={(event) => setEditBatch(event.target.value)}
                  placeholder="Batch"
                  className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  required
                  type="date"
                  value={editManufacturingDate}
                  onChange={(event) =>
                    setEditManufacturingDate(event.target.value)
                  }
                  className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  required
                  type="date"
                  min={editManufacturingDate}
                  value={editExpiryDate}
                  onChange={(event) => setEditExpiryDate(event.target.value)}
                  className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
                <select
                  value={editCategory}
                  onChange={(event) => {
                    const value = event.target.value as Product["category"];
                    setEditCategory(value);
                    setEditGstRate(value === "Medical" ? "5" : "18");
                  }}
                  className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option>Medical</option>
                  <option>Fancy</option>
                </select>
                {editCategory === "Medical" && (
                  <select
                    value={editScheduleType}
                    onChange={(event) =>
                      setEditScheduleType(event.target.value as "H1" | "H" | "")
                    }
                    className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                    title="Drug Schedule"
                  >
                    <option value="">None / OTC (Not Scheduled)</option>
                    <option value="H">Schedule H (Rx)</option>
                    <option value="H1">Schedule H1 (Antibiotic)</option>
                  </select>
                )}
                <input
                  required
                  min="0"
                  max="100"
                  step="0.01"
                  type="number"
                  value={editGstRate}
                  onChange={(event) => setEditGstRate(event.target.value)}
                  placeholder="GST %"
                  className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  required
                  value={editHsnCode}
                  onChange={(event) => setEditHsnCode(event.target.value)}
                  placeholder="HSN code"
                  className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  required
                  min="0"
                  step="0.01"
                  type="number"
                  value={editPrice}
                  onChange={(event) => setEditPrice(event.target.value)}
                  placeholder="Price"
                  className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  required
                  min="0"
                  type="number"
                  value={editStock}
                  onChange={(event) => setEditStock(event.target.value)}
                  placeholder="Stock"
                  className="rounded-lg border px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <button className="mt-3 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white">
                Save changes
              </button>
            </form>
          </div>
        )}
        <div className="overflow-auto rounded-2xl border border-emerald-200 bg-white shadow-sm dark:border-emerald-900 dark:bg-slate-900">
          <table className="w-full text-left text-sm">
            <thead className="bg-emerald-50 text-xs uppercase text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
              <tr>
                <th className="p-4">Branch</th>
                <th className="p-4">Product</th>
                <th className="p-4">Category</th>
                <th className="p-4">Price</th>
                <th className="p-4">Stock</th>
                <th className="p-4">Action</th>
              </tr>
            </thead>
            <tbody>
              {pagedProducts.map((product) => (
                <tr
                  key={product.id}
                  className="border-t border-emerald-100 dark:border-slate-800"
                >
                  <td className="p-4 font-semibold">{product.store_name}</td>
                  <td className="p-4">
                    <div className="flex items-center gap-1.5">
                      <span>{product.name}</span>
                      {product.schedule_type === "H1" && (
                        <span className="rounded bg-rose-100 px-1.5 py-0.2 text-[10px] font-bold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          H1
                        </span>
                      )}
                      {product.schedule_type === "H" && (
                        <span className="rounded bg-blue-100 px-1.5 py-0.2 text-[10px] font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                          H
                        </span>
                      )}
                    </div>
                    <small className="block text-slate-500">
                      {product.company || product.barcode}
                    </small>
                  </td>
                  <td className="p-4">{product.category}</td>
                  <td className="p-4">{inr(product.price)}</td>
                  <td
                    className={`p-4 font-semibold ${product.stock <= 10 ? "text-red-600" : "text-emerald-600"}`}
                  >
                    {product.stock}
                  </td>
                  <td className="p-4">
                    <button
                      onClick={() => {
                        setSelectedId(product.id);
                        setEditName(product.name);
                        setEditBarcode(product.barcode);
                        setEditCompany(product.company || "");
                        setEditBatch(product.batch || "");
                        setEditManufacturingDate(
                          product.manufacturing_date || "",
                        );
                        setEditExpiryDate(product.expiry_date || "");
                        setEditCategory(product.category);
                        setEditScheduleType(product.schedule_type || "");
                        setEditGstRate(String(product.gst_rate));
                        setEditHsnCode(product.hsn_code);
                        setEditPrice(String(product.price));
                        setEditStock(String(product.stock));
                      }}
                      className="p-1 text-emerald-600 hover:text-emerald-800"
                      aria-label={`Update ${product.name}`}
                      title="Update product"
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      onClick={() => void remove(product)}
                      className="ml-2 p-1 text-red-600 hover:text-red-800"
                      aria-label={`Delete ${product.name}`}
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
        {matchingProducts.length > 0 && pagination}
        {(message || error) && (
          <p
            className={`rounded-xl p-3 text-sm ${error ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}
          >
            {error || message}
          </p>
        )}
      </div>
    </AdminOnly>
  );
}
