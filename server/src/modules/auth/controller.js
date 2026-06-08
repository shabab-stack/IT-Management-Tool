import * as service from './service.js';

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const { accessToken, refreshToken } = await service.login(email, password, req.ip, req.headers['user-agent']);
    res
      .cookie('refreshToken', refreshToken, { httpOnly: true, secure: true, sameSite: 'strict', maxAge: 7 * 24 * 60 * 60 * 1000 })
      .json({ accessToken });
  } catch (err) { next(err); }
}

export async function refresh(req, res, next) {
  try {
    const token = req.cookies.refreshToken;
    const { accessToken, refreshToken } = await service.refresh(token);
    res
      .cookie('refreshToken', refreshToken, { httpOnly: true, secure: true, sameSite: 'strict', maxAge: 7 * 24 * 60 * 60 * 1000 })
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
