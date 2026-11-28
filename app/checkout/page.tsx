import * as React from "react";
import type { Metadata } from "next";
import { CheckoutView } from "@/components/checkout-view";

export const metadata: Metadata = {
  title: "Checkout · Demo Mode",
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-muted-foreground">
          Loading checkout...
        </div>
      }
    >
      <CheckoutView />
    </React.Suspense>
  );
}

