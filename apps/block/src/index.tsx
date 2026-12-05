// A6: the block editor UI for `p21-flareo/chat` (contracts/rest-v1.md §1.6). A dynamic block: the server renders
// `<div className="p21-flareo-chat" data-flareo-chat data-mode data-height>` and the widget mounts there. Here: the
// settings (display mode, height) and a static preview. No REST or AI call from the editor, no remote assets.
// Built by scripts/build-block.mjs against the editor's own globals (wp.blocks, wp.blockEditor, wp.components…).
import metadata from './block.json';

const { registerBlockType } = wp.blocks;
const { useBlockProps, InspectorControls } = wp.blockEditor;
const { PanelBody, RadioControl, RangeControl } = wp.components;
const { __ } = wp.i18n;

type Mode = 'inline' | 'fullscreen';
interface Attrs {
	mode: Mode;
	height: number;
}

/** The same clamp as the server and the widget (rest-v1 §1.6). */
export const MIN_H = 320;
export const MAX_H = 1200;
export const clampHeight = (v: unknown) => {
	const n = Math.round(Number(v));
	return Number.isFinite(n) ? Math.min(MAX_H, Math.max(MIN_H, n)) : 600;
};

/** The Flareo AI mark (DSGN21000x, design/brand/mark-mono.svg), drawn in the current colour. */
const mark = (
	<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="24" height="24" aria-hidden="true" focusable="false">
		<g fill="currentColor" transform="translate(-22.91 4.21) scale(1.1071)">
			<path d="M43 58A36 36 0 0 1 79 22A9 9 0 0 1 79 40A18 18 0 0 0 61 58L61 101A9 9 0 0 1 43 101Z" />
			<path d="M36 60H70A9 9 0 0 1 70 78H36A9 9 0 0 1 36 60Z" />
			<path d="M108 -2Q113.72 14.28 130 20Q113.72 25.72 108 42Q102.28 25.72 86 20Q102.28 14.28 108 -2Z" />
		</g>
	</svg>
);

/** A still picture of the chat box: what goes where, at the height the visitor gets. Nothing in it is live. */
function Preview({ mode, height }: Attrs) {
	const full = mode === 'fullscreen';
	return (
		<div className="p21-flareo-chat-preview__frame" style={full ? undefined : { height: `${clampHeight(height)}px` }}>
			<div className="p21-flareo-chat-preview__header">
				<span className="p21-flareo-chat-preview__avatar">{mark}</span>
				<span className="p21-flareo-chat-preview__name">{__('Flareo AI chat', 'flareo')}</span>
			</div>
			<div className="p21-flareo-chat-preview__body">
				<p className="p21-flareo-chat-preview__bubble">{__('Visitors ask their questions here. Answers come from this site, with links to the pages they use.', 'flareo')}</p>
			</div>
			<div className="p21-flareo-chat-preview__composer" aria-hidden="true">
				{__('Ask a question…', 'flareo')}
			</div>
			<p className="p21-flareo-chat-preview__note">
				{full
					? __('Preview. On the page, the chat fills the whole screen.', 'flareo')
					: __('Preview. The chat box appears here on the page.', 'flareo')}
			</p>
		</div>
	);
}

function Edit({ attributes, setAttributes }: { attributes: Attrs; setAttributes: (a: Partial<Attrs>) => void }) {
	const mode: Mode = attributes.mode === 'fullscreen' ? 'fullscreen' : 'inline';
	const height = clampHeight(attributes.height);
	const blockProps = useBlockProps({ className: `p21-flareo-chat-preview is-${mode}` });
	return (
		<>
			<InspectorControls>
				<PanelBody title={__('Chat box', 'flareo')}>
					<RadioControl
						label={__('Display', 'flareo')}
						selected={mode}
						options={[
							{ label: __('In the page', 'flareo'), value: 'inline' },
							{ label: __('Full screen', 'flareo'), value: 'fullscreen' },
						]}
						onChange={(v: string) => setAttributes({ mode: v === 'fullscreen' ? 'fullscreen' : 'inline' })}
						help={
							mode === 'fullscreen'
								? __('The chat covers the screen below the admin bar. Use it on a page made for the chat.', 'flareo')
								: __('The chat sits in the page where you put this block.', 'flareo')
						}
					/>
					{mode === 'inline' ? (
						<RangeControl
							__nextHasNoMarginBottom
							__next40pxDefaultSize
							label={__('Height (px)', 'flareo')}
							value={height}
							min={MIN_H}
							max={MAX_H}
							step={10}
							allowReset
							resetFallbackValue={600}
							onChange={(v?: number) => setAttributes({ height: clampHeight(v ?? 600) })}
							help={__('On phones the chat is never taller than the screen.', 'flareo')}
						/>
					) : null}
					<p className="p21-flareo-chat-preview__hint">{__('One chat box per page: the floating chat button is hidden on pages with this block.', 'flareo')}</p>
				</PanelBody>
			</InspectorControls>
			<div {...blockProps}>
				<Preview mode={mode} height={height} />
			</div>
		</>
	);
}

// With the metadata object, the editor translates title, description and keywords from block.json (textdomain flareo).
registerBlockType(metadata, {
	icon: mark,
	edit: Edit,
	// Dynamic: the server renders the container (render_callback), so nothing is saved but the attributes.
	save: () => null,
});
