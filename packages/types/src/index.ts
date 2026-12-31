export type Nullable<T> = T | null;

export type Maybe<T> = T | null | undefined;

export type Prettify<T> = { [K in keyof T]: T[K] } & {};

export type ValueOf<T> = T[keyof T];

export type { LocationSelection, LocationSource, PlaceLocation } from "./location";
export type { RidePlace, RideRecord, RideStatus } from "./ride";
