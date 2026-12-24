import { mdiArrowLeft } from '@mdi/js'
import { useIcon } from '../.vitepress/theme/composables/icon'

const home = {
    text: 'Recall',
    items: [
        {
            text: `${useIcon(mdiArrowLeft)} Back`,
            link: '/shuttle-recall/home'
        },
    ]
};

const guide = [
    home,
    {
        text: '',
        items: [
            {
                text: 'Getting Started',
                link: '/shuttle-recall/guide/getting-started'
            },
        ]
    },
];

const events = [
    home,
    {
        text: 'Events',
        items: [
            {
                text: 'Overview',
                link: '/shuttle-recall/events/overview'
            },
            {
                text: 'Encryption',
                link: '/shuttle-recall/events/encryption'
            },
        ]
    },
    {
        text: 'Implementations',
        items: [
            {
                text: 'SQL Server',
                link: '/shuttle-recall/events/sql-server'
            },
            {
                text: 'SQL Server Encryption',
                link: '/shuttle-recall/events/sql-server-encryption'
            },
        ]
    },
];

const projections = [
    home,
    {
        text: 'Projections',
        items: [
            {
                text: 'Overview',
                link: '/shuttle-recall/projections/overview'
            },
        ]
    },
    {
        text: 'Implementations',
        items: [
            {
                text: 'SQL Server',
                link: '/shuttle-recall/projections/sql-server'
            },
        ]
    },
];

const recall = [
    {
        text: "Shuttle.Recall",
        items: [
            {
                text: 'Getting started',
                link: '/shuttle-recall/getting-started'
            },
            {
                text: 'Events',
                link: '/shuttle-recall/events/overview'
            },
            {
                text: 'Projections',
                link: '/shuttle-recall/projections/overview'
            },
            {
                text: 'Middleware',
                link: '/shuttle-recall/middleware'
            },
            {
                text: 'Walkthrough',
                link: '/shuttle-recall/walkthrough'
            },
        ]
    }
]

const sidebar = {
    '/shuttle-recall/': recall,
    '/shuttle-recall/guide/': guide,
    '/shuttle-recall/events/': events,
    '/shuttle-recall/projections/': projections,
}

export default sidebar;