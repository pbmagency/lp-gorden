document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-c5-media]');
    if (!button) return;

    const field = document.getElementById(button.dataset.c5Media);
    const preview = button.parentElement.querySelector('img');
    const media = wp.media({
        title: 'Pilih gambar C5',
        library: { type: 'image' },
        multiple: false,
    });
    media.on('select', () => {
        const image = media.state().get('selection').first().toJSON();
        field.value = image.url;
        preview.src = image.url;
    });
    media.open();
});
