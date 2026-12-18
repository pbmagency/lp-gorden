import { startLandingAnalytics } from '../../resources/js/lib/landing-analytics';

if (window.origin !== 'null' && location.protocol !== 'about:') {
    const slug = import.meta.env.VITE_TIRAI_KANTOR_SLUG;
    startLandingAnalytics({
        rootSelector: '#tirai-kantor-landing',
        page: `/${slug}`,
        endpoint: `${import.meta.env.VITE_TIRAI_KANTOR_BACKEND_ORIGIN}/analytics/${slug}-track`,
    });
}
