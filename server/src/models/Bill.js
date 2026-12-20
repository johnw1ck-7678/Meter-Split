import mongoose from 'mongoose';

const amount = { type: Number, min: 0, default: 0 };

// Embedded in each Bill: who stayed, how long, their sub-meter and payment state.
const roommateSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  daysStayed: { type: Number, min: 0, default: 0 },
  meterPrev: amount,
  meterCurr: amount,
  status: { type: String, enum: ['Pending', 'Paid'], default: 'Pending' },
  upiRef: { type: String, trim: true, maxlength: 40, default: '' },
  paidAt: { type: Date, default: null },
});

const billSchema = new mongoose.Schema(
  {
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'BillRoom', required: true, index: true },
    month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ }, // "2026-12"
    rent: amount,
    gas: amount,
    wifi: amount,
    electricity: {
      mode: { type: String, enum: ['equal', 'submeter'], default: 'equal' },
      total: amount,
      mainUnits: amount,
    },
    roommates: [roommateSchema],
  },
  { timestamps: true }
);

billSchema.index({ room: 1, month: 1 }, { unique: true });

export default mongoose.model('Bill', billSchema);
