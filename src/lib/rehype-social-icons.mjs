import { visit } from 'unist-util-visit';

const S = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';
const ICONS = {
  'إنستجرام': `<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="0.9" fill="currentColor"/>`,
  'انستغرام': null,
  'يوتيوب': `<rect x="2" y="5" width="20" height="14" rx="4"/><path d="M10 9l5.5 3-5.5 3z" fill="currentColor"/>`,
  'فيسبوك': `<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z"/>`,
  'لينكد إن': `<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10v6M12 16v-6M12 12.5a2.5 2.5 0 0 1 5 0V16"/><circle cx="8" cy="7.3" r="0.9" fill="currentColor"/>`,
};
ICONS['انستغرام'] = ICONS['إنستجرام'];

/** Links whose whole text is a platform name become an icon; the name stays as the accessible label. */
export default function rehypeSocialIcons() {
  return (tree) => {
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'a') return;
      const text = node.children.length === 1 && node.children[0].type === 'text' ? node.children[0].value.trim() : '';
      const body = ICONS[text];
      if (!body) return;
      node.properties = { ...node.properties, className: ['social'], ariaLabel: text, title: text };
      node.children = [{ type: 'raw', value: `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" ${S}>${body}</svg>` }];
    });
  };
}
