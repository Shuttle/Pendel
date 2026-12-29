# Overview

The following is a brief overview of the solution.

| Component | Purpose |
| --- | --- |
| `Shuttle.Hopper.Scheduling.Server` | Sends the notifications of the schedules that are due. |
| `Shuttle.Hopper.Scheduling.WebApi` | Manages the schedules. |
| `Shuttle.Hopper.Scheduling.Messages` | NuGet package with the message that is handled by the endpoints that receive notifications. |
| `Shuttle.Hopper.Scheduling.WebApi.Contracts` | NuGet package with the request and response contracts of the web API. |

## Schedules

| Property | Description |
| --- | --- |
| `Name` | The name of the schedule, which identifies it in the notification. |
| `CronExpression` | Determines when the schedule is due; see [Shuttle.Cron](/shuttle/shuttle-cron). |
| `InboxWorkQueueUri` | Optional. The queue that the notification is sent to. When empty, the notification is published to all subscribers. |
| `NextNotificationAt` | The date and time, in UTC, that the schedule is next due. It is determined from the cron expression. |

The `Name`, `CronExpression` and `InboxWorkQueueUri` may each contain at most 130 characters.

::: info Time zone
A cron expression is evaluated in the local time zone of the application, which is UTC in a container unless configured otherwise. The web API determines the first notification and the server all those that follow, so both should use the same time zone.
:::

## Database

A Sql Server database is required. It is created, or updated, using the `efbundle` file from the [releases page](https://github.com/Shuttle/Shuttle.Hopper.Scheduling/releases); see [Docker](/shuttle-scheduling/docker#database). When working from source, run the following in the root of the repository instead, which requires the [`dotnet-ef`](https://learn.microsoft.com/en-us/ef/core/cli/dotnet) tool:

```shell
dotnet ef database update --project Shuttle.Hopper.Scheduling.SqlServer -- --connection "Server=.;Database=Scheduling;User ID=sa;Password=Pass!000;TrustServerCertificate=True"
```

## Server

The `Shuttle.Hopper.Scheduling.Server` console application checks the schedules every 5 seconds. For each schedule that is due it sends the notification, and then determines when the schedule is next due.

- When a notification cannot be sent, the error is logged and it is attempted again with the next check.
- A schedule that was missed while the server was not running results in one notification when the server starts, regardless of how many were missed.
- Only one instance of the server should be running, since each instance would send its own notifications.

## Running the applications

The quickest way to run the solution is by using [Docker Compose](/shuttle-scheduling/docker-compose), and the individual images are described in [Docker](/shuttle-scheduling/docker). The server and the web API may also be run from source, or published using the .NET SDK:

```shell
dotnet publish Shuttle.Hopper.Scheduling.Server -c Release -o ./deployment/server
dotnet publish Shuttle.Hopper.Scheduling.WebApi -c Release -o ./deployment/webapi
```

Both have to be [configured](/shuttle-scheduling/configuration), and the server also requires at least one [transport](/shuttle-scheduling/configuration#transports).
