# Sistema de agenda de entrevistas: lista de tareas de principio a fin

Autor: Mauro · Versión 1.1 · actualizada el 04 de diciembre de 2026 · Complemento del documento técnico de diseño

## Cómo usar esta lista

- Marcas: \[ \] pendiente, \[\~\] en curso, \[x\] hecho, \[-\] descartado. Al terminar una tarea se cambia la marca y se anota la fecha entre paréntesis.
- Cada tarea tiene un número (fase.tarea) para citarla en otros chats, por ejemplo «tarea 4.6».
- Al pasar este documento a un chat nuevo, pedir a Claude que lea esta lista y el documento técnico, que continúe desde la primera tarea pendiente y que actualice las marcas al terminar cada paso.
- Una tarea se marca como hecha solo cuando funciona y tiene su prueba, si corresponde. Las tareas de seguridad, Docker y CI/CD cuentan igual que las funcionales.
- Si aparece una tarea nueva, se agrega a la fase que corresponde con el siguiente número libre. No se renumeran las demás.

## Estado actual

Hechas: la fase 2 salvo la 2.16, la fase 4 salvo la 4.10 (en curso), la fase 0 salvo 0.11 y 0.15, de la fase 3 las tareas 3.1 a 3.3, **las fases 5 y 6 completas**, de la fase 7 las tareas 7.1 a 7.9, 7.14 y 7.18, y de la fase 8 las tareas 8.3 a 8.7, 8.10 y 8.11. **La próxima tarea es la 7.10** (pantalla de importación del padrón, con el flujo de dos pasos ya resuelto en `member-import-screen.ts`).

Pendientes de la fase 7: 7.10 a 7.13 y 7.15 a 7.17. Pendientes de la fase 8: 8.1, 8.2, 8.8 (cambio de contraseña con sesión), 8.9 (botón de enlace en el dashboard), 8.12 (la política de permisos ya está; falta el caso de uso con el relevo atómico del obispo y del secretario), 8.13, 8.14, 8.15 y 8.16. Pendientes de la fase 3: Dockerfile y producción local (3.4 a 3.17). Pendientes de cuentas y herramientas: 1.2 y 1.4 a 1.8. Sobre 0.11: la reemplaza la 0.14, así que se puede descartar con `[-]`. La 5.12 se hizo en versión mínima (solo `generateToken` y `hashToken`; ver decisiones).

Decisiones técnicas tomadas durante la construcción:

- Carpeta del proyecto: `bishopric-interviews-system`; rama de trabajo `development`; Node 24, Windows con Git Bash y Docker Desktop.
- Prisma 7.10.1 (estable): la URL de conexión vive en `prisma.config.ts` (`DIRECT_URL` para migraciones); el cliente se genera en `src/generated/prisma` y se usa con `@prisma/adapter-pg` (`DATABASE_URL`). No se usa la 8.0.0-rc.
- Next 16.4.6 y React 19.3.0, con `cacheComponents` activado: no se usa `export const dynamic`; todo lo que lee sesión, `params`, `searchParams` o la base va dentro de `<Suspense>`; un archivo `"use server"` solo exporta funciones `async`; no se usa `.bind()` en las acciones con `useActionState` (colgó el servidor), el dato va en un campo oculto. `src/proxy.ts` (antes middleware) redirige sin cookie, pero la seguridad real está en cada página y acción.
- Los miembros se identifican por `churchUuid`. No existen `matchKey`, `MEMBER_MATCH_SECRET` ni la tabla `ChurchSession`.
- Tres migraciones aplicadas: `init`, `constraints` (con `prisma/sql/001_constraints.sql`) y `member_manual_contact_flags`. Restricciones verificadas a mano (4.5 a 4.7) y con pruebas de integración contra PostgreSQL (6.10).
- Scripts npm: `dev`, `build`, `lint`, `format`, `test`, `test:integration`, `db:generate`, `db:migrate`, `db:studio`, `db:seed`, `db:seed:dev` y `auth:activation-link`. Variable de entorno opcional nueva: `APP_BASE_URL` (por defecto `http://localhost:3000`; en producción exige https).
- Datos de prueba solo contra base local; `.env.local` nunca se sube; los `.csv` y `.pdf` están ignorados por Git. Las pruebas de integración (`vitest.integration.config.mts`) usan datos propios, los borran al terminar y se niegan a correr si la base no es local; `npm test` no las incluye.
- Arquitectura reforzada con ESLint: `domain/` y `application/` no pueden importar Next, React, Prisma ni `shared/database`. `composition-root.ts` crea cada dependencia al pedirla.
- Simplificación acordada: no se definen interfaces (puertos) por adelantado; cada repositorio se escribe junto al caso de uso que lo usa, con solo los métodos necesarios. La 5.12 quedó mínima (tokens opacos del personal). Puertos vigentes: `MemberImportStore`, `StaffAuthStore` y `StaffTokenStore`.
- Padrón: la importación se hace desde una pantalla del dashboard (no por consola). CSV con `uuid,fullName,phone,email` (columnas por nombre), UTF-8, máximo 1 MB y 5000 filas, lotes de 100. Sin `skipDuplicates`: 7.18 resuelta y probada contra la base real.
- Bajas del padrón (decisión posterior al documento): quien no figura en el CSV se mudó. Sin entrevistas se borra; con entrevistas queda solo como historial (inactivo y sin contactos); si reaparece, se reactiva. Si faltan más del 20 % de los activos (y al menos 10) se exige una confirmación aparte. Un archivo ilegible o sin filas válidas no toca nada.
- Contactos (regla D1): lo cargado a mano no se pisa y se cuenta como conflicto sin mostrar el dato; un contacto vacío nunca reemplaza a uno guardado; el mismo teléfono con otro formato no es un cambio. Los contactos se cifran con AES-256-GCM con byte de versión.
- Agenda: sobreturnos solo del personal y solo cuando no quedan horarios reservables; el tope diario cuenta SCHEDULED, COMPLETED y NO_SHOW. En la fase 9, la reserva debe volver a comprobar el tope y los sobreturnos dentro de su transacción.
- Acceso del personal: login con bloqueo de 15 minutos tras 5 fallos y mensaje específico de bloqueo; sesiones de 8 horas con solo el hash en la base y cookie `httpOnly` (`secure` y `__Host-session` en producción); contraseña de 10 caracteres como mínimo y 72 bytes como máximo; enlaces de activación (48 h) y de restablecimiento (24 h) de un solo uso. El primer enlace del secretario se genera con `npm run auth:activation-link`.
- Permisos en una matriz (`permissions.ts`): importar el padrón y editar contactos lo pueden hacer el obispo y el secretario, no los consejeros. Cambiar al obispo: solo el secretario; cambiar al secretario: solo el obispo; los consejeros los gestionan ambos.
- Diseño alineado con el sitio de la Iglesia: celeste de marca `#007da5`; el rojo `#d50032` es solo de Navidad (`data-season="navidad"` en `<html>`); tema claro, oscuro o del sistema con `data-theme`; Open Sans; componentes en `src/shared/ui`.
- Sin verificar todavía: el aspecto visual en el navegador, `npm run lint` sobre lo nuevo y la integración de Tailwind (`@tailwindcss/turbopack`). Tampoco está garantizado que siempre haya un obispo activo: lo asegura la 8.12.

## Fase 0. Diseño y preparación

- [x] 0.1 Relevar reglas de negocio, roles y permisos con el obispo
- [x] 0.2 Definir la pila: Next.js único, Prisma, PostgreSQL (Neon), Zod, Vitest
- [x] 0.3 Definir la arquitectura hexagonal por módulos y las normas de código
- [x] 0.4 Definir la autenticación: bcryptjs, enlaces de activación, sesiones, TOTP opcional
- [x] 0.5 Definir el enlace personal del miembro (HMAC) y la clave de coincidencia del padrón
- [x] 0.6 Redactar `schema.prisma` completo
- [x] 0.7 Redactar `001_constraints.sql` (solapamientos, CHECK, índices parciales, trigger)
- [x] 0.8 Escribir el documento técnico de diseño
- [x] 0.9 Conseguir la aprobación del obispo para usar los datos del padrón
- [x] 0.10 Programa `pdf_a_csv.py` funcionando como respaldo (469 filas exportadas del PDF)
- [ ] 0.11 Revisar a ojo el CSV que genera el exportador: un correo largo, un nombre largo y una fila sin teléfono
- [x] 0.12 Confirmar con el obispo qué personas incluye el listado de 469 registros (nov 2026)
- [x] 0.13 Probar el exportador del padrón en Google Sheets: 469 miembros, 469 uuid únicos, teléfono en 197 y correo en 134
- [x] 0.14 Ejecutar exportarPadron, descargar el CSV de la hoja Padron y revisarlo a ojo (nov 2026)
- [ ] 0.15 Actualizar el documento técnico: quitar `ChurchSession`, registrar la decisión D1 (banderas por dato), Prisma 7 y la carpeta real del proyecto

## Fase 1. Cuentas y herramientas

- [x] 1.1 Instalar Node LTS, Git, Docker (Desktop o Engine) y un editor de código (nov 2026). Nota: Node 24, Git, Docker Desktop y editor instalados.
- [ ] 1.2 Instalar Python y pdfplumber solo si hay que volver a generar el CSV
- [x] 1.3 Crear la cuenta de GitHub y un repositorio privado (nov 2026). Nota: Repositorio privado conectado; se trabaja con commit y push frecuentes.
- [ ] 1.4 Activar 2FA en GitHub y configurar clave SSH
- [ ] 1.5 Crear la cuenta de Neon y el proyecto de base de datos
- [ ] 1.6 Guardar las dos cadenas de conexión (pooler y directa) en un gestor de contraseñas
- [ ] 1.7 Crear la cuenta en la plataforma de despliegue elegida en la tarea 16.1
- [ ] 1.8 Elegir y usar un gestor de contraseñas para todos los secretos

## Fase 2. Proyecto base y calidad de código

- [x] 2.1 Crear el proyecto con `npx create-next-app@latest agenda-entrevistas` (TypeScript, ESLint, App Router, carpeta src, alias de importación @/\*) (nov 2026). Nota: Se creó en la carpeta `bishopric-interviews-system` (no `agenda-entrevistas`).
- [x] 2.2 Inicializar Git, hacer el primer commit y configurar `.gitignore` con `.env*`, CSV y PDF (nov 2026)
- [x] 2.3 Activar `strict` y `noUncheckedIndexedAccess` en `tsconfig.json` (nov 2026)
- [x] 2.4 Activar la regla ESLint `no-explicit-any` como error (nov 2026)
- [x] 2.5 Instalar y configurar Prettier (nov 2026)
- [x] 2.6 Instalar Vitest y crear el script `test` (nov 2026)
- [x] 2.7 Configurar Husky y lint-staged para que el commit corra lint y formato (nov 2026)
- [x] 2.8 Adoptar Conventional Commits y validarlos con commitlint (nov 2026)
- [x] 2.9 Crear la estructura de carpetas por módulos (`src/modules/*`, `src/shared/*`) (nov 2026)
- [x] 2.10 Regla de lint que impida que el dominio importe Prisma o Next (por ejemplo eslint-plugin-boundaries) (nov 2026). Nota: Se resolvió con `no-restricted-imports` de ESLint, sin eslint-plugin-boundaries; también bloquea `@/generated/prisma` y `@/shared/database`.
- [x] 2.11 Crear `composition-root.ts` vacío con su propósito comentado (nov 2026)
- [x] 2.12 Crear `.env.example` con todas las variables y sin valores (nov 2026)
- [x] 2.13 Generar los secretos con `openssl rand -base64 32` y cargarlos en `.env.local` (nov 2026)
- [x] 2.14 Validar las variables de entorno al arrancar con Zod (falla si falta alguna) (nov 2026). Nota: Esquema en `src/shared/config/env.schema.ts`, validado al arrancar desde `src/instrumentation.ts`; `MEMBER_MATCH_SECRET` ya no existe.
- [x] 2.15 Escribir un `README` con las instrucciones de arranque (nov 2026)
- [ ] 2.16 Agregar `.gitattributes` para unificar los saltos de línea (avisos LF/CRLF en Windows)

## Fase 3. Docker y entorno local

- [x] 3.1 Escribir `docker-compose.yml` de desarrollo con PostgreSQL de versión fija y un volumen (nov 2026). Nota: PostgreSQL 17.12 con versión fija.
- [x] 3.2 Verificar que esa imagen de Postgres incluye la extensión `btree_gist` (nov 2026)
- [x] 3.3 Apuntar `.env.local` a la base del contenedor para trabajar sin tocar Neon (nov 2026). Nota: Valores locales: `postgres:postgres@localhost:5432/agenda`.
- [ ] 3.4 Escribir un `Dockerfile` multietapa (dependencias, build, ejecución)
- [ ] 3.5 Activar `output: standalone` en la configuración de Next.js
- [ ] 3.6 Ejecutar el contenedor con un usuario sin privilegios (no root)
- [ ] 3.7 Crear `.dockerignore` (node_modules, .next, .env\*, CSV, PDF, .git)
- [ ] 3.8 Fijar la versión exacta de las imágenes base y, más adelante, su digest
- [ ] 3.9 Crear la ruta `/api/health` sin datos sensibles y agregar `HEALTHCHECK` al contenedor
- [ ] 3.10 Pasar los secretos como variables de entorno en tiempo de ejecución, nunca dentro de la imagen
- [ ] 3.11 Correr las migraciones (`prisma migrate deploy`) como paso separado y no al iniciar la aplicación
- [ ] 3.12 Comprobar que Prisma incluye el binario correcto para la imagen final
- [ ] 3.13 Medir el tamaño de la imagen y reducirlo (etapas, sin dependencias de desarrollo)
- [ ] 3.14 Probar un `docker compose` de producción local (aplicación y base) de punta a punta
- [ ] 3.15 Agregar scripts npm para levantar y bajar el entorno y documentarlos en el README
- [ ] 3.16 Correr hadolint (linter de Dockerfile) de forma local
- [ ] 3.17 En el build de la imagen, `prisma generate` exige `DIRECT_URL` (puede ser un valor ficticio) y `prisma.config.ts` no debe fallar sin `.env.local`

## Fase 4. Base de datos y Prisma

- [x] 4.1 Ejecutar `npx prisma init` y copiar `schema.prisma` (nov 2026). Nota: Prisma 7.10.1 (la etiqueta `latest` apunta a la 8.0.0-rc). Sin `prisma init`: `prisma.config.ts` creado a mano y cliente generado en `src/generated/prisma` (fuera de Git).
- [x] 4.2 Revisar el esquema contra el documento técnico (campos, enumerados, relaciones) (nov 2026). Nota: Ajustes: `timestamptz` en todos los instantes, `Restrict` en las claves de `InterviewEvent` (el trigger de solo alta impedía `SetNull`) y se quitó la tabla `ChurchSession`.
- [x] 4.3 Crear la primera migración: `prisma migrate dev --name init` (nov 2026). Nota: Migraciones regeneradas al cambiar `matchKey` por `churchUuid`.
- [x] 4.4 Crear la migración `--create-only` de restricciones y pegar `001_constraints.sql` (nov 2026)
- [x] 4.5 Aplicar y comprobar que existen la exclusión por líder, la exclusión por miembro, los CHECK, los índices parciales y el trigger (nov 2026)
- [x] 4.6 Prueba manual: insertar dos citas solapadas y comprobar que la base las rechaza (23 nov 2026)
- [x] 4.7 Prueba manual: editar o borrar un `InterviewEvent` y comprobar que falla (23 nov 2026)
- [x] 4.8 Resolver la decisión D1 (contactos cargados a mano) y migrar el campo (23 nov 2026). Nota: Resuelta con dos banderas por dato: `phoneIsManual` y `emailIsManual`.
- [x] 4.9 Configurar Prisma Client como instancia única para no agotar conexiones en desarrollo (23 nov 2026). Nota: `getPrisma()` en `src/shared/database/prisma.ts`, con el adaptador `@prisma/adapter-pg`.
- [~] 4.10 Usar el pooler de Neon en ejecución y la conexión directa en las migraciones (23 nov 2026). Nota: Listo en el código (`DATABASE_URL` en ejecución y `DIRECT_URL` en `prisma.config.ts`); falta cargar las URL reales de Neon (tareas 1.5 y 1.6).
- [x] 4.11 Escribir `prisma/seed.ts`: `AppConfig`, categoría «Asuntos sensibles» con `isSensitive`, categorías comunes, regla del martes (1140 a 1290) y usuario del secretario (23 nov 2026). Nota: El secretario queda sin contraseña, pendiente de activación; su enlace lo emite la tarea 8.3.
- [x] 4.12 Hacer el seed idempotente (se puede correr varias veces) (23 nov 2026)
- [x] 4.13 Crear un conjunto de datos ficticios para desarrollo (nunca datos reales) (23 nov 2026). Nota: `npm run db:seed:dev`; se niega a correr si la base no es local.
- [x] 4.14 Documentar el flujo de migraciones y cómo volver atrás (23 nov 2026)

## Fase 5. Núcleo compartido

- [x] 5.1 Constantes: roles, estados, tipos de evento, duraciones permitidas, límites (máximo 2 consejeros, sobreturnos), zona horaria por defecto, costo de bcrypt y vigencias de tokens (23 nov 2026). Nota: Una prueba verifica que las constantes coinciden con los enumerados de `schema.prisma`.
- [x] 5.2 Archivo de mensajes de la interfaz en español (23 nov 2026). Nota: Textos en voseo; `errorMessages` obliga a tener un mensaje por cada código de error.
- [x] 5.3 Errores de dominio tipados (`SlotAlreadyTakenError`, `ForbiddenLeaderForCategoryError`, etc.) (23 nov 2026). Nota: Los errores de autenticación se agregan en la fase 8.
- [x] 5.4 Manejo uniforme de errores y su traducción en las rutas (23 nov 2026). Nota: `mapError`, `withErrorHandling` (rutas) y `runAction` (Server Actions); el registro provisional lo reemplaza la 5.13.
- [x] 5.5 Esquemas Zod compartidos (identificadores, fechas, minutos del día) (23 nov 2026). Nota: Esquemas en src/shared/validation: cuidSchema, churchUuidSchema, dateOnlySchema, instantSchema, minutos del día, día de la semana, duración y rango de jornada.
- [x] 5.6 Servicio de cifrado AES-256-GCM con pruebas (23 nov 2026). Nota: createAesGcmCipher en src/shared/crypto; formato base64(versión + iv + tag + texto) con byte de versión para poder rotar la clave; ayudantes encryptOptional / decryptOptional; error propio DecryptionFailedError, no es DomainError.
- [x] 5.7 Servicio de HMAC para los enlaces personales, con pruebas (23 nov 2026). Nota: createMemberLinkTokenService en src/shared/crypto; token <memberId>.<firma>; readMemberId no autentica, verify compara en tiempo constante.
- [x] 5.8 Servicio de hash de contraseñas con bcryptjs (costo 12 en una constante, límite de 72 bytes), con pruebas (23 nov 2026). Nota: createBcryptPasswordHasher en src/shared/crypto; costo 12 por defecto e inyectable; contraseñas de más de 72 bytes se rechazan (no se truncan) con passwordSchema y ValidationFailedError; falta definir el largo mínimo en la 8.4.
- [x] 5.9 Servicio de reloj (`Clock`) para probar con fechas fijas (23 nov 2026). Nota: Clock en src/shared/time; systemClock para producción y createFixedClock (con set y advance) para pruebas.
  - [x] 5.10 Utilidades de zona horaria (UTC a Córdoba y viceversa), con pruebas (23 nov 2026). Nota: Utilidades en src/shared/time con Intl (sin librerías): toLocalParts, localToInstant, localDayRange, isValidTimeZone y fechas de calendario; zona como parámetro con DEFAULT_TIMEZONE por defecto; horario de verano resuelto como el estándar de JS.
- [x] 5.11 Normalizador de nombres (sin acentos, minúsculas, espacios simples), con pruebas (23 nov 2026). Nota: normalizeName en src/shared/text: sin acentos (ñ → n), minúsculas, guiones a espacios, sin otra puntuación, espacios simples; usa NFKD; una sola función para guardar nameNormalized y para el buscador.
- [x] 5.12 Interfaces de los puertos: repositorios, `MemberDirectorySource`, `TokenService`, notificaciones (23 nov 2026). Nota: Versión mínima: generateToken y hashToken en src/shared/crypto/opaque-token.ts. No se definen puertos por adelantado: los repositorios se escriben con cada caso de uso, MemberDirectorySource y MemberNotifier se descartan por ahora (el enlace de WhatsApp es una función en la 9.5).
- [x] 5.13 Logger que nunca registra teléfonos, correos, cookies ni tokens (23 nov 2026). Nota: logger en src/shared/logging; descarta campos sensibles por nombre y limpia correos y tokens en los textos; los errores se registran solo con tipo y código; reportUnexpectedError conserva su firma y su salida, ahora a través del logger.

## Fase 6. Dominio de agenda

- [x] 6.1 Resolver la jornada de una fecha (excepción `ScheduleDay` o regla `SchedulePattern`) (24 nov 2026). Nota: resolveWorkday en src/modules/scheduling-config/domain/schedule.ts; función pura; la excepción por fecha manda sobre la regla semanal; una excepción habilitada sin horario usa el de la regla; sin jornada devuelve null.
- [x] 6.2 Generar la grilla de horarios desde `startMinute` hasta `lastStartMinute` (25 nov 2026). Nota: buildSlotGrid en src/modules/scheduling-config/domain/slot-grid.ts; devuelve los minutos de inicio, con el último inicio incluido; rechaza duraciones inválidas.
- [x] 6.3 Resolver la duración efectiva (ajuste del día, del líder o valor global) (25 nov 2026). Nota: resolveInterviewMinutes en el mismo archivo; orden: ajuste del día, líder, global; valores inválidos lanzan error.
- [x] 6.4 Aplicar el tope diario de entrevistas (25 nov 2026). Nota: resolveDailyCap, countInterviewsTowardCap, hasReachedDailyCap y applyDailyCap en src/modules/scheduling-config/domain/daily-cap.ts; cuentan SCHEDULED, COMPLETED y NO_SHOW, sin canceladas ni sobreturnos; con el tope alcanzado no se ofrece nada; la reserva debe volver a comprobarlo en su transacción.
- [x] 6.5 Restar los horarios ocupados del líder (SCHEDULED, COMPLETED, NO_SHOW) (25 nov 2026). Nota: subtractOccupiedSlots en src/modules/scheduling-config/domain/occupied-slots.ts; compara por solapamiento de intervalos [inicio, fin] en UTC; bloquean SCHEDULED, COMPLETED y NO_SHOW; las canceladas y los sobreturnos no bloquean.
- [x] 6.6 Filtrar líderes elegibles según la categoría (sensible solo para el obispo; consejeros solo si están activos) (25 nov 2026). Nota: eligibleLeaders y checkLeaderEligibility en src/modules/leaders/domain/leader-eligibility.ts; los asuntos sensibles solo los atiende el obispo; solo se ofrecen líderes activos (el obispo relevado queda inactivo); checkLeaderEligibility devuelve el motivo para los errores de la fase 9.
  - [x] 6.7 Ofrecer otras jornadas habilitadas cuando una está llena (25 nov 2026). Nota: availableSlotsForDate y findAlternativeDates en src/modules/scheduling-config/domain/availability.ts; la primera encadena las reglas 6.1 a 6.5 para un líder y una fecha, con now opcional para no ofrecer horarios pasados; la segunda busca hasta 60 días y devuelve las primeras 3 jornadas con lugar.
  - [x] 6.8 Reglas de sobreturno (límite por jornada, orden al final) (25 nov 2026). Nota: planOverbooking en src/modules/scheduling-config/domain/overbooking.ts; solo con el día sin horarios reservables, máximo por líder y jornada, el primero un turno después del último inicio de la grilla y los siguientes a continuación; cancelados liberan su lugar; devuelve inicio y fin en UTC o el motivo del rechazo.
- [x] 6.9 Pruebas unitarias de todo lo anterior, incluidas fechas límite y cambios de configuración (25 nov 2026). Nota: Escenarios completos en schedule-scenarios.test.ts: cambios de duración, tope y sobreturnos con citas ya agendadas, cambio de reglas y de zona, cruce de año, año bisiesto, límite de 60 días y recorrido completo de una jornada.
  - [x] 6.10 Prueba de integración de la restricción contra solapamientos con Postgres real (25 nov 2026). Nota: tests/integration/interview-constraints.integration.test.ts con npm run test:integration; 14 pruebas contra PostgreSQL local: solapamiento de líder y de miembro, sobreturnos, cancelaciones, COMPLETED y NO_SHOW, coherencia de horarios y equivalencia entre subtractOccupiedSlots y la base; se niega a correr si la base no es local.

## Fase 7. Padrón de miembros

- [x] 7.1 Esquema Zod del CSV (`uuid`, `fullName`, `phone`, `email`) con mensajes de error claros (25 nov 2026). Nota: Esquema Zod de la fila en member-csv.ts; mensajes en messages.memberImport.
- [x] 7.2 Lector de CSV con validación de las columnas obligatorias (25 nov 2026). Nota: parseCsv en src/shared/csv; columnas obligatorias por nombre; las que sobran se ignoran.
- [x] 7.3 Usar `churchUuid` (el uuid del listado) como clave única de importación; sin fecha de nacimiento ni HMAC
- [x] 7.4 Detección de uuid repetidos o inválidos en el archivo (25 nov 2026). Nota: uuid repetidos o inválidos informados por línea; un uuid repetido descarta todas sus filas; presentUuids evita bajas por errores de otra columna.
- [x] 7.5 Caso de uso de importación: altas, cambios de contacto, bajas lógicas y conflictos. (26 nov 2026) Nota: applyMemberImport en src/modules/members/application/member-import.ts; altas y cambios por churchUuid; reactiva a quien vuelve a figurar.
- [x] 7.6 La importación nunca reemplaza un contacto existente por uno vacío (26 nov 2026) Nota: Conflictos con contactos cargados a mano contados sin mostrar el dato; un contacto vacío nunca reemplaza a uno guardado.
- [x] 7.7 Cifrado de teléfono y correo antes de guardar (26 nov 2026) Nota: Contactos cifrados con TextCipher; fullNameSearch con normalizeName; si no se puede descifrar, se corta sin escribir.
- [x] 7.8 Procesamiento por lotes, probado con 469 filas. Nota: Antes de confiar en `createMany` con `skipDuplicates`, ver la tarea 7.18. (26 nov 2026) Nota: createPrismaMemberImportStore en src/modules/members/infrastructure; lotes de 100; deleteMany solo borra a quien no tiene entrevistas.
- [x] 7.9 Resumen previo a confirmar (sin mostrar contactos) y confirmación (26 nov 2026) Nota: Vista previa y confirmación en dos pasos (previewImportFromUpload y applyImportFromUpload); resumen sin datos personales; confirmación aparte si faltan muchos miembros activos; detección de archivos no UTF-8.
- [~] 7.10 Pantalla de importación del padrón (/importar): revisión y confirmación en dos pasos, advertencia con casillero por bajas masivas, tarjeta en el panel. Pruebas de la lógica de confirmación con mutación. Falta verificar visualmente, lint y next build en tu máquina.
- [x] 7.11 Edición manual del teléfono en /miembros/[id]. Guarda cifrado con phoneIsManual = true; vacío lo borra y la marca vuelve a falso. Probado contra PostgreSQL real y con mutación. Falta probar en el navegador.
- [~] 7.12 Indicador «Sin teléfono» con aviso, y componente WhatsAppButton (deshabilitado si falta el teléfono). El botón se usará en 9.5 y 12.5; hasta entonces no hay ninguna pantalla con botón de WhatsApp.
- [x] 7.13 Búsqueda con autocompletado por fullNameSearch (acentos, ñ, orden de palabras, máximo 10, solo activos). Los comodines % y _ se escapan en el almacén: contains de Prisma no los escapa. Falta probar en el navegador.
- [ ] 7.14 Pruebas del caso de uso con repositorio falso y con base real
- [ ] 7.15 Importar el padrón real una sola vez en producción, vaciar la hoja Padron y borrar el CSV descargado del equipo
- [ ] 7.16 Escribir el procedimiento de mantenimiento del exportador (renovar cookies; copiar next-action y el cuerpo de la petición si el sitio cambia)
- [ ] 7.17 Documentar qué hacer si el exportador deja de funcionar (carga manual de contactos o uso del PDF de respaldo)
- [x] 7.18 Probar con base real que la escritura por lotes no pierde filas: en el seed de desarrollo, `createMany` con `skipDuplicates` omitió la primera fila de los lotes pequeños (Prisma 7.10.1 con adapter-pg); si se repite, usar `upsert` por fila (26 nov 2026) Nota: createMany sin skipDuplicates; probado con lotes de 1, 2 y 3 filas contra PostgreSQL real, sin perder filas.

## Fase 8. Autenticación y permisos

- [ ] 8.1 Caso de uso: crear usuario del personal (solo obispo o secretario)
- [ ] 8.2 Límites por rol (1 obispo, 1 secretario, hasta 2 consejeros)
- [x] 8.3 Enlaces de activación y de restablecimiento (un solo uso, vigencia de 24 a 48 horas, guardados hasheados). Nota: Debe poder emitir también el enlace del secretario que crea el seed. (29 nov 2026). Nota: Enlaces de activación y restablecimiento en src/modules/auth/application/staff-tokens.ts; token hasheado de un solo uso (48 h y 24 h); comando npm run auth:activation-link para el primer enlace del secretario; APP_BASE_URL con https obligatorio en producción; contraseña mínima de 10 caracteres.
- [x] 8.4 Pantalla de activación donde el usuario elige su contraseña (02 dic 2026) Nota: Pantalla de activación y restablecimiento en /activar/[token] y /restablecer/[token].
- [x] 8.5 Login con bcryptjs, contador de fallos y bloqueo temporal (26 nov 2026) Nota: createStaffAuth en src/modules/auth/application/staff-auth.ts; bloqueo de 15 minutos tras 5 fallos con mensaje específico; contador atómico probado contra la base real.
- [x] 8.6 Sesiones con cookies httpOnly y secure, expiración de 8 horas (26 nov 2026) Nota: Sesiones de 8 horas con token hasheado; cookie httpOnly, secure y __Host- en producción.
- [x] 8.7 Cierre de sesión e invalidación de sesiones (26 nov 2026) Nota: queda a medias: logout e invalidateAllSessions están hechos, falta el botón y la acción de la pantalla. (02 dic 2026) Nota: Cierre de sesión en el encabezado del panel.
- [x] 8.8 Cambio de contraseña con la sesión iniciada
- [x] 8.9 Generar el enlace de restablecimiento desde el dashboard
- [x] 8.10 Política de permisos centralizada (matriz de roles), con pruebas (26 nov 2026) Nota: Matriz de roles en src/modules/auth/domain/permissions.ts; can, assertCan y canManageRole; prueba que reproduce la tabla del documento.
- [x] 8.11 Guardas en el servidor que apliquen la política (26 nov 2026) Nota: requireActor en current-actor.ts: la guarda del servidor aplica la política de la 8.10.
- [ ] 8.12 Regla: solo el secretario cambia al obispo; el obispo cambia al secretario; ambos gestionan consejeros
- [ ] 8.13 Alta y baja de consejeros desde el dashboard
- [ ] 8.14 Vista del consejero limitada a sus propias citas
- [ ] 8.15 TOTP opcional para obispo y secretario (segunda etapa)
- [ ] 8.16 Pruebas de autorización: cada rol intenta acciones que no le corresponden

## Fase 9. Enlace personal y formulario del miembro

- [ ] 9.1 Generar y verificar el token del enlace personal (HMAC con versión)
- [ ] 9.2 Ruta `/m/<token>` que identifica al miembro sin contraseña
- [ ] 9.3 Límite de intentos por IP sobre los enlaces
- [ ] 9.4 Regenerar el enlace desde el dashboard (sube `linkTokenVersion`)
- [ ] 9.5 Botones de copiar y de enviar el enlace por WhatsApp (`wa.me`)
- [ ] 9.6 Formulario: líder, asunto, día y hora y campos adicionales
- [ ] 9.7 El desplegable de líderes muestra solo consejeros activos
- [ ] 9.8 Bloqueo de consejeros si el asunto es sensible (interfaz y servidor)
- [ ] 9.9 Mostrar los horarios disponibles según el dominio de agenda
- [ ] 9.10 Mostrar otras jornadas cuando una está llena
- [ ] 9.11 Mostrar los banners activos según su nivel
- [ ] 9.12 Aviso de privacidad en el formulario
- [ ] 9.13 Ver, editar y cancelar las citas propias
- [ ] 9.14 Tema claro, oscuro o del sistema para los miembros
- [ ] 9.15 Diseño responsivo probado en celular
- [ ] 9.16 `noindex` y cabeceras de seguridad en todo el sitio
- [ ] 9.17 Pruebas de la ruta con token válido, vencido y alterado

## Fase 10. Ciclo de vida de las citas

- [ ] 10.1 Caso de uso: crear cita (validaciones y captura de `SlotAlreadyTakenError`)
- [ ] 10.2 Guardar las respuestas de campos dinámicos validadas contra su definición
- [ ] 10.3 Caso de uso: reprogramar cita (evento RESCHEDULED)
- [ ] 10.4 Caso de uso: cancelar por el miembro
- [ ] 10.5 Caso de uso: cancelar por un líder (pasa a la bandeja)
- [ ] 10.6 Caso de uso: cancelar todas las citas de un consejero
- [ ] 10.7 Caso de uso: que el obispo tome la cita como sobreturno
- [ ] 10.8 Caso de uso: reasignar a otro consejero (solo asuntos comunes)
- [ ] 10.9 Caso de uso: cancelar definitivamente y marcar al miembro como avisado
- [ ] 10.10 Cancelación por el obispo: reasignar las comunes y dejar las sensibles para reprogramar
- [ ] 10.11 Marcar citas como realizadas o no asistidas
- [ ] 10.12 Cada operación registra su evento en `InterviewEvent` y su entrada de auditoría
- [ ] 10.13 Pruebas de cada caso de uso, incluidos los permisos

## Fase 11. Dashboard de configuración

- [ ] 11.1 Diseño general del dashboard y navegación según el rol
- [ ] 11.2 Configuración global (zona horaria, duración por defecto, tope de sobreturnos, aviso de privacidad)
- [ ] 11.3 Regla semanal (día, inicio, última entrevista, habilitado)
- [ ] 11.4 Excepciones por fecha (habilitar o deshabilitar, incluidos el domingo a las 8:30 y los feriados)
- [ ] 11.5 Duración y tope por líder, y ajuste por fecha (los consejeros solo lo suyo)
- [ ] 11.6 Categorías: alta, edición, orden, activar o desactivar y marca de sensible
- [ ] 11.7 Campos del formulario: alta, edición, tipos, opciones, orden, restringido y activar
- [ ] 11.8 Advertencia en los campos de texto libre sobre datos sensibles
- [ ] 11.9 Banners: alta, edición, baja, nivel, fechas y orden
- [ ] 11.10 Preferencia de tema del usuario del personal
- [ ] 11.11 Tema por defecto para los miembros
- [ ] 11.12 Gestión de usuarios del personal
- [ ] 11.13 Pruebas de permisos en cada pantalla de configuración

## Fase 12. Operación diaria

- [ ] 12.1 Calendario del obispo con las citas de los tres líderes por día y por semana
- [ ] 12.2 Detalle de cada cita
- [ ] 12.3 Vista del consejero con sus citas
- [ ] 12.4 Bandeja de canceladas por el líder con acciones (tomar, reasignar, cancelar y avisar)
- [ ] 12.5 Botón «Avisar por WhatsApp» con mensaje prellenado (cancelación, reprogramación, recordatorio)
- [ ] 12.6 Vista «Entrevistas del martes» con botón de recordatorio por cita
- [ ] 12.7 Marcar realizada o no asistió al terminar la jornada
- [ ] 12.8 Agendar en nombre de un miembro desde el dashboard

## Fase 13. Historial, estadísticas y auditoría

- [ ] 13.1 Consultas de estadísticas sobre `InterviewEvent`
- [ ] 13.2 Pantalla de estadísticas (realizadas, movidas, canceladas por líder, canceladas por miembro, no asistidas, por categoría y período)
- [ ] 13.3 Acceso solo para obispo y secretario
- [ ] 13.4 Agregados sin nombres por defecto
- [ ] 13.5 Ficha con detalle por persona, de acceso restringido
- [ ] 13.6 Registro de auditoría (quién vio o cambió qué) y pantalla de consulta
- [ ] 13.7 Implementar la retención del historial (decisión D2)
- [ ] 13.8 Borrado de los datos de un miembro a pedido

## Fase 14. Seguridad y privacidad

- [ ] 14.1 Cabeceras de seguridad (CSP, HSTS, X-Frame-Options y similares)
- [ ] 14.2 Revisar que ningún dato personal aparezca en logs ni en mensajes de error
- [ ] 14.3 Revisar que teléfonos y correos se descifren solo donde hace falta
- [ ] 14.4 Limitar intentos de login y de enlaces (rate limiting)
- [ ] 14.5 Protección contra CSRF en las acciones de formularios
- [ ] 14.6 Validar toda entrada en el servidor con Zod
- [ ] 14.7 Política de actualización de dependencias vulnerables
- [ ] 14.8 Probar que un consejero no ve citas ajenas ni campos restringidos
- [ ] 14.9 Probar que ninguna cita sensible puede quedar con un consejero
- [ ] 14.10 Probar que los tokens vencidos o reutilizados fallan
- [ ] 14.11 Averiguar el marco legal de protección de datos (decisión D3)
- [ ] 14.12 Escribir el aviso de privacidad definitivo
- [ ] 14.13 Escribir el procedimiento de rotación de secretos
- [ ] 14.14 Escribir el procedimiento ante la filtración de enlaces o cookies

## Fase 15. Integración continua (CI)

- [ ] 15.1 Definir el flujo de trabajo: ramas cortas, pull requests obligatorios y lista de verificación de revisión propia
- [ ] 15.2 Workflow de GitHub Actions con instalación de dependencias y caché
- [ ] 15.3 Paso de lint
- [ ] 15.4 Paso de verificación de tipos
- [ ] 15.5 Paso de formato (Prettier en modo comprobación)
- [ ] 15.6 Pruebas unitarias
- [ ] 15.7 Pruebas de integración con Postgres como servicio del workflow
- [ ] 15.8 Aplicar las migraciones en una base efímera y comprobar que no haya diferencias con el esquema (`prisma migrate diff`)
- [ ] 15.9 Validar `schema.prisma`
- [ ] 15.10 Build de producción de Next.js
- [ ] 15.11 Umbral mínimo de cobertura en el dominio
- [ ] 15.12 Presupuesto de tamaño del bundle con alerta si crece
- [ ] 15.13 Construir la imagen Docker en cada pull request
- [ ] 15.14 Lint del Dockerfile con hadolint
- [ ] 15.15 Escaneo de la imagen con Trivy (falla ante vulnerabilidades críticas)
- [ ] 15.16 Búsqueda de secretos filtrados (gitleaks) en cada push
- [ ] 15.17 Auditoría de dependencias (`npm audit`) y revisión de dependencias en pull requests
- [ ] 15.18 Análisis estático de seguridad (CodeQL)
- [ ] 15.19 Dependabot o Renovate para actualizaciones agrupadas
- [ ] 15.20 Proteger la rama principal: exigir chequeos aprobados, sin pushes directos y con historial lineal
- [ ] 15.21 Cancelar ejecuciones duplicadas (`concurrency`) y fijar las acciones por commit
- [ ] 15.22 Permisos mínimos del token del workflow (`permissions`)
- [ ] 15.23 Insignia de estado del pipeline en el README
- [ ] 15.24 Medir el tiempo total del pipeline y reducirlo
- [ ] 15.25 En el CI, definir un `DIRECT_URL` ficticio para `prisma generate` (el `postinstall` lo exige)

## Fase 16. Entrega y despliegue (CD)

- [ ] 16.1 Decidir la plataforma de despliegue (decisión D4). Vercel no ejecuta contenedores propios: para desplegar la imagen Docker hace falta un servicio de contenedores o un servidor propio. Revisar planes y límites vigentes antes de elegir.
- [ ] 16.2 Publicar la imagen en un registro (GitHub Container Registry) con etiquetas por commit y por versión
- [ ] 16.3 Entornos separados de staging y producción, cada uno con sus secretos y su base de datos
- [ ] 16.4 Crear bases separadas (por ejemplo una rama de Neon para staging)
- [ ] 16.5 Workflow que despliega a staging en cada merge a la rama principal
- [ ] 16.6 Paso de migraciones (`prisma migrate deploy`) antes de iniciar la nueva versión
- [ ] 16.7 Prueba de humo automática tras el despliegue (health check y una lectura)
- [ ] 16.8 Aprobación manual para producción (environments con revisores)
- [ ] 16.9 Desplegar a producción la misma imagen probada en staging
- [ ] 16.10 Estrategia de reversión: volver a la imagen anterior y escribir migraciones compatibles hacia atrás
- [ ] 16.11 Dominio propio y HTTPS con certificado automático
- [ ] 16.12 Cargar variables y secretos en la plataforma y en GitHub Environments, nunca en el repositorio
- [ ] 16.13 Si se usa un servidor propio: proxy inverso (Caddy o Nginx), firewall, usuario sin root, actualizaciones de seguridad automáticas y acceso solo por SSH con clave
- [ ] 16.14 Versionado semántico y changelog automatizado
- [ ] 16.15 Documentar el proceso de despliegue paso a paso

## Fase 17. Observabilidad, rendimiento y operación

- [ ] 17.1 Chequeo externo de disponibilidad (uptime) sobre `/api/health`
- [ ] 17.2 Registro estructurado de errores sin datos personales
- [ ] 17.3 Seguimiento de errores (por ejemplo Sentry; revisar el plan gratuito)
- [ ] 17.4 Alertas por correo ante caídas o errores repetidos
- [ ] 17.5 Revisar con `EXPLAIN` las consultas de agenda y calendario y ajustar índices
- [ ] 17.6 Prueba de carga ligera (k6) del cálculo de horarios y del alta de citas, incluida la competencia por un mismo horario
- [ ] 17.7 Lighthouse CI en el formulario del miembro (rendimiento y accesibilidad)
- [ ] 17.8 Límites de memoria y CPU del contenedor, y pruebas con esos límites
- [ ] 17.9 Copia de seguridad programada (`pg_dump` cifrado) como workflow
- [ ] 17.10 Prueba de restauración de una copia en una base vacía
- [ ] 17.11 Monitoreo de las conexiones a la base (pooler)
- [ ] 17.12 Lista de verificación mensual: dependencias, secretos, copias y usuarios activos

## Fase 18. Pruebas de aceptación y salida a producción

- [ ] 18.1 Pruebas de punta a punta (Playwright) del flujo del miembro: abrir el enlace, elegir, editar y cancelar
- [ ] 18.2 Pruebas de punta a punta del flujo del personal: crear, cancelar por consejero, reasignar y avisar
- [ ] 18.3 Prueba con el obispo y el secretario usando datos ficticios
- [ ] 18.4 Prueba en celulares reales (Android e iOS)
- [ ] 18.5 Revisión básica de accesibilidad (contraste, tamaños, teclado)
- [ ] 18.6 Importar el padrón real en producción
- [ ] 18.7 Crear los usuarios reales y entregar los enlaces de activación
- [ ] 18.8 Generar y enviar los primeros enlaces personales
- [ ] 18.9 Plan de contingencia si el sistema cae un martes (planilla manual de respaldo)
- [ ] 18.10 Lanzamiento gradual: primero un grupo pequeño de miembros
- [ ] 18.11 Recoger comentarios y priorizar ajustes

## Fase 19. Mejoras futuras (no bloquean el lanzamiento)

- [ ] 19.1 Recuperación de contraseña por correo
- [ ] 19.2 TOTP para el personal, si no se hizo antes
- [ ] 19.3 Integración con la API de la iglesia si algún día es oficial
- [ ] 19.4 Exportación de estadísticas
- [ ] 19.5 Recordatorios automáticos si algún día se justifica pagar un canal
- [ ] 19.6 Evaluar la actualización a Prisma 8 cuando exista una versión estable (hoy `latest` es un candidato 8.0.0-rc)

## Decisiones pendientes

- D1 (resuelta el 23 nov 2026): dos banderas por dato en `Member`, `phoneIsManual` y `emailIsManual`. La importación no pisa un dato marcado como manual; si el listado trae otro distinto, lo cuenta como conflicto de contacto sin mostrarlo.
- D2: retención del historial (se sugirió unos 2 años) y uso de estadísticas por persona, a definir con el obispo.
- D3: marco legal de protección de datos (Ley 25.326) y si hace falta algún registro.
- D4: plataforma de despliegue: seguir con Vercel sin contenedores en producción o pasar a un servicio de contenedores o servidor propio para practicar el despliegue con Docker. Docker sigue siendo útil en desarrollo y en CI en ambos casos.
