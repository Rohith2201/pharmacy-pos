"use client";

import { Products } from "@/app/products/products";
import { useApp } from "@/components/app-provider";

export default function ProductsPage() {
  const { profile, branches, products, allBranches, refresh } = useApp();
  return (
    <Products
      products={products}
      storeId={profile?.store_id}
      allBranches={allBranches}
      branches={branches}
      onChanged={() => void refresh()}
    />
  );
}
