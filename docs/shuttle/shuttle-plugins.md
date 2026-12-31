# Shuttle.Plugins

Loads plugins at runtime, which means that an application does not need to reference the packages that it may be configured to use.  Each plugin is isolated from the application, and is configured with its own settings file.

The transports, and the subscription storage, of `Shuttle.Hopper` can be loaded as plugins; see [Plugins](/shuttle-hopper/implementations/plugins) for the relevant packages and Docker images.

## Installation

```bash
dotnet add package Shuttle.Plugins
```

## Registration

```c#
services.AddPlugins(configuration, options =>
{
    options.PluginFolder = "plugins";
    options.SettingsFolder = "/etc/my-application";
});
```

| Option | Default | Description |
| --- | --- | --- |
| `PluginFolder` | `"plugins"` | The folder that contains a sub-folder for the binaries of each plugin. |
| `SettingsFolder` | | The folder that contains the settings file of each plugin, which may be the folder that contains `appsettings.json`.  When empty, the application's base directory is used. |

Relative paths are relative to the application's base directory.

## Folders

The name of a plugin is that of its assembly, which is used for the folder as well as the settings file:

```text
{PluginFolder}/Shuttle.Hopper.RabbitMQ/Shuttle.Hopper.RabbitMQ.dll (and all its dependencies)
{SettingsFolder}/Shuttle.Hopper.RabbitMQ.settings.json
```

The names are case-sensitive on Linux.  A plugin is only loaded when it has a settings file, so binaries may be deployed for plugins that are not used.  Every `*.settings.json` file in the settings folder is regarded as that of a plugin, and the plugin has to exist.

## Settings

```json
{
  "Options": {
    "Name": "value"
  }
}
```

The available options are those of the relevant plugin.  A plugin without options still requires a settings file, which may contain only `{}`.

Any value in `Options` may be overridden, or added, by the `Shuttle:Plugins:{plugin-name}` section of the `IConfiguration` instance passed to `AddPlugins`.  For example, when that configuration includes environment variables:

```text
Shuttle__Plugins__Shuttle.Hopper.RabbitMQ__Options__local__Password
```

The name contains dots, which Docker accepts but the `export` command of `bash` does not; `env` may be used in that case.

## Creating a plugin

Implement `IPlugin`, with a public parameterless constructor, and identify the implementation using the `Plugin` assembly attribute:

```c#
[assembly: Plugin(typeof(MyPlugin))]

public class MyPlugin : IPlugin
{
    public void Configure(IPluginContext context)
    {
        context.Services.Configure<MyOptions>(options => context.Options.Bind(options));
        context.Services.AddSingleton<IMyService, MyService>();
    }
}
```

| `IPluginContext` | Description |
| --- | --- |
| `Services` | The `IServiceCollection` of the application. |
| `Options` | The `Options` section of the settings file, including any overrides. |
| `Configuration` | The configuration of the application, e.g. to obtain a connection string by name. |

## Downloading plugins

A NuGet package does not contain its dependencies, so these have to be gathered into the plugin folder when the application is packaged or deployed.  Nothing is downloaded when the application runs.  The [`get-plugin.ps1`](https://github.com/Shuttle/Shuttle.PlugIns/blob/master/get-plugin.ps1) script does this for one or more packages, and may be used in a CI/CD pipeline:

```powershell
./get-plugin.ps1 -Package Shuttle.Hopper.RabbitMQ,Shuttle.Hopper.Kafka -Version {version} -OutputFolder ./plugins
```

| Parameter | Default | Description |
| --- | --- | --- |
| `Package` | | One or more package names, each of which is also the name of the plugin folder. |
| `Version` | | The version of the packages. |
| `OutputFolder` | `plugins` | The folder that contains the plugin folders. |
| `Runtime` | | Only includes the files for a runtime identifier, such as `linux-x64`, which reduces the size of plugins with native libraries. |
| `Source` | | Additional NuGet sources. |
| `Framework` | `net10.0` | The target framework of the application. |

An existing plugin folder is replaced.  The script requires PowerShell, the .NET SDK and access to the NuGet sources, whereas the application does not.

::: warning
Plugins run with the same permissions as the application, so the plugin folder should not be writable by untrusted users.
:::

## Versions and isolation

Each plugin is loaded into its own `AssemblyLoadContext`, so its dependencies do not conflict with those of the application or other plugins.  The exceptions are assemblies that the application also has:

| Assemblies | Behaviour |
| --- | --- |
| `Shuttle.*` | Shared.  The plugin has to be built against the same major version. |
| `Microsoft.Extensions.*` | Shared.  The major version of the application may not be older than that required by the plugin. |
| `System.*` | Shared when the version of the application is at least that required by the plugin. |

An interface that is implemented by a plugin and used by the application therefore has to be in one of these assemblies.

The minor version of a `Shuttle.*` assembly may be newer than that of the application, so an application does not need to be updated in order to use a newer plugin.  A plugin that does rely on functionality added in a specific version should declare it, so that an older application rejects it:

```c#
[assembly: PluginRequirement("Shuttle.Hopper", "24.1.0")]
```

Applications that are trimmed, or published using native AOT, are not supported.

## Loaded plugins

A `PluginRegistration` singleton, containing the `Name`, `Version` and `AssemblyPath`, is registered for each plugin that has been loaded.

A `PluginException` is thrown by `AddPlugins` when there are no active plugins, or when a plugin cannot be loaded.  Plugins are not reloaded; changes require a restart.
