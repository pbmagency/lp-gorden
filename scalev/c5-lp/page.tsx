import { hydrateRoot } from 'react-dom/client';
import { GordenWallpaperSoloContent } from '../../resources/js/pages/GordenWallpaperSoloLanding';
import { startLandingAnalytics } from '../../resources/js/lib/landing-analytics';
import './page.css';

function start() {
    const root = document.getElementById('c5-landing');
    if (!root) return;

    hydrateRoot(root, <GordenWallpaperSoloContent />);

    // The editor renders srcdoc in a sandbox with an opaque origin.
    if (window.origin === 'null' || location.protocol === 'about:') return;

    startLandingAnalytics({
        rootSelector: '#c5-landing',
        page: '/c5-lp',
        endpoint: `${import.meta.env.VITE_C5_BACKEND_ORIGIN}/analytics/c5-track`,
    });
}

// Scalev imports the JavaScript separately from the page markup.
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
    start();
}
