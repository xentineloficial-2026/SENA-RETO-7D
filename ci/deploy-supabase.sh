#!/usr/bin/env bash
# =====================================================================================
# ci/deploy-supabase.sh · Despliega la base de datos de Bienestar al Aprendiz en Supabase
# (proyecto de la organización "Apex"):
#
#   1. sql/001_esquema.sql   tablas, restricciones, índices y triggers
#   2. sql/002_rls.sql       Row Level Security por rol (profesional, coordinador, directivo)
#   3. sql/003_realtime.sql  tablas publicadas en Supabase Realtime
#   4. sql/seed.sql          catálogos, actividades históricas y metas (idempotente)
#   5. Usuarios demo         uno por rol, con la API de administración de Supabase Auth
#   6. ci/healthcheck.js     verificación de Auth, RLS, Realtime, API y organización
#
# Uso:
#   ci/deploy-supabase.sh [--solo-validar] [--sin-semilla] [--sin-usuarios-demo]
#                         [--sin-healthcheck] [--con-shim] [--ayuda]
#
# Configuración: variables de entorno o el archivo ci/.env (copie ci/.env.example); el entorno
# tiene prioridad. DEPLOY_ENV_FILE permite indicar otro archivo.
# Todos los pasos son idempotentes: se puede ejecutar de nuevo sin duplicar datos.
# =====================================================================================
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SQL_DIR="$RAIZ/sql"

SOLO_VALIDAR=false
CON_SEMILLA=true
CON_USUARIOS=true
CON_HEALTHCHECK=true
CON_SHIM=false

ayuda() {
  sed -n '2,20p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
  cat <<'TXT'
Opciones:
  --solo-validar       Ejecuta los scripts de esquema dentro de una transacción y la revierte
                       (comprueba que aplican sobre el proyecto sin cambiar nada).
  --sin-semilla        No carga sql/seed.sql.
  --sin-usuarios-demo  No crea ni actualiza los usuarios demo en Supabase Auth.
  --sin-healthcheck    No ejecuta ci/healthcheck.js al final.
  --con-shim           Aplica antes ci/supabase-shim.sql (SOLO para PostgreSQL local o CI, nunca en Supabase).
  --ayuda              Muestra esta ayuda.

Variables:
  SUPABASE_DB_URL            (obligatoria) cadena de conexión PostgreSQL del proyecto. Use la del
                             "Session pooler" (Connect → Session pooler en el panel de Supabase).
  SUPABASE_URL               https://<ref>.supabase.co (usuarios demo y healthcheck).
  SUPABASE_SERVICE_ROLE_KEY  clave secreta (service_role o sb_secret_...) para crear usuarios demo.
  SUPABASE_ANON_KEY          clave pública (anon o sb_publishable_...) para el healthcheck.
  DEMO_PASSWORD              contraseña de los usuarios demo (por defecto Bienestar2026!).
  SUPABASE_ORG               organización esperada (por defecto Apex).
  SUPABASE_ACCESS_TOKEN      (opcional) token personal; el healthcheck verifica la organización.
  API_URL                    (opcional) URL de la API FastAPI desplegada para verificar /api/auth/me.
TXT
}

for arg in "$@"; do
  case "$arg" in
    --solo-validar) SOLO_VALIDAR=true ;;
    --sin-semilla) CON_SEMILLA=false ;;
    --sin-usuarios-demo) CON_USUARIOS=false ;;
    --sin-healthcheck) CON_HEALTHCHECK=false ;;
    --con-shim) CON_SHIM=true ;;
    --ayuda | -h | --help) ayuda; exit 0 ;;
    *) echo "Opción desconocida: $arg (use --ayuda)" >&2; exit 2 ;;
  esac
done

# ci/.env completa las variables que no estén definidas en el entorno (el entorno tiene prioridad).
VARIABLES=(SUPABASE_DB_URL SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY SUPABASE_ANON_KEY DEMO_PASSWORD
  SUPABASE_ORG SUPABASE_ACCESS_TOKEN API_URL)
ARCHIVO_ENV="${DEPLOY_ENV_FILE:-$RAIZ/ci/.env}"
if [[ -f "$ARCHIVO_ENV" ]]; then
  declare -A PREVIAS=()
  for v in "${VARIABLES[@]}"; do
    if [[ -n "${!v:-}" ]]; then PREVIAS[$v]="${!v}"; fi
  done
  set -a
  # shellcheck disable=SC1090
  source "$ARCHIVO_ENV"
  set +a
  for v in "${!PREVIAS[@]}"; do export "$v=${PREVIAS[$v]}"; done
fi

DEMO_PASSWORD="${DEMO_PASSWORD:-Bienestar2026!}"
SUPABASE_URL="${SUPABASE_URL:-}"
export SUPABASE_ORG="${SUPABASE_ORG:-Apex}"
RESPUESTA="$(mktemp)"
trap 'rm -f "$RESPUESTA"' EXIT

paso() { printf '\n\033[1m▸ %s\033[0m\n' "$*"; }
ok() { printf '  ✔ %s\n' "$*"; }
falla() { printf '  ✖ %s\n' "$*" >&2; exit 1; }

requiere_cmd() { command -v "$1" >/dev/null 2>&1 || falla "No se encontró el comando '$1'. $2"; }
requiere_var() { [[ -n "${!1:-}" ]] || falla "Falta la variable $1. Defínala en el entorno o en ci/.env (vea ci/.env.example)."; }

requiere_cmd psql "Instale el cliente de PostgreSQL (p. ej. apt-get install postgresql-client)."
requiere_var SUPABASE_DB_URL
if $CON_USUARIOS && ! $SOLO_VALIDAR; then
  requiere_cmd curl "Instale curl."
  requiere_var SUPABASE_URL
  requiere_var SUPABASE_SERVICE_ROLE_KEY
fi
if $CON_HEALTHCHECK && ! $SOLO_VALIDAR; then
  requiere_cmd node "Instale Node.js 22 o superior."
  requiere_var SUPABASE_URL
  requiere_var SUPABASE_ANON_KEY
fi

PSQL=(psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -q -X --set=client_min_messages=warning)

paso "Conexión con la base de datos"
"${PSQL[@]}" -Atc "select 'PostgreSQL ' || current_setting('server_version')" | sed 's/^/  ✔ /'

if $CON_SHIM; then
  paso "Shim de Supabase (solo PostgreSQL local o CI)"
  "${PSQL[@]}" -f "$RAIZ/ci/supabase-shim.sql"
  ok "roles anon/authenticated/service_role y esquema auth creados"
fi

ESQUEMA=("$SQL_DIR/001_esquema.sql" "$SQL_DIR/002_rls.sql" "$SQL_DIR/003_realtime.sql")

if $SOLO_VALIDAR; then
  paso "Validación del esquema (transacción revertida: no se cambia nada)"
  {
    echo "begin;"
    for f in "${ESQUEMA[@]}"; do echo "\\i '$f'"; done
    echo "rollback;"
  } | "${PSQL[@]}" -f -
  ok "sql/001_esquema.sql, sql/002_rls.sql y sql/003_realtime.sql aplican sin errores"
  exit 0
fi

paso "Esquema, RLS y Realtime"
"${PSQL[@]}" --single-transaction -f "${ESQUEMA[0]}" -f "${ESQUEMA[1]}" -f "${ESQUEMA[2]}"
ok "tablas: $("${PSQL[@]}" -Atc "select string_agg(tablename, ', ' order by tablename) from pg_tables where schemaname = 'public'")"
ok "políticas RLS: $("${PSQL[@]}" -Atc "select count(*) from pg_policies where schemaname = 'public'")"
ok "Realtime: $("${PSQL[@]}" -Atc "select string_agg(tablename, ', ' order by tablename) from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public'")"

if $CON_SEMILLA; then
  paso "Datos semilla (sql/seed.sql)"
  "${PSQL[@]}" -f "$SQL_DIR/seed.sql"
  ok "$("${PSQL[@]}" -Atc "select (select count(*) from public.actividades) || ' actividades, ' || (select count(*) from public.coberturas) || ' filas de cobertura, ' || (select count(*) from public.metas) || ' metas'")"
fi

# Usuarios demo: deben coincidir con USUARIOS_DEMO de backend/app/seed.py (lo verifica test_auth_roles.py).
USUARIOS_DEMO=(
  "profesional|profesional.demo@example.com|Laura Gómez"
  "coordinador|coordinador.demo@example.com|Andrés Rojas"
  "directivo|directivo.demo@example.com|Marta Herrera"
)

# Las claves nuevas (sb_secret_...) no son JWT: van solo en "apikey". Las heredadas, también como Bearer.
cabeceras_admin() {
  CABECERAS=(-H "apikey: $SUPABASE_SERVICE_ROLE_KEY" -H "Content-Type: application/json")
  if [[ "$SUPABASE_SERVICE_ROLE_KEY" != sb_* ]]; then
    CABECERAS+=(-H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY")
  fi
}

json_usuario() { # rol email nombre [sin_email]
  ROL="$1" EMAIL="$2" NOMBRE="$3" CLAVE="$DEMO_PASSWORD" node -e '
    const e = process.env
    process.stdout.write(JSON.stringify({ email: e.EMAIL, password: e.CLAVE, email_confirm: true,
      app_metadata: { role: e.ROL }, user_metadata: { nombre: e.NOMBRE } }))'
}

if $CON_USUARIOS; then
  paso "Usuarios demo en Supabase Auth"
  requiere_cmd node "Instale Node.js 22 o superior."
  cabeceras_admin
  ADMIN="${SUPABASE_URL%/}/auth/v1/admin/users"
  for u in "${USUARIOS_DEMO[@]}"; do
    IFS='|' read -r rol email nombre <<<"$u"
    cuerpo="$(json_usuario "$rol" "$email" "$nombre")"
    # El cuerpo (con la contraseña) va por la entrada estándar para que no aparezca en la lista de procesos.
    respuesta="$(printf '%s' "$cuerpo" | curl -sS -o "$RESPUESTA" -w '%{http_code}' -X POST "$ADMIN" "${CABECERAS[@]}" --data-binary @-)"
    if [[ "$respuesta" == "200" || "$respuesta" == "201" ]]; then
      ok "$email creado con rol $rol"
      continue
    fi
    if [[ "$respuesta" != "422" ]]; then
      falla "No se pudo crear $email (HTTP $respuesta): $(cat "$RESPUESTA")"
    fi
    # Ya existe: se busca su id y se actualizan contraseña, rol y nombre.
    id="$(curl -sS "$ADMIN?page=1&per_page=1000" "${CABECERAS[@]}" | EMAIL="$email" node -e '
      let t = ""; process.stdin.on("data", (d) => (t += d)).on("end", () => {
        const u = (JSON.parse(t).users ?? []).find((x) => (x.email ?? "").toLowerCase() === process.env.EMAIL)
        process.stdout.write(u ? u.id : "")
      })')"
    [[ -n "$id" ]] || falla "El usuario $email existe pero no se encontró en la API de administración."
    respuesta="$(printf '%s' "$cuerpo" | curl -sS -o "$RESPUESTA" -w '%{http_code}' -X PUT "$ADMIN/$id" "${CABECERAS[@]}" --data-binary @-)"
    [[ "$respuesta" == "200" ]] || falla "No se pudo actualizar $email (HTTP $respuesta): $(cat "$RESPUESTA")"
    ok "$email actualizado (rol $rol)"
  done
  perfiles="$("${PSQL[@]}" -Atc "select count(*) from public.profiles where email like '%.demo@example.com'")"
  [[ "$perfiles" == "3" ]] || falla "Se esperaban 3 perfiles demo en public.profiles y hay $perfiles (¿se ejecutó sql/001_esquema.sql?)."
  ok "3 perfiles demo con su rol en public.profiles"
fi

if $CON_HEALTHCHECK; then
  paso "Verificación (ci/healthcheck.js)"
  DEMO_PASSWORD="$DEMO_PASSWORD" node "$RAIZ/ci/healthcheck.js"
fi

printf '\n\033[1mDespliegue completado.\033[0m\n'
