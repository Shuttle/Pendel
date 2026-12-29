const home = {
    text: '',
    items: [
        {
            text: 'Shuttle.Hopper.Scheduling',
            link: '/shuttle-scheduling/home'
        },
    ]
};

const scheduling = [
    home,
    {
        items: [
            {
                text: 'Overview',
                link: '/shuttle-scheduling/overview'
            },
            {
                text: 'Configuration',
                link: '/shuttle-scheduling/configuration'
            },
            {
                text: 'Notifications',
                link: '/shuttle-scheduling/notifications'
            },
            {
                text: 'Web API',
                link: '/shuttle-scheduling/web-api'
            },
            {
                text: 'Docker',
                link: '/shuttle-scheduling/docker'
            },
            {
                text: 'Docker Compose',
                link: '/shuttle-scheduling/docker-compose'
            },
        ]
    }
]

const sidebar = {
    '/shuttle-scheduling/': scheduling
}

export default sidebar;
