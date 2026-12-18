<?php

namespace PBM\C5Gorden;

defined('ABSPATH') || exit;

$stored = (array) get_option(OPTION, []);
$fields = schema()['fields'];
$tracking = ($stored['tracking'] ?? '1') === '1' && !is_preview() && get_post_status() === 'publish';
$assets_dir = __DIR__ . '/assets/';
$tokens = [
    '__C5_LANG__' => 'id',
    '__C5_PREVIEW__' => $tracking ? '' : ' data-c5-preview',
    '__C5_GTM__' => $tracking ? file_get_contents($assets_dir . 'gtm.html') : '',
    '__C5_NOSCRIPT__' => $tracking ? file_get_contents($assets_dir . 'noscript.html') : '',
    '__C5_MARKETING__' => $tracking ? file_get_contents($assets_dir . 'marketing.html') : '',
    '__C5_JS__' => esc_url(asset('page.js') . '?ver=' . filemtime($assets_dir . 'page.js')),
];
$phone = $stored['phone'] ?? $fields['phone']['default'];

foreach ($fields as $key => $field) {
    $value = $stored[$key] ?? $field['default'];
    switch ($field['type']) {
        case 'image':
            $value = image_url($stored[$key] ?? asset('images/' . $field['default']));
            break;
        case 'link':
            $value = preg_replace('~^https?://wa\.me/[0-9]+(?=/|\?|#|$)~i', 'https://wa.me/' . $phone, $value);
            $value = esc_url($value, ['http', 'https']);
            break;
        default:
            $value = esc_html($value);
    }
    $tokens['__C5_FIELD_' . $key . '__'] = $value;
}

echo strtr(file_get_contents($assets_dir . 'page.html'), $tokens);
