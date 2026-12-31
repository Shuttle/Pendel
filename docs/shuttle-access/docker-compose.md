# Getting Started

The quickest way to get started is to install [Docker](https://www.docker.com/get-started/).

We then need a specific folder, e.g. `c:\development.docker\access`, in which we can then create a `docker-compose.yml` file that contains the following content:

```
services:
    azurite:
        image: mcr.microsoft.com/azure-storage/azurite
        command: azurite -l /data --blobHost 0.0.0.0 --queueHost 0.0.0.0 --tableHost 0.0.0.0 --skipApiVersionCheck
        hostname: azurite
    database:
        image: shuttle/access-sqlserver-linux:latest
        hostname: database
        ports:
            - "2433:1433"
    transport:
        image: shuttle/hopper-transport-azurestoragequeues:24.0.0
        volumes:
            - type: volume
              source: transports
              target: /transports
    server:
        image:
            shuttle/access-server:latest
        restart: on-failure
        environment:
            - DOTNET_ENVIRONMENT=Development
            - CONFIGURATION_FOLDER=.
            - TRANSPORTS_FOLDER=/transports
        depends_on:
            azurite:
                condition: service_started
            database:
                condition: service_started
            transport:
                condition: service_completed_successfully
        volumes:
            - type: bind
              source: ./server-appsettings.json
              target: /opt/shuttle.access.server/appsettings.json
            - type: bind
              source: ./Shuttle.Hopper.AzureStorageQueues.settings.json
              target: /opt/shuttle.access.server/Shuttle.Hopper.AzureStorageQueues.settings.json
            - type: volume
              source: transports
              target: /transports
              read_only: true
    web-api:
        image:
            shuttle/access-webapi:latest
        restart: on-failure
        environment:
            - ASPNETCORE_ENVIRONMENT=Development
            - ASPNETCORE_URLS=http://*:5599
            - CONFIGURATION_FOLDER=.
            - TRANSPORTS_FOLDER=/transports
        depends_on:
            azurite:
                condition: service_started
            server:
                condition: service_started
            transport:
                condition: service_completed_successfully
        ports:
            - "5599:5599"
        volumes:
            - type: bind
              source: ./webapi-appsettings.json
              target: /opt/shuttle.access.webapi/appsettings.json
            - type: bind
              source: ./Shuttle.Hopper.AzureStorageQueues.settings.json
              target: /opt/shuttle.access.webapi/Shuttle.Hopper.AzureStorageQueues.settings.json
            - type: volume
              source: transports
              target: /transports
              read_only: true
    front-end:
        image:
            shuttle/portal:latest
        environment:
            - VITE_ACCESS_API_URL=http://localhost:5599
            - VITE_RECALL_API_URL=
            - VITE_ABACUS_API_URL=
            - VITE_SCHEDULING_API_URL=
        ports:
            - "3000:80"

volumes:
    transports:
```

The server and the web API do not contain any transport.  The `transport` container copies the Azure Storage Queues transport to the `transports` volume and then exits, after which the server and the web API are started.

`VITE_RECALL_API_URL`, `VITE_ABACUS_API_URL` and `VITE_SCHEDULING_API_URL` may be left empty, but should not be removed.  An area is only shown in the front-end when its URL has been specified.  To manage schedules, set `VITE_SCHEDULING_API_URL` to the URL of the `Shuttle.Hopper.Scheduling` web API, as reached from the browser.

You will also notice some bindings to the following files:-

First, we need `server-appsettings.json` file:

<<< @/shuttle-access/snippets/server-appsettings.json{json}

And we also need a `webapi-appsettings.json` file:

<<< @/shuttle-access/snippets/webapi-appsettings.json{json}

Replace the `SystemAdministratorPassword` and the `IdKeySecret` in both files with values of your own.  The values have to be
the same in both files.  The password is only used when the administrator is first registered, and the secret cannot be
changed once it is in use — see [Configuration](/shuttle-access/configuration#shuttle-recall-sqlserver-storage).

::: warning
These settings are for local use only.  The `Development` environment is required to use `http` and temporary signing keys,
both of which are refused in production — see [Production deployment](/shuttle-access/authorization-server#production-deployment).
:::

Lastly, we need the `Shuttle.Hopper.AzureStorageQueues.settings.json` file, which is used by both the server and the web API to connect to Azurite:

<<< @/shuttle-access/snippets/Shuttle.Hopper.AzureStorageQueues.settings.json{json}

To use another transport, replace the image of the `transport` container, the settings file and the queue URIs; see [Configuration > Transports](/shuttle-access/configuration#transports).

You will now be able to run `docker-compose up` in the folder containing the above file:

```
> docker-compose up
```

The various images will be downloaded and, once all the containers have started up, you can browse to the [front-end](http://localhost:3000):

```
http://localhost:3000
```

Which should bring you to the sign-in page, where `shuttle-admin` is the identity with the password that you have configured.

To view the web-api endpoints you can browse to the [scalar UI](http://localhost:5599/scalar/v1):

```
http://localhost:5599/scalar/v1
```
