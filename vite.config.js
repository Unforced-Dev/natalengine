import { defineConfig } from 'vite';
import { resolve } from 'path';
import { calculateHumanDesign, renderBodygraphSVG } from './src/index.js';

const page = (name) => resolve(__dirname, 'site', name);

// natalengine.com: static pages in site/, built to dist/.
// tests/docs.test.js runs every code example on them.
export default defineConfig({
  root: 'site',
  base: '/', // Custom domain: natalengine.com
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: { input: [page('index.html'), page('docs.html'), page('mcp.html')] },
  },
  plugins: [{
    name: 'natalengine-docs',
    transformIndexHtml: (html) => html
      // The home page figure is drawn by the engine, from the quick start chart.
      .replace('<!-- bodygraph -->', () => renderBodygraphSVG(calculateHumanDesign('1990-06-15', 14.5, -4), {
        // Shown small, so give the undefined centers and channels a firmer line.
        themeOverrides: { centerStroke: '#8c8478', inactive: '#ddd5c6' },
      }))
      // Set comments (mostly printed output) apart from code.
      .replace(/<pre><code class="js">[\s\S]*?<\/code>/g, (block) =>
        block.replace(/(^|\s)(\/\/ .*?)(?=<\/code>|$)/gm, '$1<span class="out">$2</span>')),
  }],
});
