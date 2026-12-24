# Events

## Configuration

`Shuttle.Recall`'s core options are bound from a `RecallOptions` instance passed to `AddRecall`. `RecallOptions.SectionName` is `"Shuttle:Recall"`; this package does not bind the section automatically, so you would do so yourself:

```c#
services.AddRecall(options =>
{
    configuration.GetSection(RecallOptions.SectionName).Bind(options);
});
```

The `EventStore` property (`EventStoreOptions`) governs how domain events are applied to an object via [`Apply`](#apply):

| Property | Default | Description |
|----------|---------|-------------|
| `EventHandlingMethodName` | `"On"` | Name of the convention-based method invoked for each event, e.g. `private void On(SomeEvent someEvent)` (see [`Apply`](#apply) below) |
| `BindingFlags` | `Instance, NonPublic` | Reflection binding flags used to locate that method on the target object |
| `PrimitiveEventSequencerIdleDurations` | *(see below)* | Successive idle-wait durations used between primitive-event-sequencing passes when nothing was sequenced; the last entry repeats once exhausted. Defaults to `EventStoreOptions.DefaultPrimitiveEventSequencerIdleDurations` when left empty. Only relevant once sequencing has been enabled via `RecallBuilder.RegisterPrimitiveEventSequencing()` |
| `PrimitiveEventsSaved` | | Code-only `AsyncEvent<PrimitiveEventsSavedEventArgs>` (not bindable from JSON) raised by the `ISavePrimitiveEventsMiddleware` once the primitive events of a save have been persisted. Its `Context` property exposes the `IMiddlewareContext` of the invocation |

```json
{
  "Shuttle": {
    "Recall": {
      "EventStore": {
        "EventHandlingMethodName": "On",
        "BindingFlags": "Instance, NonPublic",
        "PrimitiveEventSequencerIdleDurations": [ "00:00:00.250", "00:00:00.250", "00:00:00.250", "00:00:00.250", "00:00:00.500", "00:00:00.500", "00:00:01" ]
      }
    }
  }
}
```

`RecallOptions.EventProcessing` (`EventProcessingOptions`) is documented in [Projections: Configuration](/shuttle-recall/projections/overview#configuration). `RecallOptions.Operation` is a code-only `AsyncEvent<OperationEventArgs>` hook (not bindable from JSON) raised around internal operations such as event-stream persistence and primitive-event sequencing — useful for logging/tracing.

`IEventStore.GetAsync`, `SaveAsync` and `RemoveAsync` are performed by the `GetEventStreamMiddleware`, `SaveEventStreamMiddleware` and `RemoveEventStreamMiddleware` respectively, so functionality may be inserted into any of them — see [Middleware](/shuttle-recall/middleware).

### Primitive event sequencing

Saved primitive events are assigned a global `SequenceNumber` by an `IPrimitiveEventSequencer` (provided by the storage implementation, e.g. `Shuttle.Recall.SqlServer.Storage`), which projections use to process events in order.  Call `RegisterPrimitiveEventSequencing()` to run the sequencer in the background:

```c#
services
    .AddRecall()
    .UseSqlServerEventStorage(options => { ... })
    .RegisterPrimitiveEventSequencing();
```

An `IPrimitiveEventSequencer` implementation has to be registered before `RegisterPrimitiveEventSequencing()` is called; otherwise an `ApplicationException` is thrown.

## EventStore

An `EventStream` contains events for a given `Guid` identifier and is kept outside of your object at all times.

Your domain object would only be concerned about handling the relevant commands issued to it and returning one or more events from those methods.  These will then be added to your `EventStream` before being persisted using an `IEventStore` implementation.

``` c#
var store = serviceProvider.GetRequiredService<IEventStore>();

var aggregate = new Aggregate(Guid.NewGuid());

var eventStream = await store.GetAsync(aggregate.Id);

eventStream.Add(aggregate.Move(moveCommand));

await store.SaveAsync(eventStream);

eventStream = await store.GetAsync(aggregate.Id);

Assert.IsFalse(eventStream.IsEmpty);

await store.RemoveAsync(aggregate.Id);

eventStream = await store.GetAsync(aggregate.Id);

Assert.IsTrue(eventStream.IsEmpty);
```

## EventStream

Typically you would not create an `EventStream` directly but rather make use of an `IEventStore.GetAsync` method.  You would, however, add events to an `EventStream` and call the `Apply` method to apply all events within the stream to a given object.

An event stream has a `Guid` identifier that is the surrogate key used by the `IEventStore` for your aggregate.  It also has a version number that starts at 1.  Each time an event is added to the stream the version is incremented by 1 and the version number is assigned to the event.  This version is used to check for concurrency violations.  When you get an `EventStream` from an `IEventStore` implementation the initial version is set the in the stream.  When you try to save the event stream and the version of the event stream in the store does not match the initial version of the stream an `EventStreamConcurrencyException` is raised by the `IEventStore` implementation.

As you can imagine, over time an `EventStream` may become quite large.  You would need to explicitly deal with these situations by modeling an appropriate solution, such as when using the [Closing the Books pattern](https://event-driven.io/en/closing_the_books_in_practice/).  This would result in multiple aggregate roots representing a subset of the events.  You would, typically, have an overarching aggregate root that manages these subsets.  Event ordering is determined by a `CorrelationId` on the aggregate roots.  Your aggregate root the manages this subsets would set the `CorrelationId` for itself and the subsets.  IN this way, the projection sequence is maintained.  Projection implemenations will use the `CorrelationId` and `SequenceNumber` to determine the sequence.  If no `CorrelationId` is set, then the `Id` and `SequenceNumber` will be used.

### Constructor

``` c#
public EventStream(Guid id, IEventMethodInvoker eventMethodInvoker);
public EventStream(Guid id, int version, IEventMethodInvoker eventMethodInvoker, IEnumerable<DomainEvent>? events = null)
```

Creates a new `EventStream` instance with the given properties.  The `IEventMethodInvoker` is responsible for invoking the relevant method related to the event on a provided aggregate instance.

### Properties

``` c#
public Guid? CorrelationId { get; private set; }
public Guid Id { get; private set; }
public int Version { get; private set; }
public int Count => (_events?.Count ?? 0) + _appendedEvents.Count;
public bool IsEmpty => Count == 0;
public bool Removed { get; private set; }
```

### Remove

``` c#
public EventStream Remove()
```

This will set the `Removed` property to `true`.  When the `EventStream` is saved using an `IEventStore` implementation it is the responsibility of the event store to remove all the events associated with the `Id`.

### Commit

``` c#
public EventStream Commit()
```

Adds any appended events to the events and makes the initial version of the stream the current version which is the version number of the last event appended.

### Add

``` c#
public EventStream Add(object @event)
```

Adds a new event to the stream with the next version number applied.  This is an instance of any class.  Events will be defined by your domain:

``` c#
public class ItemAdded
{
    public Guid ProductId { get; set; }
    public string Description { get; set; }
    public decimal Price { get; set; }
}

var stream = await eventStore.GetAsync(Guid.NewGuid());

var itemAdded = new ItemAdded
        {
            ProductId = Guid.NewGuid(),
            Description = "SampleItem",
            Price = 125.50
        };
                
stream.Add(itemAdded);
```

It will be up to the event store implementation to serialize the event data and persist it.

### ShouldSave

``` c#
public bool ShouldSave()
```

Returns `true` if there are are any appended events; else `false`.

### GetEvents

``` c#
public IEnumerable<DomainEvent> GetEvents(EventRegistrationType type = EventRegistrationType.Appended)
```

Returns the events represented by the given `EventRegistrationType`.

### Apply

``` c#
public EventStream Apply(object instance);
```

Applies all the *committed* events in the stream (see [`GetEvents`](#getevents) above) against the given object by calling the `IEventMethodInvoker` provided to the event stream constructor. If the target object has no matching event-handling method for one of the events, an `UnhandledEventException` is thrown.

The following is an example of an event method:

``` c#
private void On(Sample.Events.v1.SomeEvent someEvent)
{
    _someData = someEvent.SomeData;
}
```

### ConcurrencyInvariant

``` c#
public EventStream ConcurrencyInvariant(int expectedVersion)
```

If the event stream's version is not at the `expectedVersion` an `EventStreamConcurrencyException` is thrown.

### WithCorrelationId

``` c#
public EventStream WithCorrelationId(Guid correlationId)
```

Sets the `CorrelationId` used to determine projection sequencing (see [above](#eventstream)). Throws `InvalidOperationException` if a `CorrelationId` has already been set on the stream.

`Add`, `Apply`, `Commit`, `ConcurrencyInvariant`, `Remove`, and `WithCorrelationId` all return the `EventStream` itself, so calls can be chained, e.g. `stream.WithCorrelationId(id).Add(eventA).Add(eventB)`.

## EventStreamBuilder

Both `IEventStore.GetAsync` and `IEventStore.SaveAsync` accept an optional `Action<EventStreamBuilder>` used to customize a single call.  A new `EventStreamBuilder` instance is created for each call, so any options set on it only apply to that call.

### Properties

``` c#
public List<EnvelopeHeader> Headers { get; set; }
public bool ImmediateConsistency { get; }
```

### AddHeader

``` c#
public EventStreamBuilder AddHeader(string key, string value)
```

Adds a header that is stored alongside every event appended in this call, on both `GetAsync` and `SaveAsync`:

``` c#
var stream = await store.GetAsync(id, builder =>
{
    builder.AddHeader("key", "value");
});
```

### WithImmediateConsistency

``` c#
public EventStreamBuilder WithImmediateConsistency()
```

Only relevant on `SaveAsync`.  Requests [immediate consistency](/shuttle-recall/projections/overview#immediate-consistency) processing for this save, regardless of whether `RecallOptions.EventProcessing.ImmediateConsistency.Enabled` is set.  The request applies to every registered projection; `ImmediateConsistency.IncludedProjections`/`ExcludedProjections` are not applied to it:

``` c#
await store.SaveAsync(eventStream, builder =>
{
    builder.WithImmediateConsistency();
});
```

# IEventStore

An `IEventStore` implementation should be able to persist and retrieve an `EventStream`:

### Get

``` c#
Task<EventStream> GetAsync(Guid id, Action<EventStreamBuilder>? builder = null, CancellationToken cancellationToken = default);
```

Returns an `EventStream` containing all events available for the `id`; if it is a new stream where there are no event available, an empty stream is returned.

Passing an empty `Guid` (`00000000-0000-0000-0000-000000000000`) will immediately return a new, empty, stream.

### Remove

``` c#
Task RemoveAsync(Guid id, CancellationToken cancellationToken = default);
```

All events that belong to the given `id` are removed.

### Save

``` c#
Task<IEnumerable<EventEnvelope>> SaveAsync(EventStream eventStream, Action<EventStreamBuilder>? builder = null, CancellationToken cancellationToken = default);
```

 Persists the given `EventStream`.  See [EventStreamBuilder](#eventstreambuilder) above for the options available via `builder`.

# IPrimitiveEventRepository

The low-level repository that a storage implementation provides, and that the `IEventStore` uses to read and save the serialized events.  It is not required for normal use.

### RewriteAsync

``` c#
Task RewriteAsync(IEnumerable<PrimitiveEvent> primitiveEvents, CancellationToken cancellationToken = default);
```

Replaces the `EventEnvelope` of events that have already been saved.  This changes history, so it is deliberately not available on the `IEventStore`.  It is intended for exceptional cases, such as [encrypting](/shuttle-recall/events/encryption#existing-events) or removing personal data.

Each event is matched on its `Id`, `Version`, and `EventId`, and an `InvalidOperationException` is thrown when there is no match.  Nothing other than the `EventEnvelope` is changed.  Use a transaction when all the events have to be rewritten, or none.

This example uses the middleware that the event store uses to read and assemble the envelopes, so that any encryption is applied as well:

``` c#
var rewritten = new List<PrimitiveEvent>();

foreach (var primitiveEvent in await primitiveEventRepository.GetAsync(streamId))
{
    var getState = new GetEventEnvelopeState(primitiveEvent);

    await getEventEnvelopeMiddleware.InvokeAsync(getState); // IGetEventEnvelopeMiddleware

    var original = getState.EventEnvelope!;
    var assembleState = new AssembleEventEnvelopeState(primitiveEvent.Id, getState.DomainEvent!, new() { Headers = original.Headers });

    await assembleEventEnvelopeMiddleware.InvokeAsync(assembleState); // IAssembleEventEnvelopeMiddleware

    var eventEnvelope = assembleState.EventEnvelope!;

    // a new envelope receives new values, so the original values have to be restored
    eventEnvelope.EventId = original.EventId;
    eventEnvelope.RecordedAt = original.RecordedAt;

    var bytes = await (await serializer.SerializeAsync(eventEnvelope)).ToBytesAsync();

    rewritten.Add(new(primitiveEvent.Id, primitiveEvent.EventId, primitiveEvent.Version, primitiveEvent.EventType, bytes, primitiveEvent.RecordedAt));
}

await primitiveEventRepository.RewriteAsync(rewritten);
```

Projections that have already processed an event are not affected by the rewrite, and an event processor may still have the previous version of an event cached for a short while.  Save another event that projections can use to update their data.
