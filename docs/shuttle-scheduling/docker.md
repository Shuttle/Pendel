# Docker

The containers below may be used to host the solution on a more permanent basis than [Docker Compose](/shuttle-scheduling/docker-compose). They all make use of the `development` network, which is created using the following:

```shell
docker network create development
```

A Sql Server instance and the queues of the relevant transport are also required; see the [database](/shuttle-pigeon/docker#database) and [Azurite](/shuttle-pigeon/docker#azurite) containers of Shuttle.Pigeon for examples that use the same network, which may be shared.

## Database

Download the relevant `efbundle` file from the `Shuttle.Hopper.Scheduling` [releases page](https://github.com/Shuttle/Shuttle.Hopper.Scheduling/releases), and then run it against your database, which is created when it does not exist:

```shell
shuttle-hopper-scheduling-efbundle-win-x64.exe -- --connection "Server=.;Database=Scheduling;User ID=sa;Password=Pass!000;TrustServerCertificate=True"
```

The `--` before `--connection` is required.

## Server

Create a `server-appsettings.json` file with the following contents, and change the `Data Source` to the name of your Sql Server container, such as `sql`:

<<< @/shuttle-scheduling/snippets/server-appsettings.json{json}

The server does not contain any transport. Use the following to copy the Azure Storage Queues transport to the `scheduling-transports` volume; the container exits once this has been done:

```shell
docker run --rm -v scheduling-transports:/transports shuttle/hopper-transport-azurestoragequeues:24.0.0
```

To use another transport, or another version, see [Adding a transport](/shuttle-scheduling/configuration#adding-a-transport).

Create a `Shuttle.Hopper.AzureStorageQueues.settings.json` file with the following contents:

<<< @/shuttle-scheduling/snippets/Shuttle.Hopper.AzureStorageQueues.settings.json{json}

You can now create the server instance by changing the `<settings-folder>` to the relevant directory:

::: code-group
```cmd [cmd]
docker run ^
  --network development ^
  --restart always ^
  -e "CONFIGURATION_FOLDER=." ^
  -e "TRANSPORTS_FOLDER=/transports" ^
  --name scheduling-server ^
  --hostname scheduling-server ^
  -v <settings-folder>\server-appsettings.json:/opt/shuttle.hopper.scheduling.server/appsettings.json ^
  -v <settings-folder>\Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.hopper.scheduling.server/Shuttle.Hopper.AzureStorageQueues.settings.json ^
  -v scheduling-transports:/transports:ro ^
  -d shuttle/scheduling-server:latest
```
```ps [ps]
docker run `
  --network development `
  --restart always `
  -e "CONFIGURATION_FOLDER=." `
  -e "TRANSPORTS_FOLDER=/transports" `
  --name scheduling-server `
  --hostname scheduling-server `
  -v <settings-folder>\server-appsettings.json:/opt/shuttle.hopper.scheduling.server/appsettings.json `
  -v <settings-folder>\Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.hopper.scheduling.server/Shuttle.Hopper.AzureStorageQueues.settings.json `
  -v scheduling-transports:/transports:ro `
  -d shuttle/scheduling-server:latest
```
```bash [bash]
docker run \
  --network development \
  --restart always \
  -e "CONFIGURATION_FOLDER=." \
  -e "TRANSPORTS_FOLDER=/transports" \
  --name scheduling-server \
  --hostname scheduling-server \
  -v <settings-folder>/server-appsettings.json:/opt/shuttle.hopper.scheduling.server/appsettings.json \
  -v <settings-folder>/Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.hopper.scheduling.server/Shuttle.Hopper.AzureStorageQueues.settings.json \
  -v scheduling-transports:/transports:ro \
  -d shuttle/scheduling-server:latest
```
:::

::: info Time zone
Cron expressions are evaluated in UTC. To use another time zone, specify the same `TZ` environment variable for both the server and the web API, for example `-e "TZ=Africa/Johannesburg"`.
:::

## Web API

Create a `webapi-appsettings.json` file with the following contents, and change the `Data Source` as for the server. The `BaseAddress` has to be that of a running [Shuttle.Access](/shuttle-access/docker) web API, as seen from the container:

<<< @/shuttle-scheduling/snippets/webapi-appsettings.json{json}

You can now create the web API instance by changing the `<settings-folder>` to the relevant directory:

::: code-group
```cmd [cmd]
docker run ^
  --network development ^
  --restart always ^
  -e "CONFIGURATION_FOLDER=." ^
  -p 5088:8080 ^
  --name scheduling-webapi ^
  --hostname scheduling-webapi ^
  -v <settings-folder>\webapi-appsettings.json:/opt/shuttle.hopper.scheduling.webapi/appsettings.json ^
  -d shuttle/scheduling-webapi:latest
```
```ps [ps]
docker run `
  --network development `
  --restart always `
  -e "CONFIGURATION_FOLDER=." `
  -p 5088:8080 `
  --name scheduling-webapi `
  --hostname scheduling-webapi `
  -v <settings-folder>\webapi-appsettings.json:/opt/shuttle.hopper.scheduling.webapi/appsettings.json `
  -d shuttle/scheduling-webapi:latest
```
```bash [bash]
docker run \
  --network development \
  --restart always \
  -e "CONFIGURATION_FOLDER=." \
  -p 5088:8080 \
  --name scheduling-webapi \
  --hostname scheduling-webapi \
  -v <settings-folder>/webapi-appsettings.json:/opt/shuttle.hopper.scheduling.webapi/appsettings.json \
  -d shuttle/scheduling-webapi:latest
```
:::

## Done

To view the web API endpoints you can browse to the [scalar page](http://localhost:5088/scalar/v1):

```
http://localhost:5088/scalar/v1
```
