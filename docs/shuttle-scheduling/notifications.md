# Notifications

An endpoint that has to respond to a schedule references the messages package:

```bash
dotnet add package Shuttle.Hopper.Scheduling.Messages
```

It then handles the `ScheduleNotification` message:

```c#
using Shuttle.Hopper;
using Shuttle.Hopper.Scheduling.Messages.v1;

public class ScheduleNotificationHandler : IMessageHandler<ScheduleNotification>
{
    public async Task HandleAsync(ScheduleNotification message, CancellationToken cancellationToken = default)
    {
        if (message.Name != "month-end")
        {
            return;
        }

        // perform the month-end processing
    }
}
```

| Property | Description |
| --- | --- |
| `Name` | The name of the schedule that is due. |
| `CronExpression` | The cron expression of the schedule. |
| `NextNotificationAt` | The date and time, in UTC, that the schedule was due. |

## Published notifications

A schedule without an `InboxWorkQueueUri` is published. Every endpoint that subscribes to `ScheduleNotification` receives the notifications of all such schedules, so the handler should check the `Name`:

```c#
services
    .AddHopper(options =>
    {
        options.Inbox.WorkTransportUri = new Uri("azuresq://azure/my-endpoint-work");
        options.Subscription.MessageTypes = [typeof(ScheduleNotification).FullName!];
    })
    .UseSqlServerSubscription(options =>
    {
        options.ConnectionString = "connection-string";
    });
```

The endpoint has to use the same [subscription store](/shuttle-scheduling/configuration#subscriptions) as the scheduling server. A notification that is published while there are no subscribers is not delivered to anyone.

## Direct notifications

A schedule with an `InboxWorkQueueUri`, such as `azuresq://azure/my-endpoint-work`, is only sent to that queue. No subscription is required, but the scheduling server has to have the [transport](/shuttle-scheduling/configuration#transports) for the URI.
