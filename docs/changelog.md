# Change log

Notable changes across the Shuttle packages, newest first. For the move to `v21`, see the [upgrade guide](/upgrade-v21).

## 2027-01 — Shuttle.Recall projections are locked during immediate handling

With [immediate consistency](/shuttle-recall/projections/overview#immediate-consistency), an event could be handled immediately and by the event processor at the same time.  A projection is now locked while it handles events immediately.  See [Shuttle.Recall.SqlServer.EventProcessing](/shuttle-recall/projections/sql-server#immediate-consistency).

The failure count and message of a projection are now cleared once the projection processes an event successfully, so that the `ProjectionProcessorFailureDurations` only apply to consecutive failures.

**BREAKING**: the `IProjectionEventService` interface has changed, which affects custom implementations.

| Change | Upgrading |
| --- | --- |
| `IProjectionEventService.ProjectionEventHandledAsync` has been replaced by [`HandleImmediatelyAsync`](/shuttle-recall/projections/overview#handleimmediatelyasync) | Invoke `handle` for each event while the event processor cannot process the projection, and record the event as handled when it returns `true` |
| The events of a save are handled by one projection at a time, where previously each event was handled by all the projections before the next event | Ensure that the handlers of a projection do not rely on another projection having handled an earlier event of the same save |
| A save waits for a projection that the event processor is busy with | Set `SqlServerEventProcessingOptions.ImmediateConsistencyLockTimeout` if the default of 5 seconds is not suitable |

Available in the `Shuttle.Recall` packages from version `25.0.0`.

## 2027-01 — Shuttle.Access transports loaded as plugins

`Shuttle.Access.Server` and `Shuttle.Access.WebApi` no longer reference any transport.  They load the configured transports when they start, using [plugins](/shuttle-hopper/implementations/plugins), so any supported transport can be used without changing Shuttle.Access.  The Docker images do not contain any transport; each is available as a [Docker image](/shuttle-hopper/implementations/plugins#plugin-images).  See [Transports](/shuttle-access/configuration#transports).

**BREAKING**: the server and the web API do not start until there are binaries, and a settings file, for at least one transport.

| Change | Upgrading |
| --- | --- |
| The Docker images do not contain any transport | [Add](/shuttle-access/configuration#adding-a-transport) at least one, using a transport image and the `PLUGINS_FOLDER` environment variable, or a custom image |
| The `Shuttle:Hopper:AzureStorageQueues` and `Shuttle:Hopper:RabbitMQ` sections are no longer used | Move the configuration names to the `Options` of `Shuttle.Hopper.AzureStorageQueues.settings.json` or `Shuttle.Hopper.RabbitMQ.settings.json`, in the same folder as `appsettings.json`, for both applications |
| The connection string with the name of an Azure Storage Queues configuration, such as `ConnectionStrings:azure`, is no longer used | Specify the `ConnectionString` in the settings file |
| Overrides, such as user secrets and environment variables, are read from `Shuttle:Plugins:Shuttle.Hopper.{transport}:Options` | Rename the relevant keys |

Available in Shuttle.Access from version `13.0.0`.

## 2027-01 — `Register` permissions of Shuttle.Access only register

The `register` permissions of Shuttle.Access now only permit registering a new entity.  Changing an existing identity, role or permission requires the `manage` permission.  The `access://roles/manage` permission (`AccessPermissions.Roles.Manage`) is new, and is registered when the application starts.

**BREAKING**: a role that only has a `register` permission can no longer be used to make changes.  A role with `access://*` is not affected.

| Change | Upgrading |
| --- | --- |
| Changing an identity, including its names, sign-in methods, roles, tenants, password, activation and authenticator, requires `access://identities/manage` rather than `access://identities/register` | Add `access://identities/manage` to the roles that change identities |
| Renaming a role, and changing its permissions, requires `access://roles/manage` rather than `access://roles/register` | Add `access://roles/manage` to the roles that change roles |
| Changing the name or description of a permission requires `access://permissions/manage` rather than `access://permissions/register` | Add `access://permissions/manage` to the roles that change permissions |
| `POST /v1/roles` accepts `access://roles/register` for the active tenant, and still accepts `access://tenants/manage`, which is required for any other tenant | None |
| `POST /v1/roles/file` requires `access://roles/register` rather than `access://permissions/register` | Add `access://roles/register` to the roles that upload a file of roles |
| `POST /v1/roles/download` and `POST /v1/permissions/download` require `access://roles/view` and `access://permissions/view` rather than `access://permissions/register` | Add the `view` permissions to the roles that download |

Available in Shuttle.Access from version `13.0.0`.

## 2027-01 — Shuttle.Access checks the tenant of roles, identities and sessions

A permission in one tenant no longer allows reading or changing the roles and identities, reading the sessions, or taking over the sign-in, of another tenant.

**BREAKING**: these requests now return a `403` status code when the active tenant is not permitted to make the change, and only return data of the active tenant when reading.

| Change | Upgrading |
| --- | --- |
| Renaming or removing a role, and changing its permissions, is only possible while the tenant of the role, or the system tenant, is active | Send the `Shuttle-Access-Tenant-Id` header with the tenant of the role |
| `GET /v1/identities/{id}/password/reset-token` and `DELETE /v1/identities/{id}/authenticator` require `access://identities/manage` in the system tenant | Assign the permission in the system tenant to whoever, or whichever application, makes the request |
| `GET /v1/roles/{id}` and `POST /v1/roles/download` only return roles of the active tenant, unless it is the system tenant | Send the `Shuttle-Access-Tenant-Id` header with the tenant of the role, or use the system tenant |
| `GET /v1/identities/{id}` and `POST /v1/identities/search` only return identities that have been added to the active tenant, without their other tenants and the roles in them, unless it is the system tenant | Assign `access://identities/view` in the system tenant to an application that needs all identities |
| `POST /v1/sessions/search` only returns the sessions of identities that have been added to the active tenant, with their permissions in that tenant, unless it is the system tenant | Assign `access://sessions/view` in the system tenant to an application that needs all sessions |
| `GET /v1/tenants/{id}` and `POST /v1/tenants/search` only return the active tenant, unless it is the system tenant | Assign `access://tenants/view` in the system tenant to an application that needs all tenants |
| `POST /v1/roles/upload` registers the roles in the active tenant, where previously it did not register any roles, and only registers missing permissions when the identity has `access://permissions/register` in the system tenant | Register the permissions first, or assign `access://permissions/register` in the system tenant |
| `POST /v1/roles/file` returns a `400` status code that names the missing permissions, or registers them when the identity has `access://permissions/register` in the system tenant, rather than accepting a file of which the roles cannot be registered | Register the permissions first, or assign `access://permissions/register` in the system tenant |
| Registering a role with the id of a role in another tenant fails, rather than adding permissions to that role | Leave out the id, or use a new one |

Available in Shuttle.Access from version `13.0.0`.

## 2027-01 — Permissions for Shuttle.Hopper.Scheduling

The schedule endpoints of `Shuttle.Hopper.Scheduling.WebApi` now require the `scheduling://schedules/view` or `scheduling://schedules/manage` permission, granted in the system tenant.  Schedules can also be managed in `Shuttle.Portal`, when its `VITE_SCHEDULING_API_URL` has been specified.

**BREAKING**: a session on its own no longer gives access to the schedules.

| Change | Upgrading |
| --- | --- |
| The `/v1/schedules` endpoints return a `403` status code without the required permission | Register the [permissions](/shuttle-scheduling/web-api#permissions), and assign them to a role in the system tenant |

## 2027-01 — Duplicate handlers are rejected

Registering a message handler of the same type more than once, using `HopperBuilder.AddMessageHandler`, now throws an `InvalidOperationException`.  Previously the check had no effect.  `AddMessageHandlersFrom` still ignores a handler when there is already one registered for the message type, so it can be combined with `AddMessageHandler`, provided that it is called last.

In `Shuttle.Recall`, registering a second event handler for the same event type in a projection now throws an `InvalidOperationException` with a relevant message, rather than a `FormatException`.

**BREAKING**: an application that registers the same message handler twice no longer starts.

| Change | Upgrading |
| --- | --- |
| `AddMessageHandler` throws when a handler of the same type has already been registered for the message type | Remove the duplicate registration, and call `AddMessageHandler` before `AddMessageHandlersFrom` |

Available in `Shuttle.Hopper` from version `24.0.0`, and in `Shuttle.Recall` from version `25.0.0`.

## 2027-01 — Message handler instances in `Shuttle.Hopper`

`HopperBuilder.AddMessageHandler(object)` now uses the message handler instance that it is given.  Previously only the type was registered, and an `IMessageHandler<T>` instance was registered as an `IContextMessageHandler<T>`.

**BREAKING**: the instance is shared by all messages, and is not disposed by the service provider.

| Change | Upgrading |
| --- | --- |
| The service provider no longer creates, or disposes, the message handler | Dispose the instance where it is created, or use `AddMessageHandler<T>(ServiceLifetime.Singleton)` |

Available in `Shuttle.Hopper` from version `24.0.0`.

## 2027-01 — `Shuttle.Reflection` and `Shuttle.Uris` archived

`Shuttle.Reflection` and `Shuttle.Uris` are no longer maintained; the last version of both is `21.0.1`.  `Shuttle.Threading` (from `22.0.0`), `Shuttle.Mediator` (after `22.0.0`), `Shuttle.Recall` (from `25.0.0`) and `Shuttle.Hopper` (from `24.0.0`) no longer reference `Shuttle.Reflection`.  No package used `Shuttle.Uris`.

**BREAKING**: code that uses `Shuttle.Reflection` without referencing it, since another Shuttle package did, no longer compiles.

| Change | Upgrading |
| --- | --- |
| `Exception.AllMessages()` is no longer available through another package | Pass the exception to the logger, e.g. `logger.LogError(exception, "...")`, or use `exception.ToString()` |
| Other `Shuttle.Reflection` extension methods are no longer available through another package | Copy the methods that are required, or reference `Shuttle.Reflection` version `21.0.1` directly |

Registering a message or event handler that implements a non-generic interface derived from the handler interface, e.g. `IOrderHandler : IMessageHandler<PlaceOrder>`, no longer fails, and registering handlers or participants from an assembly ignores interfaces and abstract classes.

The [Shuttle.Reflection](https://github.com/Shuttle-Archive/Shuttle.Reflection) and [Shuttle.Uris](https://github.com/Shuttle-Archive/Shuttle.Uris) repositories are archived (read-only) and have moved to the `Shuttle-Archive` GitHub organization.

The documentation has been moved to the [archive](/archive/shuttle-reflection) for existing code that still depends on the package.

## 2027-01 — Shuttle.Hopper.Scheduling documented

[Shuttle.Hopper.Scheduling](/shuttle-scheduling/home) sends a message whenever a schedule, defined by a cron expression, is due.  It uses `Shuttle.Hopper` version `24.0.0`, with [plugins](/shuttle-hopper/implementations/plugins), and Shuttle.Access version `13.0.0`.  The server and the web API are available as Docker images; see [Docker Compose](/shuttle-scheduling/docker-compose).  The server image does not contain any transport, so at least one has to be [added](/shuttle-scheduling/configuration#adding-a-transport).

**BREAKING**: dates are a `DateTimeOffset`, and are named accordingly.

| Change | Upgrading |
| --- | --- |
| `ScheduleNotification.NextNotification` is now `NextNotificationAt` | Update the message handlers that use it, and deploy them with the server |
| `nextNotification`, `nextNotificationFromInclusive` and `nextNotificationToExclusive` of the web API are now `nextNotificationAt`, `nextNotificationAtFromInclusive` and `nextNotificationAtToExclusive` | Update the clients of the web API |
| The `NextNotification` column is now `NextNotificationAt`, a `datetimeoffset` | Stop the server and the web API, then update the [database](/shuttle-scheduling/overview#database); existing values are kept, and are regarded as UTC |
| The connection string named `Automation` is now `Scheduling` | Rename the connection string in the configuration of the server and the web API |

## 2027-01 — Shuttle.Pigeon transports loaded as plugins

`Shuttle.Pigeon.Server` and `Shuttle.Pigeon.WebApi` no longer reference any transport.  They load the configured transports when they start, using [plugins](/shuttle-hopper/implementations/plugins), so any supported transport can be used without changing Shuttle.Pigeon.  The Docker images do not contain any transport; each is available as a [Docker image](/shuttle-hopper/implementations/plugins#plugin-images).  See [Transports](/shuttle-pigeon/configuration#transports).

**BREAKING**: the server and the web API do not start until there are binaries, and a settings file, for at least one transport.

| Change | Upgrading |
| --- | --- |
| The Docker images do not contain any transport | [Add](/shuttle-pigeon/configuration#adding-a-transport) at least one, using a transport image and the `PLUGINS_FOLDER` environment variable, or a custom image |
| The `Shuttle:Hopper:AzureStorageQueues` and `Shuttle:Hopper:RabbitMQ` sections are no longer used | Move the configuration names to the `Options` of `Shuttle.Hopper.AzureStorageQueues.settings.json` or `Shuttle.Hopper.RabbitMQ.settings.json`, in the same folder as `appsettings.json`, for both applications |
| The connection string with the name of an Azure Storage Queues configuration is no longer used | Specify the `ConnectionString` in the settings file |
| Overrides, such as user secrets and environment variables, are read from `Shuttle:Plugins:Shuttle.Hopper.{transport}:Options` | Rename the relevant keys |
| A mail server certificate that matches the `DnsName` message parameter must also be trusted | Correct the certificate of the mail server, or see the [MailKit](/shuttle-pigeon/configuration#mailkit) options |

The server also reads its configuration from environment variables, `MailKit:DnsName` has been added, `ValidateServerCertificate` applies even when there is no `DnsName`, and a registered message without a sender is sent using the default sender.

Available in Shuttle.Pigeon from version `4.0.0`.

## 2027-01 — New package: `Shuttle.Plugins`

[Shuttle.Plugins](/shuttle/shuttle-plugins) loads plugins at runtime from plugin folders, so an application does not need to reference the packages that it may be configured to use.  The `get-plugin.ps1` script downloads a package, with its dependencies, when an application is packaged or deployed.

All the Hopper transports, as well as the Sql Server subscription storage, can be [loaded as plugins](/shuttle-hopper/implementations/plugins), and custom implementations can do so by implementing `IPlugin`.  Each is also available as a [Docker image](/shuttle-hopper/implementations/plugins#plugin-images), such as `shuttle/hopper-transport-rabbitmq`, which copies its binaries to a volume that is used by the application.

Available in `Shuttle.Plugins` from version `1.0.0`, and in the `Shuttle.Hopper` packages from version `24.0.0`.

## 2027-01 — Publishing without an inbox

An application that uses `Shuttle.Hopper.SqlServer.Subscription`, but does not subscribe to any message types, no longer requires an inbox.  See [Publishing only](/shuttle-hopper/implementations/subscription/sql-server#publishing-only).

Available in `Shuttle.Hopper.SqlServer.Subscription` from version `24.0.0`.

## 2027-01 — `IHandlerContext.Context` removed

The obsolete `IHandlerContext.Context` member, which returned `MiddlewareContext`, has been removed from `Shuttle.Hopper`.

**BREAKING**: message handlers that still use `Context` no longer compile.

| Change | Upgrading |
| --- | --- |
| `IHandlerContext.Context` has been removed | Use `IHandlerContext.MiddlewareContext`, e.g. `context.MiddlewareContext.State` in place of `context.Context.State` |

Available in `Shuttle.Hopper` from version `24.0.0`.

## 2027-01 — Documentation version `2027.1`

The previous version of the documentation is available as <a href="/2026.12/" target="_self">2026.12</a>, which is also listed under "Previous versions" in the version menu.  It covers `Shuttle.Recall` prior to version `25.0.0`, and Shuttle.Access prior to version `13.0.0`.

## 2027-01 — New packages: Shuttle.Recall event encryption

[Shuttle.Recall.Encryption](/shuttle-recall/events/encryption) encrypts the event properties that are marked with the `EncryptedAttribute`, such as personal data, using a key per event stream.  Destroying the key erases those values permanently, while the rest of the event remains readable.  [Shuttle.Recall.SqlServer.Encryption](/shuttle-recall/events/sql-server-encryption) stores the keys in Sql Server.

Available from version `25.0.0`.

## 2027-01 — Rewriting saved events in `Shuttle.Recall`

`IPrimitiveEventRepository.RewriteAsync` replaces the envelopes of events that have already been saved, e.g. to encrypt or remove personal data.  See [RewriteAsync](/shuttle-recall/events/overview#rewriteasync).

**BREAKING**: custom storage implementations and middleware tests may require changes.

| Change | Upgrading |
| --- | --- |
| `IPrimitiveEventRepository` declares `RewriteAsync` | Implement the method in custom implementations; the `RecallFixture` in `Shuttle.Recall.Testing` exercises it |
| `AssembleEventEnvelopeState` exposes the `Id` of the event stream, which is the first constructor argument | Pass the id when creating the state |
| Each event envelope has its own copy of the headers in the `EventStreamBuilder` | Middleware that adds a header to one envelope to have it appear on all of them has to add it to each envelope |

Available in the `Shuttle.Recall` packages from version `25.0.0`.

## 2027-01 — `IIdKeyRepository` keys stored as hashes

The Sql Server `IIdKeyRepository` stores only a hash (HMAC-SHA256) of each key, since a key may contain personal data such as an e-mail address.  See [Hashing](/shuttle-recall/events/sql-server#hashing).

**BREAKING**: a secret is required, and existing keys have to be hashed before an application will start.

| Change | Upgrading |
| --- | --- |
| `SqlServerStorageOptions.IdKeySecret` is required when the `IIdKeyRepository` is used | Configure the same secret, of at least 32 characters, for every application that uses the database |
| The `IdKey` table contains a `Hash` in place of the `UniqueKey` | Hash the existing keys as described below; update any scripts that read or change `UniqueKey` |
| Shuttle.Access requires `Shuttle:Recall:SqlServer:Storage:IdKeySecret` | [Configure](/shuttle-access/configuration#shuttle-recall-sqlserver-storage) the same secret for the web API and the server, and hash the existing keys using `--schema "access"` |

To hash the existing keys:

1. Back up the database, and stop every application that uses it.
2. Set the `SHUTTLE_RECALL_ID_KEY_SECRET` environment variable to the secret that the applications will use.
3. Run the version `25.0.0` `Shuttle.Recall.SqlServer.Storage.Database` console application:

```bash
Shuttle.Recall.SqlServer.Storage.Database --connection-string "connection-string" --schema "dbo" --upgrade-id-keys
```

The `IdKey` table no longer contains the actual keys once they have been hashed, and they cannot be recovered from the hashes.  If the keys are still required, add the `--backup` argument to copy them to the `[dbo].[IdKeyPlainText]` table before they are replaced:

```bash
Shuttle.Recall.SqlServer.Storage.Database --connection-string "connection-string" --schema "dbo" --upgrade-id-keys --backup
```

The upgrade fails when the table already exists.  No backup is made by default, since it keeps the plain text keys, which may contain personal data, in the database; remove the table when it is no longer required.  To continue saving the plain text keys, e.g. for development, see [Keeping the plain text keys](/shuttle-recall/events/sql-server#keeping-the-plain-text-keys).

The upgrade **cannot be reversed**.  Nothing is changed when the upgrade fails, e.g. when keys that differ only by case are used more than once; the ids of those entries are listed so that they can be corrected.  Permissions granted on the `IdKey` table itself have to be granted again, and existing backups still contain the plain text keys.

Available in `Shuttle.Recall.SqlServer.Storage` from version `25.0.0`, and in the `Shuttle.Access.*` packages from version `13.0.0`.

## 2027-01 — Shuttle.Access multi-factor authentication

Password sign-ins can require a code from an authenticator app (TOTP), or a single-use recovery code.  It covers the
interactive sign-in, `POST /v1/sessions` (`OneTimeCode`) and self-service in the Portal.  `Mfa:Required` makes it
mandatory.  See [multi-factor authentication](/shuttle-access/multi-factor-authentication).

**BREAKING**: a new column is required, and `IAuthenticationService` and `AuthenticationResult` have changed.

| Change | Upgrading |
| --- | --- |
| `access.Identity.AuthenticatorRegisteredAt` | Apply the `Shuttle.Access.SqlServer` migrations |
| `IAuthenticationService.AuthenticateAsync` takes a `oneTimeCode`, and `VerifySecondFactorAsync` has been added | Calls with only a password still compile (extension method); implementations add both members |
| `AuthenticationResult(bool, string?)` is now `AuthenticationResult(AuthenticationStatus, string?)` | Use `Status`, `Authenticated` or the static results |
| `POST /v1/sessions` can return `SecondFactorRequired` / `SecondFactorEnrolmentRequired` | Ask for the code and send it in `OneTimeCode` with the password |

Available in the `Shuttle.Access.*` packages from version `13.0.0`.

## 2027-01 — Shuttle.Access authorization server

The Shuttle.Access web API can act as an OAuth2 / OpenID Connect [authorization server](/shuttle-access/authorization-server) (OpenIddict).  It covers OAuth2 clients, the client credentials grant, interactive sign-in with the authorization code flow and PKCE, sign-out everywhere, and `Local` access token validation in `Shuttle.Access.AspNetCore`.  For production it loads certificates from Azure Key Vault, rotates them with `ActivateAt`, and keeps a shared, protected Data Protection key ring.

**BREAKING**: generated passwords are no longer persisted, published or returned, and new tables are required.

| Change | Upgrading |
| --- | --- |
| `GeneratedPassword` (`RegisterIdentity`, `IdentityRegistered`, the `Identity` contract) is obsolete and ignored | Deliver a generated password to the user by other means (e.g. a password reset); passwords are hashed with `IHashingService`, and existing hashes are re-hashed on the next sign-in |
| New tables (`access.Client`, `access.ClientApplication`, `access.ClientAuthorization`, `access.ClientScope`, `access.ClientToken`, `access.DataProtectionKey`) | Apply the `Shuttle.Access.SqlServer` migrations |
| `Shuttle:Access:Api:ForwardedHeaders` | Behind a TLS-terminating proxy, list the proxy (`KnownProxies` / `KnownNetworks`) |

Available in the `Shuttle.Access.*` packages from version `13.0.0`.

## 2026-12 — `IHandlerContext.MiddlewareContext`

`IHandlerContext.Context` has been renamed to `IHandlerContext.MiddlewareContext`, so that a message handler reads `context.MiddlewareContext.State` (or `context.MiddlewareContext.Features`) rather than `context.Context.State`.  `IHandlerContext.Context` remains as an obsolete member that returns `MiddlewareContext`, and will be removed in the next major version.

Available in `Shuttle.Hopper` from version `23.1.0`.  Custom `IHandlerContext` implementations have to implement `MiddlewareContext` in place of `Context`.

## 2026-12 — `ToSelf` with an additional inbox name

`TransportMessageBuilder.ToSelf(string inboxName)` sends a message to the [additional inbox](/shuttle-hopper/options/additional-inboxes#sending-to-an-additional-inbox) of the sending endpoint with the given name.  Unlike `ToInbox`, a name that has not been configured does not throw: a warning is logged and the message is sent to the primary inbox, so an endpoint may target an optional additional inbox that is not configured in every deployment.

Available in `Shuttle.Hopper` from version `23.0.0`.

## 2026-12 — `Shuttle.Pipelines` archived

`Shuttle.Pipelines` and `Shuttle.Pipelines.OpenTelemetry` are no longer maintained; the last version is `21.0.4`.  No Shuttle package depends on them any longer: [Shuttle.Middleware](/shuttle/shuttle-middleware) replaces them in `Shuttle.Hopper` (from `23.0.0`), `Shuttle.Recall` (from `24.0.0`), and `Shuttle.Mediator` (from `22.0.0`).

`Shuttle.Core.Pipelines.Logging` (last version `21.0.1-beta`), which logged pipeline events, is no longer maintained either.

The [Shuttle.Pipelines](https://github.com/Shuttle-Archive/Shuttle.Pipelines) and [Shuttle.Core.Pipelines.Logging](https://github.com/Shuttle-Archive/Shuttle.Core.Pipelines.Logging) repositories are archived (read-only) and have moved to the `Shuttle-Archive` GitHub organization.

The documentation has been moved to the [archive](/archive/shuttle-pipelines) for existing code that still depends on the packages.

## 2026-12 — New package: `Shuttle.Middleware`

[Shuttle.Middleware](/shuttle/shuttle-middleware) provides typed, composable middleware with named insertion points. A composite middleware (`Middleware<TState>`) invokes an ordered chain of middleware (`IMiddleware<TState>`) in which each middleware wraps everything downstream of it, so ambient context such as a `TransactionScope` or an `AsyncLocal` value flows to all downstream middleware. Each middleware type is also an anchor, so other packages can insert middleware before or after it, replace it, or remove it without changing the composite middleware.

Available from version `1.0.0`:

| Feature | Description |
| --- | --- |
| Typed state | Every invocation receives a new state instance. `IMiddleware<in TState>` is contravariant, so a middleware written against a capability interface (or `object`) can be used in any composite middleware whose state implements it. Data that is not part of the state goes into `context.Features` (`IFeatureCollection`). |
| Definitions | `services.AddMiddleware().AddMiddleware<TMiddleware>(definition => ...)` defines the base chain; `ConfigureMiddleware<TMiddleware>` modifies it using `InsertBefore`, `InsertAfter`, `Replace`, and `Remove`, always after the base definition, regardless of registration order. |
| Delegate middleware | `Add`, `InsertBefore`, and `InsertAfter` accept in-line delegates, like ASP.NET Core's `app.Use`; `Run` appends a terminal delegate, like `app.Run`. |
| Nesting | A composite middleware is itself a middleware, so composite middleware can be nested; this replaces the stages of [Shuttle.Pipelines](/archive/shuttle-pipelines). |
| Validation | Every definition is validated (missing anchors, duplicates, incompatible state, unregistered middleware, a terminal middleware that is not last) on host startup (`ValidateOnStart`) or when first used, with all errors reported together. |
| Aborting | A middleware has to call either `next` or `context.Abort()`; returning without doing either throws an `InvalidOperationException`. `InvokeAsync` returns `false` when the invocation was aborted. |
| Observability | `MiddlewareOptions` raises `MiddlewareStarting`, `MiddlewareCompleted`, `MiddlewareAborted`, and `MiddlewareFailed` for every middleware, without any changes to the middleware. |

## 2026-12 — `Shuttle.Hopper` built on `Shuttle.Middleware`

**BREAKING**: `Shuttle.Hopper` no longer depends on `Shuttle.Pipelines`.  All message processing is performed by composite middleware ([Shuttle.Middleware](/shuttle/shuttle-middleware)), so functionality can be inserted before or after any part of the processing without changing Hopper.  See [Middleware](/shuttle-hopper/guide/essentials/middleware).

Applies to all `Shuttle.Hopper` packages from version `23.0.0`:

| Change | Upgrading |
| --- | --- |
| The pipelines (`InboxMessagePipeline`, `OutboxPipeline`, `DeferredMessagePipeline`, `TransportMessagePipeline`, `DispatchTransportMessagePipeline`, `StartupPipeline`, `ShutdownPipeline`), their observers, `StateKeys` and the `IState` extensions have been removed. | Use the corresponding composite middleware (`InboxMessageMiddleware`, `OutboxMiddleware`, and so on).  Replace a custom observer with a middleware that is inserted using `services.ConfigureMiddleware<TMiddleware>(...)`. |
| `ITransport` operations take an `IMiddlewareContext` in place of an `IPipeline`. | Update custom `ITransport` implementations; use `context.GetTransportMessage()` to obtain the `TransportMessage` of the invocation. |
| `IHandlerContext.State` has been replaced by `IHandlerContext.Context` (`IMiddlewareContext<IInboxMessageState>`). | Read values from `context.Context.State` (or `context.Context.Features`). |
| Event arguments derive from `MiddlewareContextEventArgs` (with a `Context` property) in place of `PipelineEventArgs` / `PipelineContextEventArgs`; `DeferredMessageReturned` is an `AsyncEvent<MiddlewareContextEventArgs>`. | Replace `args.Pipeline` with `args.Context`. |
| `IBusPolicy` methods take `(IMiddlewareContext<IMessageFailureState> context, Exception exception)`. | Update custom policies. |
| `IMessageHandlerInvoker.InvokeAsync` takes an `IMiddlewareContext<IInboxMessageState>`. | Update custom invokers. |
| `Shuttle.Hopper.OpenTelemetry` traces composite middleware invocations using `TraceContextMiddleware` and `MessageActivityMiddleware`; `PipelineOptionsTelemetryExtensions` has been replaced by `MiddlewareOptionsTelemetryExtensions`. | Activities are named after the composite middleware type rather than the pipeline type. |
| `Shuttle.Hopper.SqlServer.Queue` and `Shuttle.Hopper.SqlServer.Subscription` use middleware (`OutboxTransactionMiddleware<TDbContext>`, `SubscriptionMiddleware`) in place of hosted services and observers. | No changes are required when using `UseOutboxDbContext<TDbContext>()` and `UseSqlServerSubscription(...)`. |

## 2026-12 — `Shuttle.Mediator` built on `Shuttle.Middleware`

**BREAKING**: `IMediator` now invokes a composite middleware ([Shuttle.Middleware](/shuttle/shuttle-middleware)) for every message that is sent. The default `MediatorMiddleware` contains only the `IParticipantInvoker` middleware, which invokes the participants, so additional middleware (validation, transactions, logging) may be inserted before or after the participants without changing them. See [Shuttle.Mediator](/shuttle/shuttle-mediator#middleware).

Applies to `Shuttle.Mediator` and `Shuttle.Mediator.OpenTelemetry` from version `22.0.0`:

| Change | Upgrading |
| --- | --- |
| `IMediator` declares only `Task<bool> SendAsync<TMiddleware>(object message, CancellationToken)`. | Calls to `mediator.SendAsync(message)` compile unchanged: the default overload is now an extension method (`MediatorExtensions`) that calls `SendAsync<MediatorMiddleware>`. Custom `IMediator` implementations, decorators, and mocks need only implement or set up `SendAsync<TMiddleware>`. |
| `SendAsync` returns `Task<bool>` instead of `Task`. | `false` indicates that a middleware aborted the invocation; `SendEventArgs.Completed` exposes the same in the `Sent` event. Recompile against the new version. |
| The `Mediator` constructor no longer takes an `IParticipantDelegateProvider`. | Resolve `IMediator` from the service provider rather than constructing `Mediator` directly; participant delegates are invoked by `IParticipantInvoker`. |
| `MediatorBuilder` adds `ConfigureMiddleware`, `ConfigureMiddleware<TMiddleware>`, `AddMiddleware<TMiddleware>`, and `AddMiddleware<TService, TImplementation>`. | Optional: register mediator middleware and invoke a specific one using `mediator.SendAsync<TMiddleware>(message)`. |

## 2026-12 — `Shuttle.Recall` built on `Shuttle.Middleware`

**BREAKING**: `Shuttle.Recall` no longer depends on `Shuttle.Pipelines`.  Every event store operation and every projection event is processed by composite middleware ([Shuttle.Middleware](/shuttle/shuttle-middleware)), so functionality can be inserted before or after any part of the processing without changing Recall.  See [Middleware](/shuttle-recall/middleware).

Applies to all `Shuttle.Recall` packages from version `24.0.0`:

| Change | Upgrading |
| --- | --- |
| The pipelines (`GetEventStreamPipeline`, `SaveEventStreamPipeline`, `RemoveEventStreamPipeline`, `AssembleEventEnvelopePipeline`, `GetEventEnvelopePipeline`, `EventProcessorStartupPipeline`, `EventProcessingPipeline`), their observers, pipeline events, `StateKeys` and the `PipelineStateExtensions` have been removed. | Use the corresponding composite middleware (`GetEventStreamMiddleware`, `SaveEventStreamMiddleware`, and so on) and their typed state classes (`SaveEventStreamState`, `EventProcessingState`, and so on).  Replace a custom observer with a middleware that is inserted using `services.ConfigureMiddleware<TMiddleware>(...)`. |
| `IProjectionEventService` methods take an `IMiddlewareContext<EventProcessingState>` in place of an `IPipelineContext<T>`, and `PipelineFailedAsync` has been replaced by `EventProcessingFailedAsync(context, exception, cancellationToken)`. | Update custom `IProjectionEventService` implementations; read the projection event from `context.State.ProjectionEvent` in place of `pipeline.State.GetProjectionEvent()`. |
| `IEventHandlerInvoker.InvokeAsync` takes an `IMiddlewareContext<EventProcessingState>`. | Update custom invokers. |
| `EventHandledEventArgs`, `ImmediateConsistencyFailedEventArgs` and `PrimitiveEventsSavedEventArgs` derive from `MiddlewareContextEventArgs` (with a `Context` property) in place of exposing the pipeline. | Replace `args.Pipeline` with `args.Context`. |
| `Shuttle.Recall.OpenTelemetry` no longer refers to `Shuttle.Pipelines.OpenTelemetry`. | Remove `services.AddPipelines().AddOpenTelemetry()` and the `Shuttle.Pipelines` meter; subscribe to the `MiddlewareOptions` events for middleware-level instrumentation. |

## 2026-11 — Hopper implementation options moved under `Shuttle:Hopper`

**BREAKING**: The configuration sections for all `Shuttle.Hopper` transport and subscription implementations have moved from `Shuttle:{Implementation}` to `Shuttle:Hopper:{Implementation}`. This places them alongside the core `Shuttle:Hopper` options, so all service bus configuration now lives in a single section.

Applies to the following packages from version `22.1.2`:

| Package | Previous section | New section |
| --- | --- | --- |
| `Shuttle.Hopper.AmazonSqs` | `Shuttle:AmazonSqs` | `Shuttle:Hopper:AmazonSqs` |
| `Shuttle.Hopper.AzureEventHubs` | `Shuttle:AzureEventHubs` | `Shuttle:Hopper:AzureEventHubs` |
| `Shuttle.Hopper.AzureStorageQueues` | `Shuttle:AzureStorageQueues` | `Shuttle:Hopper:AzureStorageQueues` |
| `Shuttle.Hopper.Kafka` | `Shuttle:Kafka` | `Shuttle:Hopper:Kafka` |
| `Shuttle.Hopper.RabbitMQ` | `Shuttle:RabbitMQ` | `Shuttle:Hopper:RabbitMQ` |
| `Shuttle.Hopper.SqlServer.Queue` | `Shuttle:SqlServerQueue` | `Shuttle:Hopper:SqlServerQueue` |
| `Shuttle.Hopper.SqlServer.Subscription` | `Shuttle:SqlServer:Subscription` | `Shuttle:Hopper:SqlServer:Subscription` |

### Upgrading

Move each implementation section into the `Hopper` section of your configuration. For example, the following `appsettings.json`:

```json
{
  "Shuttle": {
    "Hopper": {
      "Inbox": {
        "WorkTransportUri": "rabbitmq://local/inbox-work"
      }
    },
    "RabbitMQ": {
      "local": {
        "Host": "127.0.0.1"
      }
    }
  }
}
```

becomes:

```json
{
  "Shuttle": {
    "Hopper": {
      "Inbox": {
        "WorkTransportUri": "rabbitmq://local/inbox-work"
      },
      "RabbitMQ": {
        "local": {
          "Host": "127.0.0.1"
        }
      }
    }
  }
}
```

The same applies to environment variables and any other configuration provider, e.g. `Shuttle__RabbitMQ__local__Host` becomes `Shuttle__Hopper__RabbitMQ__local__Host`.

Code that binds options using the `SectionName` constant (e.g. `RabbitMQOptions.SectionName`) picks up the new path automatically. Options configured in code through the builder (e.g. `UseRabbitMQ(builder => ...)`) are not affected.

::: warning
A section left at the old path is no longer read and no error is raised for it. The named options referenced by the transport URI (e.g. `local` in `rabbitmq://local/...`) will then contain only default values, so connections typically fail at runtime.
:::
