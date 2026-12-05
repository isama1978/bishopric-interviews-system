import { ERROR_CODES, type ErrorCode } from "@/shared/errors/error-codes";
/**
 * Textos de la interfaz en español, dirigidos a «usted» (neutro).
 *
 * Es el único lugar donde se escriben los textos visibles: los componentes y las rutas
 * los toman de acá. Los mensajes nunca incluyen datos personales ni detalles internos.
 */
export const messages = {
  app: {
    name: "Agenda de entrevistas del obispado",
  },
  common: {
    save: "Guardar",
    cancel: "Cancelar",
    confirm: "Confirmar",
    close: "Cerrar",
    back: "Volver",
    loading: "Cargando…",
    retry: "Reintentar",
  },
  errors: {
    unexpected: "Ocurrió un error inesperado. Intente de nuevo en unos minutos.",
    notFound: "No encontramos lo que buscaba.",
    forbidden: "No tiene permiso para hacer esto.",
    unauthenticated: "Su sesión terminó. Inicie sesión de nuevo.",
    tooManyRequests: "Hizo demasiados intentos. Espere unos minutos y vuelva a probar.",
  },
  validation: {
    required: "Este dato es obligatorio.",
    invalidFormat: "El formato no es válido.",
    invalidDate: "La fecha no es válida.",
    invalidTime: "La hora no es válida.",
    invalidId: "El identificador no es válido.",
    invalidUuid: "El identificador del listado no es válido.",
    invalidInstant:
      "La fecha y la hora no son válidas. Falta la zona horaria o el formato es incorrecto.",
    invalidWeekday: "El día de la semana no es válido.",
    invalidDayRange: "La última entrevista no puede empezar antes que la primera.",
    minutesOutOfRange: (min: number, max: number) =>
      `Los minutos tienen que estar entre ${min} y ${max}.`,
    mustBePositive: "Tiene que ser un número entero mayor que cero.",
    passwordTooLong: "La contraseña es demasiado larga.",
    tooShort: (min: number) => `Tiene que tener al menos ${min} caracteres.`,
    tooLong: (max: number) => `No puede tener más de ${max} caracteres.`,
  },
  memberImport: {
    emptyFile: "El archivo está vacío.",
    unreadable: (line: number) =>
      `El archivo no tiene un formato CSV válido (comillas sin cerrar o mal ubicadas, cerca de la línea ${line}).`,
    missingColumns: (names: readonly string[]) =>
      `Faltan columnas obligatorias: ${names.join(", ")}.`,
    duplicateColumns: (names: readonly string[]) => `Hay columnas repetidas: ${names.join(", ")}.`,
    tooManyRows: (max: number) => `El archivo tiene demasiadas filas (el máximo es ${max}).`,
    wrongColumnCount: (expected: number, found: number) =>
      `La fila tiene ${found} columnas y se esperaban ${expected}.`,
    nameRequired: "El nombre es obligatorio.",
    nameTooLong: (max: number) => `El nombre no puede tener más de ${max} caracteres.`,
    phoneTooLong: (max: number) => `El teléfono no puede tener más de ${max} caracteres.`,
    invalidEmail: "El correo no es válido.",
    duplicateUuid: (lines: readonly number[]) =>
      `El identificador está repetido en las líneas ${lines.join(", ")}.`,
    noFile: "Seleccione un archivo CSV.",
    notCsv: "El archivo tiene que ser un CSV (con extensión .csv).",
    fileTooLarge: (maxKb: number) => `El archivo es demasiado grande (el máximo es ${maxKb} KB).`,
    notUtf8:
      "El archivo no está guardado como CSV UTF-8, así que los acentos y la ñ se leerían mal. Guárdelo de nuevo eligiendo «CSV UTF-8».",
    columns: { uuid: "identificador", fullName: "nombre", phone: "teléfono", email: "correo" },
    problemInLine: (line: number, column: string | null, message: string) =>
      column === null ? `Línea ${line}: ${message}` : `Línea ${line} (${column}): ${message}`,
    moreProblems: (count: number) => `Y ${count} problemas más.`,
    rejectedUnreadable: "No se pudo leer el archivo. No se hizo ningún cambio.",
    rejectedNoRows: "El archivo no tiene ninguna fila válida. No se hizo ningún cambio.",
    summary: {
      totalRows: "Filas con datos en el archivo",
      created: "Miembros nuevos",
      nameChanges: "Nombres que se actualizan",
      phoneChanges: "Teléfonos que se agregan o actualizan",
      emailChanges: "Correos que se agregan o actualizan",
      contactConflicts: "Contactos cargados a mano que no se modifican",
      reactivated: "Miembros que vuelven a figurar y se reactivan",
      deleted: "Miembros que ya no figuran y se eliminan",
      archived: "Miembros que ya no figuran y quedan solo como historial de entrevistas",
      unchanged: "Sin cambios",
      skippedRows: "Filas del archivo que no se importan",
    },
    noChanges: "No hay cambios para importar.",
    largeRemovalWarning: (count: number) =>
      `En el archivo no figuran ${count} miembros que hoy están en el padrón. Si el archivo está incompleto, se perderían datos. Revise que sea el listado completo antes de confirmar.`,
    largeRemovalCheckbox:
      "Entiendo que se eliminarán o archivarán esos miembros y quiero continuar.",
    done: "Importación terminada.",
    screen: {
      title: "Importar padrón",
      intro:
        "Suba el archivo CSV del padrón. Primero se muestra qué cambiaría; no se modifica nada hasta que confirme.",
      backToPanel: "Volver al panel",
      fileLabel: "Archivo del padrón",
      fileHint: (maxKb: number) => `Archivo .csv guardado como UTF-8, de hasta ${maxKb} KB.`,
      review: "Revisar archivo",
      reviewing: "Revisando…",
      summaryTitle: "Qué cambiaría",
      problemsTitle: "Líneas que no se importan",
      confirm: "Confirmar importación",
      confirming: "Importando…",
    },
  },
  members: {
    title: "Miembros",
    intro: "Busque a un miembro por su nombre para ver, cargar o corregir su teléfono.",
    backToPanel: "Volver al panel",
    backToSearch: "Volver a la búsqueda",
    search: {
      label: "Buscar miembro",
      hint: (min: number) => `Escriba al menos ${min} letras del nombre o del apellido.`,
      searching: "Buscando…",
      noResults: "No hay miembros que coincidan.",
    },
    status: { withPhone: "Con teléfono", withoutPhone: "Sin teléfono" },
    phone: {
      invalid: "El teléfono no es válido.",
      invalidChars:
        "El teléfono solo puede tener números, espacios, guiones, puntos y paréntesis (y un «+» al principio).",
      tooFewDigits: (min: number) => `El teléfono tiene que tener al menos ${min} números.`,
      tooManyDigits: (max: number) => `El teléfono no puede tener más de ${max} números.`,
      label: "Teléfono",
      hint: "Con código de área. Déjelo vacío para borrarlo. Lo que cargue a mano no lo reemplaza la importación del padrón.",
      save: "Guardar teléfono",
      saving: "Guardando…",
      saved: "Teléfono guardado.",
      cleared: "Se borró el teléfono.",
      missingWarning:
        "Sin teléfono no se pueden enviar el enlace personal ni los avisos por WhatsApp.",
    },
    whatsapp: { missing: "Falta el teléfono.", loadPhone: "Cargar teléfono" },
  },
  auth: {
    invalidCredentials: "Usuario o contraseña incorrectos.",
    locked: (minutes: number) =>
      `Cuenta bloqueada temporalmente por demasiados intentos fallidos. Intente de nuevo en ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`,
    notActivated:
      "Esta cuenta todavía no está activada. Use el enlace de activación que le enviaron.",
    credentialsRequired: "Ingrese su usuario y su contraseña.",
    roles: { PRINCIPAL: "Obispo", SECRETARY: "Secretario", COUNSELOR: "Consejero" },
    login: {
      title: "Iniciar sesión",
      username: "Usuario",
      password: "Contraseña",
      submit: "Entrar",
      activated: "Contraseña guardada. Ya puede iniciar sesión.",
    },
    token: {
      activateTitle: "Active su cuenta",
      resetTitle: "Elija una contraseña nueva",
      greeting: (name: string) => `Hola, ${name}.`,
      activateIntro: "Elija la contraseña con la que va a entrar al sistema.",
      resetIntro: "Al guardarla se cerrarán las sesiones que tenga abiertas.",
      password: "Contraseña nueva",
      passwordHint: (min: number) => `Al menos ${min} caracteres.`,
      confirm: "Repita la contraseña",
      mismatch: "Las contraseñas no coinciden.",
      submit: "Guardar contraseña",
      expired: "Este enlace venció. Pida uno nuevo al obispo o al secretario.",
      used: "Este enlace ya se usó o fue reemplazado por uno más nuevo. Si necesita otro, pídalo al obispo o al secretario.",
      invalid:
        "Este enlace no es válido. Revise que esté completo o pida uno nuevo al obispo o al secretario.",
      backToLogin: "Ir a iniciar sesión",
    },
    panel: {
      title: "Panel",
      greeting: (name: string) => `Hola, ${name}`,
      logout: "Cerrar sesión",
      empty: "Todavía no hay acciones disponibles para su rol.",
      actions: {
        importMembers: {
          title: "Importar padrón",
          description: "Actualice el listado de miembros con el archivo CSV del padrón.",
          open: "Importar",
        },
        members: {
          title: "Miembros",
          description: "Busque a un miembro y cargue o corrija su teléfono.",
          open: "Buscar",
        },
      },
    },
    error: {
      title: "Algo salió mal",
      retry: "Reintentar",
      notFoundTitle: "No encontramos esa página",
      backHome: "Volver al inicio",
    },
  },
} as const;

export type Messages = typeof messages;

/**
 * Texto visible para cada código de error. El tipo `Record<ErrorCode, string>` obliga a
 * que todo código nuevo tenga su mensaje: si falta uno, no compila.
 * Los textos no revelan quién tiene un horario ni ningún otro dato de terceros.
 */
export const errorMessages: Record<ErrorCode, string> = {
  [ERROR_CODES.VALIDATION_FAILED]: "Revise los datos ingresados.",
  [ERROR_CODES.NOT_AUTHENTICATED]: messages.errors.unauthenticated,
  [ERROR_CODES.FORBIDDEN]: messages.errors.forbidden,
  [ERROR_CODES.NOT_FOUND]: messages.errors.notFound,
  [ERROR_CODES.SLOT_ALREADY_TAKEN]: "Ese horario ya no está disponible. Elija otro.",
  [ERROR_CODES.MEMBER_ALREADY_BOOKED]: "Ya tiene una entrevista en ese horario.",
  [ERROR_CODES.SLOT_NOT_OFFERED]: "Ese horario no forma parte de la agenda. Elija otro.",
  [ERROR_CODES.LEADER_NOT_AVAILABLE]:
    "Esa persona no está disponible para entrevistas. Elija otra.",
  [ERROR_CODES.FORBIDDEN_LEADER_FOR_CATEGORY]:
    "Este tipo de entrevista solo la puede atender el obispo.",
  [ERROR_CODES.OVERBOOKING_LIMIT_REACHED]: "Se alcanzó el máximo de sobreturnos de este día.",
  [ERROR_CODES.SENSITIVE_NOT_REASSIGNABLE]:
    "Las entrevistas de asuntos sensibles no se pueden reasignar.",
  [ERROR_CODES.INVALID_STATUS_TRANSITION]:
    "Esa entrevista no se puede modificar en su estado actual.",
  [ERROR_CODES.STAFF_ROLE_LIMIT_REACHED]:
    "Ya se alcanzó la cantidad máxima de usuarios para ese rol.",
};
