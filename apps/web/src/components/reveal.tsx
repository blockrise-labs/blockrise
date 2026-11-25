"use client";
import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";

/** One short rise when a section first enters the viewport; content is never hidden, so captures and no-JS readers see it. */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      // Same initial on server and client (the server can't read the preference); reduced motion just snaps.
      initial={{ y: 12 }}
      whileInView={{ y: 0 }}
      viewport={{ once: true, margin: "0px 0px -80px 0px" }}
      transition={reduce ? { duration: 0 } : { duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
