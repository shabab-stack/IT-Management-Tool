import * as service from './service.js';

// Cookie flags are env-driven so the same code works for local HTTP, same-origin, and HTTPS deployments.
// COOKIE_SECURE=false only for plain-HTTP hosts that aren't localhost (not recommended).
const REFRESH_COOKIE = {
  httpOnly: true,
  secure: process.env.COOKIE_SECURE !== 'false',
  sameSite: process.env.COOKIE_SAMESITE || 'strict',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const { accessToken, refreshToken } = await service.login(email, password, req.ip, req.headers['user-agent']);
    res
      .cookie('refreshToken', refreshToken, REFRESH_COOKIE)
      .json({ accessToken });
  } catch (err) { next(err); }
}

export async function register(req, res, next) {
  try {
    const { accessToken, refreshToken } = await service.register(req.body, req.ip, req.headers['user-agent']);
    res
      .cookie('refreshToken', refreshToken, REFRESH_COOKIE)
      .status(201)
      .json({ accessToken });
  } catch (err) { next(err); }
}

export async function refresh(req, res, next) {
  try {
    const token = req.cookies.refreshToken;
    const { accessToken, refreshToken } = await service.refresh(token);
    res
      .cookie('refreshToken', refreshToken, REFRESH_COOKIE)
      .json({ accessToken });
  } catch (err) { next(err); }
}

export async function logout(req, res, next) {
  try {
    await service.logout(req.cookies.refreshToken, req.user.id);
    res.clearCookie('refreshToken').json({ ok: true });
  } catch (err) { next(err); }
}

export async function me(req, res) {
  res.json(req.user);
}

export async function listUsers(req, res, next) {
  try { res.json(await service.listUsers()); }
  catch (err) { next(err); }
}

export async function listITStaff(req, res, next) {
  try { res.json(await service.listITStaff()); }
  catch (err) { next(err); }
}

export async function createUser(req, res, next) {
  try {
    const user = await service.createUser(req.body);
    res.status(201).json(user);
  } catch (err) { next(err); }
}

export async function updateUser(req, res, next) {
  try {
    const user = await service.updateUser(req.params.id, req.body);
    res.json(user);
  } catch (err) { next(err); }
}

export async function unlockUser(req, res, next) {
  try {
    await service.unlockUser(req.params.id);
    res.json({ ok: true });
  } catch (err) { next(err); }
}

export async function deactivateUser(req, res, next) {
  try {
    await service.deactivateUser(req.params.id, req.user.id);
    res.json({ ok: true });
  } catch (err) { next(err); }
}

export async function inviteEmployee(req, res, next) {
  try { res.json(await service.inviteEmployee(req.body.employeeId)); }
  catch (err) { next(err); }
}

export async function promoteToStaff(req, res, next) {
  try { res.status(201).json(await service.promoteToStaff(req.body)); }
  catch (err) { next(err); }
}

export async function setPassword(req, res, next) {
  try { res.json(await service.setPassword(req.body.token, req.body.password)); }
  catch (err) { next(err); }
}

export async function forgotPassword(req, res, next) {
  try {
    await service.forgotPassword(req.body.email);
    res.json({ ok: true }); // always 200 — no email enumeration
  } catch (err) { next(err); }
}
