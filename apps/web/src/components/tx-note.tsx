import type { TxMsg } from "./use-tx";
import { cx } from "./ui/primitives";
import { NET } from "@/lib/network";

export function TxNote({ msg }: { msg: TxMsg | null }) {
  if (!msg) return null;
  return (
    <p className={cx("mt-3 text-xs leading-5", msg.tone === "ok" ? "text-rh-ink" : "text-warn")} role="status">
      {msg.text}
      {msg.hash && (
        <>
          {" · "}
          <a className="underline underline-offset-4" href={`${NET.explorer}/tx/${msg.hash}`} target="_blank" rel="noreferrer">
            view tx
          </a>
        </>
      )}
    </p>
  );
}
