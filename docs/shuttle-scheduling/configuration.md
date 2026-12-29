# Configuration

Both `Shuttle.Hopper.Scheduling.Server` and `Shuttle.Hopper.Scheduling.WebApi` require the `CONFIGURATION_FOLDER` environment variable, which specifies the folder that contains `appsettings.json`.

## Server

```json
{
  "ConnectionStrings": {
    "Scheduling": "Server=.;Database=Scheduling;User ID=sa;Password=Pass!000;TrustServerCertificate=True"
  },
  "Shuttle": {
    "Hopper": {
      "Inbox": {
        "WorkTransportUri": "azuresq://azure/scheduling-server-work",
        "ErrorTransportUri": "azuresq://azure/scheduling-server-error",
        "ThreadCount": 1
      }
    }
  }
}
```

The server does not process any messages, but an inbox is required in order to use [subscriptions](#subscriptions).

### Transports

The server does not reference any Hopper transport. Transports are loaded when it starts, using [transport plugins](/shuttle-hopper/implementations/plugins), so any of the [supported transports](/shuttle-hopper/implementations/plugins#supported-transports) may be used.

Each transport requires its binaries and a settings file, whose names are case-sensitive on Linux:

| Location | Contents |
| --- | --- |
| `{TRANSPORTS_FOLDER}/{transport}` | The binaries of the transport. The `TRANSPORTS_FOLDER` environment variable is optional and defaults to the `transports` folder of the application. |
| `{CONFIGURATION_FOLDER}/Shuttle.Hopper.{transport}.settings.json` | The settings of the transport, next to `appsettings.json`. A transport is only loaded when this file exists, and at least one is required. |

A transport is required for the inbox of the server, and for the scheme of every queue that receives notifications.

The Docker image contains the `AzureStorageQueues` and `RabbitMQ` transports, so these only require a settings file. The binaries of any other transport, or those for an application that was published from source, are downloaded using the [`get-transport.ps1`](https://github.com/Shuttle/Shuttle.Hopper.Scheduling/blob/master/.package/get-transport.ps1) script, which requires PowerShell, the .NET SDK and access to the NuGet sources:

```powershell
./.package/get-transport.ps1 -Package Shuttle.Hopper.Kafka -Version {version} -Runtime linux-x64
```

The `{version}` has to have the same major version as the `Shuttle.Hopper` packages used by the server, which is `24`. The script creates a `transports/Kafka` folder, which can be included in an image that is based on that of the server:

```dockerfile
FROM shuttle/scheduling-server:latest

COPY ./transports/ /opt/shuttle.hopper.scheduling.server/transports/
```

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

### Subscriptions

Notifications are published to the subscribers in the [Sql Server subscription store](/shuttle-hopper/implementations/subscription/sql-server), which has to be the same store that the subscribers use. The `Scheduling` database is used unless another connection string is specified:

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
