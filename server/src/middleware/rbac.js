// Role hierarchy: IT_ADMIN > IT_MANAGER > AUDITOR > READ_ONLY
const ROLE_PERMISSIONS = {
  IT_ADMIN:    ['read', 'write', 'delete', 'manage_users', 'audit'],
  IT_MANAGER:  ['read', 'write', 'delete', 'audit'],
  AUDITOR:     ['read', 'audit'],
  READ_ONLY:   ['read'],
};

export function authorize(...permissions) {
  return (req, res, next) => {
    const userPerms = ROLE_PERMISSIONS[req.user?.role] ?? [];
    const allowed = permissions.every(p => userPerms.includes(p));
    if (!allowed) return res.status(403).json({ error: 'Forbidden' });
    next();
  };
}
