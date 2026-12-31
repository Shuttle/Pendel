# Docker Compose

The quickest way to get started is to install [Docker](https://www.docker.com/get-started/), and to create a folder that contains the following `docker-compose.yml` file:

<<< @/shuttle-scheduling/snippets/docker-compose.yml{yaml}

The `database` image contains a `Scheduling` database, and is intended for demonstration purposes only. The schedules are lost when its container is removed.

The server does not contain any transport. The `transport` container copies the Azure Storage Queues transport to the `transports` volume and then exits, after which the server is started.

The `server-appsettings.json` file configures the server:

<<< @/shuttle-scheduling/snippets/server-appsettings.json{json}

The `Shuttle.Hopper.AzureStorageQueues.settings.json` file is used by the server to connect to Azurite:

<<< @/shuttle-scheduling/snippets/Shuttle.Hopper.AzureStorageQueues.settings.json{json}

To use another transport, replace the image of the `transport` container and the settings file; see [Configuration > Transports](/shuttle-scheduling/configuration#transports).

The `webapi-appsettings.json` file configures the web API. The `BaseAddress` has to be that of a running [Shuttle.Access](/shuttle-access/docker-compose) web API, as seen from the container; `host.docker.internal` is the host when using Docker Desktop:

<<< @/shuttle-scheduling/snippets/webapi-appsettings.json{json}

The solution can now be started by running the following in the folder that contains the files:

```shell
docker compose up
```

The server restarts until the database is available.

To view the web API endpoints you can browse to the [scalar page](http://localhost:5088/scalar/v1):

```
http://localhost:5088/scalar/v1
```
