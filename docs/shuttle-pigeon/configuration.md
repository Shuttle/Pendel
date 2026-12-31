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

The Docker images do not contain any transport. Each transport is available as an image that contains only its binaries,
such as `shuttle/hopper-transport-azurestoragequeues`; see
[Transport images](/shuttle-hopper/implementations/plugins#transport-images) for all of them. The tag is the version of
`Shuttle.Hopper`, and has to have the same major version as that used by Shuttle.Pigeon, which is `24` for
Shuttle.Pigeon `4.0.0`.

#### Docker

Copy the transport to a volume, which is used by both the server and the web API:

```powershell
docker run --rm -v pigeon-transports:/transports shuttle/hopper-transport-azurestoragequeues:24.0.0
```

Then mount the volume, and the settings file of the transport, in each container, and set `TRANSPORTS_FOLDER` to the
folder where the volume is mounted. See the [Docker](/shuttle-pigeon/docker) and
[Docker Compose](/shuttle-pigeon/docker-compose) guides for the complete commands.

Run the transport image again, and restart the containers, to use another version of the transport.

#### Azure Container Apps

An init container copies the transport to a volume that only exists for the replica, and the settings files are mounted
from secrets. The same applies to the web API:

```bicep
template: {
  initContainers: [
    {
      name: 'transport'
      image: transportImage
      volumeMounts: [
        { volumeName: 'transports', mountPath: '/transports' }
      ]
    }
  ]
  containers: [
    {
      name: 'pigeon-server'
      image: pigeonServerImage
      env: [
        { name: 'CONFIGURATION_FOLDER', value: '/configuration' }
        { name: 'TRANSPORTS_FOLDER', value: '/transports' }
      ]
      volumeMounts: [
        { volumeName: 'transports', mountPath: '/transports' }
        { volumeName: 'configuration', mountPath: '/configuration' }
      ]
    }
  ]
  volumes: [
    { name: 'transports', storageType: 'EmptyDir' }
    {
      name: 'configuration'
      storageType: 'Secret'
      secrets: [
        { secretRef: 'appsettings', path: 'appsettings.json' }
        { secretRef: 'transport-settings', path: 'Shuttle.Hopper.AzureStorageQueues.settings.json' }
      ]
    }
  ]
}
```

#### Custom image

The transport may also be included in an image that is based on that of Shuttle.Pigeon, in which case
`TRANSPORTS_FOLDER` is not required:

::: code-group
```dockerfile [server]
FROM shuttle/pigeon-server:latest

COPY --from=shuttle/hopper-transport-azurestoragequeues:24.0.0 /plugins/ /opt/shuttle.pigeon.server/transports/
```
```dockerfile [web API]
FROM shuttle/pigeon-webapi:latest

COPY --from=shuttle/hopper-transport-azurestoragequeues:24.0.0 /plugins/ /opt/shuttle.pigeon.webapi/transports/
```
:::

#### Other transports

A transport that does not have an image is downloaded using the
[`get-transport.ps1`](https://github.com/Shuttle/Shuttle.Pigeon/blob/master/.package/get-transport.ps1) script, which
requires PowerShell, the .NET SDK and access to the NuGet sources. The folder that it creates may be mounted, or copied
to a custom image:

```powershell
./get-transport.ps1 -Package {package} -Version {version} -Runtime linux-x64
```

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
