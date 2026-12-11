# Exception Handling

Each receiving composite [middleware](./middleware.md) starts with a failure middleware that wraps everything after it in a `try`/`catch`:

| Composite middleware | Failure middleware |
| --- | --- |
| `InboxMessageMiddleware` | `IReceiveFailureMiddleware` |
| `OutboxMiddleware` | `IOutboxFailureMiddleware` |
| `DeferredMessageMiddleware` | `IDeferredMessageFailureMiddleware` |

An exception that is raised by any downstream middleware, including a message handler, propagates up the chain to the failure middleware, which handles it (as described below) and then aborts the invocation.  An `OperationCanceledException` that is raised because the processor is stopping is not treated as a failure.

Typically you would not need to change this behaviour, but you need to be cognizant of how it affects message processing.  Since the failure middleware is an ordinary middleware it can be replaced using `ConfigureMiddleware<InboxMessageMiddleware>(definition => definition.Replace<IReceiveFailureMiddleware, IMyFailureMiddleware>())`, and a middleware inserted after it can handle (or translate) exceptions of its own before they reach it.

Exception handling differs between queues and streams.

## Queues

When the message received from the work transport could not be deserialized into a `TransportMessage` it is released back to the transport.

Otherwise the first order of business is to determine whether or not to retry the message.  If the exception is (or contains) an `UnrecoverableHandlerException` the message will not be retried and will be immediately moved to the `ErrorTransport`.  This means that when you are able to determine that the message will never be processed correctly, but you do not want to discard it outright, you can throw this exception and the message will be moved directly to the `ErrorTransport`.  In instances where no `ErrorTransport` has been defined the message will simply be released.  In most `ITransport` implementations this will leave the message at the head of the queue/stream and it will immediately become available for processing again.  This would lead to your processing being blocked by this message which is, of course, less than ideal and the message should be handled or acknowledged/ignored in some way.

For any other exception the implementation of the [`IBusPolicy`](../../components/bus-policy.md) is used to invoke the relevant policy method (`EvaluateMessageHandlingFailure` for the inbox and `EvaluateOutboxFailure` for the outbox).  The `DefaultBusPolicy` makes use of the `MaximumFailureCount` of the inbox or outbox.  Should the number of failures still be within this count the message will be retried and the duration to wait until the next retry is determined by using the `IgnoreOnFailureDurations` value.

The exception messages are added to the `FailureMessages` collection of the `TransportMessage`.  Should the message be retried the transport message is re-enqueued, moving it to the end of the queue, and the `IgnoreUntil` property of the `TransportMessage` is set to the time at which it may be retried.  The original message is then acknowledged.

**Note**: you may experience queue thrashing if you do not have a `DeferredTransport` configured for your inbox and messages are retried.  When the inbox processor dequeues the message it determines whether it can be processed by checking the `IgnoreUntil` value.  Should the `IgnoreUntil` be in the future (deferred) it is moved to the `DeferredTransport` if there is one; else it is simply re-enqueued in the inbox which moves it to the back of the queue.  Since the inbox is responsible for processing messages as quickly as possible this processing will continue until the message again becomes available for processing.  Given that there is a message to process in the inbox no backing-off will occur.  Please always use a deferred transport for anything that will be executed in a production environment.

## Streams

Exception handling for streams is mostly the same as for queues except that no retries are permitted.  The reason being that a stream is not specific to any specific consumer and producing another message will immediately result in duplicate processing.

Message sent to streams also may not be deferred.
