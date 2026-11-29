import { describe, it, expect } from 'vitest'
import { factory } from '../src/factory.js'
import { derived } from '../src/derived.js'
import { StamprError } from '../src/error.js'

type User = {
  name: string
  email: string
  age: number
}

describe('Derived Fields', () => {
  it('derived with seq increments across builds', () => {
    const userFactory = factory<User>({
      name: derived(({ seq }) => `User ${seq}`),
      email: 'test@example.com',
      age: 30
    })

    const user1 = userFactory.build()
    const user2 = userFactory.build()
    const user3 = userFactory.build()

    expect(user1.name).toBe('User 1')
    expect(user2.name).toBe('User 2')
    expect(user3.name).toBe('User 3')
  })

  it('derived with fields derives from a static field', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: derived(({ fields }) => `${fields.name.toLowerCase()}@example.com`),
      age: 30
    })

    const user = userFactory.build()

    expect(user.email).toBe('alice@example.com')
  })

  it('derived derives from another derived field (chaining)', () => {
    const userFactory = factory<User>({
      name: derived(({ seq }) => `User ${seq}`),
      email: derived(({ fields }) => `${fields.name.toLowerCase().replace(' ', '')}@example.com`),
      age: 30
    })

    const user = userFactory.build()

    expect(user.name).toBe('User 1')
    expect(user.email).toBe('user1@example.com')
  })

  it('derived accessing seq and fields together', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: derived(({ seq, fields }) => `${fields.name.toLowerCase()}.${seq}@example.com`),
      age: 30
    })

    const user1 = userFactory.build()
    const user2 = userFactory.build()

    expect(user1.email).toBe('alice.1@example.com')
    expect(user2.email).toBe('alice.2@example.com')
  })

  it('declaration order does not affect resolution', () => {
    const userFactory = factory<User>({
      email: derived(({ fields }) => `${fields.name.toLowerCase()}@example.com`),
      name: derived(({ seq }) => `User${seq}`),
      age: 30
    })

    const user = userFactory.build()

    expect(user.name).toBe('User1')
    expect(user.email).toBe('user1@example.com')
  })

  it('circular dependency throws StamprError with cycle path', () => {
    type Circular = { a: number; b: number }

    const circularFactory = factory<Circular>({
      a: derived(({ fields }) => fields.b + 1),
      b: derived(({ fields }) => fields.a + 1)
    })

    expect(() => circularFactory.build()).toThrow(StamprError)
    expect(() => circularFactory.build()).toThrow(/Circular dependency detected/)
  })
})
