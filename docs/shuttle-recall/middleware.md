# Middleware

All processing in Shuttle.Recall is performed by composite middleware from [Shuttle.Middleware](/shuttle/shuttle-middleware), which replaced [Shuttle.Pipelines](/archive/shuttle-pipelines) in version `24.0.0`.  A composite middleware invokes an ordered chain of middleware, where each middleware does its work, calls `next` to run the remainder of the chain, and can do more work once `next` returns.  Each middleware type is also a named anchor, so functionality can be inserted before or after, can replace, or can remove any part of the processing without changing Shuttle.Recall itself.

`AddRecall` registers the composite middleware, and their middleware, described below.

## Composite middleware

| Composite middleware | Invoked by | Middleware (in order) |
| --- | --- | --- |
| `GetEventStreamMiddleware` | `IEventStore.GetAsync` | `IRetrieveStreamEventsMiddleware`, `IAssembleEventStreamMiddleware` |
| `SaveEventStreamMiddleware` | `IEventStore.SaveAsync` | `IAssembleEventEnvelopesMiddleware`, `ISavePrimitiveEventsMiddleware`, `ICommitEventStreamMiddleware`, `IImmediateConsistencyMiddleware` |
| `RemoveEventStreamMiddleware` | `IEventStore.RemoveAsync` | `IRemovePrimitiveEventsMiddleware` |
| `AssembleEventEnvelopeMiddleware` | `IAssembleEventEnvelopesMiddleware`, for each appended event | `ISerializeEventMiddleware`, `ICreateEventEnvelopeMiddleware` |
| `GetEventEnvelopeMiddleware` | `IRetrieveStreamEventsMiddleware` and `IRetrieveEventEnvelopeMiddleware`, for each primitive event | `IDeserializeEventEnvelopeMiddleware`, `IDeserializeEventMiddleware` |
| `EventProcessorStartupMiddleware` | `IEventProcessor.StartAsync` | `IConfigureThreadPoolsMiddleware`, `IStartThreadPoolsMiddleware` |
| `EventProcessingMiddleware` | Each projection processor thread | `IEventProcessingFailureMiddleware`, `IRetrieveProjectionEventMiddleware`, `IRetrieveEventEnvelopeMiddleware`, `IHandleEventMiddleware`, `IAcknowledgeEventMiddleware` |

The `EventProcessingMiddleware` is aborted when:

- the `IProjectionEventService` returns no projection event (`IRetrieveProjectionEventMiddleware`);
- the handler deferred the event (`IHandleEventMiddleware`, after calling `IProjectionEventService.DeferAsync`);
- any middleware throws (`IEventProcessingFailureMiddleware`, after calling `IProjectionEventService.EventProcessingFailedAsync`).

See [IProjectionEventService](/shuttle-recall/projections/overview#iprojectioneventservice) for the methods that the event processing middleware call.

## State

Every invocation receives a new state instance, so nothing carries over between invocations.

| State | Exposes |
| --- | --- |
| `GetEventStreamState` | `Id`, `EventStreamBuilder`, `Events`, `Version`, `EventStream` |
| `SaveEventStreamState` | `EventStream`, `EventStreamBuilder`, `ImmediateConsistency`, `EventEnvelopes`, `PrimitiveEvents` |
| `RemoveEventStreamState` | `Id` |
| `AssembleEventEnvelopeState` | `Id` (of the event stream), `DomainEvent`, `EventStreamBuilder`, `EventBytes`, `EventEnvelope` |
| `GetEventEnvelopeState` | `PrimitiveEvent`, `EventEnvelope`, `DomainEvent` |
| `EventProcessorStartupState` | `ProjectionProcessorThreadPool` |
| `EventProcessingState` | `ProcessorThreadManagedThreadId`, `ProjectionEvent`, `EventEnvelope`, `DomainEvent`, `DeferredUntil`, `HasBeenDeferred`, `WorkPerformed` |

Values that are produced by a specific middleware (e.g. `SaveEventStreamState.EventEnvelopes`, or `EventProcessingState.EventEnvelope`) are set using methods (`SetEventEnvelopes`, `SetEvent`) and are only available once that middleware has run.  Data that is not part of the state, such as data added by an extension, goes into `context.Features`.

## Adding middleware

The following middleware logs each projection event once it has been handled:

```c#
public interface IAuditEventMiddleware : IMiddleware<EventProcessingState>;

public class AuditEventMiddleware(ILogger<AuditEventMiddleware> logger) : IAuditEventMiddleware
{
    public async Task InvokeAsync(IMiddlewareContext<EventProcessingState> context, MiddlewareDelegate next, CancellationToken cancellationToken = default)
    {
        await next(cancellationToken);

        logger.LogInformation("Projection '{Projection}' handled event '{EventId}'.", context.State.ProjectionEvent?.Projection.Name, context.State.EventEnvelope?.EventId);
    }
}
```

```c#
services.AddRecall();

services.AddMiddleware()
    .AddMiddleware<IAuditEventMiddleware, AuditEventMiddleware>()
    .ConfigureMiddleware<EventProcessingMiddleware>(definition => definition.InsertAfter<IHandleEventMiddleware, IAuditEventMiddleware>());
```

A middleware either calls `next` or calls `context.Abort()`.  `ConfigureMiddleware` modifications are always applied after the base definition, so they may be registered before or after `AddRecall`.

An implementation package may use the same mechanism.  For example, the in-memory test implementation in `Shuttle.Recall.Testing.Memory` inserts a middleware after the `IStartThreadPoolsMiddleware` of the `EventProcessorStartupMiddleware` to register the projection processor threads with its `IProjectionEventService`:

```c#
services
    .AddSingleton<IRegisterProcessorThreadsMiddleware, RegisterProcessorThreadsMiddleware>()
    .ConfigureMiddleware<EventProcessorStartupMiddleware>(definition => definition.InsertAfter<IStartThreadPoolsMiddleware, IRegisterProcessorThreadsMiddleware>());
```

See [Shuttle.Middleware](/shuttle/shuttle-middleware) for delegate middleware, `Replace`, `Remove`, validation and the `MiddlewareOptions` events.

## Accessing the middleware context

The event arguments that are raised within a middleware invocation (`EventHandledEventArgs`, `ImmediateConsistencyFailedEventArgs` and `PrimitiveEventsSavedEventArgs`) derive from `MiddlewareContextEventArgs`, which exposes the `IMiddlewareContext` of the invocation as `Context`.

## Observability

`MiddlewareOptions` raises `MiddlewareStarting`, `MiddlewareCompleted`, `MiddlewareAborted` and `MiddlewareFailed` for every middleware invocation, including those of Shuttle.Recall, without any changes to the middleware:

```c#
services.AddMiddleware(options =>
{
    options.MiddlewareFailed += (args, cancellationToken) =>
    {
        // args.MiddlewareType, args.Context, args.Exception
        return Task.CompletedTask;
    };
});
```

`Shuttle.Recall.OpenTelemetry` covers Recall-domain telemetry (event envelopes, trace-context propagation, per-event spans) using the events on `RecallOptions`.
