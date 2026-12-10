import { ButtonLink, CornerArrow } from "@/components/ui/primitives";

export default function NotFound() {
  return (
    <div className="relative">
      <div className="plasma-blob -top-20 right-[10%] h-[560px] w-[40%]" aria-hidden />
      <div className="relative mx-auto flex min-h-[70vh] max-w-[2560px] flex-col justify-center px-4 py-16 sm:px-8">
        <p className="label text-btc-ink">404 · no block at this height</p>
        <h1 className="font-display mt-6 text-[clamp(48px,9vw,168px)] leading-[0.9] text-fg">
          Never
          <br />
          etched
        </h1>
        <div className="mt-10 flex items-start gap-4">
          <CornerArrow className="mt-1 hidden sm:block" />
          <div>
            <p className="max-w-xl text-[19px] leading-7 font-medium text-fg-2">This page was never written to the chain. The markets and the launchpad are one click away.</p>
            <div className="mt-8 flex gap-3">
              <ButtonLink href="/markets" variant="primary">
                Explore Markets
              </ButtonLink>
              <ButtonLink href="/">Home</ButtonLink>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
