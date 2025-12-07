import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  resolve: {
    alias: {
      'tinylm': path.resolve(__dirname, 'node_modules/tinylm/dist/index.js')
    }
  },
  optimizeDeps: {
    include: ['tinkerbird'],
    exclude: ['@huggingface/transformers']
  },
  build: {
    target: 'esnext'
  }
});
