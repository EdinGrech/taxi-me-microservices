docker-compose -f docker-compose.dev.yml up -d

pnpm run infra:up
pnpm install
pnpm run start:all

pnpm run test:e2e