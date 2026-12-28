import { GameMode } from './types';

export const MAX_HEALTH = 20;
export const MAX_HUNGER = 20;
export const DAY_DURATION_SECONDS = 240; // 4 minutes per full day-night cycle

export interface SurvivalState {
  health: number;
  hunger: number;
  timeOfDay: number; // 0..1 (0.0 dawn, 0.25 noon, 0.5 sunset, 0.75 midnight)
  dayCount: number;
  hungerTickAcc: number;
  regenTickAcc: number;
}

export function calculateFallDamage(landedSpeed: number, mode: GameMode, inWater: boolean): number {
  if (mode === 'creative' || inWater) return 0;
  // Safe jump landing speed is ~9.5
  if (landedSpeed <= 12.5) return 0;
  return Math.max(1, Math.round((landedSpeed - 12.0) * 1.15));
}

export function isNightTime(timeOfDay: number): boolean {
  return timeOfDay >= 0.56 && timeOfDay <= 0.94;
}

export function getSunElevation(timeOfDay: number): number {
  // Angle where 0.25 (noon) = +1 (zenith), 0.75 (midnight) = -1 (nadir)
  return Math.sin(timeOfDay * Math.PI * 2);
}

export function stepSurvivalState(
  state: SurvivalState,
  dt: number,
  mode: GameMode,
  isMoving: boolean,
  isSprinting: boolean,
): { healthChanged: boolean; starvationDamage: number; healed: number; dayRolled: boolean } {
  let dayRolled = false;
  let starvationDamage = 0;
  let healed = 0;

  // Advance day-night clock
  state.timeOfDay += dt / DAY_DURATION_SECONDS;
  if (state.timeOfDay >= 1) {
    state.timeOfDay -= 1;
    state.dayCount += 1;
    dayRolled = true;
  }

  if (mode === 'creative') {
    state.health = MAX_HEALTH;
    state.hunger = MAX_HUNGER;
    return { healthChanged: false, starvationDamage: 0, healed: 0, dayRolled };
  }

  const prevHealth = state.health;

  // Hunger drain based on activity
  const drainRate = isSprinting ? 0.14 : isMoving ? 0.045 : 0.015;
  state.hunger = Math.max(0, state.hunger - drainRate * dt);

  // Starvation damage when hunger hits 0
  if (state.hunger <= 0.01) {
    state.hungerTickAcc += dt;
    if (state.hungerTickAcc >= 3.5) {
      state.hungerTickAcc = 0;
      starvationDamage = 1;
      state.health = Math.max(0, state.health - 1);
    }
  } else {
    state.hungerTickAcc = 0;
  }

  // Passive health regen when hunger is high (>= 14)
  if (state.hunger >= 14 && state.health > 0 && state.health < MAX_HEALTH) {
    state.regenTickAcc += dt;
    if (state.regenTickAcc >= 4.0) {
      state.regenTickAcc = 0;
      state.health = Math.min(MAX_HEALTH, state.health + 1);
      healed = 1;
    }
  } else {
    state.regenTickAcc = 0;
  }

  return {
    healthChanged: state.health !== prevHealth,
    starvationDamage,
    healed,
    dayRolled,
  };
}

export function getFoodRestoreForBlock(_unused?: number): number {
  return 0;
}
