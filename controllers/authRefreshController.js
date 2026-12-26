import jwt from 'jsonwebtoken';
import Admin from '../models/Admin.js';

export const refreshSession = async (req, res) => {
  try {
    const refreshToken =
      req.body?.refreshToken || req.headers['x-refresh-token'];

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: 'Refresh token is required',
      });
    }

    const secret = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
    if (!secret) {
      return res.status(500).json({
        success: false,
        message: 'Server authentication configuration error',
      });
    }

    const decoded = jwt.verify(refreshToken, secret);
    const admin = await Admin.findById(decoded.id).select('-password');

    if (!admin) {
      return res
        .status(401)
        .json({ success: false, message: 'Account not found' });
    }
    if (admin.isActive === false) {
      return res
        .status(403)
        .json({ success: false, message: 'Account is deactivated' });
    }

    const tokenVer =
      typeof decoded.tokenVersion === 'number' ? decoded.tokenVersion : 0;
    const dbVer =
      typeof admin.tokenVersion === 'number' ? admin.tokenVersion : 0;
    if (tokenVer !== dbVer) {
      return res
        .status(401)
        .json({ success: false, message: 'Session revoked. Please login again' });
    }

    const accessToken = jwt.sign(
      { id: admin._id, role: admin.role, tokenVersion: dbVer },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    return res.status(200).json({
      success: true,
      token: accessToken,
      accessToken,
    });
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired refresh token',
    });
  }
};

export const logoutSession = async (req, res) => {
  try {
    const userId = req.admin?._id || req.user?.id;
    if (userId) {
      await Admin.findByIdAndUpdate(userId, {
        $inc: { tokenVersion: 1 },
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to logout session',
    });
  }
};
