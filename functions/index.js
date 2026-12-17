const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { HttpsError, onCall } = require('firebase-functions/v2/https');

initializeApp();
const db = getFirestore();
const auth = getAuth();

async function requireUserManager(request) {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  const caller = await db.collection('users').doc(request.auth.uid).get();
  if (!caller.exists || caller.get('active') !== true) throw new HttpsError('permission-denied', 'Your account is inactive.');
  const role = caller.get('role');
  if (role === 'admin') return { role, uid: request.auth.uid };
  const roleDoc = await db.collection('roles').doc(role).get();
  const grants = roleDoc.exists ? roleDoc.get('grants') : [];
  if (!Array.isArray(grants) || !grants.includes('users.manage')) throw new HttpsError('permission-denied', 'You cannot manage users.');
  return { role, uid: request.auth.uid };
}

function validateRole(role) {
  if (!['admin', 'manager', 'editor', 'viewer'].includes(role)) throw new HttpsError('invalid-argument', 'Choose a valid role.');
}

exports.createDashboardUser = onCall(async (request) => {
  const caller = await requireUserManager(request);
  const { email, password, name, role } = request.data || {};
  if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || password.length < 6 || typeof name !== 'string' || !name.trim()) {
    throw new HttpsError('invalid-argument', 'Name, email, and a password with at least 6 characters are required.');
  }
  validateRole(role);
  if (caller.role !== 'admin' && role !== 'viewer') throw new HttpsError('permission-denied', 'Only an administrator can assign elevated roles.');
  let created;
  try {
    created = await auth.createUser({ email: email.trim(), password, displayName: name.trim(), disabled: false });
    await db.collection('users').doc(created.uid).set({ name: name.trim(), email: email.trim(), role, active: true, createdAt: Date.now(), createdBy: caller.uid });
    return { uid: created.uid };
  } catch (error) {
    if (created) await auth.deleteUser(created.uid).catch(() => undefined);
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('already-exists', error.message || 'Could not create this account.');
  }
});

exports.updateDashboardUser = onCall(async (request) => {
  const caller = await requireUserManager(request);
  const { uid, name, email, role, active } = request.data || {};
  if (typeof uid !== 'string' || !uid || typeof name !== 'string' || !name.trim() || typeof email !== 'string' || !email.trim() || typeof active !== 'boolean') {
    throw new HttpsError('invalid-argument', 'User details are incomplete.');
  }
  validateRole(role);
  if (uid === caller.uid && active === false) throw new HttpsError('failed-precondition', 'You cannot deactivate your own account.');
  const profileRef = db.collection('users').doc(uid);
  const profile = await profileRef.get();
  if (!profile.exists) throw new HttpsError('not-found', 'User profile not found.');
  if (uid === caller.uid && role !== profile.get('role')) throw new HttpsError('failed-precondition', 'You cannot change your own role.');
  if (caller.role !== 'admin' && (role !== profile.get('role') || (profile.get('role') === 'admin' && active === false))) {
    throw new HttpsError('permission-denied', 'Only an administrator can change roles or deactivate an administrator.');
  }
  await auth.updateUser(uid, { email: email.trim(), displayName: name.trim(), disabled: !active });
  await profileRef.update({ name: name.trim(), email: email.trim(), role, active, updatedAt: Date.now() });
  return { ok: true };
});

exports.deleteDashboardUser = onCall(async (request) => {
  const caller = await requireUserManager(request);
  const { uid } = request.data || {};
  if (typeof uid !== 'string' || !uid) throw new HttpsError('invalid-argument', 'User ID is required.');
  if (uid === caller.uid) throw new HttpsError('failed-precondition', 'You cannot delete your own account.');
  const profileRef = db.collection('users').doc(uid);
  const profile = await profileRef.get();
  if (!profile.exists) throw new HttpsError('not-found', 'User profile not found.');
  if (caller.role !== 'admin' && profile.get('role') === 'admin') throw new HttpsError('permission-denied', 'Only an administrator can delete an administrator.');
  await auth.deleteUser(uid).catch((error) => { if (error.code !== 'auth/user-not-found') throw error; });
  await profileRef.delete();
  return { ok: true };
});
