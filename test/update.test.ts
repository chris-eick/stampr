import { describe, it, expect } from 'vitest'
import { factory } from '../src/factory.js'
import { derived } from '../src/derived.js'
import { shallow } from '../src/shallow.js'
import { StamprError } from '../src/error.js'

type User = {
  name: string
  email: string
  age: number
}

describe('update', () => {
  it('returns new frozen object, original unchanged', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    })

    const original = userFactory.build()
    const updated = userFactory.update(original, { name: 'Bob' })

    expect(updated).not.toBe(original)
    expect(updated.name).toBe('Bob')
    expect(original.name).toBe('Alice')
    expect(() => {
      ;(updated as User).name = 'Charlie'
    }).toThrow()
  })

  it('re-derives derived fields whose deps changed', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: derived(({ fields }) => `${fields.name.toLowerCase()}@example.com`),
      age: 30
    })

    const original = userFactory.build()
    const updated = userFactory.update(original, { name: 'Bob' })

    expect(updated.name).toBe('Bob')
    expect(updated.email).toBe('bob@example.com')
  })

  it('cascading re-derivation (A depends on B depends on C, update C)', () => {
    type Chain = { base: number; doubled: number; quadrupled: number }

    const chainFactory = factory<Chain>({
      base: 1,
      doubled: derived(({ fields }) => fields.base * 2),
      quadrupled: derived(({ fields }) => fields.doubled * 2)
    })

    const original = chainFactory.build()

    expect(original.base).toBe(1)
    expect(original.doubled).toBe(2)
    expect(original.quadrupled).toBe(4)

    const updated = chainFactory.update(original, { base: 10 })

    expect(updated.base).toBe(10)
    expect(updated.doubled).toBe(20)
    expect(updated.quadrupled).toBe(40)
  })

  it('non-dependent derived fields are not re-derived', () => {
    let callCount = 0

    const userFactory = factory<User>({
      name: 'Alice',
      email: derived(() => {
        callCount++
        return 'static@example.com'
      }),
      age: 30
    })

    const original = userFactory.build()
    callCount = 0

    userFactory.update(original, { name: 'Bob' })

    expect(callCount).toBe(0)
  })

  it('seq-dependent derived fields keep original seq on re-derivation', () => {
    const userFactory = factory<User>({
      name: derived(({ seq }) => `User ${seq}`),
      email: derived(({ fields }) => `${fields.name.toLowerCase().replace(' ', '')}@example.com`),
      age: 30
    })

    userFactory.build()
    userFactory.build()
    const third = userFactory.build()

    expect(third.name).toBe('User 3')

    const updated = userFactory.update(third, { age: 99 })

    expect(updated.name).toBe('User 3')
    expect(updated.email).toBe('user3@example.com')
  })

  it('override a derived field directly (skips re-derivation for that field)', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: derived(({ fields }) => `${fields.name.toLowerCase()}@example.com`),
      age: 30
    })

    const original = userFactory.build()
    const updated = userFactory.update(original, { email: 'custom@example.com' })

    expect(updated.email).toBe('custom@example.com')
  })

  it('override a derived field that others depend on (downstream re-derives with override value)', () => {
    type Chain = { base: number; middle: number; derived: number }

    const chainFactory = factory<Chain>({
      base: 1,
      middle: derived(({ fields }) => fields.base * 10),
      derived: derived(({ fields }) => fields.middle + 1)
    })

    const original = chainFactory.build()

    expect(original.middle).toBe(10)
    expect(original.derived).toBe(11)

    const updated = chainFactory.update(original, { middle: 50 })

    expect(updated.middle).toBe(50)
    expect(updated.derived).toBe(51)
  })

  it('re-derives using trait derivation function, not base', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: derived(
        ({ fields }) => `${fields.name.toLowerCase()}@default.com`
      ),
      age: 30
    }).withTraits({
      work: {
        email: derived(
          ({ fields }) => `${fields.name.toLowerCase()}@work.com`
        )
      }
    })

    const user = userFactory.build('work')
    expect(user.email).toBe('alice@work.com')

    const updated = userFactory.update(user, { name: 'Bob' })
    expect(updated.email).toBe('bob@work.com')
  })

  it('throws StamprError when object was not built by this factory', () => {
    const factoryA = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    })

    const factoryB = factory<User>({
      name: 'Bob',
      email: 'bob@example.com',
      age: 25
    })

    const fromA = factoryA.build()

    expect(() => factoryB.update(fromA, { name: 'Charlie' })).toThrow(StamprError)
    expect(() => factoryB.update(fromA, { name: 'Charlie' })).toThrow(
      'Object was not built by this factory'
    )
  })

  it('shallow() works in .update() overrides', () => {
    type Profile = {
      name: string
      address: {
        street: string
        city: string
        state: string
      }
    }

    const profileFactory = factory<Profile>({
      name: 'Alice',
      address: {
        street: '123 Main St',
        city: 'Springfield',
        state: 'IL'
      }
    })

    const original = profileFactory.build()
    const updated = profileFactory.update(original, {
      address: shallow({ city: 'NYC' }) as unknown as Profile['address']
    })

    expect(updated.address).toEqual({ city: 'NYC' })
    expect(updated.address.street).toBeUndefined()
    expect(updated.address.state).toBeUndefined()
  })
})
