# Plugins

The transports, and the subscription storage, can be loaded at runtime using [Shuttle.Plugins](/shuttle/shuttle-plugins), which means that an application does not need to reference the packages that it may be configured to use.  This is useful for products such as [Shuttle.Pigeon](/shuttle-pigeon/configuration#transports), where the transport is chosen when the product is deployed.

An application that always uses the same transport should reference the package of that transport instead.

## Installation

```bash
dotnet add package Shuttle.Hopper
dotnet add package Shuttle.Plugins
```

## Registration

```c#
services
    .AddPlugins(configuration, options =>
    {
        options.PluginFolder = "plugins";
        options.SettingsFolder = "/etc/my-application";
    })
    .AddHopper(options =>
    {
        configuration.GetSection(HopperOptions.SectionName).Bind(options);
    });
```

Each plugin has a folder and a settings file, both with the name of its assembly, which is case-sensitive on Linux:

```text
{PluginFolder}/Shuttle.Hopper.RabbitMQ/Shuttle.Hopper.RabbitMQ.dll (and all its dependencies)
{SettingsFolder}/Shuttle.Hopper.RabbitMQ.settings.json
```

A plugin is only loaded when it has a settings file.  See [Shuttle.Plugins](/shuttle/shuttle-plugins) for the options, versions and isolation.

## Supported plugins

### Supported transports

| Transport | Plugin | Scheme |
| --- | --- | --- |
| [Amazon SQS](/shuttle-hopper/implementations/queue/amazonsqs) | `Shuttle.Hopper.AmazonSqs` | `amazonsqs` |
| [Azure Event Hubs](/shuttle-hopper/implementations/stream/azureeh) | `Shuttle.Hopper.AzureEventHubs` | `azureeh` |
| [Azure Storage Queues](/shuttle-hopper/implementations/queue/azuresq) | `Shuttle.Hopper.AzureStorageQueues` | `azuresq` |
| [Kafka](/shuttle-hopper/implementations/stream/kafka) | `Shuttle.Hopper.Kafka` | `kafka` |
| [RabbitMQ](/shuttle-hopper/implementations/queue/rabbitmq) | `Shuttle.Hopper.RabbitMQ` | `rabbitmq` |
| [Sql Server](/shuttle-hopper/implementations/queue/sql-server) | `Shuttle.Hopper.SqlServer.Queue` | `sqlserver` |

Options that can only be set in code are not available to a plugin, with the following exceptions:

- Amazon SQS: `AccessKey`, `SecretKey` and, optionally, `SessionToken` may be specified in place of `AwsCredentials`.  The default credential provider chain of the AWS SDK is used when there are no keys.
- Azure Event Hubs: `DefaultStartingPosition` may be `Earliest` or `Latest`.

The outbox support of the Sql Server transport (`UseOutboxDbContext<TDbContext>`) requires the `DbContext` type of the application, so the transport has to be referenced by the application in order to use it.

### Supported subscription storage

| Storage | Plugin |
| --- | --- |
| [Sql Server](/shuttle-hopper/implementations/subscription/sql-server#loading-as-a-plugin) | `Shuttle.Hopper.SqlServer.Subscription` |

## Settings

For example, `Shuttle.Hopper.RabbitMQ.settings.json`:

```json
{
  "Options": {
    "local": {
      "Host": "127.0.0.1",
      "Username": "shuttle",
      "Password": "shuttle!"
    }
  }
}
```

For a transport, each child of `Options` is a configuration name, which is the host in the transport URI, e.g. `rabbitmq://local/queue-name`.  The available options are those of the relevant transport.

Any value in `Options` may be overridden, or added, by the `Shuttle:Plugins:{plugin}` section of the configuration of the application.  For example, when that configuration includes environment variables, a password may be provided as follows:

```text
Shuttle__Plugins__Shuttle.Hopper.RabbitMQ__Options__local__Password
```

The transport URIs themselves (inbox, outbox and message routes) remain part of the [Hopper options](/shuttle-hopper/options/hopper).

## Downloading a plugin

The [`get-plugin.ps1`](https://github.com/Shuttle/Shuttle.PlugIns/blob/master/get-plugin.ps1) script downloads packages, including their dependencies, into the plugin folder when an application is packaged or deployed:

```powershell
./get-plugin.ps1 -Package Shuttle.Hopper.RabbitMQ,Shuttle.Hopper.SqlServer.Subscription -Version {version} -OutputFolder ./plugins
```

See [Downloading plugins](/shuttle/shuttle-plugins#downloading-plugins) for the parameters.  The folder can then be included in a container image that is based on that of the application:

```dockerfile
FROM my-application:1.0.0

COPY ./plugins/ /app/plugins/
```

The [plugin images](#plugin-images) are an alternative that requires neither PowerShell nor the .NET SDK.

## Plugin images

Each plugin is also available as a Docker image that contains only its binaries, for `linux-x64`.  The tag is the version of the `Shuttle.Hopper` packages:

| Plugin | Image |
| --- | --- |
| Amazon SQS | `shuttle/hopper-transport-amazonsqs` |
| Azure Event Hubs | `shuttle/hopper-transport-azureeventhubs` |
| Azure Storage Queues | `shuttle/hopper-transport-azurestoragequeues` |
| Kafka | `shuttle/hopper-transport-kafka` |
| RabbitMQ | `shuttle/hopper-transport-rabbitmq` |
| Sql Server queues | `shuttle/hopper-transport-sqlserver-queue` |
| Sql Server subscriptions | `shuttle/hopper-subscription-sqlserver` |

When it runs, the container copies the plugin folder to the volume that is mounted at `/target`, and then exits.  The application uses the same volume as its `PluginFolder`.  The container may be an init container, or a container that runs before the application:

```powershell
docker run --rm -v my-plugins:/target shuttle/hopper-transport-rabbitmq:{version}
docker run -v my-plugins:/app/plugins:ro my-application:1.0.0
```

The folder of the plugin is replaced when it already exists, and any others remain, so more than one plugin may be copied to the same volume.

The binaries may also be included in an image that is based on that of the application:

```dockerfile
FROM my-application:1.0.0

COPY --from=shuttle/hopper-transport-rabbitmq:{version} /plugins/ /app/plugins/
```

The [settings file](#settings) is not part of the image.

See [Shuttle.Pigeon](/shuttle-pigeon/configuration#adding-a-transport) for an example that uses Docker, and one that uses Azure Container Apps.

## Configured transports

A `ConfiguredTransport` singleton, containing the `Scheme` and the `Name`, is registered for each configuration name of a transport that has been loaded.  Inject `IEnumerable<ConfiguredTransport>` to determine whether a transport URI can be used.

## Creating a transport plugin

Implement `IPlugin`, as described in [Creating a plugin](/shuttle/shuttle-plugins#creating-a-plugin):

```c#
[assembly: Plugin(typeof(MyTransportPlugin))]

public class MyTransportPlugin : IPlugin
{
    public void Configure(IPluginContext context)
    {
        var hopperBuilder = new HopperBuilder(context.Services);

        hopperBuilder.UseMyTransport(builder =>
        {
            foreach (var section in hopperBuilder.AddConfiguredTransports("my-transport", context.Options))
            {
                builder.Configure(section.Key, transportOptions => section.Bind(transportOptions));
            }
        });
    }
}
```

`AddConfiguredTransports` registers the `ConfiguredTransport` instances, and throws an exception when there are no configuration names.  A scheme may only be used by one transport, otherwise an exception is thrown when the bus is started.

## Sample

The [PlugIns sample](https://github.com/Shuttle/Shuttle.Hopper.Samples/tree/master/PlugIns) sends and receives messages using the RabbitMQ transport loaded as a plugin.
