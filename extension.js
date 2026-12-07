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
    },
    queries: {
        'get-registration-ids': [{
            resourceVersions: {
                'sections': { min: 16 },
                'courses': { min: 16 }
            },
            query: `
                query getRegistrationIds(
                    $limit: Int!,
                    $offset: Int!,
                    $termCode: String!
                ) {
                    sectionRegistrations16(
                            limit: $limit
                            offset: $offset
                        filter: {
                                status: {
                                    registered: { registrationStatus: { EQ: registered } } },
                                section16: {
                                    reportingAcademicPeriod16: {
                                        code: { EQ: $termCode }
                                    }
                                }
                            }
                            sort: {
                                originallyRegisteredOn: ASC
                            }
                    ) {
                        totalCount
                            edges {
                                node {
                                    id
                                }
                            }
                    }
                }
            `
        }]
    }
};