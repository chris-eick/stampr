<p align="center">
  <img src="stampr.svg" alt="stampr" width="300" />
</p>
Type-safe test factories for TypeScript with zero dependencies.

Define a schema once, `stamp` out objects on demand.
Every object is deep-frozen (read only), every derived field is auto-resolved, and the type system ensures everything is correct.

## Install

```bash
# npm
npm install --save-dev stampr

# yarn
yarn add --dev stampr

# pnpm
pnpm add --save-dev stampr
```

## What `stampr` is

A test and mock data factory library for TypeScript. Define a schema once with static and derived fields, then stamp out typed, frozen objects whenever you need them.

## What it is not

- Not a faker or random data generator
- Not an ORM or persistence layer
- Not a fixture file loader

## Quick Start

```ts
import { factory, derived } from 'stampr'

type User = {
  id: number
  name: string
  email: string
}

const userFactory = factory<User>({
  id: derived(({ seq }) => seq),
  name: 'Alice',
  email: derived(({ fields }) => `${fields.name.toLowerCase()}@example.com`)
})

const user = userFactory.build()
// { id: 1, name: 'Alice', email: 'alice@example.com' }

const user2 = userFactory.build({ name: 'Bob' })
// { id: 2, name: 'Bob', email: 'bob@example.com' }
```

All built objects are deeply frozen. Attempting to mutate them throws a `TypeError`.

## Derived Fields

Derived fields receive `{ seq, fields }` and return a value. `seq` is a per-factory counter starting at 1, incremented on each `.build()` call. `fields` contains the resolved values of all other fields.

```ts
const postFactory = factory<Post>({
  id: derived(({ seq }) => seq),
  title: derived(({ seq }) => `Post #${seq}`),
  slug: derived(({ fields }) => fields.title.toLowerCase().replace(/#/g, '').replace(/\s+/g, '-'))
})

const post = postFactory.build()
// { id: 1, title: 'Post #1', slug: 'post-1' }
```

Derived fields can depend on other derived fields. Dependencies are detected automatically and resolved in the correct order regardless of declaration order. Circular dependencies throw a `StamprError` with the cycle path.

## Traits

Traits are named presets attached to a factory. Define them with `.withTraits()` and select them by name in `.build()`. `.withTraits()` returns a new factory — the original is unchanged.

```ts
const userFactory = factory<User>({
  id: derived(({ seq }) => seq),
  name: 'Alice',
  email: derived(({ fields }) => `${fields.name.toLowerCase()}@example.com`)
}).withTraits({
  admin: { name: 'Admin', email: 'admin@example.com' },
  guest: { name: 'Guest' }
})

const admin = userFactory.build('admin')
// { id: 1, name: 'Admin', email: 'admin@example.com' }

const guest = userFactory.build('guest')
// { id: 2, name: 'Guest', email: 'guest@example.com' }
```

Trait names are type-checked — passing an unknown trait name is a compile error. Multiple `.withTraits()` calls can be chained to accumulate traits.

Traits can include `derived()` fields, just like the base schema.

## Overrides

`.build()` accepts any mix of trait names and override objects, applied left-to-right.

```ts
// trait, then inline override, then another trait
userFactory.build('admin', { name: 'Custom Admin' }, 'verified')
```

Override a derived field with a static value to skip derivation:

```ts
userFactory.build({ email: 'hardcoded@example.com' })
```

Override with a new `derived()` to replace the derivation logic:

```ts
userFactory.build({
  email: derived(({ seq }) => `user-${seq}@test.com`)
})
```

When you override a field that other derived fields depend on, dependents automatically re-derive with the new value.

## Deep Merge & `shallow()`

Overrides use deep merge by default. Nested object overrides preserve sibling fields:

```ts
type Profile = {
  name: string
  address: { street: string; city: string; state: string }
}

const profileFactory = factory<Profile>({
  name: 'Alice',
  address: { street: '123 Main St', city: 'Springfield', state: 'IL' }
})

profileFactory.build({ address: { city: 'Chicago' } as Profile['address'] })
// address: { street: '123 Main St', city: 'Chicago', state: 'IL' }
```

To replace a nested object entirely instead of merging, wrap it with `shallow()`:

```ts
import { shallow } from 'stampr'

profileFactory.build({
  address: shallow({ city: 'Chicago' }) as unknown as Profile['address']
})
// address: { city: 'Chicago' } -- no street, no state
```

`shallow()` works in `.build()` overrides, trait definitions, and `.update()` overrides.

## `buildMany()`

Build multiple objects at once. Each gets its own incrementing `seq`.

```ts
const users = userFactory.buildMany(3)
// [{ id: 1, ... }, { id: 2, ... }, { id: 3, ... }]

const admins = userFactory.buildMany(3, 'admin', { age: 30 })
```

## `update()`

Produce a new object from an existing one with selective overrides. Derived fields whose dependencies changed are automatically re-derived. The original object is not mutated.

```ts
const user = userFactory.build()
// { id: 1, name: 'Alice', email: 'alice@example.com' }

const updated = userFactory.update(user, { name: 'Bob' })
// { id: 1, name: 'Bob', email: 'bob@example.com' }
```

Re-derivation cascades through the dependency chain. Derived fields that don't depend on the changed fields are left untouched. The original `seq` value is preserved.

Override a derived field directly to skip re-derivation for that field. Downstream fields that depend on it will still re-derive using the override value:

```ts
const updated = userFactory.update(user, { email: 'custom@example.com' })
// email is 'custom@example.com', not re-derived from name
```

## Sequence

Each factory has its own counter starting at 1. Reset it for deterministic tests:

```ts
afterEach(() => {
  userFactory.resetSequence()
})
```

Resetting one factory does not affect others.

## Associations

Compose factories to build nested structures. Use a separate factory for the child type and wire them together with `derived()` or overrides.

```ts
type Post = {
  id: number
  title: string
}

type User = {
  id: number
  name: string
  posts: Post[]
}

const postFactory = factory<Post>({
  id: derived(({ seq }) => seq),
  title: derived(({ seq }) => `Post #${seq}`)
})

const userFactory = factory<User>({
  id: derived(({ seq }) => seq),
  name: 'Alice',
  posts: derived(() => postFactory.buildMany(2))
})

const user = userFactory.build()
// {
//   id: 1,
//   name: 'Alice',
//   posts: [
//     { id: 1, title: 'Post #1' },
//     { id: 2, title: 'Post #2' }
//   ]
// }

// override the number of posts
const prolificUser = userFactory.build({
  posts: derived(() => postFactory.buildMany(5))
})
```

## API Reference

| Export               | Description                                                                           |
| -------------------- | ------------------------------------------------------------------------------------- |
| `factory<T>(schema)` | Create a factory. Schema maps each key of `T` to a static value or `derived()` field. |
| `derived(fn)`        | Mark a field as derived. `fn` receives `{ seq, fields }` and returns the field value. |
| `shallow(value)`     | Wrap a value to replace instead of deep-merge during overrides.                       |
| `StamprError`        | Error class thrown for circular deps, unknown traits, and invalid operations.         |

| Method                       | Description                                                                                                          |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `.build(...args)`            | Build one object. Accepts trait names and override objects, applied left-to-right.                                   |
| `.buildMany(count, ...args)` | Build `count` objects with the same args. Each gets its own `seq`.                                                   |
| `.withTraits(definitions)`   | Return a new factory with named presets. Each trait is a partial schema. Trait names are type-checked in `.build()`. |
| `.update(obj, overrides)`    | Produce a new frozen object with overrides applied and derived fields re-derived.                                    |
| `.resetSequence()`           | Reset the factory's `seq` counter to 1.                                                                              |

## License

[MIT](LICENSE)
