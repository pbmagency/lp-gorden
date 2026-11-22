import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { build } from 'vite';

const folder = dirname(fileURLToPath(import.meta.url));
const repo = resolve(folder, '../..');
const component = join(
    repo,
    'resources/js/pages/GordenWallpaperSoloLanding.tsx',
);
const assetsFolder = join(repo, 'public/assets-lp2');
const output = join(folder, 'output');
const temporary = join(folder, '.build');
const mode = process.argv[2];
const preview = mode === '--preview';
const bundleImages = mode === '--images';
if (mode && !preview && !bundleImages)
    throw new Error(`Unknown option: ${mode}`);

const source = await readFile(component, 'utf8');
const assetPrefix = '/assets-lp2/';
const assetPattern = /\/assets-lp2\/([\w.-]+\.(?:webp|svg))/g;
// Include the carousel's interpolated paths as well as literal markup and CSS.
const assets = [
    ...new Set([
        ...Array.from(source.matchAll(assetPattern), ([, name]) => name),
        ...Array.from({ length: 8 }, (_, i) => `review-${i + 1}.webp`),
    ]),
].sort();
for (const name of assets) await readFile(join(assetsFolder, name));
await mkdir(output, { recursive: true });

if (bundleImages) {
    const zip = join(output, 'c5-lp-gambar-scalev.zip');
    await rm(zip, { force: true });
    execFileSync('zip', ['-q', '-X', zip, ...assets], { cwd: assetsFolder });
    console.log(`${zip} (${assets.length} files)`);
} else {
    await exportPage();
}

async function exportPage() {
    const backend = new URL(
        process.env.VITE_C5_BACKEND_ORIGIN ||
            'https://toko.gordenwallpapersolo.com',
    );
    if (
        backend.protocol !== 'https:' &&
        !(preview && backend.hostname === '127.0.0.1')
    ) {
        throw new Error('VITE_C5_BACKEND_ORIGIN must use HTTPS.');
    }
    const origin = backend.origin;
    const map = JSON.parse(
        await readFile(join(folder, 'scalev-images.json'), 'utf8'),
    );
    const missing = assets.filter((name) => !map[name]);
    if (!preview && missing.length) {
        throw new Error(
            `Missing Scalev URLs in scalev-images.json: ${missing.join(', ')}`,
        );
    }

    const urls = Object.fromEntries(
        assets.map((name) => {
            const url = map[name];
            if (url && !/^https:\/\/cdn\.scalev\.com\/[\w%./~-]+$/.test(url)) {
                throw new Error(`Invalid Scalev CDN URL for ${name}`);
            }
            return [name, url || `${origin}${assetPrefix}${name}`];
        }),
    );

    const config = {
        configFile: false,
        root: repo,
        publicDir: false,
        plugins: [
            {
                name: 'scalev-image-urls',
                enforce: 'pre',
                transform(code, id) {
                    if (id !== component) return;
                    // Keep Tailwind class tokens in sync with the source scanner.
                    return code
                        .replace(
                            /(?<!url\()\/assets-lp2\/([\w.-]+\.(?:webp|svg))/g,
                            (_, name) => urls[name],
                        )
                        .replace(
                            '`/assets-lp2/review-${n}.webp`',
                            `(${JSON.stringify(assets.filter((name) => name.startsWith('review-')).map((name) => urls[name]))})[n - 1]`,
                        );
                },
            },
            react(),
            tailwindcss(),
        ],
        resolve: { alias: { '@': join(repo, 'resources/js') } },
        define: {
            'import.meta.env.VITE_C5_BACKEND_ORIGIN': JSON.stringify(origin),
        },
    };

    try {
        await build({
            ...config,
            build: {
                ssr: join(folder, 'render.tsx'),
                outDir: temporary,
                emptyOutDir: true,
                minify: false,
                rollupOptions: { output: { entryFileNames: 'render.mjs' } },
            },
        });
        const { default: renderPage } = await import(
            join(temporary, 'render.mjs')
        );
        const result = await build({
            ...config,
            build: {
                write: false,
                cssCodeSplit: false,
                rolldownOptions: {
                    input: { page: join(folder, 'page.tsx') },
                    output: { codeSplitting: false, format: 'iife' },
                },
                modulePreload: { polyfill: false },
            },
        });
        const entries = result.output;
        const javascript = entries
            .find((entry) => entry.type === 'chunk' && entry.name === 'page')
            .code.replace(/<\/script/gi, '<\\/script');
        const css = String(
            entries.find(
                (entry) =>
                    entry.type === 'asset' && entry.fileName.endsWith('.css'),
            ).source,
        ).replace(
            /url\(["']?\/assets-lp2\/([\w.-]+)["']?\)/g,
            (_, name) => `url("${urls[name]}")`,
        );
        const tagManager = await trackingPartial(
            'gtm',
            'window.__META_PAGE_VIEW_EVENT_ID = crypto.randomUUID();',
        );
        const marketing = await trackingPartial('marketing');
        const hero = urls['p17-kaca-besar-tawangsari.webp'];
        const logo = urls['logo.webp'];
        const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Gorden Custom Solo – Survey Gratis &amp; Garansi 14 Hari</title>
<meta name="description" content="Gorden custom, blinds, dan wallpaper untuk rumah atau kantor di Solo Raya. Konsultasi dan survey gratis dengan garansi pemasangan 14 hari.">
<link rel="icon" href="${logo}" type="image/webp">
<link rel="preconnect" href="${new URL(hero).origin}">
<link rel="preconnect" href="https://fonts.bunny.net" crossorigin>
<link rel="stylesheet" href="https://fonts.bunny.net/css?family=poppins:400,500,600,700&amp;display=swap">
<link rel="preload" as="image" href="${hero}" type="image/webp" fetchpriority="high">
<style>${css}</style>
${tagManager}
</head>
<body>
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-WP8TQPK4" height="0" width="0" hidden></iframe></noscript>
<div id="c5-landing">${renderPage()}</div>
<script>${javascript}</script>
${marketing}
</body>
</html>
`;
        const file = join(
            output,
            preview ? 'c5-lp-preview.html' : 'c5-lp-scalev.html',
        );
        await writeFile(file, html);
        console.log(`${file} (${Buffer.byteLength(html)} bytes)`);
    } finally {
        await rm(temporary, { recursive: true, force: true });
    }
}

async function trackingPartial(name, setup = '') {
    const partial = (
        await readFile(
            join(repo, `resources/views/tracking/${name}.blade.php`),
            'utf8',
        )
    ).trim();
    return partial
        .replace(
            '<script>',
            `<script>
    (() => {
        if (window.origin === 'null' || location.protocol === 'about:') return;
        ${setup}`,
        )
        .replace('</script>', '    })();\n</script>');
}
