"use client";

import { useApp } from "@/components/app-provider";
import { AdminOnly } from "@/app/admin/admin-access";
import { inr } from "@/components/shared";

export default function AdminProductsPage() {
  const { products, profile } = useApp();
  return <AdminOnly><div className="space-y-5"><div><p className="text-sm font-medium text-emerald-600 dark:text-emerald-300">Active branch · {profile?.store_name}</p><h1 className="mt-1 text-2xl font-bold">Product supervision</h1></div><div className="overflow-auto rounded-2xl border border-emerald-200 bg-white shadow-sm dark:border-emerald-900 dark:bg-slate-900"><table className="w-full text-left text-sm"><thead className="bg-emerald-50 text-xs uppercase text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"><tr><th className="p-4">Product</th><th className="p-4">Category</th><th className="p-4">Price</th><th className="p-4">Stock</th></tr></thead><tbody>{products.map((product) => <tr key={product.id} className="border-t border-emerald-100 dark:border-slate-800"><td className="p-4"><b>{product.name}</b><small className="block text-slate-500">{product.company || product.barcode}</small></td><td className="p-4"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${product.category === "Medical" ? "bg-blue-100 text-blue-700" : "bg-fuchsia-100 text-fuchsia-700"}`}>{product.category}</span></td><td className="p-4">{inr(product.price)}</td><td className={`p-4 ${product.stock <= 10 ? "font-bold text-red-600" : "font-semibold text-emerald-600"}`}>{product.stock}</td></tr>)}</tbody></table></div></div></AdminOnly>;
}
