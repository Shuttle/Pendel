# Shuttle.Recall.SqlServer.Storage

Sql Server implementation of the `Shuttle.Recall` event sourcing `IEventStore`.

## Installation

```bash
dotnet add package Shuttle.Recall.SqlServer.Storage
```

## Configuration

In order to use Sql Server for event storage you should use the `UseSqlServerEventStorage` extension:

```c#
services
    .AddRecall()
    .UseSqlServerEventStorage(options =>
    {
        options.ConnectionString = "connection-string";
    });
```

`SqlServerStorageOptions` has the following properties:

| Property | Default | Description |
|----------|---------|-------------|
| `ConnectionString` | `""` | Connection string to the database |
| `Schema` | `"dbo"` | Schema containing the event storage tables |
| `ConfigureDatabase` | `true` | Whether to automatically create/verify the required database structures on startup |
| `CommandTimeout` | `00:00:30` | Command timeout used for the underlying EF Core operations |
| `PrimitiveEventSequencerLimit` | `100` | Batch size used when sequencing newly-saved primitive events |
| `IdKeySecret` | `""` | Secret of at least 32 characters used to hash the keys. Required when the `IIdKeyRepository` is used — see [Hashing](#hashing) |

These can be set directly as above, or bound from `appsettings.json` yourself (this package does not bind the section automatically):

```c#
services.Configure<SqlServerStorageOptions>(configuration.GetSection(SqlServerStorageOptions.SectionName));
```

`SqlServerStorageOptions.SectionName` is `"Shuttle:Recall:SqlServer:Storage"`:

```json
{
  "Shuttle": {
    "Recall": {
      "SqlServer": {
        "Storage": {
          "ConnectionString": "connection-string",
          "Schema": "dbo",
          "ConfigureDatabase": true,
          "CommandTimeout": "00:00:30",
          "PrimitiveEventSequencerLimit": 100
        }
      }
    }
  }
}
```

The `IdKeySecret` should not be stored in `appsettings.json`: use an environment variable (`Shuttle__Recall__SqlServer__Storage__IdKeySecret`), a key vault, or user secrets for development.

`Shuttle.Recall.SqlServer.EventProcessing` reuses this package's connection/schema/`ConfigureDatabase` settings — see [Projections: SQL Server](/shuttle-recall/projections/sql-server).

## Database

By default, the `SqlServerStorageHostedService` will automatically create the required database structures (`EventType`, `IdKey`, `IdKeySecret`, `PrimitiveEvent`) if `ConfigureDatabase` is set to `true` (which is the default). It also detects an outdated schema from an older version of this package and will throw on startup, directing you to upgrade via the console application below.

If you prefer to manage the database structure manually, or need to upgrade an existing database, you can use the provided `Shuttle.Recall.SqlServer.Storage.Database` console application:

```bash
Shuttle.Recall.SqlServer.Storage.Database --connection-string "connection-string" --schema "dbo"
```

| Argument | Alias | Description |
|----------|-------|-------------|
| `--connection-string` | `-cs` | Required. The connection string to the database. |
| `--schema` | `-s` | The schema that contains the `PrimitiveEvent` table. Defaults to `dbo`. |
| `--upgrade` | `-u` | Upgrade an existing (older-version) database instead of configuring a new one. |
| `--from-sequence-number` | `-fsn` | Only relevant with `--upgrade`. Sequence number to start reading from. Defaults to `1`. |
| `--upgrade-id-keys` | `-uik` | Hash the plain text keys in an existing `IdKey` table, using the secret in the `SHUTTLE_RECALL_ID_KEY_SECRET` environment variable. This cannot be reversed. Cannot be combined with `--upgrade`. |
| `--backup` | `-b` | Only relevant with `--upgrade-id-keys`. Copy the plain text keys to an `IdKeyPlainText` table, which may not exist yet, before they are replaced. |

## IIdKeyRepository

You are bound to run into situations where you have a business or other key that is required to be unique. Given that the `IEventStore` makes use of only surrogate keys, the `IIdKeyRepository` is used to create a unique list of keys associated with a given aggregate identifier.

Since the keys used in the key store have to be unique, you should ensure that they contain enough information to be unique and have the intended meaning.

A key could be something such as `[order-number]:ord-001/2016`, `[customer-onboarding]:id-number=0000005555089`, or `[system-name/profile]:672cda1c-c3ec-4f81-a577-e64f9f14e141`.

### Hashing

Keys may contain personal data, so only a hash (HMAC-SHA256) of each key is stored. This requires a secret of at least 32 characters:

```c#
services
    .AddRecall()
    .UseSqlServerEventStorage(options =>
    {
        options.ConnectionString = "connection-string";
        options.IdKeySecret = secret; // e.g. from a key vault
    });
```

- Every application that uses the database has to use the same secret. A fingerprint of the first secret is stored in the `IdKeySecret` table, and an application that is configured with a different secret fails on startup.
- Keep a safe copy of the secret, outside of the database. The keys cannot be recovered from the hashes, so if the secret is lost or changed all the keys have to be added again.
- Case and trailing spaces are ignored, as they are by the default Sql Server collations.
- A hash is still related to a person, so remove the keys of a stream when its personal data is [erased](/shuttle-recall/events/encryption#erasing-data).

An application that does not use the `IIdKeyRepository` does not need a secret; without one, using the repository throws an `InvalidOperationException`.

### Keeping the plain text keys

The `IdKey` table does not contain the actual keys, so it cannot be used to see which key belongs to an `id`. Where that is required, e.g. for development or debugging, wrap the `IdKeyRepository` to save the keys to a table of your own:

```sql
CREATE TABLE [dbo].[IdKeyPlainText]
(
    [UniqueKey] [nvarchar](450) NOT NULL,
    [Id] [uniqueidentifier] NOT NULL
);
```

```c#
public class PlainTextIdKeyRepository(IdKeyRepository idKeyRepository, SqlServerStorageDbContext dbContext) : IIdKeyRepository
{
    public async Task AddAsync(Guid id, string key, CancellationToken cancellationToken = default)
    {
        await idKeyRepository.AddAsync(id, key, cancellationToken);
        await dbContext.Database.ExecuteSqlAsync($"INSERT INTO [dbo].[IdKeyPlainText] ([UniqueKey], [Id]) VALUES ({key}, {id})", cancellationToken);
    }

    public async Task RekeyAsync(string key, string rekey, CancellationToken cancellationToken = default)
    {
        await idKeyRepository.RekeyAsync(key, rekey, cancellationToken);
        await dbContext.Database.ExecuteSqlAsync($"UPDATE [dbo].[IdKeyPlainText] SET [UniqueKey] = {rekey} WHERE [UniqueKey] = {key}", cancellationToken);
    }

    public async Task RemoveAsync(string key, CancellationToken cancellationToken = default)
    {
        await idKeyRepository.RemoveAsync(key, cancellationToken);
        await dbContext.Database.ExecuteSqlAsync($"DELETE FROM [dbo].[IdKeyPlainText] WHERE [UniqueKey] = {key}", cancellationToken);
    }

    public async Task RemoveAsync(Guid id, CancellationToken cancellationToken = default)
    {
        await idKeyRepository.RemoveAsync(id, cancellationToken);
        await dbContext.Database.ExecuteSqlAsync($"DELETE FROM [dbo].[IdKeyPlainText] WHERE [Id] = {id}", cancellationToken);
    }

    public ValueTask<bool> ContainsAsync(string key, CancellationToken cancellationToken = default) => idKeyRepository.ContainsAsync(key, cancellationToken);
    public ValueTask<bool> ContainsAsync(Guid id, CancellationToken cancellationToken = default) => idKeyRepository.ContainsAsync(id, cancellationToken);
    public ValueTask<Guid?> FindAsync(string key, CancellationToken cancellationToken = default) => idKeyRepository.FindAsync(key, cancellationToken);
}
```

Register it after `UseSqlServerEventStorage`, and only where the plain text keys are required:

```c#
if (environment.IsDevelopment())
{
    services
        .AddScoped<IdKeyRepository>()
        .AddScoped<IIdKeyRepository, PlainTextIdKeyRepository>();
}
```

- The values may be logged instead, by replacing each `ExecuteSqlAsync` call with a call to an `ILogger`.
- The keys are passed directly to the `IIdKeyRepository`, so they are not available to an `IMiddleware` implementation.
- Both tables use the same `SqlServerStorageDbContext`, so they are updated together only when a transaction is used.
- The plain text keys may contain personal data, which the hashes are intended to protect. Avoid this in production; where the table does exist, it has to be included when personal data is erased.

### ContainsAsync

```c#
ValueTask<bool> ContainsAsync(string key, CancellationToken cancellationToken = default);
ValueTask<bool> ContainsAsync(Guid id, CancellationToken cancellationToken = default);
```

Returns `true` if the given `key` or `id` is present in the key store.

### FindAsync

```c#
ValueTask<Guid?> FindAsync(string key, CancellationToken cancellationToken = default);
```

Returns the `Guid` associated with the given key; else `null`.

### RemoveAsync

```c#
Task RemoveAsync(string key, CancellationToken cancellationToken = default);
Task RemoveAsync(Guid id, CancellationToken cancellationToken = default);
```

When specifying the `key`, the association with the identifier will be removed. When specifying the `id`, all keys associated with the given `id` will be removed.

### AddAsync

```c#
Task AddAsync(Guid id, string key, CancellationToken cancellationToken = default);
```

Creates an association between the `id` and the `key`.

### RekeyAsync

```c#
Task RekeyAsync(string key, string rekey, CancellationToken cancellationToken = default);
```

Changes `key` to a new key specified by `rekey`.

