// import mongoose from 'mongoose';

// const kitTransactionSchema = new mongoose.Schema(
//   {
//     dealerId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'Admin',
//       required: true,
//       index: true,
//     },
//     managerId: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'Admin',
//       default: null,
//       index: true,
//     },
//     addedBy: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: 'Admin',
//       required: true,
//     },
//     type: {
//       type: String,
//       enum: ['recharge', 'usage', 'release'],
//       default: 'recharge',
//     },
//     kitsAdded: { type: Number, required: true, default: 0 },
//     pricePerKit: { type: Number, default: 100 },
//     totalAmount: { type: Number, required: true, default: 0 },
//     paymentMode: {
//       type: String,
//       enum: ['cash', 'upi', 'bank_transfer', 'credit'],
//       default: 'upi',
//     },
//     note: { type: String, default: '', trim: true },
//   },
//   { timestamps: true }
// );

// export default mongoose.model('KitTransaction', kitTransactionSchema);
import mongoose from 'mongoose';

const kitTransactionSchema = new mongoose.Schema(
  {
    dealerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true,
      index: true,
    },
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      default: null,
      index: true,
    },
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true,
    },
    type: {
      type: String,
      enum: ['recharge', 'usage', 'release', 'pro_upgrade', 'refund'],
      default: 'recharge',
    },
    kitsAdded: { type: Number, required: true, default: 0 },
    pricePerKit: { type: Number, default: 100 },
    totalAmount: { type: Number, required: true, default: 0 },
    paymentMode: {
      type: String,
      enum: ['cash', 'upi', 'bank_transfer', 'credit'],
      default: 'upi',
    },
    note: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

export default mongoose.model('KitTransaction', kitTransactionSchema);
