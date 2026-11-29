const DERIVED_BRAND = Symbol('stampr.derived')

export type DerivedFn<TParent, TResult> = {
  readonly [DERIVED_BRAND]: true
  readonly fn: (ctx: { seq: number; fields: Readonly<TParent> }) => TResult
}

export const derived = <TParent, TResult>(
  fn: (ctx: { seq: number; fields: Readonly<TParent> }) => TResult
): DerivedFn<TParent, TResult> => ({
  [DERIVED_BRAND]: true,
  fn
})

export const isDerived = (value: unknown): value is DerivedFn<unknown, unknown> =>
  value !== null &&
  typeof value === 'object' &&
  DERIVED_BRAND in value &&
  (value as Record<symbol, unknown>)[DERIVED_BRAND] === true
