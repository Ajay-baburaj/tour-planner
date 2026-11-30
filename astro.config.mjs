import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');

const site = new URL(process.env.SITE_URL || 'https://kasavu-journeys.optionx-prem-7508.chatgpt.site');

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  site: site.href,
  security: { allowedDomains: [{ hostname: site.hostname, protocol: site.protocol.slice(0, -1), port: site.port }] },
  trailingSlash: 'always',
});
