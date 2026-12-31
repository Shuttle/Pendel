# Configuration

Both `Shuttle.Hopper.Scheduling.Server` and `Shuttle.Hopper.Scheduling.WebApi` require the `CONFIGURATION_FOLDER` environment variable, which specifies the folder that contains `appsettings.json`.

## Server

```json
{
  "ConnectionStrings": {
    "Scheduling": "Server=.;Database=Scheduling;User ID=sa;Password=Pass!000;TrustServerCertificate=True",
    "Subscription": "Server=.;Database=Scheduling;User ID=sa;Password=Pass!000;TrustServerCertificate=True"
  }
}
```

The server only sends messages, so it does not require an inbox.

### Transports

The server does not reference any Hopper transport. Transports are loaded when it starts, using [plugins](/shuttle-hopper/implementations/plugins), so any of the [supported transports](/shuttle-hopper/implementations/plugins#supported-transports) may be used.

Each transport requires its binaries and a settings file, whose names are case-sensitive on Linux:

| Location | Contents |
| --- | --- |
| `{PLUGINS_FOLDER}/Shuttle.Hopper.{transport}` | The binaries of the transport. The `PLUGINS_FOLDER` environment variable is optional and defaults to the `plugins` folder of the application. |
| `{CONFIGURATION_FOLDER}/Shuttle.Hopper.{transport}.settings.json` | The settings of the transport, next to `appsettings.json`. A transport is only loaded when this file exists, and at least one is required. |

A transport is required for the scheme of every queue that receives notifications.

The URI host selects the child key of `Options`. For example, the following `Shuttle.Hopper.AzureStorageQueues.settings.json` is used by `azuresq://azure/{queue}`:

```json
{
  "Options": {
    "azure": {
      "ConnectionString": "UseDevelopmentStorage=true"
    }
  }
}
```

### Adding a transport

Only the server requires a transport, since the web API does not send messages. Each transport is available as an image that contains only its binaries, such as `shuttle/hopper-transport-azurestoragequeues`; see [Plugin images](/shuttle-hopper/implementations/plugins#plugin-images) for all of them. The tag is the version of `Shuttle.Hopper`, and has to have the same major version as that used by Shuttle.Hopper.Scheduling, which is `24` for Shuttle.Hopper.Scheduling `1.0.0`.

#### Docker

Copy the transport to a volume:

```powershell
docker run --rm -v scheduling-plugins:/target shuttle/hopper-transport-azurestoragequeues:24.0.0
```

Then mount the volume, and the settings file of the transport, in the server container, and set `PLUGINS_FOLDER` to the folder where the volume is mounted. See the [Docker](/shuttle-scheduling/docker) and [Docker Compose](/shuttle-scheduling/docker-compose) guides for the complete commands.

More than one transport may be copied to the same volume. Run the transport image again, and restart the container, to use another version of the transport.

#### Azure Container Apps

An init container copies the transport to a volume that only exists for the replica, and the settings files are mounted from secrets:

```bicep
template: {
  initContainers: [
    {
      name: 'transport'
      image: transportImage
      volumeMounts: [
        { volumeName: 'plugins', mountPath: '/target' }
      ]
    }
  ]
  containers: [
    {
      name: 'scheduling-server'
      image: schedulingServerImage
      env: [
        { name: 'CONFIGURATION_FOLDER', value: '/configuration' }
        { name: 'PLUGINS_FOLDER', value: '/plugins' }
      ]
      volumeMounts: [
        { volumeName: 'plugins', mountPath: '/plugins' }
        { volumeName: 'configuration', mountPath: '/configuration' }
      ]
    }
  ]
  volumes: [
    { name: 'plugins', storageType: 'EmptyDir' }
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

The transport may also be included in an image that is based on that of the server, in which case `PLUGINS_FOLDER` is not required:

```dockerfile
FROM shuttle/scheduling-server:latest

COPY --from=shuttle/hopper-transport-azurestoragequeues:24.0.0 /plugins/ /opt/shuttle.hopper.scheduling.server/plugins/
```

#### Other transports

A transport that does not have an image is downloaded using the [`get-plugin.ps1`](https://github.com/Shuttle/Shuttle.Hopper.Scheduling/blob/master/.package/get-plugin.ps1) script, which requires PowerShell, the .NET SDK and access to the NuGet sources. The folder that it creates may be mounted, or copied to a custom image:

```powershell
./.package/get-plugin.ps1 -Package {package} -Version {version} -Runtime linux-x64
```

### Subscriptions

Notifications are published to the subscribers in the [Sql Server subscription store](/shuttle-hopper/implementations/subscription/sql-server), which has to be the same store that the subscribers use. The connection string named `Subscription` is used unless a `ConnectionString` is specified, and the server does not start when there is neither:

```json
{
  "Shuttle": {
    "Hopper": {
      "SqlServer": {
        "Subscription": {
          "ConnectionString": "connection-string",
          "Schema": "dbo"
        }
      }
    }
  }
}
```

## Web API

```json
{
  "ConnectionStrings": {
    "Scheduling": "Server=.;Database=Scheduling;User ID=sa;Password=Pass!000;TrustServerCertificate=True"
  },
  "Shuttle": {
    "Access": {
      "Authorization": {
        "BaseAddress": "http://localhost:5599"
      }
    }
  }
}
```

The `BaseAddress` is that of the [Shuttle.Access](/shuttle-access/home) web API, which is used to authorize requests. The web API does not send any messages, so it does not require a transport.

## Storage options

Both applications read the following from the `Shuttle:Hopper:Scheduling:SqlServer` section:

| Option | Default | Description |
| --- | --- | --- |
| `Schema` | `scheduling` | The database schema that contains the schedules. The provided migrations create the `scheduling` schema. |
| `CommandTimeout` | `00:01:00` | The duration after which a database command times out. |
