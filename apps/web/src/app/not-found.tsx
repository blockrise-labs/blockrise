import { ButtonLink } from "@/components/ui/primitives";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-[2560px] flex-col items-start justify-center px-4 sm:px-8">
      <p className="font-mono text-xs text-fg-3">404 · no block at this height</p>
      <h1 className="mt-3 text-[32px] font-medium tracking-[-0.02em] text-fg">This page was never etched</h1>
      <div className="mt-8 flex gap-3">
        <ButtonLink href="/markets" variant="primary">Explore Markets</ButtonLink>
        <ButtonLink href="/">Home</ButtonLink>
      </div>
    </div>
  );
}
