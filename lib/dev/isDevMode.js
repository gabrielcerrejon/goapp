/**
 * Dual-Mode Detection según project-context.md:
 * - Si las credenciales de Firebase no están configuradas en el entorno (NEXT_PUBLIC_FIREBASE_API_KEY vacía),
 *   el sistema opera en modo local con devAdapter sin crashear.
 * - Si las credenciales están configuradas, conmuta de forma automática a Cloud Firestore y Firebase Auth.
 */
export function isDevMode() {
  if (!process.env.NEXT_PUBLIC_FIREBASE_API_KEY) {
    return true;
  }
  return false;
}
