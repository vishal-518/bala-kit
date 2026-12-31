import Admin from '../models/Admin.js';
import KitTransaction from '../models/KitTransaction.js';

const KIT_RATE = 100;

export const addKitsToDealer = async (req, res, next) => {
  try {
    const actor = req.admin;
    if (!['manager', 'admin', 'superadmin'].includes(actor.role)) {
      return res.status(403).json({
        success: false,
        message: 'Only District Manager or Admin can add kits',
      });
    }

    const { dealerId, kits, paymentMode = 'upi', note = '', kitType } = req.body;
    const kitsCount = Number(kits);

    if (!dealerId || !Number.isInteger(kitsCount) || kitsCount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid dealerId and positive integer kits count is required',
      });
    }

    const dealer = await Admin.findById(dealerId);
    if (!dealer || dealer.role !== 'dealer') {
      return res.status(404).json({
        success: false,
        message: 'Dealer not found',
      });
    }

    if (actor.role === 'manager' && String(dealer.createdBy) !== String(actor._id)) {
      return res.status(403).json({
        success: false,
        message: 'You can only add kits to your own assigned dealers',
      });
    }

    const normalizedKitType =
      String(kitType || '').toUpperCase() === 'PRO' ||
      String(note || '').toUpperCase().includes('[PRO KIT]')
        ? 'PRO'
        : 'STANDARD';

    const rate =
      normalizedKitType === 'PRO'
        ? Number(dealer.proKitPrice || dealer.kitPrice || KIT_RATE)
        : Number(dealer.kitPrice || KIT_RATE);
    const totalAmount = kitsCount * rate;

    const incFields =
      normalizedKitType === 'PRO'
        ? {
            proKitBalance: kitsCount,
            totalProKitsPurchased: kitsCount,
          }
        : {
            kitBalance: kitsCount,
            totalKitsPurchased: kitsCount,
          };

    const updatedDealer = await Admin.findByIdAndUpdate(
      dealer._id,
      {
        $inc: incFields,
        $set:
          normalizedKitType === 'PRO'
            ? { proKitPrice: rate }
            : { kitPrice: rate },
      },
      { new: true }
    ).select('-password');

    const tx = await KitTransaction.create({
      dealerId: dealer._id,
      managerId: actor.role === 'manager' ? actor._id : dealer.createdBy || null,
      addedBy: actor._id,
      type: normalizedKitType === 'PRO' ? 'pro_upgrade' : 'recharge',
      kitsAdded: kitsCount,
      pricePerKit: rate,
      totalAmount,
      paymentMode,
      note: String(note || '').trim(),
    });

    return res.status(201).json({
      success: true,
      message: `${kitsCount} ${normalizedKitType} kits (₹${totalAmount}) added to ${dealer.shopName || dealer.name}`,
      kitBalance: updatedDealer.kitBalance,
      proKitBalance: updatedDealer.proKitBalance ?? 0,
      totalAmount,
      dealer: updatedDealer,
      transaction: tx,
    });
  } catch (err) {
    next(err);
  }
};

export const getKitTransactions = async (req, res, next) => {
  try {
    const actor = req.admin;
    const filter = {};

    if (actor.role === 'dealer') {
      filter.dealerId = actor._id;
    } else if (actor.role === 'manager') {
      filter.managerId = actor._id;
    }

    if (req.query.dealerId) {
      filter.dealerId = req.query.dealerId;
    }

    const transactions = await KitTransaction.find(filter)
      .populate('dealerId', 'name phone shopName district kitBalance proKitBalance')
      .populate('managerId', 'name phone district')
      .sort({ createdAt: -1 });

    return res.json({ success: true, transactions });
  } catch (err) {
    next(err);
  }
};
