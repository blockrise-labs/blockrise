import type { ReactNode } from "react";
import { CornerArrow } from "./ui/primitives";
import { Scramble } from "./ui/scramble";

/** App-page header in the masthead voice: index line, giant chamfered title, lead beside a corner arrow, telemetry on the right. */
export function PageHead({ crumb, title, children, aside }: { crumb: string; title: ReactNode; children?: ReactNode; aside?: ReactNode }) {
  const [section, ...rest] = crumb.split(" · ");
  return (
    <div className="relative border-b border-line pb-10">
      <p className="label flex flex-wrap items-center gap-3">
        <span className="text-btc-ink">{section}</span>
        {rest.length > 0 && (
          <>
            <span className="h-px w-8 bg-line-2" />
            <span className="text-fg-3">{rest.join(" · ")}</span>
          </>
        )}
      </p>
      <h1 className="font-display mt-6 max-w-[22ch] text-[clamp(36px,5.4vw,100px)] leading-[0.94] text-fg">{typeof title === "string" ? <Scramble text={title} /> : title}</h1>
      <div className="mt-8 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
        {children && (
          <div className="flex max-w-3xl items-start gap-4">
            <CornerArrow className="mt-1 hidden shrink-0 sm:block" />
            <p className="text-[clamp(16px,1.35vw,21px)] leading-[1.45] font-medium tracking-[-0.01em] text-fg-2">{children}</p>
          </div>
        )}
        {aside}
      </div>
    </div>
  );
}

/** Page frame: ambient plasma behind the content, same gutters as the landing. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="relative">
      <div className="plasma-blob -top-40 -right-[12%] h-[620px] w-[46%]" aria-hidden />
      <div className="plasma-blob ember top-[30%] -left-[18%] h-[520px] w-[34%] opacity-70" aria-hidden />
      <div className="relative mx-auto max-w-[2560px] px-4 pt-12 pb-24 sm:px-8 lg:pt-16">{children}</div>
    </div>
  );
}
