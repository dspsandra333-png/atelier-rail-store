import * as React from "react";
import { CatalogueView } from "@/components/catalogue-view";

export default function ShopPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-muted-foreground">
          Loading catalogue...
        </div>
      }
    >
      <CatalogueView />
    </React.Suspense>
  );
}
