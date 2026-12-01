import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import sharp from 'sharp';
import { build } from 'vite';

const folder = dirname(fileURLToPath(import.meta.url));
const repo = resolve(folder, '../..');
const output = process.env.C5_OUTPUT_DIR || join(folder, 'output');
const previewAssets = join(output, 'images');
const sourceFile =
    process.env.C5_SOURCE_HTML ||
    join(
        repo,
        'Landing page single-scroll siap – Landing Gorden Wallpaper Solo.html',
    );
const mode = process.argv[2];
const preview = mode === '--preview';
if (mode && !preview && mode !== '--images')
    throw new Error(`Unknown option: ${mode}`);

const source = await readFile(sourceFile, 'utf8');
function readBundlePart(name) {
    const part = source.match(
        new RegExp(`<script type="__bundler/${name}">([\\s\\S]*?)</script>`),
    );
    if (!part) throw new Error(`Missing ${name} in the supplied HTML.`);
    return JSON.parse(part[1]);
}

const template = readBundlePart('template');
const manifest = readBundlePart('manifest');
const markup = template.match(/<x-dc>([\s\S]+?)<\/x-dc>/)?.[1];
if (!markup) throw new Error('Missing the single-scroll page markup.');

const knownImages = new Map();
for (const path of [
    'public/assets-c2',
    'public/assets-c3',
    'public/assets',
    'public/assets-lp2',
]) {
    const dir = join(repo, path);
    for (const name of (await readdir(dir)).filter((file) =>
        /\.(webp|svg)$/.test(file),
    )) {
        const bytes = await readFile(join(dir, name));
        knownImages.set(createHash('sha256').update(bytes).digest('hex'), name);
    }
}

const imageFiles = new Map();
const imageNames = new Map();
for (const [id, asset] of Object.entries(manifest)) {
    if (!asset.mime.startsWith('image/') || !markup.includes(id)) continue;

    const stored = Buffer.from(asset.data, 'base64');
    const original = asset.compressed ? gunzipSync(stored) : stored;
    const hash = createHash('sha256').update(original).digest('hex');
    const name = knownImages.get(hash) || `hero-mosaik-${id.slice(0, 8)}.webp`;
    const isSvg = asset.mime === 'image/svg+xml';
    const file = isSvg ? name.replace(/\.svg$/, '.webp') : name;
    const data = isSvg
        ? await sharp(original)
              .resize(128, 128, { fit: 'inside' })
              .webp({ lossless: true })
              .toBuffer()
        : original;
    if (imageFiles.has(file) && !imageFiles.get(file).equals(data))
        throw new Error(`Repeated image name: ${file}`);
    imageFiles.set(file, data);
    imageNames.set(id, file);
}

// The editor script references the review slides by filename outside its manifest.
const reviews = Array.from({ length: 8 }, (_, i) => `review-${i + 1}.webp`);
for (const name of reviews)
    imageFiles.set(name, await readFile(join(repo, 'public/assets-lp2', name)));
const files = [...imageFiles.keys()].sort();
await mkdir(output, { recursive: true });

if (mode === '--images' || preview) {
    await mkdir(previewAssets, { recursive: true });
    await Promise.all(
        files.map((name) =>
            writeFile(join(previewAssets, name), imageFiles.get(name)),
        ),
    );
}
if (mode === '--images') {
    const zip = join(output, 'c5-lp-gambar-scalev.zip');
    await rm(zip, { force: true });
    execFileSync('zip', ['-q', '-X', zip, ...files], { cwd: previewAssets });
    console.log(`${zip} (${files.length} images)`);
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

    const mapping = JSON.parse(
        await readFile(
            process.env.C5_IMAGE_MAP || join(folder, 'scalev-images.json'),
            'utf8',
        ),
    );
    const missing = files.filter((name) => !mapping[name]);
    if (!preview && missing.length)
        throw new Error(
            `Missing Scalev URLs in scalev-images.json: ${missing.join(', ')}`,
        );

    const urls = new Map(
        files.map((name) => {
            const url = mapping[name];
            if (url && !/^https:\/\/cdn\.scalev\.com\/[\w%./~-]+$/.test(url)) {
                throw new Error(`Invalid Scalev CDN URL for ${name}`);
            }
            return [name, url || `images/${name}`];
        }),
    );

    const { body, interactionCss } = renderMarkup(urls);
    const baseCss = [...template.matchAll(/<style>([\s\S]+?)<\/style>/g)].at(
        -1,
    )[1];
    const pageCss = await readFile(join(folder, 'page.css'), 'utf8');
    const result = await build({
        configFile: false,
        root: repo,
        publicDir: false,
        resolve: { alias: { '@': join(repo, 'resources/js') } },
        define: {
            'import.meta.env.VITE_C5_BACKEND_ORIGIN': JSON.stringify(
                backend.origin,
            ),
        },
        build: {
            write: false,
            rolldownOptions: {
                input: join(folder, 'page.ts'),
                output: { codeSplitting: false, format: 'iife' },
            },
            modulePreload: { polyfill: false },
        },
    });
    const js = result.output
        .find((entry) => entry.type === 'chunk' && entry.isEntry)
        .code.replace(/<\/script/gi, '<\\/script');
    const tagManager = await trackingPartial(
        'gtm',
        'window.__META_PAGE_VIEW_EVENT_ID = crypto.randomUUID();',
    );
    const marketing = await trackingPartial('marketing');
    const desktopHero = urls.get('p17-kaca-besar-tawangsari.webp');
    const mobileHero = urls.get('p17-kaca-besar-tawangsari-m.webp');
    const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Gorden Custom Solo – Survey Gratis &amp; Garansi 14 Hari</title>
<meta name="description" content="Gorden custom, blinds, dan wallpaper untuk rumah atau kantor di Solo Raya. Konsultasi dan survey gratis dengan garansi pemasangan 14 hari.">
<link rel="icon" href="${urls.get('logo.webp')}" type="image/webp">
<link rel="preconnect" href="https://fonts.bunny.net" crossorigin>
<link rel="stylesheet" href="https://fonts.bunny.net/css?family=ibm-plex-mono:400|poppins:400,400i,500,600,700&amp;display=swap">
<link rel="preload" href="${desktopHero}" as="image" type="image/webp" media="(min-width: 761px)" fetchpriority="high">
<link rel="preload" href="${mobileHero}" as="image" type="image/webp" media="(max-width: 760px)" fetchpriority="high">
<style>${baseCss}\n${pageCss}\n${interactionCss}</style>
${tagManager}
</head>
<body>
<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-WP8TQPK4" height="0" width="0" hidden></iframe></noscript>
<div id="c5-landing">${body}</div>
<script>${js}</script>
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
}

function renderMarkup(urls) {
    const rules = [];
    const sections = [
        'hero',
        'katalog',
        'manfaat',
        'portofolio',
        'proses',
        'faq',
    ];
    let sectionIndex = 0;
    const styles = {
        heroGap: '12px',
        heroH: 'max(560px, calc(100svh - 70px))',
        heroJustify: 'var(--hero-justify)',
        heroShade: 'var(--hero-shade)',
        nudgeAva: 'var(--nudge-avatar)',
        nudgeBody: 'var(--nudge-body)',
        nudgeBottom: 'var(--nudge-bottom)',
        nudgeName: 'var(--nudge-name)',
        nudgePad: 'var(--nudge-padding)',
        nudgeW: 'var(--nudge-width)',
        reviewCenterH: 'var(--review-image-height)',
        reviewSlideTransition: 'opacity 0.7s ease, transform 0.7s ease',
        reviewSlideW: 'var(--review-width)',
        reviewTrackTransition:
            'transform 0.7s cubic-bezier(0.22, 0.61, 0.36, 1)',
        reviewTrackX:
            'translateX(calc(var(--review-offset) - var(--review-position, 8) * var(--review-width)))',
        'r.opacity': 'var(--review-opacity, 0.45)',
        'r.scale': 'var(--review-scale, 0.9)',
        'd.color': 'var(--review-indicator, #CFC5B0)',
    };
    const visibility = {
        prosesWide: 'class="c5-contents c5-desktop"',
        prosesNarrow: 'class="c5-contents c5-mobile"',
        showTrustBar: 'class="c5-contents"',
        showKatMore: 'id="c5-model-lain" class="c5-contents" hidden',
        showNudge: 'class="c5-contents" data-nudge hidden',
        lightboxOpen: 'class="c5-contents" data-lightbox hidden',
        lightboxCaption: 'class="c5-contents" data-lightbox-caption',
        lightboxHasNav: 'class="c5-contents" data-lightbox-nav',
    };

    const body = markup
        .replace(/<helmet>[\s\S]*?<\/helmet>/, '')
        .replace(/\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/g, (id) => {
            if (!imageNames.has(id)) throw new Error(`Unmapped image ${id}`);
            return urls.get(imageNames.get(id));
        })
        .replace(/data-zoom="assets\/([^"]+)"/g, (_, name) => {
            if (!urls.has(name))
                throw new Error(`Missing gallery image ${name}`);
            return `data-zoom="${urls.get(name)}" role="button" tabindex="0" aria-label="Perbesar foto"`;
        })
        .replace(
            /<section(?: id="[^"]+")?/g,
            () => `<section id="${sections[sectionIndex++]}"`,
        )
        .replace('<footer ', '<footer id="footer" ')
        .replace(
            /<sc-if value="{{ (\w+) }}"[^>]*>/g,
            (_, key) => `<div ${visibility[key]}>`,
        )
        .replaceAll('</sc-if>', '</div>')
        .replace('open="{{ true }}"', 'open')
        .replace(
            /<sc-for list="{{ (reviewSlides|reviewDots) }}"[^>]*>([\s\S]*?)<\/sc-for>/g,
            (_, key, item) => {
                if (key === 'reviewDots') {
                    return reviews
                        .map((_, i) =>
                            item.replace(
                                '<span ',
                                `<span data-review-dot${i === 0 ? ' data-current' : ''} `,
                            ),
                        )
                        .join('');
                }
                return [...reviews, ...reviews, ...reviews]
                    .map((name, i) =>
                        item
                            .replace(
                                '<div ',
                                `<div data-review-slide="${i}" role="button" aria-label="Lihat ulasan Google" tabindex="${i === reviews.length ? 0 : -1}"${i === reviews.length ? ' data-current' : ''} `,
                            )
                            .replace(
                                'ref="{{ r.ref }}"',
                                `src="${urls.get(name)}" loading="lazy"`,
                            ),
                    )
                    .join('');
            },
        )
        .replace(
            /<div style="([^"]*{{ reviewTrackX }}[^"]*)"/,
            '<div data-review-track style="$1"',
        )
        .replace(/sc-camel-on-click="{{ ([\w.]+) }}"/g, 'data-action="$1"')
        .replace(
            'data-action="toggleKatMore"',
            'data-action="toggleKatMore" aria-controls="c5-model-lain" aria-expanded="false"',
        )
        .replace('ref="{{ lightboxImgRef }}"', 'data-lightbox-image')
        .replace(
            '<div data-action="closeLightbox"',
            '<div role="dialog" aria-modal="true" aria-label="Pratinjau gambar" data-action="closeLightbox"',
        )
        .replace(
            /style-(hover|active)="([^"]+)"/g,
            (_, pseudo, declaration) => {
                const key =
                    rules.push(
                        `#c5-landing [data-c5-${pseudo}="${rules.length}"]:${pseudo} { ${declaration.replaceAll(';', ' !important;')} }`,
                    ) - 1;
                return `data-c5-${pseudo}="${key}"`;
            },
        )
        .replace(
            'aria-label="Konsultasi gratis via WhatsApp"',
            'data-cta-zone="floating" aria-label="Konsultasi gratis via WhatsApp"',
        )
        .replace(
            'data-action="closeNudge"',
            'data-action="closeNudge" data-cta-zone="nudge"',
        )
        .replace(
            /<a href="https:\/\/wa\.me\//,
            '<a data-cta-zone="header" href="https://wa.me/',
        )
        .replace(
            /<a href="https:\/\/wa\.me\/6285860525758"/,
            '<a data-cta-zone="footer" href="https://wa.me/6285860525758"',
        )
        .replace(
            /<span([^>]*)>Balas sekarang/,
            '<span$1 data-cta-label>Balas sekarang',
        )
        .replace(
            /{{ ([\w.]+) }}/g,
            (_, key) =>
                ({
                    ...styles,
                    katMoreLabel: 'Lihat model lain (9) ↓',
                    lightboxCaption: '<span data-caption-text></span>',
                    lightboxPos: '<span data-lightbox-position></span>',
                    nudgeMsg:
                        '<span class="c5-mobile">Bingung pilih model? Tanya saya.</span><span class="c5-desktop">Masih bingung pilih model atau ukuran? Tanya langsung ke saya di WA.</span>',
                })[key] ??
                (() => {
                    throw new Error(`Unsupported HTML binding: ${key}`);
                })(),
        );
    if (sectionIndex !== sections.length || /{{|<sc-|__bundler/.test(body)) {
        throw new Error(
            'Unexpected bindings or sections in the supplied design.',
        );
    }
    return { body, interactionCss: rules.join('\n') };
}

async function trackingPartial(name, setup = '') {
    const source = await readFile(
        join(repo, `resources/views/tracking/${name}.blade.php`),
        'utf8',
    );
    return source
        .trim()
        .replace(
            '<script>',
            `<script>
    (() => {
        if (window.origin === 'null' || location.protocol === 'about:') return;
        ${setup}`,
        )
        .replace('</script>', '    })();\n</script>');
}
