import express from 'express';
import {
  registerAdmin,
  loginAdmin,
  getDealerProfile,
  updateDealerProfile,
  getAllUsers,
} from '../controllers/authController.js';
import {
  refreshSession,
  logoutSession,
} from '../controllers/authRefreshController.js';
import { protect, managerOrAbove } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.post('/register', registerAdmin);
router.post('/create-user', protect, managerOrAbove, registerAdmin);
router.post('/login', loginAdmin);
router.post('/refresh', refreshSession);
router.post('/logout', protect, logoutSession);
router.get('/me', protect, getDealerProfile);
router.put('/profile', protect, updateDealerProfile);
router.get('/users', protect, managerOrAbove, getAllUsers);

export default router;
