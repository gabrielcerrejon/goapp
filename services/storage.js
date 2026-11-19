import { storage } from '@/lib/firebase/client';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';

export async function uploadFile(path, file) {
  if (!storage) {
    throw new Error('Firebase Storage no está disponible ni configurado en el cliente.');
  }
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file);
  return await getDownloadURL(storageRef);
}

export async function uploadFiles(basePath, files) {
  if (!storage) return [];
  const uploadPromises = files.map(async (file) => {
    const path = `${basePath}/${file.name}-${Date.now()}`;
    return await uploadFile(path, file);
  });
  return await Promise.all(uploadPromises);
}

export async function deleteFile(url) {
  if (!storage) return;
  try {
    const storageRef = ref(storage, url);
    await deleteObject(storageRef);
  } catch (error) {
    console.error("Error deleting file:", error);
    throw error;
  }
}

