import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        newtab: fileURLToPath(new URL('./newtab.html', import.meta.url)),
        popup: fileURLToPath(new URL('./popup.html', import.meta.url))
      }
    }
  }
})
