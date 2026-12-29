const rad = Math.PI / 180
export const tuning = Object.freeze({
  dpr: 2,
  mobileDpr: 1.5,
  aspect: 1.17,
  heroTurn: 0.4,
  printThreshold: 0.18,
  reelSwitch: 0.42,
  yawRange: 32 * rad,
  drift: 0.1,
  reducedRange: 0.32,
  heroHeightRatio: 1.26,
  phoneField: [145, 206, 199, 152, 134],
  phoneHeight: [174, 172, 169, 136, 104],
  phoneCamera: 760,
  phoneTurn: 0.29,
  phoneYaw: 22 * rad,
  phonePitch: 0.6,
  phoneOpenPitch: 0.21,
  phoneLift: 51,
  phoneDepth: 11,
  phoneBank: 0.026,
  phoneProfileBank: 0.14,
  phoneSweepStart: -0.88,
  phoneSweepEnd: 0.32,
  phonePreload: 160,
  gatherStart: 0.13,
  crossStart: 0.36,
  closeStart: 0.15,
  progressSpeed: 6,
  catchUp: 0.34,
  positionEpsilon: 0.00035,
  speedEpsilon: 0.008,
  driftLimit: 3.4,
  reclose: 0.64,
  exitProgress: 1.12,
  cableFrom: -0.24,
  cableTo: 0.18,
  tilt: 0.085,
  bank: 0.042,
  cableStart: 0.24,
  separation: 10,
  shellLift: 12,
  shellDepth: 9,
  gateDrop: 9,
  travelField: 15,
  scrollGain: 0.5,
  referenceSpan: 1.46,
  openingHold: 0.88,
  explosionStart: 0.012,
  explosionDistance: 0.288,
  scrollLimit: 35 * rad,
  pointerLimit: 5 * rad,
  settle: 0.25,
  maxAngularSpeed: 128 * rad,
  maxFrame: 0.05,
  drag: 2.3,
  inertia: 0.5,
  maxYawSpeed: 4,
  maxPitchSpeed: 2,
  dragDecay: 4,
  returnRate: 2,
  pitchLimit: 1.2,
  screwLift: 13,
  screwTurns: 1.65,
  screwEnd: 0.43,
  coverStart: 0.065,
  backStart: 0.15,
  cueRate: 14,
  cueSpeed: 1.65,
  firstLine: 23.62,
  lineStep: 4.07,
  gaugeSpan: 18.72,
  receiptSeconds: 1.18,
  syncLift: 3,
  syncRate: 9,
  explosionPitch: 0.04,
  explosionSpeed: 4,
  hoverRate: 10,
  cacheRate: 5,
  signalDelay: 0.55,
  hover: 4,
  idleReels: 0.68,
  transferReels: 8,
  float: 1.02,
  floatRate: 1.3,
  sway: 0.03,
  swayRate: 0.56,
  roll: 0.013,
  rollRate: 0.8,
  windRate: 0.18,
  cacheSpeed: 0.55,
  syncSpeed: 0.6,
  transferSeconds: 3.65,
  signalSeconds: 1.4,
  gateSeconds: 3.5,
  gateRate: 17,
  copyShift: 54,
  gap: 8,
  poses: [
    // Pitch, yaw, roll and horizontal camera coverage in millimetres.
    [-0.28, -0.295, 0.19, 125],
    [0.025, -0.06, -0.03, 201],
    [-0.08, -0.14, 0.045, 193],
    [-0.04, 0.085, -0.04, 151],
    [-0.12, 0.185, -0.095, 133],
  ],
})

// Exact critically damped solution. Bound both velocity and elapsed time
// so resuming a suspended tab cannot produce a large single-frame turn.
export function spring(state, key, target, dt, speed = tuning.maxAngularSpeed) {
  const velocity = key + 'Velocity'
  const omega = 6 / tuning.settle
  const error = state[key] - target
  const v = state[velocity] || 0
  const c = v + omega * error
  const decay = Math.exp(-omega * dt)
  const move = (error + c * dt) * decay - error
  const limit = speed * dt
  state[velocity] = Math.max(-speed, Math.min(speed, (v - omega * c * dt) * decay))
  state[key] += Math.max(-limit, Math.min(limit, move))
  if (
    Math.abs(state[key] - target) < tuning.positionEpsilon &&
    Math.abs(state[velocity]) < tuning.speedEpsilon
  ) {
    state[key] = target
    state[velocity] = 0
  }
  return state[key]
}
