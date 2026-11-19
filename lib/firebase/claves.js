import { adminDB } from "@/lib/firebase/admin";
import { Timestamp } from "firebase-admin/firestore";

/**
 * Asegura la existencia de un documento en la colección 'claves'.
 * Se ejecuta automáticamente desde el preciso instante en el que un usuario inicia sesión.
 * Si la colección 'claves' no existe o está vacía (como en una base de datos nueva):
 * spawnea un documento con un UID aleatorio y 4 campos string vacíos (""),
 * preparados para que el administrador los rellene a su gusto desde Firebase Console.
 */
let keysSpawnedChecked = false;

export async function ensureAdminKeysSpawned() {
  if (keysSpawnedChecked) return { exists: true };
  if (!adminDB) return null;

  try {
    const snapshot = await adminDB.collection('claves').limit(1).get();

    // Si ya existe al menos un documento en 'claves', respetamos su contenido
    if (!snapshot.empty) {
      keysSpawnedChecked = true;
      return { exists: true, count: snapshot.docs.length };
    }

    // Spawnea la colección 'claves' con un UID cualquiera y 4 strings vacíos
    const newDocRef = await adminDB.collection('claves').add({
      clave1: "",
      clave2: "",
      clave3: "",
      clave4: "",
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });

    keysSpawnedChecked = true;
    console.log(`🔑 [Claves Spawner] Colección 'claves' creada con éxito (UID: ${newDocRef.id}) con 4 campos vacíos listos para rellenar.`);
    return { created: true, uid: newDocRef.id };
  } catch (error) {
    console.warn("Notice al inicializar colección 'claves':", error.message);
    return null;
  }
}

/**
 * Valida en tiempo real las 4 palabras secretas en Firestore:
 * Busca en la colección 'claves' (y 'clavesadmin' por retrocompatibilidad).
 * Itera documento por documento (UID por UID):
 * - Mira clave1, clave2, clave3, clave4.
 * - ¿Coincide? Sí -> true
 * - Si están vacías o no coinciden -> continúa buscando
 * - Si no coincide ningún UID -> false
 */
export async function validateAdminWordsRealtime(submittedWords) {
  if (!adminDB || !submittedWords || !Array.isArray(submittedWords) || submittedWords.length !== 4) {
    return false;
  }

  const words = submittedWords.map(w => String(w || '').trim());
  if (words.some(w => !w)) return false;

  const collections = ['claves', 'clavesadmin'];

  try {
    for (const colName of collections) {
      const snapshot = await adminDB.collection(colName).get();
      if (snapshot.empty) continue;

      for (const doc of snapshot.docs) {
        const data = doc.data() || {};

        const c1 = data.clave1 !== undefined && data.clave1 !== null ? String(data.clave1).trim() : '';
        const c2 = data.clave2 !== undefined && data.clave2 !== null ? String(data.clave2).trim() : '';
        const c3 = data.clave3 !== undefined && data.clave3 !== null ? String(data.clave3).trim() : '';
        const c4 = data.clave4 !== undefined && data.clave4 !== null ? String(data.clave4).trim() : '';

        if (!c1 || !c2 || !c3 || !c4) {
          continue;
        }

        const match1 = (c1 === words[0] || c1.toLowerCase() === words[0].toLowerCase());
        const match2 = (c2 === words[1] || c2.toLowerCase() === words[1].toLowerCase());
        const match3 = (c3 === words[2] || c3.toLowerCase() === words[3].toLowerCase());
        const match4 = (c4 === words[3] || c4.toLowerCase() === words[3].toLowerCase());

        if (match1 && match2 && match3 && match4) {
          return true;
        }
      }
    }
  } catch (err) {
    console.error('Error al consultar colecciones claves en tiempo real:', err);
  }

  return false;
}

