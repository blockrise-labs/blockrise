"use client";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** QR for a BIP21 payment URI, drawn as inline SVG on a white tile so wallets scan it in both themes. */
export function Qr({ value, size = 168 }: { value: string; size?: number }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    void QRCode.toString(value, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#05060a", light: "#ffffff" } }).then(setSvg);
  }, [value]);
  return <div className="overflow-hidden rounded-xl bg-white p-2" style={{ width: size, height: size }} aria-label="Payment QR code" dangerouslySetInnerHTML={{ __html: svg }} />;
}
