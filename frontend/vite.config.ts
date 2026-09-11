import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    open: false,
    proxy: {
      '/api': {
        target: process.env.VITE_LOCAL_API_TARGET || 'http://localhost:3001',
        changeOrigin: true,
        proxyTimeout: 600000,
        timeout: 600000,
      },
      '/uploads': {
        target: process.env.VITE_LOCAL_API_TARGET || 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        additionalData: '',
      },
    },
  },
})
