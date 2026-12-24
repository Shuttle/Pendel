# Configuration

All Shuttle.Access-specific settings live under `Shuttle:Access` in `appsettings.json`. JWT issuer and OAuth provider
configuration have their own page — see [JSON Web Tokens](/shuttle-access/json-web-tokens) — and the
[Consistency](/shuttle-access/consistency) page covers `Shuttle:Recall:EventProcessing:ImmediateConsistency` in
detail. This page covers everything else.

Connection strings (`ConnectionStrings:Access`, `ConnectionStrings:azure`) and `Shuttle:Hopper` (queue transports and
message routes — see the [Docker](/shuttle-access/docker) and [Docker Compose](/shuttle-access/docker-compose) guides
for example values) follow standard `Shuttle.Hopper` configuration — see [Transports](#transports) below for how the
queue transport itself is selected.

## Transports

`Shuttle.Access.Server` and `Shuttle.Access.WebApi` register a Hopper transport for each transport configuration
section that is present (via `Shuttle.Access.Hosting`'s `UseConfiguredTransports`). The transport used for a queue is
selected by the scheme of its URI, and the URI host selects the named transport (the child key of the section):

| Transport | Section | URI |
| --- | --- | --- |
| Azure Storage Queues | `Shuttle:Hopper:AzureStorageQueues:{name}` | `azuresq://{name}/{queue}` |
| RabbitMQ | `Shuttle:Hopper:RabbitMQ:{name}` | `rabbitmq://{name}/{queue}` |

At least one transport section is required. For Azure Storage Queues, when neither `StorageAccount` nor
`ConnectionString` is set, the connection string named `{name}` is used — this is how the
[Docker](/shuttle-access/docker) and [Docker Compose](/shuttle-access/docker-compose) examples configure Azurite via
`ConnectionStrings:azure`.

Example using RabbitMQ instead of the default Azure Storage Queues:

```json
{
  "Shuttle": {
    "Hopper": {
      "RabbitMQ": {
        "local": {
          "Host": "localhost",
          "Username": "shuttle",
          "Password": "shuttle!"
        }
      },
      "Inbox": {
        "WorkTransportUri": "rabbitmq://local/access-server-inbox-work",
        "DeferredTransportUri": "rabbitmq://local/access-server-inbox-deferred",
        "ErrorTransportUri": "rabbitmq://local/access-error"
      }
    }
  }
}
```

The web API's `MessageRoutes` URI must point at the same transport as the server's work queue.

## `Shuttle:Access` — shared

Bound by `AccessOptions`, used by both `Shuttle.Access.WebApi` and `Shuttle.Access.Server`.

| Property | Default | Description |
| --- | --- | --- |
| `SystemTenantId` | `c3ee3908-716b-48df-abda-33b49e09be97` | Id of the built-in system tenant |
| `SystemTenantName` | `System` | Name of the built-in system tenant |
| `SystemAdministratorIdentityName` | `shuttle-admin` | Identity name seeded on first run |
| `SystemAdministratorPassword` | `shuttle-admin` | Password seeded on first run — **change this** |
| `SessionDuration` | `08:00:00` | How long a session is valid for once registered |
| `SessionRenewalTolerance` | `00:15:00` | Window before expiry within which a session is renewed rather than re-issued |
| `Mfa:Required` | `false` | Requires a second factor for every password sign-in — see [multi-factor authentication](/shuttle-access/multi-factor-authentication) |
| `Mfa:Issuer` | `Shuttle Access` | The issuer shown in the authenticator app |
| `Mfa:RecoveryCodeCount` | `10` | Recovery codes issued with an authenticator |
| `Mfa:TimeStepTolerance` | `1` | 30-second time steps on either side of the current one whose codes are accepted |

## `Shuttle:Access:Api` — `Shuttle.Access.WebApi`

Bound by `ApiOptions`.

| Property | Default | Description |
| --- | --- | --- |
| `AllowPasswordAuthentication` | `true` | Whether `POST /v1/sessions` accepts an identity name/password body |
| `OAuthRegisterUnknownIdentities` | `true` | Whether a successful OAuth sign-in registers a new identity when none exists |
| `ExtensionFolder` | `./.extension` | Folder Shuttle.Access.WebApi looks in for OAuth provider SVG icons (`{ExtensionFolder}/OAuth/{provider}.svg`) |
| `AllowedCorsOrigins` | `[]` | Origins allowed to call the web API from a browser; `*` has to be opted into, and an empty list allows any origin in the `Development` environment only |
| `SignInRateLimitPermitLimit` | `20` | Requests permitted per client IP address per window on the credential endpoints |
| `SignInRateLimitWindow` | `00:01:00` | Fixed window for `SignInRateLimitPermitLimit` |
| `ForwardedHeaders:KnownProxies` | `[]` | IP addresses of reverse proxies whose forwarded headers are trusted |
| `ForwardedHeaders:KnownNetworks` | `[]` | Networks (CIDR) of trusted reverse proxies |

## `Shuttle:Access:AuthorizationServer` — `Shuttle.Access.WebApi`

The OAuth2 / OpenID Connect authorization server — see [Authorization server](/shuttle-access/authorization-server#configuration).

## `Shuttle:Access:Authorization`

This one section is bound by two different option classes, depending on which package reads it:

- `Shuttle.Access.AspNetCore`'s `AccessAuthorizationOptions` — used by **every** application, including the web API
  itself, to secure its own endpoints (see [Securing an endpoint](/shuttle-access/home#securing-an-endpoint)).
- `Shuttle.Access.WebApi`'s `AccessAuthenticationOptions` — used **only** by the web API, because it is the sole
  deployment that validates issuers and tokens (see [Sessions](/shuttle-access/sessions)).

The properties each binds are disjoint, so a single section safely serves both:

| Property | Bound by | Default | Description |
| --- | --- | --- | --- |
| `BaseAddress` | every app except `Shuttle.Access.WebApi` | *(empty)* | Address of the `Shuttle.Access.WebApi` deployment that resolves the caller's session |
| `Realm` | every app | `API` | Realm reported on a `401` challenge |
| `TokenValidation` | every app except `Shuttle.Access.WebApi` | `Delegated` | `Local` validates the authorization server's access tokens in-process — see [Resource servers](/shuttle-access/authorization-server#resource-servers) |
| `InsecureModeEnabled` | `Shuttle.Access.WebApi` only | `false` | Logs the header and payload (never the signature) of received JWTs for diagnostics; it does not bypass validation — never enable in production |
| `Issuers` | `Shuttle.Access.WebApi` only | `[]` | Accepted JWT issuers — see [JSON Web Tokens](/shuttle-access/json-web-tokens) |

## `Shuttle:Access:Server` — `Shuttle.Access.Server`

Bound by `ServerOptions`.

| Property | Default | Description |
| --- | --- | --- |
| `MonitorKeepAliveInterval` | `00:00:15` | Interval at which the server's keep-alive heartbeat runs |
| `Timeout` | `00:02:00` | Keep-alive timeout before the server is considered unresponsive |

## `Shuttle:Access:SqlServer`

Bound by `AccessSqlServerOptions`.

| Property | Default | Description |
| --- | --- | --- |
| `ConnectionString` | *(empty)* | Overrides `ConnectionStrings:Access` when set |
| `CommandTimeout` | `00:00:30` | SQL command timeout |

## `Shuttle:Recall:SqlServer:Storage`

Bound by `SqlServerStorageOptions`, used by both `Shuttle.Access.WebApi` and `Shuttle.Access.Server`.

| Property | Default | Description |
| --- | --- | --- |
| `IdKeySecret` | *(empty)* | **Required.** Secret of at least 32 characters used to hash the unique keys |

The unique keys of identities, roles, permissions, tenants, and clients (e.g. an identity name, which may be an e-mail
address) are only stored as hashes — see [Hashing](/shuttle-recall/events/sql-server#hashing):

- The web API and the server have to use the same value. Each fails on startup when there is no secret, or when it
  differs from the one first used with the database.
- Keep the secret out of `appsettings.json` and the database: use the
  `Shuttle__Recall__SqlServer__Storage__IdKeySecret` environment variable (e.g. from a key vault), or user secrets for
  development.
- Keep a safe copy. The secret cannot be changed once it is in use, since the keys cannot be recovered from the hashes.

## `Shuttle:Access:Client` — `Shuttle.Access.RestClient`

Bound by `AccessClientOptions`. Used by any application that calls `Shuttle.Access.WebApi` as itself — see
[Calling Shuttle.Access as yourself](/shuttle-access/sessions#calling-shuttle-access-as-yourself).

| Property | Default | Description |
| --- | --- | --- |
| `BaseAddress` | *(empty)* | Address of the `Shuttle.Access.WebApi` deployment to call |
| `RenewToleranceTimeSpan` | `00:05:00` | Window before session expiry within which the client renews it |

### `Shuttle:Access:Client:PasswordAuthenticationInterceptor`

Bound by `PasswordAuthenticationInterceptorOptions`, when using `UsePasswordAuthenticationProvider(...)`.

| Property | Default | Description |
| --- | --- | --- |
| `IdentityName` | *(empty)* | Identity used to authenticate this application as itself |
| `Password` | *(empty)* | Password for `IdentityName` |
| `TenantId` | *(none)* | Tenant to authenticate against, if not the system tenant |

## Putting it together

A minimal `Shuttle.Access.WebApi` configuration, combining several of the sections above with the consistency toggle
and connection strings:

```json
{
  "ConnectionStrings": {
    "Access": "server=database;database=Access;user id=sa;password=Pass!000;TrustServerCertificate=true",
    "azure": "UseDevelopmentStorage=true;DevelopmentStorageProxyUri=http://azurite"
  },
  "Shuttle": {
    "Access": {
      "Api": {
        "AllowPasswordAuthentication": true,
        "OAuthRegisterUnknownIdentities": true
      }
    },
    "Recall": {
      "EventProcessing": {
        "ImmediateConsistency": {
          "Enabled": true
        }
      }
    }
  }
}
```

The required [`IdKeySecret`](#shuttle-recall-sqlserver-storage) is not included, since it is provided by an environment
variable or user secrets.

See the [Docker](/shuttle-access/docker) and [Docker Compose](/shuttle-access/docker-compose) guides for full,
runnable `server-appsettings.json`/`webapi-appsettings.json` examples.
