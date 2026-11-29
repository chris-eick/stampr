const SHALLOW_BRAND = Symbol('stampr.shallow')

export type ShallowWrapper<T> = {
  readonly [SHALLOW_BRAND]: true
  readonly value: T
}

export const shallow = <T>(value: T): ShallowWrapper<T> => ({
  [SHALLOW_BRAND]: true,
  value
})

export const isShallow = (value: unknown): value is ShallowWrapper<unknown> =>
  value !== null &&
  typeof value === 'object' &&
  SHALLOW_BRAND in value &&
  (value as Record<symbol, unknown>)[SHALLOW_BRAND] === true
