import type { Maybe } from "@chalte/types";

export function isDefined<T>(value: Maybe<T>): value is T {
  return value !== null && value !== undefined;
}

export function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${JSON.stringify(value)}`);
}
