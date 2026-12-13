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
    JSON.stringify(v, function (k, x) {
      const raw = this[k]; // the value before toJSON: Decimal#toJSON goes exponential from 1e21, which BigInt rejects
      if (typeof x === "bigint") return x.toString();
      if (raw && typeof raw === "object" && typeof raw.toFixed === "function" && typeof raw.d === "object") return raw.toFixed(0);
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
