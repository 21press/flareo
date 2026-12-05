<?php
/**
 * An image editor that is installed but reads no format, for the avatar tests.
 *
 * @package P21\Flareo\Tests
 */

declare( strict_types=1 );

namespace P21\Flareo\Tests\Integration;

/**
 * Like an Imagick build without JPEG/PNG/WebP delegates (the wp-env PHP images have one): it passes
 * WordPress's test() but supports no type and cannot load anything. WordPress must skip it when it
 * is told the type, and fall back to the next editor.
 */
final class Test_No_Format_Editor extends \WP_Image_Editor_GD {

	/**
	 * No type is supported.
	 *
	 * @param string $mime_type Type.
	 */
	public static function supports_mime_type( $mime_type ) {
		return false;
	}

	/**
	 * Nothing loads.
	 *
	 * @return \WP_Error
	 */
	public function load() {
		return new \WP_Error( 'invalid_image', 'Test: this editor reads no format.' );
	}
}
