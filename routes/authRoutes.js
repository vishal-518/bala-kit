import express from 'express';
import {
  registerAdmin,
  loginAdmin,
  getDealerProfile,
  updateDealerProfile,
  getAllUsers,
} from '../controllers/authController.js';
import { protect, managerOrAbove } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.post('/register', registerAdmin);
router.post('/create-user', protect, managerOrAbove, registerAdmin);
router.post('/login', loginAdmin);
router.get('/me', protect, getDealerProfile);
router.put('/profile', protect, updateDealerProfile);
router.get('/users', protect, managerOrAbove, getAllUsers);

export default router;

// router.post('/register', (req, res) => {
//   return res.status(403).json({
//     success: false,
//     message: 'Public registration is disabled'
//   });
// });