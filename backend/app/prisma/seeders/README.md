Additive Prisma seeders belong in this directory as `.js` files. Each file must
default-export an async function that accepts the transaction-scoped Prisma
client. They run in filename order on staging startup, so use stable prefixes
when order matters.

Every seeder runs on each staging startup in its own database transaction.
Make each seeder idempotent so reruns only add missing records and preserve
existing values. Add a new file for later data changes. Prefer `upsert` with an
empty `update` object:

```js
export default async function seed(prisma) {
  await prisma.konfigurasiSistem.upsert({
    where: { kunci_parameter: 'example.parameter' },
    create: { kunci_parameter: 'example.parameter', nilai: 'example value' },
    update: {},
  });
}
```

The `where` field must use a unique key from the Prisma schema.
