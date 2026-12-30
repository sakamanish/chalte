export type Nullable<T> = T | null;

export type Maybe<T> = T | null | undefined;

export type Prettify<T> = { [K in keyof T]: T[K] } & {};

export type ValueOf<T> = T[keyof T];
