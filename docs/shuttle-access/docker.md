# Running locally

You may want to host Shuttle.Access locally on a more permanent basis, and without making use of `docker-compose`.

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

In order to create the database you would need to download the relevant `efbundle` file from the `Shuttle.Access` [releases page](https://github.com/Shuttle/Shuttle.Access/releases) and then run it against your database, e.g.:

```shell
shuttle-access-efbundle-win-x64.exe --connection "Server=.;Database=Access;User ID=sa;Password=Pass!000;Encrypt=True;TrustServerCertificate=True;Connection Timeout=30;"
```

## Azurite

The server makes use of Azure Storage Queues for messaging by default — see
[Configuration > Transports](/shuttle-access/configuration#transports) if you'd like to use another transport instead. You can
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

The server and the web API do not contain any transport. Use the following to copy the Azure Storage Queues transport to the `access-transports` volume, which is used by both; the container exits once this has been done:

```shell
docker run --rm -v access-transports:/transports shuttle/hopper-transport-azurestoragequeues:24.0.0
```

To use another version of the transport, run the image with that version and restart the server and the web API.  See [Adding a transport](/shuttle-access/configuration#adding-a-transport) for more information.

Create a `Shuttle.Hopper.AzureStorageQueues.settings.json` file with the following contents, which is used by both the server and the web API to connect to Azurite:

<<< @/shuttle-access/snippets/Shuttle.Hopper.AzureStorageQueues.settings.json{json}

## Server

Create a `server-appsettings.json` file with the following contents:

<<< @/shuttle-access/snippets/server-appsettings.json{json}

You can now create the server instance by changing the `<settings-folder>` to the relevant directory:

::: code-group
```cmd [cmd]
docker run ^
  --network development ^
  --restart always ^
  -e "DOTNET_ENVIRONMENT=Development" ^
  -e "CONFIGURATION_FOLDER=." ^
  -e "TRANSPORTS_FOLDER=/transports" ^
  --name access-server ^
  --hostname access-server ^
  -v <settings-folder>\server-appsettings.json:/opt/shuttle.access.server/appsettings.json ^
  -v <settings-folder>\Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.access.server/Shuttle.Hopper.AzureStorageQueues.settings.json ^
  -v access-transports:/transports:ro ^
  -d shuttle/access-server:latest
```
```ps [ps]
docker run `
  --network development `
  --restart always `
  -e "DOTNET_ENVIRONMENT=Development" `
  -e "CONFIGURATION_FOLDER=." `
  -e "TRANSPORTS_FOLDER=/transports" `
  --name access-server `
  --hostname access-server `
  -v <settings-folder>\server-appsettings.json:/opt/shuttle.access.server/appsettings.json `
  -v <settings-folder>\Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.access.server/Shuttle.Hopper.AzureStorageQueues.settings.json `
  -v access-transports:/transports:ro `
  -d shuttle/access-server:latest
```
```bash [bash]
docker run \
  --network development \
  --restart always \
  -e "DOTNET_ENVIRONMENT=Development" \
  -e "CONFIGURATION_FOLDER=." \
  -e "TRANSPORTS_FOLDER=/transports" \
  --name access-server \
  --hostname access-server \
  -v <settings-folder>/server-appsettings.json:/opt/shuttle.access.server/appsettings.json \
  -v <settings-folder>/Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.access.server/Shuttle.Hopper.AzureStorageQueues.settings.json \
  -v access-transports:/transports:ro \
  -d shuttle/access-server:latest
```
:::

## Web API

Create a `webapi-appsettings.json` file with the following contents:

<<< @/shuttle-access/snippets/webapi-appsettings.json{json}

Replace the `SystemAdministratorPassword` and the `IdKeySecret` in both files with values of your own.  The values have to be
the same in both files.  The password is only used when the administrator is first registered, and the secret cannot be
changed once it is in use — see [Configuration](/shuttle-access/configuration#shuttle-recall-sqlserver-storage).

::: warning
These settings are for local use only.  The `Development` environment is required to use `http` and temporary signing keys,
both of which are refused in production — see [Production deployment](/shuttle-access/authorization-server#production-deployment).
:::

If you are using the database container above, change `server=database` to `server=sql` in the `Access` connection string of both
files.

You can now create the web API instance by changing the `<settings-folder>` to the relevant directory:

::: code-group
```cmd [cmd]
docker run ^
  --network development ^
  --restart always ^
  -e "ASPNETCORE_ENVIRONMENT=Development" ^
  -e "CONFIGURATION_FOLDER=." ^
  -e "TRANSPORTS_FOLDER=/transports" ^
  -p 5599:8080 ^
  --name access-webapi ^
  --hostname access-webapi ^
  -v <settings-folder>\webapi-appsettings.json:/opt/shuttle.access.webapi/appsettings.json ^
  -v <settings-folder>\Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.access.webapi/Shuttle.Hopper.AzureStorageQueues.settings.json ^
  -v access-transports:/transports:ro ^
  -d shuttle/access-webapi:latest
```
```ps [ps]
docker run `
  --network development `
  --restart always `
  -e "ASPNETCORE_ENVIRONMENT=Development" `
  -e "CONFIGURATION_FOLDER=." `
  -e "TRANSPORTS_FOLDER=/transports" `
  -p 5599:8080 `
  --name access-webapi `
  --hostname access-webapi `
  -v <settings-folder>\webapi-appsettings.json:/opt/shuttle.access.webapi/appsettings.json `
  -v <settings-folder>\Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.access.webapi/Shuttle.Hopper.AzureStorageQueues.settings.json `
  -v access-transports:/transports:ro `
  -d shuttle/access-webapi:latest
```
```bash [bash]
docker run \
  --network development \
  --restart always \
  -e "ASPNETCORE_ENVIRONMENT=Development" \
  -e "CONFIGURATION_FOLDER=." \
  -e "TRANSPORTS_FOLDER=/transports" \
  -p 5599:8080 \
  --name access-webapi \
  --hostname access-webapi \
  -v <settings-folder>/webapi-appsettings.json:/opt/shuttle.access.webapi/appsettings.json \
  -v <settings-folder>/Shuttle.Hopper.AzureStorageQueues.settings.json:/opt/shuttle.access.webapi/Shuttle.Hopper.AzureStorageQueues.settings.json \
  -v access-transports:/transports:ro \
  -d shuttle/access-webapi:latest
```
:::

## Front-end

Finally, create the front-end instance:

(hosted on port `3005` in this example, change as needed)

`VITE_RECALL_API_URL`, `VITE_ABACUS_API_URL` and `VITE_SCHEDULING_API_URL` may be left empty, but should not be removed.  An area is only shown in the front-end when its URL has been specified.  To manage schedules, set `VITE_SCHEDULING_API_URL` to the URL of the `Shuttle.Hopper.Scheduling` web API, as reached from the browser.

::: code-group
```cmd [cmd]
docker run ^
  --network development ^
  --restart always ^
  -e "VITE_ACCESS_API_URL=http://localhost:5599" ^
  -e "VITE_RECALL_API_URL=" ^
  -e "VITE_ABACUS_API_URL=" ^
  -e "VITE_SCHEDULING_API_URL=" ^
  -p 3005:80 ^
  --name access-front-end ^
  --hostname access-front-end ^
  -d shuttle/portal:latest
```
```ps [ps]
docker run `
  --network development `
  --restart always `
  -e "VITE_ACCESS_API_URL=http://localhost:5599" `
  -e "VITE_RECALL_API_URL=" `
  -e "VITE_ABACUS_API_URL=" `
  -e "VITE_SCHEDULING_API_URL=" `
  -p 3005:80 `
  --name access-front-end `
  --hostname access-front-end `
  -d shuttle/portal:latest
```
```bash [bash]
docker run \
  --network development \
  --restart always \
  -e "VITE_ACCESS_API_URL=http://localhost:5599" \
  -e "VITE_RECALL_API_URL=" \
  -e "VITE_ABACUS_API_URL=" \
  -e "VITE_SCHEDULING_API_URL=" \
  -p 3005:80 \
  --name access-front-end \
  --hostname access-front-end \
  -d shuttle/portal:latest
```
:::

## Done

Once all the containers have started up, you can browse to the [front-end](http://localhost:3005):

```
http://localhost:3005
```

Which should bring you to the sign-in page, where `shuttle-admin` is the identity with the password that you have configured.

To view the web-api endpoints you can browse to the [scalar UI](http://localhost:5599/scalar/v1):

```
http://localhost:5599/scalar/v1
```
