import { describe, it, expect } from 'vitest'
import { factory } from '../src/factory.js'
import { derived } from '../src/derived.js'
import { StamprError } from '../src/error.js'

type User = {
  name: string
  email: string
  age: number
}

describe('Traits and Build Args', () => {
  it('single trait applies its fields', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    }).withTraits({
      admin: { name: 'Admin', email: 'admin@example.com' }
    })

    const user = userFactory.build('admin')

    expect(user.name).toBe('Admin')
    expect(user.email).toBe('admin@example.com')
    expect(user.age).toBe(30)
  })

  it('multiple traits compose left-to-right (later wins on conflict)', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    }).withTraits({
      admin: { name: 'Admin', age: 40 },
      senior: { name: 'Senior', age: 50 }
    })

    const user = userFactory.build('admin', 'senior')

    expect(user.name).toBe('Senior')
    expect(user.age).toBe(50)
    expect(user.email).toBe('alice@example.com')
  })

  it('trait with derived fields', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    }).withTraits({
      sequenced: {
        name: derived(({ seq }) => `User ${seq}`),
        email: derived(
          ({ fields }) => `${fields.name.toLowerCase().replace(' ', '')}@example.com`
        )
      }
    })

    const user = userFactory.build('sequenced')

    expect(user.name).toBe('User 1')
    expect(user.email).toBe('user1@example.com')
  })

  it('interleaved traits and overrides apply left-to-right', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    }).withTraits({
      admin: { name: 'Admin' }
    })

    const user = userFactory.build('admin', { email: 'custom@example.com' })

    expect(user.name).toBe('Admin')
    expect(user.email).toBe('custom@example.com')
    expect(user.age).toBe(30)
  })

  it('trait, then override, then another trait (last trait wins on conflict with override)', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    }).withTraits({
      admin: { name: 'Admin', age: 40 },
      young: { age: 20 }
    })

    const user = userFactory.build('admin', { age: 99 }, 'young')

    expect(user.name).toBe('Admin')
    expect(user.age).toBe(20)
  })

  it('unknown trait name throws StamprError at runtime', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    })

    // @ts-expect-error no traits defined, string args are a type error
    expect(() => userFactory.build('nonexistent')).toThrow(StamprError)
    // @ts-expect-error no traits defined, string args are a type error
    expect(() => userFactory.build('nonexistent')).toThrow(/Unknown trait: "nonexistent"/)
  })

  it('chaining multiple withTraits() accumulates traits', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    })
      .withTraits({ admin: { name: 'Admin' } })
      .withTraits({ young: { age: 20 } })

    const user = userFactory.build('admin', 'young')

    expect(user.name).toBe('Admin')
    expect(user.age).toBe(20)
  })

  it('withTraits returns a new factory with independent seq', () => {
    const base = factory<User>({
      name: derived(({ seq }) => `User ${seq}`),
      email: 'test@example.com',
      age: 30
    })

    const withAdmin = base.withTraits({ admin: { age: 40 } })

    const baseUser = base.build()
    const traitUser = withAdmin.build('admin')

    expect(baseUser.name).toBe('User 1')
    expect(traitUser.name).toBe('User 1')
  })
})
