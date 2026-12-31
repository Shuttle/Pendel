# Running locally

You may want to host Shuttle.Pigeon locally on a more permanent basis, and without making use of `docker-compose`.

The container below all make use of the `development` network.  If you'd like to use the below command as-is you can create the network using the following:

```cmd
docker network create development
```

## Database

If you do not have a Sql Server instance available you can use the following to create a local docker instance:

(replace `<local-sql-data-folder>` with a local folder where you'd like you sql data to be stored; else remove the volume mapping)

::: code-group
```cmd [cmd]
docker run ^
  --network development ^
  --restart always ^
  -e "ACCEPT_EULA=Y" ^
  -e "MSSQL_SA_PASSWORD=Pass!000" ^
  -p 1433:1433 ^
  --name sql ^
  --hostname sql ^
  -v <local-sql-data-folder>:/var/opt/mssql/data ^
  -d mcr.microsoft.com/mssql/server:2022-latest
```
```ps [ps]
docker run `
  --network development `
  --restart always `
  -e "ACCEPT_EULA=Y" `
  -e "MSSQL_SA_PASSWORD=Pass!000" `
  -p 1433:1433 `
  --name sql `
  --hostname sql `
  -v <local-sql-data-folder>:/var/opt/mssql/data `
  -d mcr.microsoft.com/mssql/server:2022-latest
```
```bash [bash]
docker run \
  --network development \
  --restart always \
  -e "ACCEPT_EULA=Y" \
  -e "MSSQL_SA_PASSWORD=Pass!000" \
  -p 1433:1433 \
  --name sql \
  --hostname sql \
  -v <local-sql-data-folder>:/var/opt/mssql/data \
  -d mcr.microsoft.com/mssql/server:2022-latest
```
:::

In order to create the database you would need to download the relevant `efbundle` file from the `Shuttle.Pigeon` [releases page](https://github.com/Shuttle/Shuttle.Pigeon/releases) and then run it against your database, e.g.:

```shell
shuttle-pigeon-efbundle-win-x64.exe --connection "Server=.;Database=Pigeon;User ID=sa;Password=Pass!000;Encrypt=True;TrustServerCertificate=True;Connection Timeout=30;"
```

## Azurite

The server makes use of Azure Storage Queues for messaging by default — see
[Configuration > Transports](/shuttle-pigeon/configuration#transports) if you'd like to use another transport instead. You can
use the following to create a local [Azurite](https://learn.microsoft.com/en-us/azure/storage/common/storage-use-azurite):

(replace `<local-azurite-folder` with a local folder where you'd like your azurite data stored; else you could remove the volume mapping)

::: code-group
```cmd [cmd]
docker run -d ^
  --network development ^
  --name azurite ^
  --hostname azurite ^
  -p 10000:10000 ^
  -p 10001:10001 ^
  -v <local-azurite-folder>:/data ^
  mcr.microsoft.com/azure-storage/azurite azurite -l /data --blobHost 0.0.0.0 --queueHost 0.0.0.0 --tableHost 0.0.0.0 --skipApiVersionCheck
```
```ps [ps]
docker run -d `
  --network development `
  --name azurite `
  --hostname azurite `
  -p 10000:10000 `
  -p 10001:10001 `
  -v <local-azurite-folder>:/data `
  mcr.microsoft.com/azure-storage/azurite azurite -l /data --blobHost 0.0.0.0 --queueHost 0.0.0.0 --tableHost 0.0.0.0 --skipApiVersionCheck
```
```bash [bash]
docker run -d \
  --network development \
  --name azurite \
  --hostname azurite \
  -p 10000:10000 \
  -p 10001:10001 \
  -v <local-azurite-folder>:/data \
  mcr.microsoft.com/azure-storage/azurite azurite -l /data --blobHost 0.0.0.0 --queueHost 0.0.0.0 --tableHost 0.0.0.0 --skipApiVersionCheck
```
:::

## Transport

The server and the web API do not contain any transport. Use the following to copy the Azure Storage Queues transport to the `pigeon-transports` volume, which is used by both; the container exits once this has been done:

```shell
docker run --rm -v pigeon-transports:/transports shuttle/hopper-transport-azurestoragequeues:24.0.0
```

To use another version of the transport, run the image with that version and restart the server and the web API.  See [Adding a transport](/shuttle-pigeon/configuration#adding-a-transport) for more information.

Create a `Shuttle.Hopper.AzureStorageQueues.settings.json` file with the following contents, which is used by both the server and the web API to connect to Azurite:

<<< @/shuttle-pigeon/snippets/Shuttle.Hopper.AzureStorageQueues.settings.json{json}

## Server

Create a `server-appsettings.json` file with the following contents:

<<< @/shuttle-pigeon/snippets/server-appsettings.json{json}

You will need to remove the `Shuttle:Pigeon:{sender}` configuration sections that you will not be using, and populate the relevant details on the active one(s).

You can now create the server instance by changing the `<settings-folder>` to the relevant directory:

::: code-group
```cmd [cmd]
docker run ^
  --network development ^
  --restart always ^
  -e "CONFIGURATION_FOLDER=." ^
  -e "TRANSPORTS_FOLDER=/transports" ^
  --name pigeon-server ^
  --hostname pigeon-server ^
  -v <settings-folder>\server-appsettings.json:/opt/shuttle.pigeon.server/appsettings.json ^
  -v <settings-folder>\Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.pigeon.server/Shuttle.Hopper.AzureStorageQueues.settings.json ^
  -v pigeon-transports:/transports:ro ^
  -d shuttle/pigeon-server:latest
```
```ps [ps]
docker run `
  --network development `
  --restart always `
  -e "CONFIGURATION_FOLDER=." `
  -e "TRANSPORTS_FOLDER=/transports" `
  --name pigeon-server `
  --hostname pigeon-server `
  -v <settings-folder>\server-appsettings.json:/opt/shuttle.pigeon.server/appsettings.json `
  -v <settings-folder>\Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.pigeon.server/Shuttle.Hopper.AzureStorageQueues.settings.json `
  -v pigeon-transports:/transports:ro `
  -d shuttle/pigeon-server:latest
```
```bash [bash]
docker run \
  --network development \
  --restart always \
  -e "CONFIGURATION_FOLDER=." \
  -e "TRANSPORTS_FOLDER=/transports" \
  --name pigeon-server \
  --hostname pigeon-server \
  -v <settings-folder>/server-appsettings.json:/opt/shuttle.pigeon.server/appsettings.json \
  -v <settings-folder>/Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.pigeon.server/Shuttle.Hopper.AzureStorageQueues.settings.json \
  -v pigeon-transports:/transports:ro \
  -d shuttle/pigeon-server:latest
```
:::

## Web API

Create a `webapi-appsettings.json` file with the following contents:

<<< @/shuttle-pigeon/snippets/webapi-appsettings.json{json}

You can now create the web API instance by changing the `<settings-folder>` to the relevant directory:

::: code-group
```cmd [cmd]
docker run ^
  --network development ^
  --restart always ^
  -e "CONFIGURATION_FOLDER=." ^
  -e "TRANSPORTS_FOLDER=/transports" ^
  -p 5268:8080 ^
  --name pigeon-webapi ^
  --hostname pigeon-webapi ^
  -v <settings-folder>\webapi-appsettings.json:/opt/shuttle.pigeon.webapi/appsettings.json ^
  -v <settings-folder>\Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.pigeon.webapi/Shuttle.Hopper.AzureStorageQueues.settings.json ^
  -v pigeon-transports:/transports:ro ^
  -d shuttle/pigeon-webapi:latest
```
```ps [ps]
docker run `
  --network development `
  --restart always `
  -e "CONFIGURATION_FOLDER=." `
  -e "TRANSPORTS_FOLDER=/transports" `
  -p 5268:8080 `
  --name pigeon-webapi `
  --hostname pigeon-webapi `
  -v <settings-folder>\webapi-appsettings.json:/opt/shuttle.pigeon.webapi/appsettings.json `
  -v <settings-folder>\Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.pigeon.webapi/Shuttle.Hopper.AzureStorageQueues.settings.json `
  -v pigeon-transports:/transports:ro `
  -d shuttle/pigeon-webapi:latest
```
```bash [bash]
docker run \
  --network development \
  --restart always \
  -e "CONFIGURATION_FOLDER=." \
  -e "TRANSPORTS_FOLDER=/transports" \
  -p 5268:8080 \
  --name pigeon-webapi \
  --hostname pigeon-webapi \
  -v <settings-folder>/webapi-appsettings.json:/opt/shuttle.pigeon.webapi/appsettings.json \
  -v <settings-folder>/Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.pigeon.webapi/Shuttle.Hopper.AzureStorageQueues.settings.json \
  -v pigeon-transports:/transports:ro \
  -d shuttle/pigeon-webapi:latest
```
:::

## Done

To view the web-api endpoints you can browse to the [scalar page](http://localhost:5268/scalar/v1):

```
http://localhost:5268/scalar/v1
```
