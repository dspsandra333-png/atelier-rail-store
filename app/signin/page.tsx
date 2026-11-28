import * as React from "react";
import type { Metadata } from "next";
import { SignInView } from "@/components/signin-view";

export const metadata: Metadata = {
  title: "Sign In",
  robots: { index: false, follow: false },
};

export default function SignInPage() {
  return (
    <React.Suspense fallback={<div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-muted-foreground">Loading sign-in...</div>}>
      <SignInView />
    </React.Suspense>
  );
}
