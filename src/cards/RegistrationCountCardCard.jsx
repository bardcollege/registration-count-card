import { useEffect, useMemo, useRef, useState } from 'react';
import { spacing40 } from '@ellucian/react-design-system/core/styles/tokens';
import {
    Button,
    CircularProgress,
    makeStyles,
    Typography
} from '@ellucian/react-design-system/core';
import {
    useCardInfo,
    useCardControl,
    useData
} from '@ellucian/experience-extension-utils';
import { formatTermCode } from '../utils/formatTermCode';

const useStyles = makeStyles()({
    card: {
        margin: `0 ${spacing40}`,
    }
});

const POLL_MS = 5000;

const resource = 'get-registration-total-by-term'

const RegistrationCountCardCard = () => {
    const { classes } = useStyles();

    const { configuration = {}, serverConfigContext: { cardPrefix }, cardId } = useCardInfo();
    const { navigateToPage } = useCardControl();
    console.log(configuration)
    const termCode = configuration.termCode;
    const termLabel = configuration.termLabel;

    const displayTerm = useMemo(() => {
        if (termLabel && String(termLabel).trim()) return termLabel;
        return formatTermCode(termCode);
    }, [termCode, termLabel]);

    const { authenticatedEthosFetch } = useData();

    const [totalCount, setTotalCount] = useState(null);
    const [lastUpdated, setLastUpdated] = useState(null);
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(true);

    const intervalRef = useRef(null);

    const urlSearchParams = new URLSearchParams({
        cardId,
        cardPrefix,
        termCode
    }).toString();

    const resourcePath = `${resource}?${urlSearchParams}`;

    useEffect(() => {
        let cancelled = false;

        async function fetchTotal() {
            if (!termCode) return;

            try {
                setError(null);

                const endpoint = `${resourcePath}`;

                const maybeResponse = await authenticatedEthosFetch(endpoint, { method: 'GET' });
                const json = typeof maybeResponse?.json === 'function'
                    ? await maybeResponse.json()
                    : maybeResponse;

                const count = json?.data?.sectionRegistrations16?.totalCount;

                if (!cancelled) {
                    // console.log('We got it', count)
                    setTotalCount(typeof count === 'number' ? count : null);
                    setLastUpdated(new Date());
                    setLoading(false);
                }
            } catch (e) {
                if (!cancelled) {
                    setError(e?.message || String(e));
                    setLoading(false);
                }
            }
        }

        setLoading(true);
        fetchTotal();

        intervalRef.current = setInterval(fetchTotal, POLL_MS);

        return () => {
            cancelled = true;
            if (intervalRef.current) clearInterval(intervalRef.current);
        };
    }, [authenticatedEthosFetch, resourcePath, termCode]);

    if (!termCode) {
        return (
            <div className={classes.card}>
                <Typography variant="h3">Registrations</Typography>
                <Typography>Please configure a term code.</Typography>
            </div>
        );
    }

    return (
        <div className={classes.card}>
            <Typography variant="h3">Registrations — {displayTerm}</Typography>

            {loading && (
                <div role="status" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '1rem 0' }}>
                    <CircularProgress aria-label="Loading registration count" size={24} />
                    <Typography>Loading…</Typography>
                </div>
            )}

            {error && (
                <Typography color="error">
                    Error: {error}
                </Typography>
            )}

            {!loading && !error && (
                <Typography variant="h2" sx={{ margin: '1rem 0'}}>
                    {totalCount ?? '—'}
                </Typography>
            )}

            {lastUpdated && (
                <Typography variant="caption">
                    Term: {termCode} • Updated: {lastUpdated.toLocaleTimeString()}
                </Typography>
            )}
            <Button 
                sx={{ marginTop: '1rem' }}
                onClick={navigateToPage}
            >
                Check for issues
            </Button>
        </div>
    );
};

export default RegistrationCountCardCard;