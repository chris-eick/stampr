import { describe, it, expect } from 'vitest'
import { factory } from '../src/factory.js'
import { derived } from '../src/derived.js'

type User = {
  name: string
  email: string
  age: number
}

describe('buildMany', () => {
  it('returns correct number of objects', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    })

    const users = userFactory.buildMany(5)

    expect(users).toHaveLength(5)
  })

  it('each object gets its own incrementing seq', () => {
    const userFactory = factory<User>({
      name: derived(({ seq }) => `User ${seq}`),
      email: 'alice@example.com',
      age: 30
    })

    const users = userFactory.buildMany(3)

    expect(users[0].name).toBe('User 1')
    expect(users[1].name).toBe('User 2')
    expect(users[2].name).toBe('User 3')
  })

  it('accepts traits and overrides', () => {
    const userFactory = factory<User>({
      name: 'Alice',
      email: 'alice@example.com',
      age: 30
    })

    const withTraits = userFactory.withTraits({
      admin: { name: 'Admin' }
    })

    const users = withTraits.buildMany(2, 'admin', { age: 99 })

    expect(users[0].name).toBe('Admin')
    expect(users[0].age).toBe(99)
    expect(users[1].name).toBe('Admin')
    expect(users[1].age).toBe(99)
    expect(users[0]).not.toBe(users[1])
  })

  it('result is assignable to a derived field expecting T[]', () => {
    type Post = {
      id: number
      title: string
    }

    type Author = {
      name: string
      posts: Post[]
    }

    const postFactory = factory<Post>({
      id: derived(({ seq }) => seq),
      title: derived(({ seq }) => `Post #${seq}`)
    })

    const authorFactory = factory<Author>({
      name: 'Alice',
      posts: derived(() => postFactory.buildMany(2))
    })

    const author = authorFactory.build()

    expect(author.name).toBe('Alice')
    expect(author.posts).toHaveLength(2)
    expect(author.posts[0].id).toBeTypeOf('number')
    expect(author.posts[0].title).toBeTypeOf('string')
    expect(author.posts[1].id).toBe(author.posts[0].id + 1)
  })
})
