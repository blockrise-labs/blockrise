export const log = (scope: string, msg: string, extra?: Record<string, unknown>) =>
  console.log(JSON.stringify({ t: new Date().toISOString(), scope, msg, ...extra }, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));
