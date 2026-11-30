import { defineConfig } from 'vitest/config';

// Les jours (« relevé du jour », fenêtres 30/90/365 j) sont calculés en heure
// locale : on fige le fuseau pour que les tests soient reproductibles.
process.env.TZ = 'Europe/Paris';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'happy-dom',
  },
});
