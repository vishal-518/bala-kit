import express from 'express';
import { addKitsToDealer, getKitTransactions } from '../controllers/kitController.js';
import { protect, managerOrAbove } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.post('/add', protect, managerOrAbove, addKitsToDealer);
router.get('/transactions', protect, getKitTransactions);

export default router;