module.exports = {
    name: 'RegistrationCountCard',
    publisher: 'Bard College',
    configuration: {
        server: [
            {
                key: 'ethosApiKey',
                label: 'Ethos API Key',
                type: 'password',
                require: true
            }
        ],
        client: [
            {
                key: 'termCode',
                label: 'Term Code',
                type: 'text',
                require: true,
                default: '202601'
            }
        ]
    },
    cards: [{
        type: 'RegistrationCountCardCard',
        source: './src/cards/RegistrationCountCardCard',
        title: 'RegistrationCountCard Card',
        displayCardType: 'RegistrationCountCard Card',
        description: 'This card displays the total number of registrations for a configured term.'
    }],
    page: {
        source: './src/page/router.jsx'
    }
};