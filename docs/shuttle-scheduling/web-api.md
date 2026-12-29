# Web API

The web API is hosted by the `Shuttle.Hopper.Scheduling.WebApi` minimal API application. The API documentation is provided by Scalar and is available at the `/scalar/v1` endpoint.

Every request to a `/v1/schedules` endpoint requires a [Shuttle.Access](/shuttle-access/sessions) session. No specific permission is required, so any identity with a session can manage the schedules.

| Method | Route | Description |
| --- | --- | --- |
| `POST` | `/v1/schedules` | Registers a schedule. |
| `POST` | `/v1/schedules/search` | Returns the schedules that match the specification. |
| `GET` | `/v1/schedules/{id}` | Returns a schedule. |
| `DELETE` | `/v1/schedules/{id}` | Removes a schedule. |
| `PATCH` | `/v1/schedules/{id}/name` | Sets the `name`. |
| `PATCH` | `/v1/schedules/{id}/cron-expression` | Sets the `cronExpression`, and determines when the schedule is next due. |
| `PATCH` | `/v1/schedules/{id}/inbox-work-queue-uri` | Sets, or clears, the `inboxWorkQueueUri`. |
| `GET` | `/v1/server/configuration` | Returns the version of the web API. No session is required. |

The request and response contracts are available in the `Shuttle.Hopper.Scheduling.WebApi.Contracts` package.

## Registering a schedule

The following is published at 02:00 on the last day of every month:

```json
{
  "name": "month-end",
  "cronExpression": "0 2 L * *"
}
```

To send the notification to a specific queue instead, specify the `inboxWorkQueueUri`. An `id` may also be specified; else one is generated.

## Searching

All the values are optional, and an empty specification returns all the schedules:

```json
{
  "ids": [],
  "nameMatch": "month",
  "nextNotificationAtFromInclusive": "2027-01-01T00:00:00Z",
  "nextNotificationAtToExclusive": "2027-02-01T00:00:00Z"
}
```
