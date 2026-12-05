// The editor's globals (WordPress 6.9+). Loose types: the block only uses a few stable APIs.
declare const wp: {
	blocks: { registerBlockType: (metadata: object, settings: object) => unknown };
	blockEditor: { useBlockProps: (props?: object) => Record<string, unknown>; InspectorControls: any };
	components: { PanelBody: any; RadioControl: any; RangeControl: any };
	i18n: { __: (text: string, domain: string) => string };
	element: { createElement: any; Fragment: any };
};
declare module '*.json' {
	const value: { name: string; [k: string]: unknown };
	export default value;
}
declare namespace JSX {
	interface IntrinsicElements {
		[name: string]: any;
	}
	interface ElementChildrenAttribute {
		children: {};
	}
}
