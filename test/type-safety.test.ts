import { describe, it } from 'vitest'
import { factory } from '../src/factory.js'
import { derived } from '../src/derived.js'

type User = {
  name: string
  email: string
  age: number
}

describe('Type Safety (compile-time)', () => {
  it('missing required field in schema is a type error', () => {
    // @ts-expect-error missing 'age' field
    factory<User>({
      name: 'Alice',
      email: 'alice@example.com'
    })
  })

  it('wrong type for static field is a type error', () => {
    factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      // @ts-expect-error age should be number, not string
      age: 'thirty'
    })
  })

  it('wrong return type from derived is a type error', () => {
    factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      // @ts-expect-error derived returns string but age should be number
      age: derived(() => 'thirty')
    })
  })

  it('override with wrong type is a type error', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    })

    // @ts-expect-error age should be number, not string
    userFactory.build({ age: 'thirty' })
  })

  it('unknown trait name is a type error', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    }).withTraits({
      admin: { name: 'Admin' }
    })

    // @ts-expect-error 'nonexistent' is not a known trait name
    const _fn = () => userFactory.build('nonexistent')
  })
})
