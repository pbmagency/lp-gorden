<?php
/**
 * Plugin Name: C5 Gorden Landing Page
 * Description: Landing page C5 yang dapat diedit dari dashboard WordPress.
 * Version: 1.0.0
 * Requires at least: 6.4
 * Requires PHP: 7.4
 */

namespace PBM\C5Gorden;

defined('ABSPATH') || exit;

const OPTION = 'pbm_c5_gorden_content';
const PAGE_OPTION = 'pbm_c5_gorden_page';
const TEMPLATE = 'pbm-c5-gorden';
const SCREEN = 'pbm-c5-gorden';

register_activation_hook(__FILE__, __NAMESPACE__ . '\\activate');
add_filter('theme_page_templates', __NAMESPACE__ . '\\templates');
add_filter('template_include', __NAMESPACE__ . '\\select_template');
add_action('admin_menu', __NAMESPACE__ . '\\register_screen');
add_action('admin_init', __NAMESPACE__ . '\\register_options');
add_action('admin_enqueue_scripts', __NAMESPACE__ . '\\admin_assets');

function activate()
{
    $previous = get_post((int) get_option(PAGE_OPTION));
    if ($previous && $previous->post_type === 'page' && $previous->post_status !== 'trash') {
        return;
    }
    $existing = get_page_by_path('c5-lp');
    if ($existing) {
        update_option(PAGE_OPTION, $existing->ID);
        return;
    }
    $id = wp_insert_post([
        'post_type' => 'page',
        'post_title' => 'C5 Gorden',
        'post_name' => 'c5-lp',
        'post_status' => 'draft',
        'meta_input' => ['_wp_page_template' => TEMPLATE],
    ], true);
    if (!is_wp_error($id)) {
        update_option(PAGE_OPTION, $id);
    }
}

function templates($templates)
{
    $templates[TEMPLATE] = 'C5 Gorden';
    return $templates;
}

function select_template($template)
{
    if (is_page() && !post_password_required() && get_page_template_slug(get_queried_object_id()) === TEMPLATE) {
        return __DIR__ . '/landing.php';
    }
    return $template;
}

function schema()
{
    static $schema;
    if ($schema === null) {
        $schema = json_decode(file_get_contents(__DIR__ . '/assets/fields.json'), true);
    }
    return $schema;
}

function asset($path)
{
    return plugins_url('assets/' . $path, __FILE__);
}

function register_screen()
{
    add_options_page('C5 Gorden', 'C5 Gorden', 'manage_options', SCREEN, __NAMESPACE__ . '\\render_settings');
}

function register_options()
{
    register_setting(SCREEN, OPTION, ['type' => 'array', 'sanitize_callback' => __NAMESPACE__ . '\\sanitize']);
}

function admin_assets($hook)
{
    if ($hook !== 'settings_page_' . SCREEN) {
        return;
    }
    wp_enqueue_media();
    wp_enqueue_script('pbm-c5-gorden-admin', plugins_url('media.js', __FILE__), ['media-editor'], '1.0.0', true);
}

function sanitize($submitted)
{
    $stored = (array) get_option(OPTION, []);
    if (!is_array($submitted)) {
        return $stored;
    }
    foreach (schema()['fields'] as $key => $field) {
        if (!isset($submitted[$key]) || !is_string($submitted[$key])) {
            continue;
        }
        $value = trim($submitted[$key]);
        switch ($field['type']) {
            case 'toggle':
                $value = $value === '1' ? '1' : '0';
                break;
            case 'phone':
                $value = preg_replace('/\D+/', '', $value);
                if (!preg_match('/^[1-9]\d{7,14}$/D', $value)) {
                    add_settings_error(OPTION, 'phone', 'Nomor WhatsApp harus memakai kode negara, misalnya 6285860525758.');
                    continue 2;
                }
                break;
            case 'image':
            case 'link':
                // An empty URL restores the packaged image or original link.
                if ($value !== '') {
                    $value = esc_url_raw($value, ['http', 'https']);
                    if (!in_array(wp_parse_url($value, PHP_URL_SCHEME), ['https', 'http'], true) ||
                        !wp_parse_url($value, PHP_URL_HOST)) {
                        add_settings_error(OPTION, $key, 'Gunakan URL lengkap untuk ' . $field['label'] . '.');
                        continue 2;
                    }
                }
                break;
            default:
                $value = sanitize_text_field($value);
        }
        if ($value === $field['default'] || ($value === '' && in_array($field['type'], ['image', 'link'], true))) {
            unset($stored[$key]);
        } else {
            $stored[$key] = $value;
        }
    }
    return $stored;
}

function render_settings()
{
    if (!current_user_can('manage_options')) {
        return;
    }
    $schema = schema();
    $stored = (array) get_option(OPTION, []);
    $id = (int) get_option(PAGE_OPTION);
    ?>
    <div class="wrap">
        <h1>C5 Gorden</h1>
        <p>Edit konten, simpan, lalu gunakan Pratinjau pada halaman C5 Gorden. Teks yang dicetak tebal atau diberi warna memiliki kolom sendiri agar formatnya tetap terjaga.</p>
        <?php if ($id && get_edit_post_link($id)): ?>
            <p><a class="button" href="<?php echo esc_url(get_edit_post_link($id)); ?>">Buka halaman C5 Gorden</a></p>
        <?php endif; ?>
        <?php settings_errors(); ?>
        <form method="post" action="options.php">
            <?php settings_fields(SCREEN); ?>
            <?php foreach ($schema['groups'] as $group => $title): ?>
                <details <?php echo $group === 'umum' ? 'open' : ''; ?> style="padding:12px;background:#fff;border:1px solid #ccd0d4;margin:12px 0;max-width:920px">
                    <summary><strong><?php echo esc_html($title); ?></strong></summary>
                    <?php if ($group === 'umum'): ?>
                        <p>Nomor utama dipakai untuk semua link wa.me di halaman. Edit URL CTA di bawah untuk mengganti isi pesan.</p>
                    <?php elseif ($group === 'images'): ?>
                        <p>Satu gambar bisa dipakai di beberapa area. Kosongkan URL untuk kembali ke gambar bawaan.</p>
                    <?php endif; ?>
                    <?php foreach ($schema['fields'] as $key => $field):
                        if ($field['group'] !== $group) {
                            continue;
                        }
                        $name = OPTION . '[' . $key . ']';
                        $value = $stored[$key] ?? ($field['type'] === 'image' ? '' : $field['default']);
                        ?>
                        <p>
                            <label for="<?php echo esc_attr($key); ?>"><strong><?php echo esc_html(wp_html_excerpt($field['label'], 95, '…')); ?></strong></label><br>
                            <?php if ($field['type'] === 'toggle'): ?>
                                <input type="hidden" name="<?php echo esc_attr($name); ?>" value="0">
                                <input type="checkbox" id="<?php echo esc_attr($key); ?>" name="<?php echo esc_attr($name); ?>" value="1" <?php checked($value, '1'); ?>>
                            <?php elseif ($field['type'] === 'image'): ?>
                                <img src="<?php echo esc_url($value ?: asset('images/' . $field['default'])); ?>" alt="" width="60" loading="lazy" style="vertical-align:middle;max-height:52px;object-fit:contain">
                                <input type="url" id="<?php echo esc_attr($key); ?>" name="<?php echo esc_attr($name); ?>" value="<?php echo esc_attr($value); ?>" class="regular-text">
                                <button type="button" class="button" data-c5-media="<?php echo esc_attr($key); ?>">Pilih gambar</button>
                            <?php elseif ($field['type'] === 'text' && strlen($field['default']) > 100): ?>
                                <textarea id="<?php echo esc_attr($key); ?>" name="<?php echo esc_attr($name); ?>" rows="2" class="large-text"><?php echo esc_textarea($value); ?></textarea>
                            <?php else: ?>
                                <input type="<?php echo $field['type'] === 'link' ? 'url' : 'text'; ?>" id="<?php echo esc_attr($key); ?>" name="<?php echo esc_attr($name); ?>" value="<?php echo esc_attr($value); ?>" class="large-text">
                            <?php endif; ?>
                        </p>
                    <?php endforeach; ?>
                </details>
            <?php endforeach; ?>
            <?php submit_button('Simpan perubahan C5'); ?>
        </form>
    </div>
    <?php
}

function image_url($url)
{
    // One image URL can appear in an HTML attribute and in CSS url().
    return esc_attr(strtr(esc_url_raw($url, ['http', 'https']), [
        '"' => '%22', "'" => '%27', '(' => '%28', ')' => '%29', '\\' => '%5C',
    ]));
}
