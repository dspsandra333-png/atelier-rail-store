"use client";

import * as React from "react";
import Link from "next/link";
import { Download, FileText, PackageCheck, RotateCcw, Shield, Trash2 } from "lucide-react";
import { useStore } from "@/components/store-context";
import { mockExtrasRepo, mockOrderRepo, mockUserRepo } from "@/lib/data/mock-repos";
import { formatMinorCurrency } from "@/lib/money";
import { SITE_CONFIG } from "@/lib/site-config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Order, ReturnRequest } from "@/types/store";

function formatLocalTimestamp(utcIso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(utcIso));
  } catch {
    return utcIso;
  }
}

export function AccountView() {
  const { user, refreshUser, supabaseLive } = useStore();
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [returns, setReturns] = React.useState<ReturnRequest[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [invoiceOrder, setInvoiceOrder] = React.useState<Order | null>(null);
  const [returnOrder, setReturnOrder] = React.useState<Order | null>(null);
  const [returnReason, setReturnReason] = React.useState("");
  const [returnType, setReturnType] = React.useState<"return" | "exchange">("exchange");
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);

  const loadData = React.useCallback(
    async (userId: string) => {
      setLoading(true);
      if (supabaseLive) {
        const [ordRes, retRes] = await Promise.all([
          fetch("/api/orders", { cache: "no-store" }),
          fetch("/api/extras?kind=returns", { cache: "no-store" }),
        ]);
        const [ordJson, retJson] = (await Promise.all([ordRes.json(), retRes.json()])) as [
          { orders?: Order[] },
          { returns?: ReturnRequest[] },
        ];
        setOrders(ordJson.orders ?? []);
        setReturns(retJson.returns ?? []);
        setLoading(false);
        return;
      }
      const [ords, rets] = await Promise.all([
        mockOrderRepo.listForUser(userId),
        mockExtrasRepo.listReturns(userId),
      ]);
      setOrders(ords);
      setReturns(rets);
      setLoading(false);
    },
    [supabaseLive],
  );

  React.useEffect(() => {
    if (!user) return;
    let active = true;
    if (supabaseLive) {
      void Promise.all([
        fetch("/api/orders", { cache: "no-store" }).then((r) => r.json() as Promise<{ orders?: Order[] }>),
        fetch("/api/extras?kind=returns", { cache: "no-store" }).then(
          (r) => r.json() as Promise<{ returns?: ReturnRequest[] }>,
        ),
      ]).then(([ordJson, retJson]) => {
        if (!active) return;
        setOrders(ordJson.orders ?? []);
        setReturns(retJson.returns ?? []);
      });
      return () => {
        active = false;
      };
    }

    void Promise.all([
      mockOrderRepo.listForUser(user.id),
      mockExtrasRepo.listReturns(user.id),
    ]).then(([ords, rets]) => {
      if (!active) return;
      setOrders(ords);
      setReturns(rets);
    });
    return () => {
      active = false;
    };
  }, [supabaseLive, user]);

  if (!user) {
    return (
      <section className="mx-auto flex w-full max-w-md flex-col items-center px-4 py-20 text-center">
        <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          Buyer Account
        </p>
        <h1 className="mt-2 text-2xl font-medium tracking-tight">Sign in to view orders</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Your orders, GST invoices, tracking updates, return requests, and DPDP data controls appear here.
        </p>
        <Link
          href="/signin"
          className="mt-6 rounded-full bg-foreground px-6 py-2.5 text-xs font-medium text-background"
        >
          Go to Sign In
        </Link>
      </section>
    );
  }

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnOrder || returnReason.trim().length < 5) return;
    if (supabaseLive) {
      const res = await fetch("/api/extras", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "return",
          payload: {
            orderId: returnOrder.id,
            type: returnType,
            reason: returnReason.trim(),
          },
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setStatusMessage(json.error ?? "Could not submit return request.");
        return;
      }
      setReturnOrder(null);
      setReturnReason("");
      setStatusMessage("Return / exchange request submitted.");
      await loadData(user.id);
      return;
    }
    await mockExtrasRepo.createReturn({
      id: `ret-${Date.now()}`,
      orderId: returnOrder.id,
      orderNumber: returnOrder.orderNumber,
      userId: user.id,
      type: returnType,
      reason: returnReason.trim(),
      status: "requested",
      createdAtUtc: new Date().toISOString(),
    });
    await mockOrderRepo.transitionState(
      returnOrder.id,
      "return_requested",
      `Buyer requested ${returnType}: ${returnReason.trim()}`,
    );
    setReturnOrder(null);
    setReturnReason("");
    setStatusMessage("Return / exchange request submitted.");
    await loadData(user.id);
  };

  const handleDownloadData = () => {
    const payload = JSON.stringify({ user, orders, returns }, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `my-account-data-${user.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAccount = async () => {
    if (supabaseLive) {
      const res = await fetch("/api/auth/me", { method: "DELETE" });
      const json = (await res.json()) as { deleted?: boolean; error?: string };
      if (!res.ok || !json.deleted) {
        setStatusMessage(json.error ?? "Could not delete account.");
        return;
      }
      const supabase = createSupabaseBrowserClient();
      await supabase?.auth.signOut();
      await refreshUser();
      return;
    }
    const res = await mockUserRepo.deleteAccount(user.id);
    if (!res.deleted) {
      setStatusMessage(res.reason ?? "Could not delete account.");
      return;
    }
    await refreshUser();
  };

  const handleSignOut = async () => {
    if (supabaseLive) {
      const supabase = createSupabaseBrowserClient();
      await supabase?.auth.signOut();
      await refreshUser();
      return;
    }
    await mockUserRepo.signOut();
    await refreshUser();
  };

  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
            Account &amp; Orders · {supabaseLive ? "Verified Profile" : "DEMO MODE"}
          </p>
          <h1 className="mt-1 text-3xl font-medium tracking-tight">{user.name}</h1>
          <p className="text-xs text-muted-foreground">{user.email}</p>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="rounded-full border border-border bg-card px-4 py-2 text-xs font-medium hover:bg-muted"
        >
          Sign Out
        </button>
      </div>

      {statusMessage && (
        <div role="status" className="mt-5 rounded-2xl border border-border bg-card px-4 py-3 text-xs">
          {statusMessage}
        </div>
      )}

      {/* Orders */}
      <div className="mt-8 space-y-4">
        <h2 className="text-lg font-medium tracking-tight">Order History &amp; Tracking</h2>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading orders...</p>
        ) : orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No orders placed yet.</p>
        ) : (
          orders.map((ord) => (
            <article key={ord.id} className="rounded-2xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-sm font-medium">{ord.orderNumber}</p>
                  <p className="text-xs text-muted-foreground">
                    Placed {formatLocalTimestamp(ord.createdAtUtc)} ·{" "}
                    {formatMinorCurrency(ord.chargedTotalMinor, ord.chargedCurrency)} (
                    {ord.paymentMethod.replace(/_/g, " ")})
                  </p>
                </div>
                <span className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium uppercase tracking-[0.16em]">
                  {ord.state.replace(/_/g, " ")}
                </span>
              </div>

              <ul className="mt-4 space-y-1.5 border-t border-border/70 pt-3 text-xs">
                {ord.itemsSnapshot.map((item) => (
                  <li key={`${item.sku}-${item.size}`} className="flex justify-between">
                    <span>
                      {item.productName} ({item.size}, {item.colorName}) × {item.quantity}
                    </span>
                    <span className="font-medium">
                      {formatMinorCurrency(item.lineTotalPaise, "INR")}
                    </span>
                  </li>
                ))}
              </ul>

              {ord.trackingNumber && (
                <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <PackageCheck className="size-3.5 text-foreground" aria-hidden="true" />
                  <span>
                    Tracking ({ord.trackingCarrier}):{" "}
                    <strong className="font-mono text-foreground">{ord.trackingNumber}</strong>
                  </span>
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(ord)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium hover:bg-muted"
                >
                  <FileText className="size-3.5" aria-hidden="true" />
                  View GST Invoice
                </button>
                {ord.state === "delivered" && (
                  <button
                    type="button"
                    onClick={() => setReturnOrder(ord)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3.5 py-1.5 text-xs font-medium hover:bg-muted"
                  >
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    Request Return / Exchange
                  </button>
                )}
              </div>
            </article>
          ))
        )}
      </div>

      {/* Invoice Modal */}
      {invoiceOrder && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-6 text-xs shadow-lg">
            <div className="flex items-start justify-between border-b border-border pb-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
                  Tax Invoice (Demo Snapshot)
                </p>
                <h3 className="mt-1 text-lg font-medium text-foreground">
                  {invoiceOrder.invoiceNumber}
                </h3>
                <p className="text-muted-foreground">{SITE_CONFIG.legalEntityName}</p>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceOrder(null)}
                className="rounded-full border border-border px-3 py-1"
              >
                Close
              </button>
            </div>
            <div className="mt-4 space-y-2">
              <p>
                <strong>Bill / Ship To:</strong> {invoiceOrder.shippingAddressSnapshot.fullName},{" "}
                {invoiceOrder.shippingAddressSnapshot.line1},{" "}
                {invoiceOrder.shippingAddressSnapshot.city} —{" "}
                {invoiceOrder.shippingAddressSnapshot.postalCode} (
                {invoiceOrder.shippingAddressSnapshot.countryCode})
              </p>
              <div className="border-t border-border pt-3">
                {invoiceOrder.itemsSnapshot.map((item) => (
                  <div key={item.sku} className="flex justify-between py-1">
                    <span>
                      {item.productName} × {item.quantity} (GST {item.gstRatePercent}%)
                    </span>
                    <span>{formatMinorCurrency(item.lineTotalPaise, "INR")}</span>
                  </div>
                ))}
              </div>
              <div className="space-y-1 border-t border-border pt-3">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Incl. GST</span>
                  <span>{formatMinorCurrency(invoiceOrder.taxPaise, "INR")}</span>
                </div>
                <div className="flex justify-between font-medium text-foreground">
                  <span>Charged Total ({invoiceOrder.chargedCurrency})</span>
                  <span>
                    {formatMinorCurrency(
                      invoiceOrder.chargedTotalMinor,
                      invoiceOrder.chargedCurrency,
                    )}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Return Modal */}
      {returnOrder && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleReturnSubmit}
            className="w-full max-w-md space-y-4 rounded-3xl border border-border bg-card p-6 text-xs"
          >
            <h3 className="text-base font-medium">Return or Exchange · {returnOrder.orderNumber}</h3>
            <div className="flex gap-2">
              {(["exchange", "return"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setReturnType(t)}
                  className={`rounded-full px-4 py-1.5 capitalize ${
                    returnType === t
                      ? "bg-foreground text-background"
                      : "border border-border bg-background"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <textarea
              required
              minLength={5}
              rows={3}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Reason (e.g. Need one size larger)"
              className="w-full rounded-2xl border border-border bg-background p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturnOrder(null)}
                className="rounded-full border border-border px-4 py-1.5"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-foreground px-4 py-1.5 font-medium text-background"
              >
                Submit Request
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DPDP Privacy Controls */}
      <div className="mt-12 rounded-3xl border border-border bg-card p-6">
        <div className="flex items-center gap-2">
          <Shield className="size-4" aria-hidden="true" />
          <h2 className="text-base font-medium tracking-tight">DPDP Privacy &amp; Data Rights</h2>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Manage your consent preferences, export a JSON copy of your profile &amp; orders, or request account deletion.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleDownloadData}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2 text-xs font-medium hover:bg-muted"
          >
            <Download className="size-3.5" aria-hidden="true" />
            Download My Data (JSON)
          </button>
          <button
            type="button"
            onClick={() => void handleDeleteAccount()}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            Delete Demo Account
          </button>
        </div>
      </div>
    </section>
  );
}

