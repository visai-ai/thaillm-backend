## Prerequisite
Please install node version 20.15.0

## Install bun

```sh
# ref https://bun.sh/
curl -fsSL https://bun.sh/install | bash
```


## Setup infra
```sh
make infra-dev-up
```

## Dizzle cli

```sh
bun add drizzle-kit
# doc
# https://orm.drizzle.team/docs/kit-overview

bun drizzle-kit push
```

## To install dependencies:

```sh
bun install
```

## To run:

```sh
bun run dev
```

open http://localhost:3001



## Data Flow

```
Request → Route → Controller → Service → Database
Response ← Route ← Controller ← Service ← Database
```


https://dbdiagram.io/