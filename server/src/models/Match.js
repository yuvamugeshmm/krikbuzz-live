const mongoose = require('mongoose');

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    teamA: {
      type: String,
      required: true,
      trim: true,
    },
    teamB: {
      type: String,
      required: true,
      trim: true,
    },
    battingTeam: {
      type: String,
      required: true,
      trim: true,
    },
    bowlingTeam: {
      type: String,
      required: true,
      trim: true,
    },
    innings: {
      type: Number,
      enum: [1, 2],
      default: 1,
      required: true,
    },
    totalOvers: {
      type: Number,
      default: 5,
      required: true,
    },
    totalRuns: {
      type: Number,
      default: 0,
      required: true,
    },
    wickets: {
      type: Number,
      default: 0,
      required: true,
    },
    legalBalls: {
      type: Number,
      default: 0,
      required: true,
    },
    overs: {
      type: String,
      default: '0.0',
      required: true,
    },
    runRate: {
      type: Number,
      default: 0,
      required: true,
    },
    target: {
      type: Number,
      default: null,
    },
    firstInningsScore: {
      type: Number,
      default: null,
    },
    status: {
      type: String,
      enum: ['live', 'innings_break', 'completed'],
      default: 'live',
      required: true,
    },
    lastResult: {
      type: String,
      default: null,
    },
    lastWinner: {
      type: String,
      default: null,
    },
    loopNumber: {
      type: Number,
      default: 1,
      required: true,
    },
    lastSeq: {
      type: Number,
      default: 0,
      required: true,
    },
    currentStriker: {
      type: String,
      default: 'Player A1',
    },
    currentNonStriker: {
      type: String,
      default: 'Player A2',
    },
    strikerRuns: {
      type: Number,
      default: 0,
    },
    strikerBalls: {
      type: Number,
      default: 0,
    },
    nonStrikerRuns: {
      type: Number,
      default: 0,
    },
    nonStrikerBalls: {
      type: Number,
      default: 0,
    },
    currentBowler: {
      type: String,
      default: 'Player B1',
    },
    nextBatterIndex: {
      type: Number,
      default: 2,
    },
    bowlerIndex: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

module.exports = mongoose.model('Match', matchSchema);
