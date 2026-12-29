# Configuration

This page covers how `Shuttle.Pigeon.Server` and `Shuttle.Pigeon.WebApi` select their transport, and how e-mail is sent
using MailKit. See the [Docker](/shuttle-pigeon/docker) and [Docker Compose](/shuttle-pigeon/docker-compose) guides for
full, runnable examples.

## Transports

The server and the web API do not reference any Hopper transport. Transports are loaded when the application starts,
using [transport plugins](/shuttle-hopper/implementations/plugins), so any of the
[supported transports](/shuttle-hopper/implementations/plugins#supported-transports) may be used without changing
Shuttle.Pigeon.

Each transport requires its binaries and a settings file, whose names are case-sensitive on Linux:

| Location | Contents |
| --- | --- |
| `{TRANSPORTS_FOLDER}/{transport}` | The binaries of the transport. The `TRANSPORTS_FOLDER` environment variable is optional and defaults to the `transports` folder of the application. |
| `{CONFIGURATION_FOLDER}/Shuttle.Hopper.{transport}.settings.json` | The settings of the transport, next to `appsettings.json`. A transport is only loaded when this file exists, and at least one is required. |

The transport used for a queue is selected by the scheme of its URI, and the URI host selects the child key of
`Options`. For example, the following `Shuttle.Hopper.RabbitMQ.settings.json` is used by `rabbitmq://local/{queue}`:

```json
{
  "Options": {
    "local": {
      "Host": "localhost",
      "Username": "shuttle",
      "Password": "shuttle!"
    }
  }
}
```

The URIs are specified in `appsettings.json`:

```json
{
  "Shuttle": {
    "Hopper": {
      "Inbox": {
        "WorkTransportUri": "rabbitmq://local/pigeon-server-work",
        "DeferredTransportUri": "rabbitmq://local/pigeon-server-deferred",
        "ErrorTransportUri": "rabbitmq://local/pigeon-server-error"
      }
    }
  }
}
```

The web API's `MessageRoutes` URI must point at the same transport as the server's work queue.

Any option may be overridden in the `Shuttle:Hopper:Transports:{transport}:Options` section of the application's
configuration, for example using an environment variable:

```text
Shuttle__Hopper__Transports__RabbitMQ__Options__local__Password
```

### Adding a transport

The Docker images contain the `AzureStorageQueues` and `RabbitMQ` transports. Any other transport is downloaded once,
when the deployment is prepared, using the
[`get-transport.ps1`](https://github.com/Shuttle/Shuttle.Pigeon/blob/master/.package/get-transport.ps1) script. No code
is required and nothing is downloaded when the applications run:

```powershell
./get-transport.ps1 -Package Shuttle.Hopper.Kafka -Version {version} -Runtime linux-x64
```

The `{version}` has to have the same major version as the `Shuttle.Hopper` packages used by Shuttle.Pigeon, which is
`24` for Shuttle.Pigeon `4.0.0`. The script requires PowerShell, the .NET SDK and access to the NuGet sources.

It creates a `transports/Kafka` folder, which can be included in an image that is based on that of Shuttle.Pigeon:

::: code-group
```dockerfile [server]
FROM shuttle/pigeon-server:latest

COPY ./transports/ /opt/shuttle.pigeon.server/transports/
```
```dockerfile [web API]
FROM shuttle/pigeon-webapi:latest

COPY ./transports/ /opt/shuttle.pigeon.webapi/transports/
```
:::

The folder of a transport may also be mounted instead. In both cases the settings are provided in
`{CONFIGURATION_FOLDER}/Shuttle.Hopper.Kafka.settings.json`.

## MailKit

E-mail may be sent over SMTP by adding the `Shuttle:Pigeon:MailKit` section to the `appsettings.json` of the server:

```json
{
  "Shuttle": {
    "Pigeon": {
      "ValidateServerCertificate": true,
      "MailKit": {
        "Host": "mail.example.com",
        "Port": 587,
        "DnsName": "*.provider.net",
        "Username": "noreply@example.com",
        "Password": "<Password>",
        "SenderAddress": "noreply@example.com",
        "SenderDisplayName": "(no-reply)"
      }
    }
  }
}
```

| Option | Description |
| --- | --- |
| `MailKit:DnsName` | Optional. The DNS name expected in the server certificate when it differs from `Host`. It must equal one of the names in the certificate, and the certificate must still be trusted. A value of `*` accepts any certificate. A `DnsName` message parameter takes precedence. |
| `MailKit:SenderAddress` | The sender that is used when a message does not specify one. |
| `ValidateServerCertificate` | Defaults to `true`. When `false` any server certificate is accepted, which exposes the mailbox credentials to interception. |
