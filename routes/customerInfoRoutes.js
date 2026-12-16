import express from 'express';
import {
  saveCustomerInfo,
  getAllCustomerInfo,
  lockCustomerPhone,
  unlockCustomerPhone,
  syncCustomerPhone,
  getStats,
  pingCustomerDevice,
  releaseCustomerDevice,
} from '../controllers/customerInfoController.js';
import { protect } from '../middlewares/authMiddleware.js';

const router = express.Router();

// Public route for Customer Android App
router.post('/sync', syncCustomerPhone);

// Protected Dealer / Manager / Admin / Superadmin routes
router.post('/save', protect, saveCustomerInfo);
router.get('/all', protect, getAllCustomerInfo);
router.get('/stats', protect, getStats);
router.post('/lock', protect, lockCustomerPhone);
router.post('/unlock', protect, unlockCustomerPhone);
router.post('/ping', protect, pingCustomerDevice);
router.post('/release', protect, releaseCustomerDevice);

export default router;