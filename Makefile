.PHONY: dev dev-down dev-restart db-migrate db-studio clean logs

# Start infra (Postgres + Redis) and Next.js dev server
dev: infra-up db-migrate
	npm run dev

# Start only infra containers
infra-up:
	docker compose up -d --wait

# Stop infra containers
infra-down:
	docker compose down

# Full restart
dev-restart: infra-down dev

# Run Prisma migrations
db-migrate:
	npx prisma migrate dev --name init --skip-generate 2>/dev/null || npx prisma migrate dev --name init

# Generate Prisma client
db-generate:
	npx prisma generate

# Open Prisma Studio (DB browser)
db-studio:
	npx prisma studio

# Seed the DB (placeholder)
db-seed:
	npx prisma db seed

# Nuke everything: containers, volumes, .next cache
clean:
	docker compose down -v
	rm -rf .next node_modules/.cache

# Tail infra logs
logs:
	docker compose logs -f
