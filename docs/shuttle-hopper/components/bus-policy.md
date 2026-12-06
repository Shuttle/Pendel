# Bus Policy

An implementation of the `IBusPolicy` interface is used to evaluate failures and determine whether the failure should be retried.

The policy is applied by the failure middleware at the start of the receiving composite [middleware](../guide/essentials/middleware.md): `IReceiveFailureMiddleware` (inbox) and `IOutboxFailureMiddleware` (outbox).  The `IMessageFailureState` of the invocation exposes the `TransportMessage`, the `ReceivedMessage`, the work and error transports, the `MaximumFailureCount`, and the `DurationToIgnoreOnFailure` of the relevant inbox or outbox.

## Methods

### EvaluateMessageHandlingFailure

``` c#
MessageFailureAction EvaluateMessageHandlingFailure(IMiddlewareContext<IMessageFailureState> context, Exception exception);
```

### EvaluateOutboxFailure

``` c#
MessageFailureAction EvaluateOutboxFailure(IMiddlewareContext<IMessageFailureState> context, Exception exception);
```

## DefaultBusPolicy

The `DefaultBusPolicy` retries a message while the number of `FailureMessages` on the `TransportMessage`, including the current failure, is less than the `MaximumFailureCount`.  A retried message is ignored for the `IgnoreOnFailureDurations` entry that corresponds to the failure count; once the list is exhausted the last entry is used.
