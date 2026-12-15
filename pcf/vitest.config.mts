import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['StatusBadge/**/*.test.ts'],
    environment: 'jsdom',
  },
})
