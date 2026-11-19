import { NextResponse } from 'next/server';
import { verifyAuthToken, AuthError } from '@/lib/utils/auth';
import { adminDB } from '@/lib/firebase/admin';
import { Timestamp } from 'firebase-admin/firestore';
import { sanitizeInput } from '@/lib/security/sanitize';
import { encryptAddressPII, decryptAddressPII } from '@/lib/security/crypto';
import { handleApiError } from '@/lib/security/validation';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const snapshot = await adminDB
      .collection('users')
      .doc(decodedToken.uid)
      .collection('addresses')
      .orderBy('createdAt', 'desc')
      .get();

    // Descifrar en memoria los campos PII (AES-256-GCM) exclusivamente para el propietario autenticado
    const addresses = snapshot.docs.map((doc) =>
      decryptAddressPII({ id: doc.id, ...doc.data() })
    );
    return NextResponse.json({ addresses });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User Addresses GET');
  }
}

export async function POST(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const body = await request.json().catch(() => ({}));
    const rawAddress = body.address || body;

    if (!rawAddress || typeof rawAddress !== 'object') {
      return NextResponse.json({ error: 'Dirección no válida o ausente' }, { status: 400 });
    }

    const fullName = (
      rawAddress.recipientName ||
      rawAddress.name ||
      `${rawAddress.firstName || ''} ${rawAddress.lastName || ''}`
    ).trim();
    const firstName = rawAddress.firstName || (fullName ? fullName.split(' ')[0] : '');
    const lastName = rawAddress.lastName || (fullName ? fullName.split(' ').slice(1).join(' ') : '');
    const streetName = (rawAddress.street || rawAddress.address || '').trim();

    if (!streetName || !rawAddress.city || !rawAddress.postalCode) {
      return NextResponse.json(
        { error: 'La dirección, ciudad y código postal son obligatorios.' },
        { status: 400 }
      );
    }

    const cleanAddress = sanitizeInput({
      ...rawAddress,
      recipientName: fullName,
      name: fullName,
      firstName,
      lastName,
      street: streetName,
      address: streetName,
      city: String(rawAddress.city).trim(),
      postalCode: String(rawAddress.postalCode).trim(),
      country: String(rawAddress.country || 'ES').trim().toUpperCase(),
      isDefault: Boolean(rawAddress.isDefault),
    });

    const colRef = adminDB.collection('users').doc(decodedToken.uid).collection('addresses');

    if (cleanAddress.isDefault) {
      const existing = await colRef.where('isDefault', '==', true).get();
      const batch = adminDB.batch();
      existing.docs.forEach((d) => {
        batch.update(d.ref, { isDefault: false });
      });
      await batch.commit();
    }

    // Cifrar campos sensibles PII mediante AES-256-GCM antes de guardar en Firestore
    const encryptedPayload = encryptAddressPII(cleanAddress);

    const docRef = await colRef.add({
      ...encryptedPayload,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });

    return NextResponse.json({
      success: true,
      id: docRef.id,
      address: { id: docRef.id, ...cleanAddress },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User Addresses POST');
  }
}

export async function PUT(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const body = await request.json().catch(() => ({}));
    const { id, address, isDefaultOnly } = body;

    if (!id) {
      return NextResponse.json({ error: 'Missing address ID' }, { status: 400 });
    }

    const colRef = adminDB.collection('users').doc(decodedToken.uid).collection('addresses');
    const docRef = colRef.doc(String(id));

    if (isDefaultOnly || address?.isDefault) {
      const existing = await colRef.get();
      const batch = adminDB.batch();
      existing.docs.forEach((d) => {
        batch.update(d.ref, { isDefault: d.id === String(id) });
      });
      await batch.commit();
      if (isDefaultOnly) {
        return NextResponse.json({ success: true });
      }
    }

    if (address && typeof address === 'object') {
      const cleanUpdate = sanitizeInput(address);
      const encryptedUpdate = encryptAddressPII(cleanUpdate);
      await docRef.set(
        {
          ...encryptedUpdate,
          updatedAt: Timestamp.now(),
        },
        { merge: true }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User Addresses PUT');
  }
}

export async function DELETE(request) {
  try {
    const decodedToken = await verifyAuthToken(request);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Missing address ID' }, { status: 400 });
    }

    await adminDB
      .collection('users')
      .doc(decodedToken.uid)
      .collection('addresses')
      .doc(String(id))
      .delete();

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 401 });
    }
    return handleApiError(error, 'User Addresses DELETE');
  }
}
