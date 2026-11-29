import { describe, it, expect } from 'vitest'
import { factory } from '../src/factory.js'
import { derived } from '../src/derived.js'
import { shallow } from '../src/shallow.js'

type User = {
  name: string
  email: string
  age: number
}

type Profile = {
  name: string
  email: string
  age: number
  address: {
    street: string
    city: string
    state: string
  }
}

type DeepNested = {
  name: string
  config: {
    theme: {
      primary: string
      secondary: string
    }
    layout: string
  }
}

describe('Overrides', () => {
  it('override a static field', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    })

    const user = userFactory.build({ name: 'Bob' })

    expect(user.name).toBe('Bob')
    expect(user.email).toBe('alice@example.com')
    expect(user.age).toBe(30)
  })

  it('override a derived field (skips derivation)', () => {
    const userFactory = factory<User>({
      name: derived(({ seq }) => `User ${seq}`),
      email: 'test@example.com',
      age: 30
    })

    const user = userFactory.build({ name: 'Override' })

    expect(user.name).toBe('Override')
  })

  it('override a field that others depend on (dependents re-derive)', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: derived(({ fields }) => `${fields.name.toLowerCase()}@example.com`),
      age: 30
    })

    const user = userFactory.build({ name: 'Bob' })

    expect(user.name).toBe('Bob')
    expect(user.email).toBe('bob@example.com')
  })

  it('inline override with derived() field', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    })

    const user = userFactory.build({
      email: derived(({ fields }) => `${fields.name.toLowerCase()}.custom@example.com`)
    })

    expect(user.email).toBe('alice.custom@example.com')
  })

  it('deep merge: nested object override preserves unspecified sibling fields', () => {
    const profileFactory = factory<Profile>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30,
      address: {
        street: '123 Main St',
        city: 'Springfield',
        state: 'IL'
      }
    })

    const profile = profileFactory.build({
      address: { city: 'Chicago' } as Profile['address']
    })

    expect(profile.address.city).toBe('Chicago')
    expect(profile.address.street).toBe('123 Main St')
    expect(profile.address.state).toBe('IL')
  })

  it('deep merge: works multiple levels deep', () => {
    const nestedFactory = factory<DeepNested>({
      name: 'Test',
      config: {
        theme: {
          primary: 'blue',
          secondary: 'gray'
        },
        layout: 'grid'
      }
    })

    const obj = nestedFactory.build({
      config: { theme: { primary: 'red' } } as DeepNested['config']
    })

    expect(obj.config.theme.primary).toBe('red')
    expect(obj.config.theme.secondary).toBe('gray')
    expect(obj.config.layout).toBe('grid')
  })

  it('shallow() wrapper replaces nested object entirely instead of merging', () => {
    const profileFactory = factory<Profile>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30,
      address: {
        street: '123 Main St',
        city: 'Springfield',
        state: 'IL'
      }
    })

    const profile = profileFactory.build({
      address: shallow({ city: 'Chicago' }) as unknown as Profile['address']
    })

    expect(profile.address).toEqual({ city: 'Chicago' })
    expect(profile.address.street).toBeUndefined()
    expect(profile.address.state).toBeUndefined()
  })

  it('override-introduced derived fields that depend on each other resolve in correct order', () => {
    type Item = {
      base: number
      doubled: number
      quadrupled: number
    }

    const itemFactory = factory<Item>({
      base: 1,
      doubled: 2,
      quadrupled: 4
    })

    const item = itemFactory.build({
      base: 5,
      quadrupled: derived(({ fields }) => fields.doubled * 2),
      doubled: derived(({ fields }) => fields.base * 2)
    })

    expect(item.base).toBe(5)
    expect(item.doubled).toBe(10)
    expect(item.quadrupled).toBe(20)
  })

  it('shallow() works in trait definitions', () => {
    const profileFactory = factory<Profile>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30,
      address: {
        street: '123 Main St',
        city: 'Springfield',
        state: 'IL'
      }
    })

    const withTraits = profileFactory.withTraits({
      minimal_address: {
        address: shallow({ city: 'NYC' }) as unknown as Profile['address']
      }
    })

    const profile = withTraits.build('minimal_address')

    expect(profile.address).toEqual({ city: 'NYC' })
    expect(profile.address.street).toBeUndefined()
  })
})
