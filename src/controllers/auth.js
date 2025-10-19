import createHttpError from 'http-errors';
import { 
  registerUser, 
  loginUser, 
  refreshUsersSession, 
  logoutUser,
  generateResetPasswordToken,
  resetUserPassword
} from '../services/auth.js';
import { ONE_DAY } from '../constants/index.js';
import { sendEmail } from '../utils/sendMail.js';
import { getEnvVar } from '../utils/getEnvVar.js';
import { UsersCollection } from '../models/User.js';

const setupSession = (res, session) => {
  res.cookie('refreshToken', session.refreshToken, {
    httpOnly: true,
    expires: new Date(Date.now() + ONE_DAY),
  });
  res.cookie('sessionId', session._id, {
    httpOnly: true,
    expires: new Date(Date.now() + ONE_DAY),
  });
};

export const registerUserController = async (req, res) => {
  try {
    const user = await registerUser(req.body);
    res.status(201).json({
      status: 201,
      message: 'Successfully registered a user!',
      data: user,
    });
  } catch (error) {
    res.status(error.status || 500).json({
      status: error.status || 500,
      message: error.message || 'Internal Server Error',
    });
  }
};

export const loginUserController = async (req, res) => {
  try {
    const session = await loginUser(req.body);
    setupSession(res, session);
    res.status(200).json({
      status: 200,
      message: 'Successfully logged in a user!',
      data: { accessToken: session.accessToken },
    });
  } catch (error) {
    res.status(error.status || 500).json({
      status: error.status || 500,
      message: error.message || 'Internal Server Error',
    });
  }
};

export const refreshUserSessionController = async (req, res) => {
  try {
    const session = await refreshUsersSession({
      sessionId: req.cookies.sessionId,
      refreshToken: req.cookies.refreshToken,
    });
    setupSession(res, session);
    res.status(200).json({
      status: 200,
      message: 'Successfully refreshed a session!',
      data: { accessToken: session.accessToken },
    });
  } catch (error) {
    res.status(error.status || 500).json({
      status: error.status || 500,
      message: error.message || 'Internal Server Error',
    });
  }
};

export const logoutUserController = async (req, res) => {
  try {
    const { sessionId } = req.cookies;
    if (!sessionId) return res.status(400).json({ status: 400, message: 'Session ID is required' });
    await logoutUser({ sessionId });
    res.clearCookie('sessionId');
    res.clearCookie('refreshToken');
    return res.status(204).send();
  } catch (error) {
    return res.status(error.status || 500).json({
      status: error.status || 500,
      message: error.message || 'Internal Server Error',
    });
  }
};

export const requestResetEmailController = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await UsersCollection.findOne({ email });
    if (!user) throw createHttpError(404, 'User not found!');

    const token = generateResetPasswordToken(user._id, user.email, '5m');
    const resetLink = `${getEnvVar('APP_DOMAIN')}/reset-password?token=${token}`;

    try {
      await sendEmail({
        from: getEnvVar('SMTP_FROM'),
        to: email,
        subject: 'Reset your password',
        html: `<p>Click <a href="${resetLink}">here</a> to reset your password</p>`,
      });
    } catch {
      throw createHttpError(500, 'Failed to send the email, please try again later.');
    }

    res.status(200).json({
      status: 200,
      message: 'Reset password email has been successfully sent.',
      data: {},
    });
  } catch (error) {
    res.status(error.status || 500).json({
      status: error.status || 500,
      message: error.message || 'Internal Server Error',
    });
  }
};

export const resetPasswordController = async (req, res) => {
  try {
    const { token, password } = req.body;
    await resetUserPassword(token, password);
    res.status(200).json({
      status: 200,
      message: 'Password has been successfully reset.',
      data: {},
    });
  } catch (error) {
    if (error.status === 401 || error.name === 'TokenExpiredError' || error.name === 'JsonWebTokenError') {
      return res.status(401).json({ status: 401, message: 'Token is expired or invalid.' });
    }
    if (error.status === 404) {
      return res.status(404).json({ status: 404, message: 'User not found!' });
    }
    res.status(error.status || 500).json({
      status: error.status || 500,
      message: error.message || 'Internal Server Error',
    });
  }
};
