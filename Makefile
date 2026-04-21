-include .env

CURRENT_DIR := $(shell pwd)


infra-dev-up:
	cd $(CURRENT_DIR)/deployment/postgres && make up && \
	cd $(CURRENT_DIR)/deployment/minio && make up && \
	cd $(CURRENT_DIR)/deployment/rabbitmq && make up && \
	cd $(CURRENT_DIR)/deployment/mailpit && make up

infra-dev-down:
	cd $(CURRENT_DIR)/deployment/postgres && make down && \
	cd $(CURRENT_DIR)/deployment/minio && make down && \
	cd $(CURRENT_DIR)/deployment/rabbitmq && make down && \
	cd $(CURRENT_DIR)/deployment/mailpit && make down

db-migrate:
	bun drizzle-kit push

.PHONY: test
test:
	bun run test