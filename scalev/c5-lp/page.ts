import { startLandingAnalytics } from '../../resources/js/lib/landing-analytics';

function start() {
    const root = document.getElementById('c5-landing');
    if (!root) return;

    const catalog = root.querySelector<HTMLElement>('#katalog')!;
    const moreModels = root.querySelector<HTMLElement>('#c5-model-lain')!;
    const nudge = root.querySelector<HTMLElement>('[data-nudge]')!;
    const lightbox = root.querySelector<HTMLElement>('[data-lightbox]')!;
    const lightboxImage = root.querySelector<HTMLImageElement>(
        '[data-lightbox-image]',
    )!;
    const lightboxCaption = root.querySelector<HTMLElement>(
        '[data-caption-text]',
    )!;
    const lightboxPosition = root.querySelector<HTMLElement>(
        '[data-lightbox-position]',
    )!;
    const lightboxNav = root.querySelector<HTMLElement>('[data-lightbox-nav]')!;
    const closeButton = lightbox.querySelector<HTMLButtonElement>(
        'button[data-action="closeLightbox"]',
    )!;
    const reviewTrack = root.querySelector<HTMLElement>('[data-review-track]')!;
    const reviewSlides = Array.from(
        root.querySelectorAll<HTMLElement>('[data-review-slide]'),
    );
    const reviewDots = Array.from(root.querySelectorAll('[data-review-dot]'));
    const reviewCount = reviewDots.length;
    const reviewImages = reviewSlides.slice(0, reviewCount).map((slide) => ({
        src: slide.querySelector('img')!.src,
        caption: '',
    }));
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    let gallery: { src: string; caption: string }[] = [];
    let galleryIndex = 0;
    let galleryTrigger: HTMLElement | undefined;
    let reviewPosition = reviewCount;
    let reviewTimer: number;
    let reviewReset: number;

    function showNudge() {
        const rect = catalog.getBoundingClientRect();
        if (rect.top + rect.height / 2 > innerHeight * 0.6) return;
        nudge.hidden = false;
        window.removeEventListener('scroll', showNudge);
    }
    window.addEventListener('scroll', showNudge, { passive: true });
    showNudge();

    function renderReview() {
        reviewTrack.style.setProperty(
            '--review-position',
            String(reviewPosition),
        );
        reviewSlides.forEach((slide, i) => {
            slide.toggleAttribute('data-current', i === reviewPosition);
            slide.tabIndex = i === reviewPosition ? 0 : -1;
        });
        reviewDots.forEach((dot, i) =>
            dot.toggleAttribute(
                'data-current',
                i === reviewPosition % reviewCount,
            ),
        );
    }

    function advanceReview(delta: number) {
        reviewPosition = Math.max(
            0,
            Math.min(reviewSlides.length - 1, reviewPosition + delta),
        );
        renderReview();
        window.clearTimeout(reviewReset);
        reviewReset = window.setTimeout(() => {
            if (
                reviewPosition >= reviewCount &&
                reviewPosition < 2 * reviewCount
            )
                return;
            reviewTrack.dataset.reset = '';
            reviewPosition = reviewCount + (reviewPosition % reviewCount);
            renderReview();
            requestAnimationFrame(() =>
                requestAnimationFrame(() => delete reviewTrack.dataset.reset),
            );
        }, 760);
    }

    function scheduleReviews() {
        window.clearInterval(reviewTimer);
        if (!reducedMotion.matches)
            reviewTimer = window.setInterval(() => advanceReview(1), 3500);
    }
    reducedMotion.addEventListener('change', scheduleReviews);
    scheduleReviews();

    function renderLightbox() {
        const photo = gallery[galleryIndex];
        lightboxImage.src = photo.src;
        lightboxCaption.textContent = photo.caption;
        lightboxCaption.parentElement!.hidden = !photo.caption;
        lightboxNav.hidden = gallery.length < 2;
        lightboxPosition.textContent = `${galleryIndex + 1} / ${gallery.length}`;
    }

    function openLightbox(
        items: typeof gallery,
        index: number,
        trigger: HTMLElement,
    ) {
        gallery = items;
        galleryIndex = index;
        galleryTrigger = trigger;
        renderLightbox();
        lightbox.hidden = false;
        closeButton.focus({ preventScroll: true });
    }

    function closeLightbox() {
        lightbox.hidden = true;
        // The carousel can advance while the gallery is open.
        const target = galleryTrigger?.matches('[data-review-slide]')
            ? reviewSlides[reviewPosition]
            : galleryTrigger;
        target?.focus({ preventScroll: true });
    }

    function moveLightbox(delta: number) {
        galleryIndex = (galleryIndex + delta + gallery.length) % gallery.length;
        renderLightbox();
    }

    function openProject(figure: HTMLElement) {
        const figures = Array.from(
            figure
                .closest('section')!
                .querySelectorAll<HTMLElement>('[data-zoom]'),
        );
        openLightbox(
            figures.map((item) => ({
                src: item.dataset.zoom!,
                caption:
                    item
                        .querySelector('figcaption')
                        ?.textContent?.replace(/\s+/g, ' ')
                        .trim() || '',
            })),
            figures.indexOf(figure),
            figure,
        );
    }

    root.addEventListener('click', (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        const control = target.closest<HTMLElement>('[data-action]');
        switch (control?.dataset.action) {
            case 'toggleKatMore': {
                moreModels.hidden = !moreModels.hidden;
                control.setAttribute(
                    'aria-expanded',
                    String(!moreModels.hidden),
                );
                control.textContent = moreModels.hidden
                    ? 'Lihat model lain (9) ↓'
                    : 'Sembunyikan model lain ↑';
                return;
            }
            case 'closeNudgeBtn':
                event.preventDefault();
                nudge.hidden = true;
                return;
            case 'closeNudge':
                nudge.hidden = true;
                return;
            case 'closeLightbox':
                closeLightbox();
                return;
            case 'lightboxPrev':
                moveLightbox(-1);
                return;
            case 'lightboxNext':
                moveLightbox(1);
                return;
            case 'reviewPrevClick':
            case 'reviewNextClick':
                advanceReview(
                    control.dataset.action === 'reviewPrevClick' ? -1 : 1,
                );
                scheduleReviews();
                return;
            case 'r.click': {
                const index = Number(control.dataset.reviewSlide);
                if (index === reviewPosition) {
                    openLightbox(reviewImages, index % reviewCount, control);
                } else {
                    advanceReview(index - reviewPosition);
                    scheduleReviews();
                }
                return;
            }
        }
        const figure = target.closest<HTMLElement>('[data-zoom]');
        if (figure) openProject(figure);
    });

    root.addEventListener('keydown', (event) => {
        if (!lightbox.hidden) {
            if (event.key === 'Escape') closeLightbox();
            if (event.key === 'ArrowLeft') moveLightbox(-1);
            if (event.key === 'ArrowRight') moveLightbox(1);
            return;
        }
        const target = event.target;
        if (
            (event.key === 'Enter' || event.key === ' ') &&
            target instanceof HTMLElement &&
            target.matches('[data-zoom], [data-review-slide]')
        ) {
            event.preventDefault();
            target.click();
        }
    });

    // Scalev's editor and WordPress's draft preview should not send events.
    if (
        window.origin === 'null' ||
        location.protocol === 'about:' ||
        root.hasAttribute('data-c5-preview')
    ) {
        return;
    }
    startLandingAnalytics({
        rootSelector: '#c5-landing',
        page: '/c5-lp',
        endpoint: `${import.meta.env.VITE_C5_BACKEND_ORIGIN}/analytics/c5-track`,
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
    start();
}
