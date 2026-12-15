import { spacing20 } from '@ellucian/react-design-system/core/styles/tokens';
import {
    CircularProgress,
    makeStyles,
    Pagination,
    Table,
    TableHead,
    TableRow,
    TableCell,
    TableBody,
    Typography
} from '@ellucian/react-design-system/core';
import {
    usePageControl,
    useData,
    useCardInfo,
    useExtensionInfo,
} from '@ellucian/experience-extension-utils';
import { useCallback, useEffect, useState } from 'react';

const useStyles = makeStyles()({
    card: {
        margin: `0 ${spacing20}`,
    }
});

const getId = (item) => String(item !== null && typeof item === 'object' ? item.id : item);

// Returns coreData records whose IDs are missing from gqlData
const findIdsMissingFromGql = (coreData, gqlData) => {
    const gqlIds = new Set((gqlData || []).map(getId));
    const seenIds = new Set();
    return (coreData || []).filter((record) => {
        const id = getId(record);
        if (gqlIds.has(id) || seenIds.has(id)) return false;
        seenIds.add(id);
        return true;
    });
};

// Returns gqlData records whose IDs are missing from coreData
const findIdsMissingFromCore = (coreData, gqlData) => findIdsMissingFromGql(gqlData, coreData);

// GraphQL returns status as { detail8: { code } }; core returns a plain value
const getStatusCode = (status) => {
    if (status !== null && typeof status === 'object') {
        return status.detail8?.code ?? status.code ?? '';
    }
    return status ?? '';
};

const normalizeStatus = (status) => String(getStatusCode(status)).trim().toUpperCase();

// Returns { id, coreStatus, gqlStatus } for registrations present in both datasets whose statuses differ
const findStatusMismatches = (coreData, gqlData) => {
    const gqlStatusById = new Map((gqlData || []).map((record) => [getId(record), record.status]));
    const seenIds = new Set();
    const mismatches = [];
    (coreData || []).forEach((record) => {
        const id = getId(record);
        if (seenIds.has(id) || !gqlStatusById.has(id)) return;
        seenIds.add(id);
        const gqlStatus = gqlStatusById.get(id);
        if (normalizeStatus(record.status) !== normalizeStatus(gqlStatus)) {
            mismatches.push({ ...record, id, coreStatus: getStatusCode(record.status), gqlStatus: getStatusCode(gqlStatus) });
        }
    });
    return mismatches;
};

const HomePage = () => {
    const { classes } = useStyles();
    const { setPageTitle } = usePageControl();
    const { /*configuration = {},*/ serverConfigContext: { cardPrefix }, cardId } = useCardInfo();
    const { configuration } = useExtensionInfo()

    console.log('Card info:', { configuration, cardPrefix, cardId });
    const termCode = configuration.termCode;
    const { authenticatedEthosFetch } = useData();

    const [missing, setMissing] = useState(null);
    const [incorrectStatus, setIncorrectStatus] = useState(null);
    const [missingFromCore, setMissingFromCore] = useState(null);
    const [corePage, setCorePage] = useState(0);
    const [coreRowsPerPage, setCoreRowsPerPage] = useState(10);
    const [statusPage, setStatusPage] = useState(0);
    const [statusRowsPerPage, setStatusRowsPerPage] = useState(10);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [coreData, setCoreData] = useState(null);
    const [gqlData, setGqlData] = useState(null);
    const [coreProgress, setCoreProgress] = useState({ loaded: 0, total: null });
    const [gqlProgress, setGqlProgress] = useState({ loaded: 0, total: null });

    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);

    const handleChangePage = (event, nextPage) => {
        setPage(nextPage);
    };

    const handleChangeRowsPerPage = event => {
        setRowsPerPage(event.target.value);
    };

    const coreDataBaseEndpoint = 'x-missing-registration-ids';

    const fetchCoreData = useCallback(async () => {
        console.log('Fetching core data with termCode:', termCode);
        if (!termCode) return;

        try {
            setError(null);

            const limit = 1000;
            const data = [];
            let offset = 0;
            let count;
            setCoreProgress({ loaded: 0, total: null });

            do {
                const params = new URLSearchParams({
                    criteria: JSON.stringify({ term: termCode }),
                    limit: String(limit),
                    offset: String(offset),
                });
                const response = await authenticatedEthosFetch(`${coreDataBaseEndpoint}?${params}`, { method: 'GET' });
                if (response.ok === false) {
                    throw new Error(`Unable to fetch core data (${response.status}).`);
                }

                const totalCountHeader = response.headers?.get('x-total-count');
                count = totalCountHeader === null || totalCountHeader === undefined || totalCountHeader.trim() === ''
                    ? NaN
                    : Number(totalCountHeader);
                if (!Number.isSafeInteger(count) || count < 0) {
                    throw new Error('Invalid or missing x-total-count header.');
                }

                const page = await response.json();
                if (!Array.isArray(page)) {
                    throw new Error('Core data response must be an array.');
                }
                if (page.length === 0 && offset < count) {
                    throw new Error('Core data returned an empty page before all records were fetched.');
                }
                data.push(...page);
                setCoreProgress({ loaded: data.length, total: count });
                offset += limit;
            } while (offset < count);

            console.log('Core data response:', data);
            setCoreData(data);
            console.log('We got it', count);
        } catch (e) {
            setError(e?.message || String(e));
        }
    }, [termCode, authenticatedEthosFetch]);

    const fetchRegistrationData = useCallback(async () => {
        if (!termCode) return;

        try {
            const limit = 10000;
            const data = [];
            let offset = 0;
            let count;
            setGqlProgress({ loaded: 0, total: null });

            do {
                const params = new URLSearchParams({
                    cardId,
                    termCode,
                    offset: String(offset),
                    limit: String(limit),
                }).toString();
                const response = await authenticatedEthosFetch(`get-registration-ids-data-access?${params}`, { 
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/vnd.hedtech.integration.v1+json',
                        'Accept': 'application/vnd.hedtech.integration.v1+json'
                    }
                });
                if (response.ok === false) {
                    throw new Error(`Unable to fetch registration data (${response.status}).`);
                }
                const result = await response.json();
                if (result.errors?.length) {
                    throw new Error(result.errors.map((error) => error.message).join(', '));
                }

                const registrations = result.data?.sectionRegistrations16;
                count = registrations?.totalCount;
                if (!Number.isSafeInteger(count) || count < 0) {
                    throw new Error('Invalid or missing registration total count.');
                }
                if (!Array.isArray(registrations.edges)) {
                    throw new Error('Registration data must contain an edges array.');
                }
                if (registrations.edges.length === 0 && offset < count) {
                    throw new Error('Registration data returned an empty page before all records were fetched.');
                }
                data.push(...registrations.edges.map((edge) => edge.node));
                setGqlProgress({ loaded: data.length, total: count });
                offset += limit;
            } while (offset < count);

            console.log('Registration data response:', data);
            setGqlData(data);
        } catch (e) {
            setError(e?.message || String(e));
        }
    }, [termCode, cardId, authenticatedEthosFetch]);

    useEffect(() => {
        setPageTitle('Compare datasets');
    }, [setPageTitle]);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        Promise.all([fetchCoreData(), fetchRegistrationData()]).finally(() => {
            if (!cancelled) setLoading(false);
        });
        return () => {
            cancelled = true;
        };
    }, [fetchCoreData, fetchRegistrationData]);

    useEffect(() => {
        if (!coreData || !gqlData) return;
        setMissing(
            findIdsMissingFromGql(coreData, gqlData)/*.map((record) => ({ id: getId(record), missingFrom: 'GraphQL' }))*/
        );
        setIncorrectStatus(findStatusMismatches(coreData, gqlData));
        setMissingFromCore(findIdsMissingFromCore(coreData, gqlData));
    }, [coreData, gqlData]);

    console.log('Loading state:', loading);
    console.log('missing:', missing);

    return (
        <div className={classes.card}>
            {loading && (
                <div role="status">
                    <p>Fetching registrations...</p>
                    {[['Core database', coreProgress], ['Data Access', gqlProgress]].map(([label, { loaded, total }]) => (
                        <div key={label} style={{ display: 'flex', alignItems: 'center', gap: spacing20, marginBottom: spacing20 }}>
                            <CircularProgress
                                aria-label={`${label} loading progress`}
                                size={24}
                                variant={total === null ? 'indeterminate' : 'determinate'}
                                value={total ? Math.min(100, (loaded / total) * 100) : 0}
                            />
                            <Typography variant="body2">
                                {label}{total === null ? '' : `: ${loaded} of ${total}`}
                            </Typography>
                        </div>
                    ))}
                </div>
            )}
            {error && <p role="alert">{error}</p>}
            {
                !loading && !error &&  (
                    <div style={{ marginBottom: '1.5rem' }}>
                        <Typography variant="h4">Registrations Fetched Successfully</Typography>
                        <Typography variant="body2">Core database: {coreProgress.loaded}</Typography>
                        <Typography variant="body2">Data Access: {gqlProgress.loaded}</Typography>
                    </div>
                )
            }
            {missing && (
                <>
                    <Typography variant="h4">Missing IDs</Typography>
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell>Activity Date</TableCell>
                                <TableCell>CRN</TableCell>
                                <TableCell>ID</TableCell>
                                <TableCell>PIDM</TableCell>
                                <TableCell>Term Code</TableCell>
                                <TableCell>Status</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {missing.length === 0 ? (
                                <TableRow><TableCell colSpan="5">No IDs are missing.</TableCell></TableRow>
                            ) : missing.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage).map((record, index) => (
                                <TableRow key={`${getId(record)}-${index}`}>
                                    <TableCell>{record.activityDate}</TableCell>
                                    <TableCell>{record.crn}</TableCell>
                                    <TableCell>{record.id}</TableCell>
                                    <TableCell>{record.pidm}</TableCell>
                                    <TableCell>{record.termCode}</TableCell>
                                    <TableCell>{record.status}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <Pagination
                        component="div"
                        count={missing.length}
                        page={page}
                        onPageChange={handleChangePage}
                        rowsPerPage={rowsPerPage}
                        onRowsPerPageChange={handleChangeRowsPerPage}
                    />
                </>
            )}
            {incorrectStatus && (
                <>
                    <Typography variant="h4">Incorrect Status</Typography>
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell>ID</TableCell>
                                <TableCell>CRN</TableCell>
                                <TableCell>PIDM</TableCell>
                                <TableCell>Term Code</TableCell>
                                <TableCell>Core Status</TableCell>
                                <TableCell>GraphQL Status</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {incorrectStatus.length === 0 ? (
                                <TableRow><TableCell colSpan="6">All statuses match.</TableCell></TableRow>
                            ) : incorrectStatus.slice(statusPage * statusRowsPerPage, statusPage * statusRowsPerPage + statusRowsPerPage).map((record) => (
                                <TableRow key={record.id}>
                                    <TableCell>{record.id}</TableCell>
                                    <TableCell>{record.crn}</TableCell>
                                    <TableCell>{record.pidm}</TableCell>
                                    <TableCell>{record.termCode}</TableCell>
                                    <TableCell>{record.coreStatus}</TableCell>
                                    <TableCell>{record.gqlStatus}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <Pagination
                        component="div"
                        count={incorrectStatus.length}
                        page={statusPage}
                        onPageChange={(event, nextPage) => setStatusPage(nextPage)}
                        rowsPerPage={statusRowsPerPage}
                        onRowsPerPageChange={(event) => {
                            setStatusRowsPerPage(event.target.value);
                            setStatusPage(0);
                        }}
                    />
                </>
            )}
            {missingFromCore && (
                <>
                    <Typography variant="h4">In GraphQL, Missing From Core</Typography>
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell>ID</TableCell>
                                <TableCell>Status</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {missingFromCore.length === 0 ? (
                                <TableRow><TableCell colSpan="2">No GraphQL records are missing from core.</TableCell></TableRow>
                            ) : missingFromCore.slice(corePage * coreRowsPerPage, corePage * coreRowsPerPage + coreRowsPerPage).map((record, index) => (
                                <TableRow key={`${getId(record)}-${index}`}>
                                    <TableCell>{getId(record)}</TableCell>
                                    <TableCell>{getStatusCode(record.status)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <Pagination
                        component="div"
                        count={missingFromCore.length}
                        page={corePage}
                        onPageChange={(event, nextPage) => setCorePage(nextPage)}
                        rowsPerPage={coreRowsPerPage}
                        onRowsPerPageChange={(event) => {
                            setCoreRowsPerPage(event.target.value);
                            setCorePage(0);
                        }}
                    />
                </>
            )}
        </div>
    );
};

export default HomePage;