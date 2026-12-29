# Shuttle.Hopper.Scheduling

A scheduling solution that sends a [Shuttle.Hopper](/shuttle-hopper/home) message whenever a schedule is due.

Each schedule has a [cron expression](/shuttle/shuttle-cron). When it is due, a notification is either published to all subscribers or sent directly to a specific queue, and any endpoint can respond to it by [handling the message](/shuttle-scheduling/notifications). This keeps timing in one place, rather than in each endpoint.

Messages are sent using any transport supported by [Shuttle.Hopper.Plugins](/shuttle-hopper/implementations/plugins), and schedules are managed using a [web API](/shuttle-scheduling/web-api) that is secured by [Shuttle.Access](/shuttle-access/home).

The source code is available in the [Shuttle.Hopper.Scheduling](https://github.com/Shuttle/Shuttle.Hopper.Scheduling) repository.
