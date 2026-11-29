import { describe, it, expect } from 'vitest'
import { factory } from '../src/factory.js'

type User = {
  name: string
  email: string
  age: number
}

describe('Factory Basics', () => {
  it('build returns all static fields with correct values', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    })

    const user = userFactory.build()

    expect(user.name).toBe('Alice')
    expect(user.email).toBe('alice@example.com')
    expect(user.age).toBe(30)
  })

  it('build returns a new object on each call', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    })

    const user1 = userFactory.build()
    const user2 = userFactory.build()

    expect(user1).not.toBe(user2)
    expect(user1).toEqual(user2)
  })

  it('built objects are frozen (throws on mutation)', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    })

    const user = userFactory.build()

    expect(() => {
      ;(user as User).name = 'Bob'
    }).toThrow()
  })
})
