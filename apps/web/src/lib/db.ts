import "server-only";
import { getPrisma } from "@blockrise/db";
import { env } from "./env";

export function db() {
  env();
  return getPrisma();
}

/** Converts Prisma rows (Decimal, BigInt, Date) into plain JSON-safe values for client components. */
export function plain<T>(v: T): Plain<T> {
  return JSON.parse(
    JSON.stringify(v, (_k, x) => {
      if (typeof x === "bigint") return x.toString();
      if (x && typeof x === "object" && typeof x.toFixed === "function" && typeof x.d === "object") return x.toFixed(0);
      return x;
    }),
  );
}

type Prim = string | number | boolean | null | undefined;
export type Plain<T> = T extends Date
  ? string
  : T extends bigint
    ? string
    : T extends Prim
      ? T
      : T extends { toFixed: (n: number) => string }
        ? string
        : T extends Array<infer U>
          ? Plain<U>[]
          : T extends object
            ? { [K in keyof T]: Plain<T[K]> }
            : T;
