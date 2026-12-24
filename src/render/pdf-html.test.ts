import { describe, expect, it } from 'vitest';
import { prepareHtmlForWeasyPrint } from './pdf-html';

describe('prepareHtmlForWeasyPrint', () => {
  describe('task list checkboxes', () => {
    it('replaces checked and unchecked inputs with styled spans', () => {
      const html =
        '<ul><li class="task-list-item">' +
        '<input type="checkbox" checked disabled> done' +
        '</li><li class="task-list-item">' +
        '<input type="checkbox" disabled> todo</li></ul>';
      const out = prepareHtmlForWeasyPrint(html);
      expect(out).not.toContain('<input');
      expect(out).toContain(
        '<span class="md2pdf-checkbox md2pdf-checkbox--checked" aria-hidden="true"></span>',
      );
      expect(out).toContain(
        '<span class="md2pdf-checkbox" aria-hidden="true"></span>',
      );
    });

    it('leaves non-checkbox inputs untouched', () => {
      const html = '<input type="text" value="x"><input type="radio">';
      expect(prepareHtmlForWeasyPrint(html)).toBe(html);
    });

    it('does not mistake data-type for the type attribute', () => {
      const html = '<input data-type="checkbox" type="text">';
      expect(prepareHtmlForWeasyPrint(html)).toBe(html);
    });
  });

  describe('image dimensions', () => {
    it('mirrors width and height attributes into inline style', () => {
      const html = '<img src="a.png" width="48" height="24" alt="x">';
      const out = prepareHtmlForWeasyPrint(html);
      expect(out).toContain('style="width:48px;height:24px"');
    });

    it('handles width-only and keeps aspect via auto height', () => {
      const html = '<img src="a.png" width="100">';
      expect(prepareHtmlForWeasyPrint(html)).toContain('style="width:100px"');
    });

    it('prepends dimensions so author style still wins', () => {
      const html = '<img src="a.png" width="48" style="width:10px">';
      const out = prepareHtmlForWeasyPrint(html);
      expect(out).toContain('style="width:48px;width:10px"');
    });

    it('keeps percentage values as percentages', () => {
      const html = '<img src="a.png" width="50%">';
      expect(prepareHtmlForWeasyPrint(html)).toContain('style="width:50%"');
    });

    it('does not confuse data-width with the width attribute', () => {
      const html = '<img src="a.png" data-width="999">';
      expect(prepareHtmlForWeasyPrint(html)).toBe(html);
    });

    it('leaves images without dimensions untouched', () => {
      const html = '<img src="a.png" alt="x">';
      expect(prepareHtmlForWeasyPrint(html)).toBe(html);
    });
  });

  describe('alert icon colors', () => {
    const alert = (type: string) =>
      `<div class="markdown-alert markdown-alert-${type}">` +
      `<p class="markdown-alert-title">` +
      '<svg class="octicon" viewBox="0 0 16 16"><path d="M0 0h16v16H0z"/></svg>' +
      ` ${type}</p><p>body</p></div>`;

    it('injects the note accent color', () => {
      const out = prepareHtmlForWeasyPrint(alert('note'));
      expect(out).toContain('<svg fill="#0969da" class="octicon"');
    });

    it('injects per-type colors', () => {
      expect(prepareHtmlForWeasyPrint(alert('tip'))).toContain(
        'fill="#1a7f37"',
      );
      expect(prepareHtmlForWeasyPrint(alert('important'))).toContain(
        'fill="#8250df"',
      );
      expect(prepareHtmlForWeasyPrint(alert('warning'))).toContain(
        'fill="#9a6700"',
      );
      expect(prepareHtmlForWeasyPrint(alert('caution'))).toContain(
        'fill="#d1242f"',
      );
    });

    it('leaves octicons outside alerts untouched', () => {
      const html =
        alert('note') + '<p>after</p><svg class="octicon"><path/></svg>';
      const out = prepareHtmlForWeasyPrint(html);
      // exactly one injected fill — the one inside the alert
      expect(out.match(/<svg fill=/g)).toHaveLength(1);
      expect(out).toContain('<svg class="octicon"><path/></svg>');
    });
  });

  describe('footnote backref icon', () => {
    it('replaces currentColor stroke with the link color', () => {
      const html =
        '<a href="#x"><svg class="footnote-back-icon" fill="none" ' +
        'stroke="currentColor" stroke-width="1.8"><path d="M0 0"/></svg></a>';
      const out = prepareHtmlForWeasyPrint(html);
      expect(out).toContain('stroke="#0969da"');
      expect(out).not.toContain('currentColor');
    });
  });

  describe('mermaid SVG custom properties', () => {
    const mermaidSvg = (style: string, attrs: string) =>
      `<div class="mermaid"><svg xmlns="http://www.w3.org/2000/svg" ` +
      `style="${style}" ${attrs}><g fill="var(--_mb)">` +
      '<rect width="10" height="10"/></g>' +
      '<text fill="var(--_nt)">label</text></svg></div>';

    it('resolves var() chains through --mermaid-* fallbacks', () => {
      const html = mermaidSvg(
        '--_mb:var(--mermaid-mainBkg,#f0f1fe);' +
          '--_l:var(--mermaid-lineColor,#1f2240);' +
          '--_ah:var(--mermaid-arrowheadColor,var(--_l))',
        'fill="var(--_mb)" stroke="var(--_ah)"',
      );
      const out = prepareHtmlForWeasyPrint(html);
      expect(out).toContain('fill="#f0f1fe"');
      expect(out).toContain('stroke="#1f2240"');
      expect(out).not.toContain('var(--');
    });

    it('strips custom property declarations from the svg style', () => {
      const html = mermaidSvg(
        'max-width:867px;--_mb:var(--mermaid-mainBkg,#f0f1fe)',
        '',
      );
      const out = prepareHtmlForWeasyPrint(html);
      expect(out).toContain('style="max-width:867px"');
      expect(out).not.toContain('--_mb:');
    });

    it('neutralizes color(from ...) to a dark constant on light bgs', () => {
      const html = mermaidSvg(
        '--_mb:var(--mermaid-mainBkg,#f0f1fe);' +
          '--_nt:var(--mermaid-nodeTextColor,color(from color(from ' +
          'var(--_mb) srgb-linear clamp(0,0.5) 0 0 / 1) srgb ' +
          'calc(1 + -0.8*r)))',
        '',
      );
      const out = prepareHtmlForWeasyPrint(html);
      expect(out).toContain('fill="#1f2240"');
      expect(out).not.toContain('color(from');
    });

    it('picks a light constant for dark backgrounds', () => {
      const html = mermaidSvg(
        '--_bg:var(--mermaid-background,#101418);' +
          '--_fel:var(--mermaid-edgeLabelColor,color(from ' +
          'var(--_bg) srgb r g b))',
        'fill="var(--_fel)"',
      );
      const out = prepareHtmlForWeasyPrint(html);
      expect(out).toContain('fill="#ffffff"');
    });

    it('pins --mermaid-fontFamily to Inter for diagram text', () => {
      const html = mermaidSvg(
        '--_ff:var(--mermaid-fontFamily,Arimo, Arial, sans-serif)',
        'font-family="var(--_ff)"',
      );
      const out = prepareHtmlForWeasyPrint(html);
      expect(out).toContain(`font-family="'Inter', sans-serif"`);
    });

    it('leaves svgs without custom properties untouched', () => {
      const html =
        '<svg viewBox="0 0 1 1"><rect fill="red" width="1" height="1"/></svg>';
      expect(prepareHtmlForWeasyPrint(html)).toBe(html);
    });
  });
});
