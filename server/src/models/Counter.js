const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
    },
    seq: {
      type: Number,
      default: 0,
      required: true,
    },
  },
  { versionKey: false }
);

/**
 * Atomically increments and returns the next sequence number for a named counter.
 * Safe across concurrent calls and persistent across server restarts.
 */
counterSchema.statics.getNextSeq = async function getNextSeq(name) {
  const doc = await this.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return doc.seq;
};

/**
 * Ensures the counter is at least `minValue` without ever decrementing it.
 * Used on startup to guard against out-of-band DB imports or manual edits.
 */
counterSchema.statics.ensureAtLeast = async function ensureAtLeast(name, minValue) {
  const value = Math.max(0, Number(minValue) || 0);
  await this.findOneAndUpdate(
    { _id: name },
    { $max: { seq: value } },
    { new: true, upsert: true }
  );
};

module.exports = mongoose.model('Counter', counterSchema);
