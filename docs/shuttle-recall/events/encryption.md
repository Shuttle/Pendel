# Shuttle.Recall.Encryption

Encrypts selected properties of events, such as personal data, using a key per event stream.  Destroying the key erases those values permanently, while the rest of the event remains readable and can still be processed.

## Installation

```bash
dotnet add package Shuttle.Recall.Encryption
```

To store the keys in Sql Server, install [Shuttle.Recall.SqlServer.Encryption](/shuttle-recall/events/sql-server-encryption) instead, which includes this package.

## Marking properties

Add the `EncryptedAttribute` to the properties to encrypt:

```c#
public class CustomerRegistered
{
    [Encrypted]
    public string Name { get; set; } = string.Empty;

    public string Country { get; set; } = string.Empty;
}

// a positional record has to target the property
public record CustomerRenamed([property: Encrypted] string Name, string Reason);
```

Encrypted properties may be of any type, and may be nested in objects and collections.  `null` values are not encrypted.

## Configuration

Register the encryption along with an implementation of [`IEncryptionKeyStore`](#iencryptionkeystore):

```c#
services
    .AddRecall()
    .AddEventEncryption<MyEncryptionKeyStore>(options =>
    {
        options.RedactedText = "[redacted]";
    });
```

`EventEncryptionOptions` has the following property:

| Property | Default | Description |
|----------|---------|-------------|
| `RedactedText` | `"[redacted]"` | The value of an encrypted `string` property once the key has been destroyed. Any other type receives its default value, e.g. `null` or `0`. |

Event handlers and aggregates have to allow for these replacement values, so a property that is not a `string` should preferably be nullable.

## IEncryptionKeyStore

```c#
Task<EncryptionKey> GetAsync(Guid streamId, CancellationToken cancellationToken = default);
Task<EncryptionKey?> FindAsync(Guid keyId, CancellationToken cancellationToken = default);
Task DestroyAsync(Guid streamId, CancellationToken cancellationToken = default);
```

| Method | Description |
|--------|-------------|
| `GetAsync` | Returns the key used to encrypt new data for the event stream, creating it when there is none. Concurrent invocations may not lose a key that has been returned, and a destroyed key may not be returned. |
| `FindAsync` | Returns the key, including one that has been destroyed; else `null` when the key is unknown. |
| `DestroyAsync` | Destroys the values of all the keys of the event stream. |

A custom implementation has to allow for the following:

- Keys have to be stored, and backed up, separately from the events.  An event that is restored from a backup stays erased only if the key is not restored as well, so backups of the keys should have a short retention period.
- The id of a destroyed key has to be retained, using an `EncryptionKey` where the `Value` is `null`.  An unknown key throws an `EncryptionKeyException`, since a key store that is unavailable or misconfigured would otherwise look like an erasure.
- The key values should themselves be protected, e.g. by a key vault.

## How it works

Each event is encrypted using a new data key (AES-256-GCM).  The data key is encrypted with the key of the event stream and stored in the `encryption-data-key` header of the event, with the id of the event stream's key in the `encryption-key-id` header.  An event without any encrypted values does not require a key.

## Erasing data

Destroying the key makes the encrypted values of all the events in the stream unreadable:

```c#
await encryptionKeyStore.DestroyAsync(streamId);
```

This only affects the events, so an application also has to:

1. Remove any [`IIdKeyRepository`](/shuttle-recall/events/sql-server#iidkeyrepository) keys that are derived from personal data.  Only a hash of each key is stored, but it still relates to a person.
2. Save an event, e.g. `PersonalDataErased`, that projections handle by clearing the personal data that they have stored.
3. Record the erasure outside of the event store, so that it can be applied again after restoring a backup.

## Existing events

Events that were saved before a property was marked remain readable, but they are not encrypted.  They can be encrypted by [rewriting](/shuttle-recall/events/overview#rewriteasync) them.  Backups made before the events were rewritten still contain the original data.

## Restrictions

- The `JsonSerializer` of [Shuttle.Serialization](/shuttle/shuttle-serialization) is required; saving an event using any other serializer throws an exception.
- A property may not have both an `EncryptedAttribute` and a `JsonConverterAttribute`.  A custom converter for a type that *contains* encrypted properties bypasses the encryption, as the converter is responsible for writing those properties.
- Do not remove the `EncryptedAttribute` from a property that has been saved, as the encrypted value could then not be read.
- Properties are only encrypted by the event store.  Serializing the same type elsewhere, e.g. to send it as a message, does not encrypt anything.
