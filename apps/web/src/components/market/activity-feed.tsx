"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { ActivityItem } from "@/lib/data";
import { fmtEth, fmtTokens, shortHash, timeAgo } from "@/lib/format";
import { NET } from "@/lib/network";
import { Meta, Panel, cx } from "../ui/primitives";

const TONE: Record<ActivityItem["kind"], string> = { buy: "text-pos", sell: "text-neg", launch: "text-btc-ink", graduate: "text-rh-ink" };

/** Live tape of every trade, new market and graduation, polled from the public API. */
export function ActivityFeed({ initial }: { initial: ActivityItem[] }) {
  const reduce = useReducedMotion();
  const { data } = useQuery({
    queryKey: ["v1-activity"],
    queryFn: async () => ((await (await fetch("/api/v1/activity?limit=24", { cache: "no-store" })).json()) as { items: ActivityItem[] }).items,
    initialData: initial,
    refetchInterval: 5000,
  });
  if (!data.length) return null;
  return (
    <Panel className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-5 py-3">
        <p className="flex items-center gap-2 text-[15px] text-fg">
          <span className="relative flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-pos/60" /><span className="relative size-2 rounded-full bg-pos" /></span>
          Live activity
        </p>
        <Meta>Trades · launches · graduations</Meta>
      </div>
      <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
        <AnimatePresence initial={false}>
          {data.map((it) => (
            <motion.li key={`${it.kind}:${it.tx}`} layout={!reduce} initial={reduce ? false : { opacity: 0, y: -8, backgroundColor: "rgba(247,147,26,0.10)" }} animate={{ opacity: 1, y: 0, backgroundColor: "rgba(0,0,0,0)" }} transition={{ duration: 0.5 }}>
              <div className="grid grid-cols-[70px_1fr_auto] items-center gap-3 px-5 py-2.5 font-mono text-xs">
                <span className={cx("capitalize", TONE[it.kind])}>{it.kind === "graduate" ? "Graduated" : it.kind === "launch" ? "New market" : it.kind}</span>
                <span className="min-w-0 truncate text-fg">
                  {it.token ? <Link href={`/markets/${it.token}`} className="hover:underline">{it.ticker}</Link> : it.ticker}
                  {it.wethAmount && <span className="num text-fg-2"> · {fmtEth(it.wethAmount)} WETH{it.tokenAmount ? ` · ${fmtTokens(it.tokenAmount)}` : ""}</span>}
                  {it.trader && <span className="text-fg-3"> · {shortHash(it.trader, 4)}</span>}
                </span>
                <a href={`${NET.explorer}/tx/${it.tx}`} target="_blank" rel="noreferrer" className="text-fg-3 hover:text-fg">{timeAgo(it.at)}</a>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </Panel>
  );
}
