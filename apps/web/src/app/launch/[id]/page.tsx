import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LaunchTracker } from "@/components/launch/launch-tracker";
import { PageHead, Shell } from "@/components/page-head";
import { bitcoinTip } from "@/lib/chain-status";
import { launchById } from "@/lib/data";
import { NET } from "@/lib/network";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Launch tracker" };

export default async function LaunchTrackerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const launch = await launchById(id);
  if (!launch) notFound();
  return (
    <Shell>
      <PageHead crumb={`Launch · ${NET.btcNetwork}`} title={launch.spacedRune}>
        Every step settles on Bitcoin first, then on {NET.chain.name}. This page refreshes as blocks arrive.
      </PageHead>
      <LaunchTracker id={id} initial={{ launch, btcTip: await bitcoinTip() }} />
    </Shell>
  );
}
