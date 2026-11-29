"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/app-provider";
import { useRecordsPagination } from "@/components/records-pagination";
import { RecordsFilterBar } from "@/components/records-filter-bar";

type StaffMember = {
  user_id: string;
  display_name: string | null;
  store_id: string;
  store_name: string;
  contact_email: string | null;
  phone_number: string | null;
  address: string | null;
};

export default function TeamPage() {
  const { client, profile, branches } = useApp();
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!client || profile?.role !== "owner") return;
    let active = true;
    setError("");
    setLoading(true);
    void client
      .rpc("owner_team_members")
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) setError(queryError.message);
        else setStaff((data || []) as StaffMember[]);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [client, profile?.role]);

  const visibleStaff = staff.filter(
    (member) =>
      (!branchFilter || member.store_id === branchFilter) &&
      `${member.display_name || ""} ${member.contact_email || ""} ${member.phone_number || ""} ${member.address || ""} ${member.store_name}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const { pageItems: pagedStaff, pagination } =
    useRecordsPagination(visibleStaff);

  if (profile?.role !== "owner")
    return (
      <p className="rounded-2xl bg-white p-6 text-sm text-slate-500 dark:bg-slate-900">
        Owner access required to view the team directory.
      </p>
    );

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-slate-500">Staff across your branches</p>
        <h1 className="mt-1 text-2xl font-bold">Team</h1>
      </div>
      <RecordsFilterBar
        fields={[
          {
            key: "search",
            type: "search",
            placeholder: "Search name, branch, or contact details...",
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
        ]}
        values={{ search, branchFilter }}
        onChange={(key, value) => {
          if (key === "search") setSearch(value);
          if (key === "branchFilter") setBranchFilter(value);
        }}
        onClear={() => {
          setSearch("");
          setBranchFilter("");
        }}
      />
      {error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}
      <div className="overflow-auto rounded-2xl border bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-950">
            <tr>
              <th className="p-4">Staff member</th>
              <th className="p-4">Branch</th>
              <th className="p-4">Email</th>
              <th className="p-4">Phone</th>
              <th className="p-4">Address</th>
            </tr>
          </thead>
          <tbody>
            {pagedStaff.map((member) => (
              <tr
                key={member.user_id}
                className="border-t align-top dark:border-slate-800"
              >
                <td className="p-4 font-medium">
                  {member.display_name || "Unnamed user"}
                </td>
                <td className="p-4">{member.store_name || "Unknown branch"}</td>
                <td className="p-4">
                  {member.contact_email || (
                    <span className="text-amber-600">Not provided</span>
                  )}
                </td>
                <td className="p-4">
                  {member.phone_number || (
                    <span className="text-amber-600">Not provided</span>
                  )}
                </td>
                <td className="max-w-64 p-4 text-slate-500">
                  {member.address || "Not provided"}
                </td>
              </tr>
            ))}
            {!loading && !error && !visibleStaff.length && (
              <tr>
                <td className="p-6 text-slate-500" colSpan={5}>
                  {staff.length
                    ? "No staff match these filters."
                    : "No staff are assigned to your branches yet."}
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td className="p-6 text-slate-500" colSpan={5}>
                  Loading staff...
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {!loading && visibleStaff.length > 0 && pagination}
    </div>
  );
}
