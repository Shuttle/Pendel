# Message Handler Invoker

An implementation of the `IMessageHandlerInvoker` interface is used by the `IHandleMessageMiddleware` of the `InboxMessageMiddleware` to invoke a message handler for the received message.

If you do not specify your own implementation of the `IMessageHandlerInvoker` the default `MessageHandlerInvoker` will be used.  This invoker makes use of the `IServiceProvider` to create the required message handler.

## Methods

### InvokeAsync

``` c#
ValueTask<bool> InvokeAsync(IMiddlewareContext<IInboxMessageState> context, CancellationToken cancellationToken = default);
```

Invoke the message handler for the `Message` (and `TransportMessage`) contained in the state of the given middleware `context`.  Returns `true` when a message handler has been invoked; else `false`.

# MessageHandlerInvoker

Type `MessageHandlerInvoker` implements the `IMessageHandlerInvoker` interface and will attempt to find a matching delegate or implementation of the required `IContextMessageHandler<>` or `IMessageHandler<>` interface.

If no delegate or handler can be found `false` is returned.

The `IServiceProvider` is used to obtain a handler.
