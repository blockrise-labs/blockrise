import type { ReactNode } from "react";

/** App-page header: mono breadcrumb, title, one-line purpose and optional right-side telemetry. */
export function PageHead({ crumb, title, children, aside }: { crumb: string; title: ReactNode; children?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-col justify-between gap-6 border-b border-line pb-8 lg:flex-row lg:items-end">
      <div className="max-w-2xl">
        <p className="font-mono text-xs text-fg-3">{crumb}</p>
        <h1 className="mt-3 text-[32px] leading-[1.1] font-medium tracking-[-0.02em] text-fg sm:text-[40px]">{title}</h1>
        {children && <p className="mt-3 text-[15px] leading-6 text-fg-2">{children}</p>}
      </div>
      {aside}
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-[2560px] px-4 pt-10 pb-24 sm:px-8">{children}</div>;
}
