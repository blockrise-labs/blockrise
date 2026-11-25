"use client";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { ChevronDown, Wallet } from "lucide-react";
import { Button } from "./ui/primitives";

export function WalletButton({ size = "sm" }: { size?: "sm" | "md" | "lg" }) {
  return (
    <ConnectButton.Custom>
      {({ account, chain, mounted, openConnectModal, openAccountModal, openChainModal }) => {
        if (!mounted) return <Button size={size} variant="primary" aria-hidden className="invisible">Connect</Button>;
        if (!account) {
          return (
            <Button size={size} variant="primary" onClick={openConnectModal}>
              <Wallet className="size-4" strokeWidth={1.5} />
              Connect
            </Button>
          );
        }
        if (chain?.unsupported) {
          return (
            <Button size={size} variant="secondary" onClick={openChainModal} className="text-warn">
              Switch network
            </Button>
          );
        }
        return (
          <Button size={size} variant="secondary" onClick={openAccountModal} className="font-mono">
            <span className="size-1.5 rounded-full bg-rh" />
            {account.displayName}
            <ChevronDown className="size-3.5 text-fg-3" strokeWidth={1.5} />
          </Button>
        );
      }}
    </ConnectButton.Custom>
  );
}
