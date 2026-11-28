#!/bin/sh
set -e

# Aplica las migraciones pendientes antes de arrancar.
node dist/db/migrate.js

# Datos de ejemplo (admin y usuario de prueba): solo si SEED_ON_START=true. SOLO para desarrollo.
if [ "$SEED_ON_START" = "true" ]; then
  ALLOW_SEED=true node dist/db/seed.js
fi

exec node dist/server.js
