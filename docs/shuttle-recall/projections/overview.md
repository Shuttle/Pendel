# Projections

Event processing relates to the *Query Responsibility* side of the *Command/Query Responsibility Segregation* pattern.

Since the event sourcing side of things produces a series of events that are chronologically ordered we can process those events one after the other to produce any output structures that are required for reporting, querying, or business intelligence.

Each one of these processing streams is called a **projection**.  All events for a given `CorrelationId`, or `Id` if `CorrelationId` is `null`, are processed in order using the `SequenceNumber`.

## Configuration

`RecallOptions.EventProcessing` (`EventProcessingOptions`) controls the [`EventProcessor`](#eventprocessor) and its [projections](#projection). It is part of `RecallOptions`, bound from the `"Shuttle:Recall"` section — see [Events: Configuration](/shuttle-recall/events/overview#configuration) for how to bind it.

| Property | Default | Description |
|----------|---------|-------------|
| `AutoStart` | `true` | Whether the hosted service starts the [`EventProcessor`](#eventprocessor) when the host starts. When `false`, call `IEventProcessor.StartAsync`/`StopAsync` yourself |
| `IncludedProjections` | `[]` | Names of the projections the `EventProcessor` should run. If empty, every registered projection is eligible (subject to `ExcludedProjections`). May not be specified together with `ExcludedProjections` |
| `ExcludedProjections` | `[]` | Names of the projections to exclude from processing when `IncludedProjections` is empty. May not be specified together with `IncludedProjections` |
| `ProjectionThreadCount` | `5` | Number of threads used to process projections concurrently |
| `ProjectionProcessorIdleDurations` | *(see below)* | Successive idle-wait durations used between projection-processing passes when nothing was available; the last entry repeats once exhausted. Defaults to `EventProcessingOptions.DefaultProjectionProcessorIdleDurations` when left empty |
| `ProjectionProcessorFailureDurations` | *(see below)* | Durations for which a projection is deferred when the processing of its event fails, indexed by the projection's consecutive failure count (the last entry is used once exhausted; the count is reset once the projection succeeds again). Defaults to `EventProcessingOptions.DefaultProjectionProcessorFailureDurations` (`1s`, `5s`, `15s`, `30s`, `1m`, `2m`, `5m`) when left empty |
| `DefaultDeferredDuration` | `00:00:05` | Default delay used by [`Defer`](#ieventhandlercontext) when no explicit delay is passed |
| `ImmediateConsistency` | *(see below)* | Options controlling [immediate consistency](#immediate-consistency) processing |

```json
{
  "Shuttle": {
    "Recall": {
      "EventProcessing": {
        "AutoStart": true,
        "IncludedProjections": [],
        "ExcludedProjections": [],
        "ProjectionThreadCount": 5,
        "ProjectionProcessorIdleDurations": [ "00:00:00.250", "00:00:00.250", "00:00:00.250", "00:00:00.250", "00:00:00.500", "00:00:00.500", "00:00:01" ],
        "ProjectionProcessorFailureDurations": [ "00:00:01", "00:00:05", "00:00:15", "00:00:30", "00:01:00", "00:02:00", "00:05:00" ],
        "DefaultDeferredDuration": "00:00:05",
        "ImmediateConsistency": {
          "Enabled": false,
          "IncludedProjections": [],
          "ExcludedProjections": []
        }
      }
    }
  }
}
```

`EventProcessingOptions.EventHandled` and `EventProcessingOptions.ImmediateConsistencyFailed` are code-only `AsyncEvent` hooks (not bindable from JSON) — see [Immediate Consistency](#immediate-consistency) below for the latter.  Their event arguments (`EventHandledEventArgs` and `ImmediateConsistencyFailedEventArgs`) derive from `MiddlewareContextEventArgs`, which exposes the `IMiddlewareContext` of the invocation as `Context`.

## EventProcessor

The `IEventProcessor` manages all the projections.  When at least one projection has been registered, `AddRecall` registers a hosted service that starts and stops the `IEventProcessor` along with the host (unless `AutoStart` is `false`).

Starting the processor invokes the `EventProcessorStartupMiddleware`, which creates and starts a thread pool of `ProjectionThreadCount` threads.  Each thread repeatedly invokes the `EventProcessingMiddleware`, which retrieves the next projection event from the [`IProjectionEventService`](#iprojectioneventservice), handles it, and acknowledges it — see [Middleware](/shuttle-recall/middleware).

In contrast to normal message processing there is no **poison** queue.  When the processing of a projection event fails, the `IProjectionEventService` is notified (`EventProcessingFailedAsync`) and the projection is deferred for the relevant `ProjectionProcessorFailureDurations` entry, after which the event is retried.  Since events within a projection are processed in sequence, the projection does not advance past the failing event.

A projection handler invoked via [immediate consistency](#immediate-consistency) that throws raises `ImmediateConsistencyFailed` instead — see below.

## Projection

A `Projection` has a name and represents a specific set of output data that you are interested in.  Each projection is a logical queue that has a current position within the event stream.  All event store messages should have a global sequence number that is used as a *cursor* of sorts.

When you need to rebuild your read model for whatever reason you can delete the read model, reset the projection's position back to zero (or delete it), and re-run the projection.  One should be cognizant of the fact that rebuilding a projection may take some time and in certain cases it may be worth the effort to create a separate projection that can later be renamed, once it has been populated.

### AddEventHandler

In order to be able to handle any events in your projection you will need to add event handlers to the `ProjectionBuilder` passed to `RecallBuilder.AddProjection`:

```c#
services
    .AddRecall()
    .AddProjection("projection-name", projection =>
    {
        // event handler type, with optional service lifetime
        projection.AddEventHandler(typeof(SomeHandler), type => ServiceLifetime.Scoped);

        // event handler instance (singleton)
        projection.AddEventHandler(someHandlerInstance);

        // event handler delegate
        projection.AddEventHandler(async (IEventHandlerContext<SomeEvent> context) => { /* handle event */ });

        // event handler generic type, with optional service lifetime
        projection.AddEventHandler<SomeHandler>();
    });
```

`RecallBuilder.AddProjection` also has convenience overloads that skip the `ProjectionBuilder` lambda for a single handler: `AddProjection(name, object handler)`, `AddProjection(name, Type handlerType, Func<Type, ServiceLifetime>? = null)`, `AddProjection<THandler>(name, Func<Type, ServiceLifetime>? = null)`, and `AddProjection(name, Delegate handler)`.

Delegate handlers must be `async` and return a `Task`; the event type is inferred from the single `IEventHandlerContext<T>` parameter. They may also declare extra parameters that are resolved from the DI container per invocation, e.g. `async (IEventHandlerContext<SomeEvent> context, SomeDbContext dbContext) => { ... }` — see the [Walkthrough](/shuttle-recall/walkthrough) for a worked example.

## IEventHandler

An event handler must implement the `IEventHandler<in T>` interface:

```c#
public interface IEventHandler<in T> where T : class
{
    Task HandleAsync(IEventHandlerContext<T> context, CancellationToken cancellationToken = default);
}
```

### IEventHandlerContext

The event handler context provides the full `EventEnvelope` and `PrimitiveEvent`, the actual deserialized domain `Event` containing the original data that was added to the `EventStream`, and the `Projection`.

`HandleAsync` itself takes a separate `CancellationToken` parameter that you can interrogate to determine if the processing is still active.

You can also call `Defer(TimeSpan? delay = null)` to have the projection wait for other projections to handle related data.  A default deferred duration may be set using the `RecallOptions.EventProcessing.DefaultDeferredDuration`.  Keep in mind that if the deferred duration is less, and in some cases equal to, a `RecallOptions.EventProcessing.ProjectionProcessorIdleDurations` entry you may end up with a poisoned head event where the same event keeps being picked up for processing.

## Immediate Consistency

By default a projection only ever handles an event once the `EventProcessor` gets round to it in the background.  Immediate consistency lets specific projections handle an event *synchronously*, as part of the `IEventStore.SaveAsync` call that persisted it, so that a read model built from that projection reflects the event by the time `SaveAsync` returns.

Immediate consistency is opt-in and can be turned on in two ways:

- Globally, via `RecallOptions.EventProcessing.ImmediateConsistency.Enabled`, together with `IncludedProjections`/`ExcludedProjections` to control which projections are handled immediately:

```c#
services.AddRecall(options =>
{
    options.EventProcessing.ImmediateConsistency.Enabled = true;
    options.EventProcessing.ImmediateConsistency.IncludedProjections.Add("ProjectionName");
});
```

  or the equivalent `appsettings.json` (see [Configuration](#configuration) above):

```json
{
  "Shuttle": {
    "Recall": {
      "EventProcessing": {
        "ImmediateConsistency": {
          "Enabled": true,
          "IncludedProjections": [ "ProjectionName" ]
        }
      }
    }
  }
}
```

- Per save, via `EventStreamBuilder.WithImmediateConsistency()` (see [EventStreamBuilder](/shuttle-recall/events/overview#eventstreambuilder)), regardless of whether `Enabled` is set:

```c#
await eventStore.SaveAsync(eventStream, builder =>
{
    builder.WithImmediateConsistency();
});
```

When turned on globally, `IncludedProjections`/`ExcludedProjections` on `ImmediateConsistency` decide which projections are handled immediately.  An explicit per-save request applies to **every** registered projection: `IncludedProjections`/`ExcludedProjections` are not applied to it.  These options are separate from, and unrelated to, the top-level `EventProcessing.IncludedProjections`/`ExcludedProjections` that decide which projections the `EventProcessor` handles at all.

Immediate consistency is performed by the `IImmediateConsistencyMiddleware`, the last middleware of the `SaveEventStreamMiddleware` (see [Middleware](/shuttle-recall/middleware)), and requires an `IProjectionEventService` to be registered.

The events of a save are handled by one projection at a time, in order, before the next projection handles them.  While a projection handles events immediately, the `EventProcessor` does not process that projection, so an event is not handled by both at the same time.

If a projection's handler throws while being invoked immediately, or the projection remains busy in the `EventProcessor` for too long, the event is not lost.  `RecallOptions.EventProcessing.ImmediateConsistencyFailed` is raised, and the `EventProcessor` will still pick up and retry the event on its next pass, just as it would for any other event:

```c#
options.EventProcessing.ImmediateConsistencyFailed += (args, cancellationToken) =>
{
    _logger.LogWarning("Projection '{ProjectionName}' failed to handle event '{EventId}' immediately: {Exception}", args.ProjectionName, args.PrimitiveEvent.EventId, args.Exception);

    return Task.CompletedTask;
};
```

A technology-specific `IProjectionEventService` implementation, such as the one in [Shuttle.Recall.SqlServer.EventProcessing](/shuttle-recall/projections/sql-server#immediate-consistency), is responsible for tracking which events a projection has already handled immediately, so that the `EventProcessor` skips re-invoking that projection's handler for those events while still advancing the projection's checkpoint over them.

## IProjectionEventService

The `IProjectionEventService` interface is implemented by a technology-specific package.  The `Shuttle.Recall.SqlServer.EventProcessing` package provides a Sql Server based implementation (`SequentialProjectionEventService`) — see [Projections: SQL Server](/shuttle-recall/projections/sql-server).

```c#
public interface IProjectionEventService
{
    Task AcknowledgeAsync(IMiddlewareContext<EventProcessingState> context, CancellationToken cancellationToken = default);
    Task<ProjectionEvent?> RetrieveAsync(IMiddlewareContext<EventProcessingState> context, CancellationToken cancellationToken = default);
    Task DeferAsync(IMiddlewareContext<EventProcessingState> context, CancellationToken cancellationToken = default);
    Task EventProcessingFailedAsync(IMiddlewareContext<EventProcessingState> context, Exception exception, CancellationToken cancellationToken = default);
    Task HandleImmediatelyAsync(string projectionName, IReadOnlyCollection<PrimitiveEvent> primitiveEvents, Func<PrimitiveEvent, Task<bool>> handle, CancellationToken cancellationToken = default);
}
```

Each method, other than `HandleImmediatelyAsync`, is called by a middleware of the `EventProcessingMiddleware` (see [Middleware](/shuttle-recall/middleware)) and receives the `IMiddlewareContext<EventProcessingState>` of the invocation.  The `EventProcessingState` exposes the following:

| Member | Description |
|--------|-------------|
| `ProcessorThreadManagedThreadId` | The managed thread id of the processor thread that is processing the event |
| `ProjectionEvent` | The `ProjectionEvent` returned by `RetrieveAsync`; `null` until an event has been retrieved |
| `EventEnvelope` / `DomainEvent` | The deserialized `EventEnvelope` of the projection event, and the domain event that it contains |
| `DeferredUntil` / `HasBeenDeferred` | Set when the handler deferred the event |
| `WorkPerformed` | Whether a projection event has been retrieved |

### RetrieveAsync

Called by the `IRetrieveProjectionEventMiddleware`.  Returns the next `ProjectionEvent` that needs to be processed, or `null` if there is nothing to do, in which case the invocation is aborted:

``` c#
public class ProjectionEvent(Projection projection, PrimitiveEvent primitiveEvent, bool alreadyHandled = false)
{
    public PrimitiveEvent PrimitiveEvent { get; }
    public Projection Projection { get; }

    // Set by the event-processing implementation when this event has already been handled by this
    // projection via immediate consistency. The handler is skipped, but the projection's checkpoint
    // still advances across it.
    public bool AlreadyHandled { get; }
}
```

### AcknowledgeAsync

Called by the `IAcknowledgeEventMiddleware` to indicate that a projection event has been processed.  The state contains the relevant object:

``` c#
var projectionEvent = Guard.AgainstNull(context.State.ProjectionEvent);
```

### DeferAsync

Called by the `IHandleEventMiddleware` when a handler has requested that the current event be deferred (see [`Defer`](#ieventhandlercontext) above), so the implementation can postpone it for later re-processing (`context.State.DeferredUntil`).  The invocation is then aborted, so the event is not acknowledged.

### EventProcessingFailedAsync

Called by the `IEventProcessingFailureMiddleware`, the outermost middleware of the `EventProcessingMiddleware`, when any of the following middleware throws, giving the implementation a chance to roll back, record the failure, and defer the projection (see `ProjectionProcessorFailureDurations` under [Configuration](#configuration)).  `context.State.ProjectionEvent` is `null` when the failure occurred before a projection event was retrieved.  The invocation is then aborted.

### HandleImmediatelyAsync

```c#
Task HandleImmediatelyAsync(string projectionName, IReadOnlyCollection<PrimitiveEvent> primitiveEvents, Func<PrimitiveEvent, Task<bool>> handle, CancellationToken cancellationToken = default);
```

Called by the `IImmediateConsistencyMiddleware` for each projection that handles any of the events that have just been saved to an event stream.  The implementation is responsible for the following:

- Ensuring that the event processor does not process the projection in the meantime.
- Invoking `handle` for each of the `primitiveEvents`, in order, except for those that the event processor has already processed.
- Recording the event as handled when `handle` returns `true`.  When the handler throws, `handle` raises `ImmediateConsistencyFailed` and returns `false`.

When the method itself throws, e.g. since the projection could not be locked in time, `ImmediateConsistencyFailed` is raised for the remaining events, which are left to the event processor.

`RetrieveAsync` uses the recorded events so that the eventual event processor skips re-invoking the handler for that event while still advancing the projection's checkpoint across it — see [Immediate Consistency](#immediate-consistency) and [Shuttle.Recall.SqlServer.EventProcessing](/shuttle-recall/projections/sql-server#immediate-consistency).
