import type { Metadata } from "next";
import { AccountView } from "@/components/account-view";

export const metadata: Metadata = {
  title: "Account & Orders · Demo Mode",
  robots: { index: false, follow: false },
};

export default function AccountOrdersPage() {
  return <AccountView />;
}
