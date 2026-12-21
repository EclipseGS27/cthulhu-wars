// The Vite application root is client/, while the engine tests live at repository level.
import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['test/**/*.test.{ts,js}'] } });
