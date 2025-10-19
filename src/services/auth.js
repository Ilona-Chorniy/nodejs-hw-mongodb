import bcrypt from 'bcrypt';
import createHttpError from 'http-errors';
import { randomBytes } from 'crypto';
import { UsersCollection } from '../models/User.js';
import { SessionsCollection } from '../models/Session.js';
import { FIFTEEN_MINUTES, ONE_DAY } from '../constants/index.js';
import jwt from 'jsonwebtoken';
import { getEnvVar } from '../utils/getEnvVar.js';

export const registerUser = async (payload) => {
  const { name, email, password } = payload;
  const existingUser = await UsersCollection.findOne({ email });
  if (existingUser) throw createHttpError(409, 'Email in use');
  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await UsersCollection.create({ name, email, password: hashedPassword });
  const userData = user.toObject();
  delete userData.password;
  return userData;
};

export const loginUser = async (payload) => {
  const { email, password } = payload;
  const user = await UsersCollection.findOne({ email });
  if (!user) throw createHttpError(404, 'User not found');
  const isEqual = await bcrypt.compare(password, user.password);
  if (!isEqual) throw createHttpError(401, 'Unauthorized');
  await SessionsCollection.deleteMany({ userId: user._id });
  const accessToken = randomBytes(30).toString('base64');
  const refreshToken = randomBytes(30).toString('base64');
  return await SessionsCollection.create({
    userId: user._id,
    accessToken,
    refreshToken,
    accessTokenValidUntil: new Date(Date.now() + FIFTEEN_MINUTES),
    refreshTokenValidUntil: new Date(Date.now() + ONE_DAY),
  });
};

const createSession = () => {
  const accessToken = randomBytes(30).toString('base64');
  const refreshToken = randomBytes(30).toString('base64');
  return {
    accessToken,
    refreshToken,
    accessTokenValidUntil: new Date(Date.now() + FIFTEEN_MINUTES),
    refreshTokenValidUntil: new Date(Date.now() + ONE_DAY),
  };
};

export const refreshUsersSession = async ({ sessionId, refreshToken }) => {
  const session = await SessionsCollection.findOne({ _id: sessionId, refreshToken });
  if (!session) throw createHttpError(401, 'Session not found');
  if (new Date() > new Date(session.refreshTokenValidUntil)) throw createHttpError(401, 'Session token expired');
  const newSession = createSession();
  await SessionsCollection.deleteOne({ _id: sessionId, refreshToken });
  return await SessionsCollection.create({ userId: session.userId, ...newSession });
};

export const logoutUser = async ({ sessionId }) => {
  if (!sessionId) throw createHttpError(400, 'Session ID is required');
  await SessionsCollection.deleteOne({ _id: sessionId });
};

export const generateResetPasswordToken = (userId, email) => {
  return jwt.sign(
    { sub: userId, email },
    getEnvVar('JWT_SECRET'),
    { expiresIn: '5m' } // ТЗ: токен на 5 хвилин
  );
};

export const verifyResetPasswordToken = (token) => {
  try {
    return jwt.verify(token, getEnvVar('JWT_SECRET'));
  } catch {
    throw createHttpError(401, 'Token is expired or invalid.');
  }
};

export const resetUserPassword = async (token, newPassword) => {
  const payload = verifyResetPasswordToken(token);
  const user = await UsersCollection.findOne({ email: payload.email });
  if (!user) throw createHttpError(404, 'User not found!');
  const hashedPassword = await bcrypt.hash(newPassword, 10);
  await UsersCollection.updateOne({ _id: user._id }, { $set: { password: hashedPassword } });
  await SessionsCollection.deleteMany({ userId: user._id });
  return true;
};
