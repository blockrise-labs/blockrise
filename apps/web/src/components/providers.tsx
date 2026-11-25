"use client";
import "@rainbow-me/rainbowkit/styles.css";
import { RainbowKitProvider, connectorsForWallets, darkTheme, lightTheme } from "@rainbow-me/rainbowkit";

type Theme = ReturnType<typeof darkTheme>;
import { braveWallet, coinbaseWallet, injectedWallet, rabbyWallet } from "@rainbow-me/rainbowkit/wallets";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { WagmiProvider, createConfig, http } from "wagmi";
import { NET } from "@/lib/network";

const connectors = connectorsForWallets(
  [{ groupName: "Browser wallets", wallets: [injectedWallet, rabbyWallet, coinbaseWallet, braveWallet] }],
  { appName: "Blockrise", projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID ?? "unused" },
);

// Browser RPC traffic goes through our allow-listed proxy so the upstream endpoint stays server-side.
export const wagmiConfig = createConfig({
  chains: [NET.chain],
  connectors,
  transports: { [NET.chain.id]: http("/api/rpc") } as Record<number, ReturnType<typeof http>>,
  ssr: true,
});

function brand(base: Theme, dark: boolean): Theme {
  return {
    ...base,
    colors: {
      ...base.colors,
      accentColor: dark ? "#D5C6B3" : "#1b1a18",
      accentColorForeground: dark ? "#0b0b0c" : "#f7f3ec",
      modalBackground: dark ? "#0c0f16" : "#ffffff",
      modalBorder: dark ? "rgba(238,240,245,0.08)" : "rgba(16,19,28,0.09)",
      profileForeground: dark ? "#0c0f16" : "#ffffff",
      closeButtonBackground: dark ? "#141823" : "#eef0f5",
      actionButtonSecondaryBackground: dark ? "#141823" : "#eef0f5",
      connectButtonBackground: dark ? "#141823" : "#eef0f5",
      generalBorder: dark ? "rgba(238,240,245,0.08)" : "rgba(16,19,28,0.09)",
      modalText: dark ? "#eef0f5" : "#10131c",
      modalTextSecondary: dark ? "#a3a9b8" : "#474f60",
    },
    fonts: { body: "var(--font-geist), ui-sans-serif, system-ui" },
    radii: { ...base.radii, modal: "16px", modalMobile: "16px", actionButton: "10px", connectButton: "10px", menuButton: "10px" },
    shadows: { ...base.shadows, dialog: "0 24px 64px rgba(0,0,0,0.45)" },
  };
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, refetchOnWindowFocus: false } } }));
  const [dark, setDark] = useState(true);
  useEffect(() => {
    setDark(document.documentElement.dataset.theme !== "light");
    const on = (e: Event) => setDark((e as CustomEvent).detail !== "light");
    window.addEventListener("br-theme", on);
    return () => window.removeEventListener("br-theme", on);
  }, []);
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={client}>
        <RainbowKitProvider theme={dark ? brand(darkTheme(), true) : brand(lightTheme(), false)} modalSize="compact" initialChain={NET.chain}>
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
