import { isDerived, type DerivedFn } from './derived.js'
import { deepFreeze } from './deep-freeze.js'
import { deepMerge } from './deep-merge.js'
import { StamprError } from './error.js'

type Schema<T> = {
  [K in keyof T]: T[K] | DerivedFn<T, T[K]>
}

type TraitDefinitions<T> = Record<string, Partial<Schema<T>>>

export class Factory<T extends object, TTraits extends string = never> {
  private readonly schema: Schema<T>
  private seq: number = 1
  private readonly traits: TraitDefinitions<T>
  private resolutionOrder: Array<keyof T> | null = null
  private deps: Map<keyof T, Set<keyof T>> | null = null
  private readonly builtObjects = new WeakMap<
    object,
    { seq: number; schema: Schema<T>; deps: Map<keyof T, Set<keyof T>>; order: Array<keyof T> }
  >()

  constructor(schema: Schema<T>, traits: TraitDefinitions<T> = {}) {
    this.schema = schema
    this.traits = traits
  }

  private getDeps(): Map<keyof T, Set<keyof T>> {
    if (this.deps) return this.deps

    const deps = new Map<keyof T, Set<keyof T>>()

    for (const key of Object.keys(this.schema) as Array<keyof T>) {
      const val = this.schema[key]
      if (isDerived(val)) {
        deps.set(key, this.probeDeps(val))
      }
    }

    this.deps = deps
    return deps
  }

  private topoSort(deps: Map<keyof T, Set<keyof T>>): Array<keyof T> {
    const order: Array<keyof T> = []
    const visited = new Set<keyof T>()
    const visiting = new Set<keyof T>()

    const visit = (key: keyof T, path: Array<keyof T>) => {
      if (visited.has(key)) return
      if (visiting.has(key)) {
        const cycleStart = path.indexOf(key)
        const cyclePath = [...path.slice(cycleStart), key].join(' -> ')
        throw new StamprError(`Circular dependency detected: ${cyclePath}`)
      }

      if (!deps.has(key)) return

      visiting.add(key)
      for (const dep of deps.get(key)!) {
        if (deps.has(dep)) {
          visit(dep, [...path, key])
        }
      }
      visiting.delete(key)
      visited.add(key)
      order.push(key)
    }

    for (const key of deps.keys()) {
      visit(key, [])
    }

    return order
  }

  private getResolutionOrder(): Array<keyof T> {
    if (this.resolutionOrder) return this.resolutionOrder

    this.resolutionOrder = this.topoSort(this.getDeps())
    return this.resolutionOrder
  }

  private probeDeps(derivedFn: DerivedFn<unknown, unknown>): Set<keyof T> {
    const accessed = new Set<keyof T>()

    const makeSentinel = (): unknown =>
      new Proxy(
        Object.assign(() => {}, {}),
        {
          get(_target, prop) {
            if (prop === Symbol.toPrimitive) return () => 0
            if (prop === Symbol.toStringTag) return 'SentinelProxy'
            return makeSentinel()
          },
          apply() {
            return makeSentinel()
          },
          has() {
            return true
          }
        }
      )

    const sentinel = new Proxy({} as Record<string, unknown>, {
      get(_target, prop) {
        if (typeof prop === 'string') {
          accessed.add(prop as keyof T)
        }
        return makeSentinel()
      }
    })

    try {
      derivedFn.fn({ seq: 0, fields: sentinel as Record<string, unknown> })
    } catch {
      // the derivation may throw when given sentinel values, but we only need the access pattern
    }

    return accessed
  }

  private resolveSchema(mergedSchema: Schema<T>, seq: number): T {
    const result: Record<string, unknown> = {}

    for (const key of Object.keys(mergedSchema) as Array<keyof T>) {
      const val = mergedSchema[key]
      if (!isDerived(val)) {
        result[key as string] = val
      }
    }

    const order = this.getResolutionOrder()

    for (const key of order) {
      const val = mergedSchema[key]
      if (isDerived(val)) {
        result[key as string] = val.fn({
          seq,
          fields: result as Record<string, unknown>
        })
      }
    }

    const extraDeps = new Map<keyof T, Set<keyof T>>()
    for (const key of Object.keys(mergedSchema) as Array<keyof T>) {
      if (isDerived(mergedSchema[key]) && !((key as string) in result)) {
        extraDeps.set(key, this.probeDeps(mergedSchema[key] as DerivedFn<unknown, unknown>))
      }
    }

    if (extraDeps.size > 0) {
      const extraOrder = this.topoSort(extraDeps)
      for (const key of extraOrder) {
        const val = mergedSchema[key] as DerivedFn<unknown, unknown>
        result[key as string] = val.fn({
          seq,
          fields: result as Record<string, unknown>
        })
      }
    }

    return result as T
  }

  withTraits<D extends Record<string, Partial<Schema<T>>>>(
    definitions: D
  ): Factory<T, TTraits | Extract<keyof D, string>> {
    return new Factory(this.schema, {
      ...this.traits,
      ...definitions
    }) as Factory<T, TTraits | Extract<keyof D, string>>
  }

  build(...args: Array<TTraits | Partial<Schema<T>>>): Readonly<T> {
    const seq = this.seq++
    let mergedSchema: Schema<T> = { ...this.schema }

    for (const arg of args) {
      if (typeof arg === 'string') {
        const trait = this.traits[arg]
        if (!trait) {
          throw new StamprError(`Unknown trait: "${arg}"`)
        }
        mergedSchema = deepMerge(mergedSchema, trait as Partial<Schema<T>>)
      } else {
        mergedSchema = deepMerge(mergedSchema, arg as Partial<Schema<T>>)
      }
    }

    const result = this.resolveSchema(mergedSchema, seq)
    const frozen = deepFreeze(result) as Readonly<T>

    const schemaDeps = new Map<keyof T, Set<keyof T>>()
    for (const key of Object.keys(mergedSchema) as Array<keyof T>) {
      if (isDerived(mergedSchema[key])) {
        schemaDeps.set(key, this.probeDeps(mergedSchema[key] as DerivedFn<unknown, unknown>))
      }
    }

    this.builtObjects.set(frozen, {
      seq,
      schema: mergedSchema,
      deps: schemaDeps,
      order: this.topoSort(schemaDeps)
    })
    return frozen
  }

  buildMany(count: number, ...args: Array<TTraits | Partial<Schema<T>>>): Readonly<T>[] {
    const results: Array<Readonly<T>> = []
    for (let i = 0; i < count; i++) {
      results.push(this.build(...args))
    }
    return results
  }

  update(obj: Readonly<T>, overrides: Partial<T>): Readonly<T> {
    const entry = this.builtObjects.get(obj)
    if (!entry) {
      throw new StamprError('Object was not built by this factory')
    }

    const { seq, schema, deps, order } = entry
    const merged = deepMerge(
      obj as Record<string, unknown>,
      overrides as Record<string, unknown>
    ) as T
    const overrideKeys = new Set(Object.keys(overrides) as Array<keyof T>)
    const affected = new Set<keyof T>(overrideKeys)

    for (const key of order) {
      if (overrideKeys.has(key) && !isDerived(overrides[key as keyof Partial<T>])) {
        continue
      }

      const fieldDeps = deps.get(key)
      if (!fieldDeps) continue

      let needsRederive = false
      for (const dep of fieldDeps) {
        if (affected.has(dep)) {
          needsRederive = true
          break
        }
      }

      if (needsRederive) {
        const derivedFn = schema[key]
        if (isDerived(derivedFn)) {
          ;(merged as Record<string, unknown>)[key as string] = derivedFn.fn({
            seq,
            fields: merged as Record<string, unknown>
          })
          affected.add(key)
        }
      }
    }

    const frozen = deepFreeze(merged) as Readonly<T>
    this.builtObjects.set(frozen, { seq, schema, deps, order })
    return frozen
  }

  resetSequence(): void {
    this.seq = 1
  }
}

export const factory = <T extends object>(schema: Schema<T>): Factory<T> => new Factory(schema)
