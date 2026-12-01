import { startLandingAnalytics } from '../../resources/js/lib/landing-analytics';

if (window.origin !== 'null' && location.protocol !== 'about:') {
    startLandingAnalytics({
        rootSelector: '#tirai-kantor-landing',
        page: '/tirai-kantor',
        endpoint: `${import.meta.env.VITE_TIRAI_KANTOR_BACKEND_ORIGIN}/analytics/tirai-kantor-track`,
    });
}
