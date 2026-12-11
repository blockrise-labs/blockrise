import type { Metadata } from "next";
import { AccountView } from "@/components/account/account-view";
import { PageHead, Shell } from "@/components/page-head";
import { NET } from "@/lib/network";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <Shell>
      <PageHead crumb={`Account · ${NET.chain.name} + Bitcoin ${NET.btcNetwork}`} title="Your Blockrise">
        Holdings across every Rune curve, the markets you launched, creator fees ready to claim and each bridge leg with its txid.
      </PageHead>
      <div className="mt-8">
        <AccountView />
      </div>
    </Shell>
  );
}
