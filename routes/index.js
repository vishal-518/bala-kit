import express from 'express';
import authRoutes from './authRoutes.js';
import { protect } from '../middlewares/authMiddleware.js';
import customerInfoRoutes from './customerInfoRoutes.js';
import kitRoutes from './kitRoutes.js'

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/customer-info', customerInfoRoutes);
router.use('/kits', kitRoutes);

export default router;