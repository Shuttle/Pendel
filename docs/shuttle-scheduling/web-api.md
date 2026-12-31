# Web API

The web API is hosted by the `Shuttle.Hopper.Scheduling.WebApi` minimal API application. The API documentation is provided by Scalar and is available at the `/scalar/v1` endpoint.

Every request to a `/v1/schedules` endpoint requires a [Shuttle.Access](/shuttle-access/sessions) session with the relevant [permission](#permissions).

| Method | Route | Permission | Description |
| --- | --- | --- | --- |
| `POST` | `/v1/schedules` | `manage` | Registers a schedule. |
| `POST` | `/v1/schedules/search` | `view` | Returns the schedules that match the specification. |
| `GET` | `/v1/schedules/{id}` | `view` | Returns a schedule. |
| `DELETE` | `/v1/schedules/{id}` | `manage` | Removes a schedule. |
| `PATCH` | `/v1/schedules/{id}/name` | `manage` | Sets the `name`. |
| `PATCH` | `/v1/schedules/{id}/cron-expression` | `manage` | Sets the `cronExpression`, and determines when the schedule is next due. |
| `PATCH` | `/v1/schedules/{id}/inbox-work-queue-uri` | `manage` | Sets, or clears, the `inboxWorkQueueUri`. |
| `GET` | `/v1/server/configuration` |  | Returns the version of the web API. No session is required. |

The request and response contracts are available in the `Shuttle.Hopper.Scheduling.WebApi.Contracts` package.

## Permissions

| Permission | Description |
| --- | --- |
| `scheduling://schedules/view` | Search for, and look up, schedules. |
| `scheduling://schedules/manage` | Register, edit, and remove schedules. |
| `scheduling://*` | All of the above. |

Schedules do not belong to a tenant, so the permissions only apply when they have been granted in the system tenant:

1. In `Shuttle.Portal`, select the system tenant and upload [`permissions.json`](https://github.com/Shuttle/Shuttle.Hopper.Scheduling/blob/master/permissions.json) on the permissions page. Permissions that have already been registered are left unchanged.
2. Add the permissions to a role in the system tenant, and assign the role to the relevant identities.

The `manage` permission does not include `view`, and managing schedules in `Shuttle.Portal` requires both. A request without the required permission returns a `403` status code.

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
