// npx vitest run --config scripts/score/vitest.config.mts : the score's own tests (the app's config only looks in src/)
import { defineConfig } from 'vitest/config'

export default defineConfig({ test: { include: ['scripts/score/*.test.ts'], environment: 'node' } })
