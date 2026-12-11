# Middleware

All message processing in Shuttle.Hopper is performed by composite middleware from [Shuttle.Middleware](/shuttle/shuttle-middleware), which replaced [Shuttle.Pipelines](/archive/shuttle-pipelines) in version `23.0.0`.  A composite middleware invokes an ordered chain of middleware, where each middleware does its work, calls `next` to run the remainder of the chain, and can do more work once `next` returns.  Each middleware type is also a named anchor, so functionality can be inserted before or after, can replace, or can remove any part of the processing without changing Shuttle.Hopper itself.

## Composite middleware

| Composite middleware | Purpose | Middleware (in order) |
| --- | --- | --- |
| `StartupMiddleware` | Starts the bus. | `IConfigureBusMiddleware`, `ICreatePhysicalTransportsMiddleware`, `IConfigureThreadPoolsMiddleware`, `IStartThreadPoolsMiddleware` |
| `ShutdownMiddleware` | Stops the bus. | `IDisposeTransportsMiddleware` |
| `InboxMessageMiddleware` | Receives, and handles, the next message on an inbox. | `IReceiveFailureMiddleware`, `IReceiveWorkMessageMiddleware`, `IDeserializeTransportMessageMiddleware`, `IDeferTransportMessageMiddleware`, `IDeserializeMessageMiddleware`, `IHandleMessageMiddleware`, `IAcknowledgeMessageMiddleware` |
| `DeferredMessageMiddleware` | Returns the next deferred message, when it is due, to its work transport. | `IDeferredMessageFailureMiddleware`, `IReceiveDeferredMessageMiddleware`, `IDeserializeTransportMessageMiddleware`, `IProcessDeferredMessageMiddleware` |
| `OutboxMiddleware` | Sends the next message on the outbox to its recipient. | `IOutboxFailureMiddleware`, `IReceiveWorkMessageMiddleware`, `IDeserializeTransportMessageMiddleware`, `ISendOutboxMessageMiddleware`, `IAcknowledgeMessageMiddleware` |
| `TransportMessageMiddleware` | Creates the `TransportMessage` for a message that is sent or published. | `IAssembleMessageMiddleware`, `ISerializeMessageMiddleware` |
| `DispatchTransportMessageMiddleware` | Sends a `TransportMessage` to its recipient. | `IFindMessageRouteMiddleware`, `ISerializeTransportMessageMiddleware`, `ISendTransportMessageMiddleware` |

Extension packages add their own middleware, for example:

- `Shuttle.Hopper.SqlServer.Subscription` appends a `SubscriptionMiddleware` to the `StartupMiddleware`.
- `Shuttle.Hopper.SqlServer.Queue` inserts an `OutboxTransactionMiddleware<TDbContext>` before the `ISendTransportMessageMiddleware` when `UseOutboxDbContext<TDbContext>()` is used.
- `Shuttle.Hopper.OpenTelemetry` inserts a `TraceContextMiddleware` after the `IAssembleMessageMiddleware` and a `MessageActivityMiddleware` before the `IHandleMessageMiddleware`.

## State

Every invocation receives a new state instance, so nothing carries over between invocations.  The concrete state classes (`InboxMessageState`, `DeferredMessageState`, `OutboxState`, `TransportMessageState`, `DispatchTransportMessageState`, `StartupState` and `ShutdownState`) are only written to by the middleware that produce each value.  Other code depends on read-only capability interfaces:

| Interface | Exposes |
| --- | --- |
| `ITransportMessageState` | `TransportMessage` |
| `IMessageState` | `Message` |
| `IReceivedMessageState` | `WorkTransport`, `ErrorTransport`, `ReceivedMessage`, `ReceivedTransport` |
| `IMessageFailureState` | `DurationToIgnoreOnFailure`, `MaximumFailureCount` |
| `IInboxMessageState` | `DeferredTransport`, `DeferredMessageProcessorContext`, `MessageHandlerInvoked` |

A middleware that is written against an interface can be used in any composite middleware whose state implements that interface.  Data that is not part of the state, such as data added by an extension, goes into `context.Features`.

## Adding middleware

The following middleware runs around the message handler of every inbox message:

```c#
public interface IAuditMiddleware : IMiddleware<IInboxMessageState>;

public class AuditMiddleware(ILogger<AuditMiddleware> logger) : IAuditMiddleware
{
    public async Task InvokeAsync(IMiddlewareContext<IInboxMessageState> context, MiddlewareDelegate next, CancellationToken cancellationToken = default)
    {
        await next(cancellationToken);

        if (context.State.MessageHandlerInvoked)
        {
            logger.LogInformation("Handled message '{MessageType}'.", context.State.TransportMessage?.MessageType);
        }
    }
}
```

```c#
services.AddHopper(options => { ... });

services.AddMiddleware()
    .AddMiddleware<IAuditMiddleware, AuditMiddleware>()
    .ConfigureMiddleware<InboxMessageMiddleware>(definition => definition.InsertBefore<IHandleMessageMiddleware, IAuditMiddleware>());
```

A middleware either calls `next` or calls `context.Abort()`.  Exceptions propagate up the chain to the failure middleware at the start of the composite middleware (see [Exception Handling](./exception-handling.md)).  See [Shuttle.Middleware](/shuttle/shuttle-middleware) for delegate middleware, `Replace`, `Remove`, validation and the `MiddlewareOptions` events.

## Accessing the middleware context

- **Message handlers**: `IHandlerContext.MiddlewareContext` is the `IMiddlewareContext<IInboxMessageState>` of the inbox invocation that is handling the message.
- **Events**: the event arguments that are raised within a middleware invocation (e.g. `MessageReceivedEventArgs`, `MessageSentEventArgs`, `HandlerExceptionEventArgs`) derive from `MiddlewareContextEventArgs`, which exposes its `Context`.
- **Transports**: each `ITransport` operation receives the `IMiddlewareContext` of the invocation in which it is performed, and `context.GetTransportMessage()` returns the `TransportMessage` of the invocation, if any:

```c#
public interface ITransport
{
    TransportType Type { get; }
    TransportUri Uri { get; }
    ValueTask<bool> HasPendingAsync(CancellationToken cancellationToken = default);
    Task AcknowledgeAsync(object acknowledgementToken, IMiddlewareContext context, CancellationToken cancellationToken = default);
    Task<ReceivedMessage?> ReceiveAsync(IMiddlewareContext context, CancellationToken cancellationToken = default);
    Task ReleaseAsync(object acknowledgementToken, IMiddlewareContext context, CancellationToken cancellationToken = default);
    Task SendAsync(Stream stream, IMiddlewareContext context, CancellationToken cancellationToken = default);
}
```
