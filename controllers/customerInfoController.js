import mongoose from 'mongoose';
import CustomerInfo from '../models/CustomerInfo.js';
import Admin from '../models/Admin.js';
import KitTransaction from '../models/KitTransaction.js';
import { sendDeviceCommand } from '../services/fcmService.js';
import { buildProvisioningPayload } from '../services/qrService.js';

const KIT_RATE = 100;

async function getScopedCustomerFilter(reqUser) {
  if (!reqUser) return {};
  if (reqUser.role === 'admin' || reqUser.role === 'superadmin') {
    return {};
  }
  if (reqUser.role === 'manager') {
    const subDealers = await Admin.find({
      createdBy: reqUser._id,
      role: 'dealer',
    }).select('_id');
    const dealerIds = subDealers.map((d) => d._id);
    return {
      $or: [{ managerId: reqUser._id }, { createdBy: { $in: dealerIds } }],
    };
  }
  return { createdBy: reqUser._id };
}

function normalizeKitType(val) {
  const upper = String(val || '').trim().toUpperCase();
  return upper === 'PRO' ? 'PRO' : 'STANDARD';
}

function normalizeEnrollmentChannel(val, kitType) {
  const upper = String(val || '').trim().toUpperCase();
  if (['QR_RESET', 'RUNNING_DIRECT', 'PARTNER_MDM'].includes(upper)) {
    return upper;
  }
  return kitType === 'PRO' ? 'RUNNING_DIRECT' : 'QR_RESET';
}

export const saveCustomerInfo = async (req, res, next) => {
  const session = await mongoose.startSession();

  try {
    const {
      customerPhoto,
      name,
      phone,
      alternateName,
      alternateNumber,
      address,
      imei1,
      imei2,
      model,
      emiAmount,
      totalEmis,
      createdBy,
      kitType,
      enrollmentChannel,
    } = req.body;

    if (!name || !phone || !imei1 || !model) {
      return res.status(400).json({
        success: false,
        message: 'Name, phone, IMEI and model are required',
      });
    }

    const cleanImei1 = String(imei1).trim();
    if (!/^\d{15}$/.test(cleanImei1)) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a valid 15 digit IMEI',
      });
    }

    const normalizedKitType = normalizeKitType(kitType);
    const normalizedChannel = normalizeEnrollmentChannel(
      enrollmentChannel,
      normalizedKitType
    );
    const isProEnrollment = normalizedKitType === 'PRO';

    const actor = req.admin;
    let dealerId;

    if (actor.role === 'dealer') {
      dealerId = actor._id;
    } else if (actor.role === 'manager') {
      dealerId = createdBy;
    } else {
      return res.status(403).json({
        success: false,
        message: 'Only dealer or manager can register customers',
      });
    }

    if (!dealerId) {
      return res.status(400).json({
        success: false,
        message: 'Dealer ID is required',
      });
    }

    let result;

    await session.withTransaction(async () => {
      const dealer = await Admin.findOne({
        _id: dealerId,
        role: 'dealer',
        isActive: true,
        ...(actor.role === 'manager' ? { createdBy: actor._id } : {}),
      }).session(session);

      if (!dealer) {
        throw new Error('Invalid dealer or dealer not under your account');
      }

      const existingCustomer = await CustomerInfo.findOne({
        $or: [
          { imei1: cleanImei1 },
          ...(imei2
            ? [{ imei1: String(imei2).trim() }, { imei2: String(imei2).trim() }]
            : []),
        ],
      }).session(session);

      if (existingCustomer) {
        throw new Error('This IMEI is already registered');
      }

      const balanceFilter = isProEnrollment
        ? { _id: dealer._id, isActive: true, proKitBalance: { $gte: 1 } }
        : { _id: dealer._id, isActive: true, kitBalance: { $gte: 1 } };

      const balanceInc = isProEnrollment
        ? { proKitBalance: -1 }
        : { kitBalance: -1 };

      const updatedDealer = await Admin.findOneAndUpdate(
        balanceFilter,
        { $inc: balanceInc },
        { new: true, session }
      );

      if (!updatedDealer) {
        throw new Error(
          isProEnrollment
            ? 'Insufficient Pro Kit balance. Please recharge Pro Kits.'
            : 'Insufficient Standard Kit balance. Please recharge your kits.'
        );
      }

      const rate = isProEnrollment
        ? Number(dealer.proKitPrice || dealer.kitPrice || KIT_RATE)
        : Number(dealer.kitPrice || KIT_RATE);

      const [customer] = await CustomerInfo.create(
        [
          {
            customerPhoto: customerPhoto || '',
            name: String(name).trim(),
            phone: String(phone).trim(),
            alternateName: alternateName ? String(alternateName).trim() : '',
            alternateNumber: alternateNumber
              ? String(alternateNumber).trim()
              : '',
            address: address ? String(address).trim() : 'Kalwara, Jaipur',
            imei1: cleanImei1,
            imei2: imei2 ? String(imei2).trim() : '',
            model: String(model).trim(),
            kitType: normalizedKitType,
            enrollmentChannel: normalizedChannel,
            emiAmount: emiAmount ? Number(emiAmount) : 0,
            totalEmis: totalEmis ? Number(totalEmis) : 6,
            paidEmis: 0,
            createdBy: dealer._id,
            managerId: actor.role === 'manager' ? actor._id : dealer.createdBy,
          },
        ],
        { session }
      );

      await KitTransaction.create(
        [
          {
            dealerId: dealer._id,
            managerId: customer.managerId,
            addedBy: actor._id,
            type: isProEnrollment ? 'pro_upgrade' : 'usage',
            kitsAdded: -1,
            pricePerKit: rate,
            totalAmount: -rate,
            paymentMode: 'credit',
            note: `[${normalizedKitType} KIT] Customer registered (${normalizedChannel}): ${cleanImei1}`,
          },
        ],
        { session }
      );

      const serverBaseUrl =
        process.env.API_BASE_URL || `${req.protocol}://${req.get('host')}/api/v1`;

      const qrPayload = buildProvisioningPayload(
        cleanImei1,
        customer._id.toString(),
        serverBaseUrl,
        dealer
      );

      result = {
        customer,
        qrPayload,
        remainingKits: updatedDealer.kitBalance ?? 0,
        remainingProKits: updatedDealer.proKitBalance ?? 0,
      };
    });

    return res.status(201).json({
      success: true,
      message: 'Customer registered successfully',
      customer: result.customer,
      qrPayload: result.qrPayload,
      remainingKits: result.remainingKits,
      remainingProKits: result.remainingProKits,
      data: result,
    });
  } catch (error) {
    if (error.message && error.message.includes('Insufficient')) {
      return res.status(402).json({
        success: false,
        remainingKits: 0,
        remainingProKits: 0,
        message: error.message,
      });
    }
    next(error);
  } finally {
    await session.endSession();
  }
};

export const getAllCustomerInfo = async (req, res, next) => {
  try {
    const filter = await getScopedCustomerFilter(req.admin);
    const list = await CustomerInfo.find(filter)
      .populate('createdBy', 'name phone shopName district upiId upiQrImage')
      .sort({ createdAt: -1 });
    res.json({ success: true, customers: list });
  } catch (err) {
    next(err);
  }
};

export const lockCustomerPhone = async (req, res, next) => {
  try {
    const { id, amount, reason } = req.body;
    if (!id) {
      return res
        .status(400)
        .json({ success: false, message: 'Customer ID is required' });
    }

    const record = await CustomerInfo.findById(id).populate(
      'createdBy',
      'name phone shopName upiId upiQrImage district'
    );
    if (!record) {
      return res
        .status(404)
        .json({ success: false, message: 'Customer record not found' });
    }

    const ownerDealer = record.createdBy || req.admin || {};

    record.isLocked = true;
    record.lockReason =
      reason ||
      `Device Locked by ${ownerDealer.shopName || 'Balaji Communication'}`;
    record.lastCommand = 'LOCK_DEVICE';
    record.lastCommandAt = new Date();
    await record.save();

    if (record.fcmToken) {
      try {
        await sendDeviceCommand(record.fcmToken, 'LOCK_DEVICE', {
          amount: String(amount || record.emiAmount || 0),
          reason: record.lockReason,
          shopName: ownerDealer.shopName || 'Balaji Communication',
          dealerName: ownerDealer.name || '',
          dealerPhone: ownerDealer.phone || '9636690689',
          upiId: ownerDealer.upiId || '',
          upiQrImage: ownerDealer.upiQrImage || '',
        });
      } catch (fcmErr) {
        console.error('FCM Lock Warning:', fcmErr.message);
      }
    }

    res.json({
      success: true,
      message: 'Device locked successfully',
      capabilityNote: record.isDeviceOwner
        ? 'Device Owner active (full kiosk lock)'
        : 'Limited mode (Device Owner not active on running device)',
      customer: record,
    });
  } catch (err) {
    next(err);
  }
};

export const unlockCustomerPhone = async (req, res, next) => {
  try {
    const { id } = req.body;
    if (!id) {
      return res
        .status(400)
        .json({ success: false, message: 'Customer ID is required' });
    }

    const record = await CustomerInfo.findById(id);
    if (!record) {
      return res
        .status(404)
        .json({ success: false, message: 'Customer record not found' });
    }

    record.isLocked = false;
    record.lockReason = '';
    record.lastCommand = 'UNLOCK_DEVICE';
    record.lastCommandAt = new Date();
    await record.save();

    if (record.fcmToken) {
      try {
        await sendDeviceCommand(record.fcmToken, 'UNLOCK_DEVICE');
      } catch (fcmErr) {
        console.error('FCM Unlock Warning:', fcmErr.message);
      }
    }

    res.json({
      success: true,
      message: 'Device unlocked successfully',
      customer: record,
    });
  } catch (err) {
    next(err);
  }
};

export const syncCustomerPhone = async (req, res, next) => {
  try {
    const {
      customerId,
      imei,
      imei1,
      fcmToken,
      model,
      osVersion,
      securityPatch,
      isDeviceOwner,
      kitType,
      enrollmentChannel,
      isCharging,
      networkType,
      battery,
      location,
      latitude,
      longitude,
    } = req.body;

    const targetImei = imei1 || imei;
    if (!customerId && !targetImei) {
      return res
        .status(400)
        .json({ success: false, message: 'customerId or imei1 is required' });
    }

    const query = customerId
      ? { _id: customerId }
      : { $or: [{ imei1: targetImei }, { imei2: targetImei }] };

    const record = await CustomerInfo.findOne(query).populate(
      'createdBy',
      'name phone shopName upiId upiQrImage district'
    );
    if (!record) {
      return res
        .status(404)
        .json({ success: false, message: 'Device not found' });
    }

    if (fcmToken) record.fcmToken = fcmToken;
    if (model) record.model = model;
    if (osVersion) record.osVersion = osVersion;
    if (typeof securityPatch === 'string') record.securityPatch = securityPatch;
    if (typeof isDeviceOwner === 'boolean') record.isDeviceOwner = isDeviceOwner;
    if (kitType && ['STANDARD', 'PRO'].includes(String(kitType).toUpperCase())) {
      record.kitType = String(kitType).toUpperCase();
    }
    if (
      enrollmentChannel &&
      ['QR_RESET', 'RUNNING_DIRECT', 'PARTNER_MDM'].includes(
        String(enrollmentChannel).toUpperCase()
      )
    ) {
      record.enrollmentChannel = String(enrollmentChannel).toUpperCase();
    }
    if (typeof isCharging === 'boolean') record.isCharging = isCharging;
    if (typeof networkType === 'string' && networkType)
      record.networkType = networkType;
    if (battery !== undefined && battery !== null)
      record.battery = Number(battery);
    if (location) record.location = location;
    if (latitude !== undefined && latitude !== null)
      record.latitude = Number(latitude);
    if (longitude !== undefined && longitude !== null)
      record.longitude = Number(longitude);
    record.lastSync = new Date();
    await record.save();

    const ownerDealer = record.createdBy || {};

    res.json({
      success: true,
      isLocked: record.isLocked,
      isDeviceOwner: record.isDeviceOwner,
      kitType: record.kitType,
      enrollmentChannel: record.enrollmentChannel,
      emiAmount: record.emiAmount,
      lockReason: record.lockReason,
      status: record.status || 'ACTIVE',
      dealerInfo: {
        shopName: ownerDealer.shopName || 'Balaji Communication',
        dealerName: ownerDealer.name || '',
        dealerPhone: ownerDealer.phone || '9636690689',
        upiId: ownerDealer.upiId || '',
        upiQrImage: ownerDealer.upiQrImage || '',
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const filter = await getScopedCustomerFilter(req.admin);
    const totalDevices = await CustomerInfo.countDocuments(filter);
    const lockedFilter = { ...filter, isLocked: true };
    const lockedDevices = await CustomerInfo.countDocuments(lockedFilter);
    const overdueRecords = await CustomerInfo.find(lockedFilter);
    const totalOverdueAmount = overdueRecords.reduce(
      (sum, item) => sum + (Number(item.emiAmount) || 0),
      0
    );

    res.json({
      success: true,
      stats: { totalDevices, lockedDevices, totalOverdueAmount },
    });
  } catch (err) {
    next(err);
  }
};

export const pingCustomerDevice = async (req, res, next) => {
  try {
    const { id } = req.body;
    if (!id) {
      return res
        .status(400)
        .json({ success: false, message: 'Customer ID is required' });
    }

    const record = await CustomerInfo.findById(id);
    if (!record) {
      return res
        .status(404)
        .json({ success: false, message: 'Customer record not found' });
    }

    record.lastCommand = 'PING_DEVICE';
    record.lastCommandAt = new Date();
    await record.save();

    if (record.fcmToken) {
      try {
        await sendDeviceCommand(record.fcmToken, 'PING_DEVICE', {
          timestamp: String(Date.now()),
        });
      } catch (fcmErr) {
        console.error('FCM Ping Warning:', fcmErr.message);
      }
    }

    res.json({
      success: true,
      message: 'Live location sync request sent!',
      customer: record,
    });
  } catch (err) {
    next(err);
  }
};

export const releaseCustomerDevice = async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    const { id } = req.body;
    if (!id) {
      return res
        .status(400)
        .json({ success: false, message: 'Customer ID is required' });
    }

    let record;
    await session.withTransaction(async () => {
      record = await CustomerInfo.findById(id).session(session);
      if (!record) {
        return;
      }

      record.isLocked = false;
      record.lockReason = '';
      record.status = 'RELEASED';
      record.lastCommand = 'RELEASE_DEVICE';
      record.lastCommandAt = new Date();
      await record.save({ session });

      await KitTransaction.create(
        [
          {
            dealerId: record.createdBy || req.admin?._id,
            managerId: record.managerId || null,
            addedBy: req.admin?._id,
            type: 'release',
            kitsAdded: 0,
            pricePerKit: KIT_RATE,
            totalAmount: 0,
            paymentMode: 'credit',
            note: `Device released for ${record.name || record.imei1 || record._id}`,
          },
        ],
        { session }
      );
    });

    if (!record) {
      return res
        .status(404)
        .json({ success: false, message: 'Customer record not found' });
    }

    if (record.fcmToken) {
      try {
        await sendDeviceCommand(record.fcmToken, 'RELEASE_DEVICE');
      } catch (fcmErr) {
        console.error('FCM Release Warning:', fcmErr.message);
      }
    }

    res.json({
      success: true,
      message: 'Device Owner release command sent successfully!',
      customer: record,
    });
  } catch (err) {
    next(err);
  } finally {
    await session.endSession();
  }
};
