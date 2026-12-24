import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Walkthrough } from './Walkthrough';

describe('Walkthrough', () => {
  it('opens on step 1 when the tour has not been seen', () => {
    const html = renderToStaticMarkup(<Walkthrough />);
    expect(html).toContain('role="dialog"');
    expect(html).toContain('Step 1 of 5');
    expect(html).toContain('Skip');
    expect(html).toContain('Next');
  });
});