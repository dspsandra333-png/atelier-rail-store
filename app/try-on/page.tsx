import * as React from "react";
import { TryOnStudio } from "@/components/tryon-studio";

export default function TryOnPage() {
  return (
    <React.Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-16 text-center text-sm text-muted-foreground">
          Loading virtual fitting room...
        </div>
      }
    >
      <TryOnStudio />
    </React.Suspense>
  );
}
