import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const folder = dirname(fileURLToPath(import.meta.url));
const repo = resolve(folder, '../..');
const output = join(folder, 'output');
const v7 = process.argv.includes('--v7');
const slug = v7 ? 'tirai-kantor-2' : 'tirai-kantor';
const assetDirectory = `${slug}-assets`;
const assetOutput = join(output, assetDirectory);
const [mode] = process.argv.slice(2).filter((arg) => arg !== '--v7');
const preview = mode === '--preview';
if (mode && !preview) throw new Error(`Unknown option: ${mode}`);

const backend = new URL(
    process.env.VITE_TIRAI_KANTOR_BACKEND_ORIGIN ||
        (preview
            ? 'http://127.0.0.1:8000'
            : 'https://toko.gordenwallpapersolo.com'),
);
if (
    backend.protocol !== 'https:' &&
    !(preview && backend.hostname === '127.0.0.1')
) {
    throw new Error('VITE_TIRAI_KANTOR_BACKEND_ORIGIN must use HTTPS.');
}

// SHA-256 of the embedded V6 images identified in the C5 asset library.
// Several photographs and icons were resized or re-encoded in V6.
const sharedImages = {
    c95c322ef6f97c28b99dde6d4a454fe55b113f6e7a3c5192ac8c08734efd39f5:
        'katalog-roller-blinds.webp',
    '228ada14d1b3c56ec0cb2603dd1ac7dc49689830a99682014067a231ac179e41':
        'katalog-vertical-blinds.webp',
    '698d07c367057bddaa3f382b72b91bc687580c670d2bf8ae4048d9e1f7722e2c':
        'logo.webp',
    b2081c34a3c59489c1c1199f1e157348ec7564140bfed1de514dba252f45050f:
        'whatsapp.webp',
    '3be9abb6dae48636590f802979b46db28714ba3e00f6f1340e14002f8217e10d':
        'ava-1.webp',
    '2a923d479a4f666dd9dda013c4e8fcf1507080fa2e71b712bc2042f6df592002':
        'ava-2.webp',
    '27814f304d6b011cff28c32ad7ee30b06910fa63d2bc1d609f5e31e62fd1fe4e':
        'ava-3.webp',
    '448e58dbf52aa8e5d5c3bd23869f52db937098a4ec8e9697f84ea860498a8aa0':
        'google-g.webp',
    f632adde0f403f6fb5b13308682e32960376b8b0325b0dc383a6e93e74a7aeb3:
        'katalog-roller-blinds.webp',
    '8379480dbfd82629d78f9ed743e3165aa9b728b1e8d71e899cbf7e103a2b8817':
        'katalog-vertical-blinds.webp',
    '5a5aedb22e353c5e48399fafe685b4cf3a9237bf472db577da8a0d739f4925cb':
        'img-tirai-solar-screen-blinds-dna-cafe-solo-.webp',
    '9f6799d7d078de3d35f9d0f3f2df9cd649b080dcb78580c1daa05c5cc292a719':
        'katalog-wooden-blinds.webp',
    b1efc88f87536c4914bf4b6a05b2f894657eedf77112118e904593ff4dfe768d:
        'owner-elang.webp',
};
const c5Images = JSON.parse(
    await readFile(join(repo, 'scalev/c5-lp/scalev-images.json'), 'utf8'),
);
const source = await readFile(
    process.env.TIRAI_KANTOR_SOURCE_HTML ||
        join(
            repo,
            v7
                ? 'landing-tirai-kantor-standalone-v7-cdn.html'
                : 'landing-tirai-kantor-standalone-v6.html',
        ),
    'utf8',
);
const matched = new Set();
const extractedImages = new Map();
const assetBaseUrl = preview
    ? assetDirectory
    : `${backend.origin}/storage/${assetDirectory}`;

function extractImage(
    bytes,
    extension,
    hash = createHash('sha256').update(bytes).digest('hex'),
) {
    const filename = `${hash.slice(0, 16)}.${extension}`;
    extractedImages.set(filename, bytes);
    return `${assetBaseUrl}/${filename}`;
}

const sections = v7
    ? [
          'hero',
          'testimoni',
          'hasil-pemasangan',
          'katalog',
          'garansi',
          'masalah',
          'cara-kerja',
          'faq',
      ]
    : ['hero', 'portofolio', 'katalog', 'manfaat', 'proses', 'faq'];
let sectionIndex = 0;
// V7 uses CDN URLs but still declares unused embedded image variables.
const template =
    v7 && !source.includes('var(--im-')
        ? source.replace(
              /--im-\d+:url\("data:image\/webp;base64,[\w+/=]+"\);?/g,
              '',
          )
        : source;
let html = template
    .replace(/@font-face\{[^}]*data:font\/woff2;base64,[^}]+\}/g, '')
    .replace(
        '</title>',
        `</title>
<link rel="preconnect" href="https://fonts.bunny.net" crossorigin>
<link rel="stylesheet" href="https://fonts.bunny.net/css?family=ibm-plex-mono:400|playfair-display:500,600,700,800|poppins:400,500,600,700&amp;display=swap">`,
    )
    .replace(
        /data:image\/([\w.+-]+);base64,([\w+/=]+)/g,
        (_, extension, encoded) => {
            const bytes = Buffer.from(encoded, 'base64');
            const hash = createHash('sha256').update(bytes).digest('hex');
            const file = sharedImages[hash];
            if (!file) {
                if (extension !== 'webp' && extension !== 'png') {
                    throw new Error(`Unsupported image format: ${extension}.`);
                }
                return extractImage(bytes, extension, hash);
            }
            const url = c5Images[file];
            if (!/^https:\/\/cdn\.scalev\.com\/[\w%./~-]+$/.test(url)) {
                throw new Error(`Missing or invalid C5 CDN URL for ${file}.`);
            }
            matched.add(hash);
            return url;
        },
    )
    .replace(
        /url\((["'])data:image\/svg\+xml,([\s\S]*?)\1\)/g,
        (_, quote, encoded) => {
            const svg = Buffer.from(decodeURIComponent(encoded), 'utf8');
            return `url(${quote}${extractImage(svg, 'svg')}${quote})`;
        },
    )
    .replace(/<section\b(?: id="([^"]+)")?/g, (_, existingId) => {
        const id = sections[sectionIndex++];
        if (!id || (existingId && existingId !== id)) {
            throw new Error('Unexpected section order in the source HTML.');
        }
        return `<section id="${id}"`;
    })
    .replace(/(<body>\s*<div) /, '$1 id="tirai-kantor-landing" ')
    .replace(/<a class="nav-cta /, '<a data-cta-zone="header" class="nav-cta ')
    .replace('<footer ', '<footer id="footer" ')
    .replace(/(<footer\b[\s\S]*?)<a /, '$1<a data-cta-zone="footer" ')
    .replace('id="nudge" class=', 'id="nudge" data-cta-zone="nudge" class=')
    .replace('>Balas sekarang <span', ' data-cta-label>Balas sekarang <span')
    .replace(
        /aria-label="(?:Konsultasi gratis|Minta penawaran) via WhatsApp"/,
        'data-cta-zone="floating" $&',
    );

if (
    (!v7 && matched.size !== Object.keys(sharedImages).length) ||
    sectionIndex !== sections.length
) {
    throw new Error('The image or section mapping needs to be updated.');
}
if (/data:|base64/i.test(html)) {
    throw new Error('Scalev assets must not contain embedded data URLs.');
}
const result = await build({
    configFile: false,
    root: repo,
    publicDir: false,
    resolve: { alias: { '@': join(repo, 'resources/js') } },
    define: {
        'import.meta.env.VITE_TIRAI_KANTOR_SLUG': JSON.stringify(slug),
        'import.meta.env.VITE_TIRAI_KANTOR_BACKEND_ORIGIN': JSON.stringify(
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
const js = result.output.find(
    (entry) => entry.type === 'chunk' && entry.isEntry,
).code;
const scriptHash = createHash('sha256').update(js).digest('hex').slice(0, 12);
const scriptFile = `${slug}-analytics-${scriptHash}.js`;
const analytics = v7
    ? `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`
    : `<script src="${assetBaseUrl}/${scriptFile}" defer></script>`;

if (!preview) {
    const [gtm, marketing] = await Promise.all([
        trackingPartial(
            'gtm',
            'window.__META_PAGE_VIEW_EVENT_ID = crypto.randomUUID();',
        ),
        trackingPartial('marketing'),
    ]);
    html = html
        .replace('</head>', () => `${gtm}\n</head>`)
        .replace(
            '<body>',
            '<body>\n<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-WP8TQPK4" height="0" width="0" hidden></iframe></noscript>',
        );
    html = html.replace('</body>', () => `${analytics}\n${marketing}\n</body>`);
} else {
    html = html.replace('</body>', () => `${analytics}\n</body>`);
}

await mkdir(output, { recursive: true });
if (!v7 || extractedImages.size) {
    await mkdir(assetOutput, { recursive: true });
    await Promise.all(
        [...extractedImages].map(([filename, bytes]) =>
            writeFile(join(assetOutput, filename), bytes),
        ),
    );
    if (!v7) await writeFile(join(assetOutput, scriptFile), js);

    if (!preview) {
        const zip = join(output, `${assetDirectory}-vps.zip`);
        await rm(zip, { force: true });
        execFileSync(
            'zip',
            [
                '-q',
                '-X',
                zip,
                ...[...extractedImages.keys(), ...(v7 ? [] : [scriptFile])].map(
                    (filename) => `${assetDirectory}/${filename}`,
                ),
            ],
            { cwd: output },
        );
        console.log(`${zip} (${extractedImages.size} images)`);
    }
}
if (v7 && !preview) {
    const linkOnly = html.replace(
        /<div class="area-map"[^>]*><iframe[^>]*><\/iframe><\/div>/,
        '',
    );
    if (linkOnly === html || !linkOnly.includes('https://maps.app.goo.gl/')) {
        throw new Error('Check the V7 workshop map and location link.');
    }
    await writeFile(join(output, `${slug}-scalev-link-maps.html`), linkOnly);
}
const file = join(output, `${slug}-${preview ? 'preview' : 'scalev'}.html`);
await writeFile(file, html);
console.log(
    `${file} (${Buffer.byteLength(html)} bytes, ${matched.size} shared images)`,
);

async function trackingPartial(name, setup = '') {
    const partial = await readFile(
        join(repo, `resources/views/tracking/${name}.blade.php`),
        'utf8',
    );
    return partial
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
