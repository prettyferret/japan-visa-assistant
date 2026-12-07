import {defineConfig} from 'vite';

export default defineConfig({
  // Discover lazy AI/document dependencies at server startup, not after a user has filled private fields.
  optimizeDeps:{include:['@mlc-ai/web-llm','tesseract.js','@langchain/core/runnables','@langchain/core/output_parsers','zod','pdf-lib','pdfjs-dist','@gravity-ui/date-components','@gravity-ui/date-utils']},
});
