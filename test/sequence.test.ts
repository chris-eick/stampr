import { describe, it, expect } from 'vitest'
import { factory } from '../src/factory.js'
import { derived } from '../src/derived.js'

type User = {
  name: string
  email: string
  age: number
}

describe('Sequence', () => {
  it('resetSequence resets counter to 1', () => {
    const userFactory = factory<User>({
      name: derived(({ seq }) => `User ${seq}`),
      email: 'alice@example.com',
      age: 30
    })

    userFactory.build()
    userFactory.build()
    userFactory.resetSequence()

    const user = userFactory.build()

    expect(user.name).toBe('User 1')
  })

  it('reset only affects the target factory', () => {
    const factoryA = factory<User>({
      name: derived(({ seq }) => `A${seq}`),
      email: 'a@example.com',
      age: 20
    })

    const factoryB = factory<User>({
      name: derived(({ seq }) => `B${seq}`),
      email: 'b@example.com',
      age: 25
    })

    factoryA.build()
    factoryA.build()
    factoryB.build()
    factoryB.build()

    factoryA.resetSequence()

    const a = factoryA.build()
    const b = factoryB.build()

    expect(a.name).toBe('A1')
    expect(b.name).toBe('B3')
  })
})
