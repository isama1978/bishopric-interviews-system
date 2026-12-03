/** Resultado de un formulario del personal: un mensaje para mostrar, o nada si todo salió bien. */
export interface FormState {
  message: string | null;
  /** Se conserva lo escrito en el usuario (nunca la contraseña). */
  username?: string;
  /** El enlace ya no sirve: se deja de mostrar el formulario. */
  blocked?: boolean;
}
