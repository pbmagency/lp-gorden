import { renderToString } from 'react-dom/server';
import { GordenWallpaperSoloContent } from '../../resources/js/pages/GordenWallpaperSoloLanding';

export default function renderPage() {
    return renderToString(<GordenWallpaperSoloContent />);
}
