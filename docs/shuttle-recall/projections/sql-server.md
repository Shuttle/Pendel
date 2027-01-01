# Shuttle.Recall.SqlServer.EventProcessing

A Sql Server implementation of the `Shuttle.Recall` event projection processing mechanism.

## Installation

```bash
dotnet add package Shuttle.Recall.SqlServer.EventProcessing
```

## Configuration

This package processes projections against events already stored via `Shuttle.Recall.SqlServer.Storage` — it reuses that package's connection, schema, and database-creation settings, so `UseSqlServerEventStorage` must be configured alongside `UseSqlServerEventProcessing`:

```c#
services
    .AddRecall()
    .UseSqlServerEventStorage(options =>
    {
        options.ConnectionString = "connection-string";
        options.Schema = "dbo";
    })
    .UseSqlServerEventProcessing(options =>
    {
        options.ProjectionPrefetchCount = 100;
    });
```

`SqlServerEventProcessingOptions` has the following properties:

| Property | Default | Description |
|----------|---------|-------------|
| `ProjectionPrefetchCount` | `100` | Number of projection events fetched per round-trip |
| `MaximumCacheSize` | `1000` | Maximum number of entries kept in the event-type cache. Values above `100000` are clamped to `100000` |
| `CacheDuration` | `00:01:00` | How long cached entries are retained. Values above `01:00:00` are clamped to `01:00:00` |
| `ImmediateConsistencyLockTimeout` | `00:00:05` | How long the immediate handling of events waits while the projection is being processed in the background (see [Immediate Consistency](#immediate-consistency)) |
| `ProjectionLockTimeout` | `00:00:30` | Timeout applied when acquiring a projection's processing lock |

`ConnectionString`, `Schema`, and `ConfigureDatabase` are **not** properties of `SqlServerEventProcessingOptions` — they come from `SqlServerStorageOptions` (see [Events: SQL Server](/shuttle-recall/events/sql-server)) and are shared between both packages.

The default JSON settings structure (this package does not bind it automatically) is as follows:

```json
{
  "Shuttle": {
    "Recall": {
      "SqlServer": {
        "EventProcessing": {
          "ProjectionPrefetchCount": 100,
          "MaximumCacheSize": 1000,
          "CacheDuration": "00:01:00",
          "ImmediateConsistencyLockTimeout": "00:00:05",
          "ProjectionLockTimeout": "00:00:30"
        },
        "Storage": {
          "ConnectionString": "connection-string",
          "Schema": "dbo",
          "ConfigureDatabase": true
        }
      }
    }
  }
}
```

## Database

In order to create the relevant database structures you can use the `Shuttle.Recall.SqlServer.EventProcessing.Database` console application and provide the `connection-string` and (optional) `schema` arguments.  Alternatively, you can let the library create the structures by setting `SqlServerStorageOptions.ConfigureDatabase` to `true` (which is the default).

## Immediate Consistency

When a projection is configured for immediate consistency (see [Immediate Consistency](/shuttle-recall/projections/overview#immediate-consistency)), this package tracks each event that a projection has already handled immediately in an `ImmediateProjectionEvent` table, via `IImmediateProjectionEventRepository`. This allows the eventual event processor to skip re-invoking that projection's handler for an event it has already handled immediately, while still advancing the projection's checkpoint over it.

A projection is locked while it handles the events of a save immediately, so that an event is not handled immediately and by the event processor at the same time:

- The event processor skips a projection that is locked, and continues with it on a later pass.
- The save waits for a projection that the event processor is busy with.  Events that the event processor has already processed by then are skipped.  When the projection is still busy after the `ImmediateConsistencyLockTimeout`, `ImmediateConsistencyFailed` is raised and the events are left to the event processor.
- No lock is used when the save is part of a transaction, since the event processor only sees the events once the transaction has been committed.

Each projection that handles any of the saved events uses an additional connection while it is locked.

## SequentialProjectionEventService

This package's `IProjectionEventService` implementation (see [IProjectionEventService](/shuttle-recall/projections/overview#iprojectioneventservice)) is `SequentialProjectionEventService`, which retrieves, acknowledges, and defers projection events against the `PrimitiveEvent`, `Projection`, and `ImmediateProjectionEvent` tables.
