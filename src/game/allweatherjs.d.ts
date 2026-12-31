// Minimal ambient types for allweatherjs (MIT, Max Liebscher —
// https://github.com/maxliebscher/AllWeatherJS). The package ships plain
// JS with no .d.ts; only the two sub-entries weather.ts uses are declared.
declare module 'allweatherjs/weather' {
  export interface WeatherControls {
    clouds?: number;
    speed?: number;
    rain?: number;
    fog?: number;
    snow?: number;
    storm?: number;
  }
  export interface LightningEvent {
    id: number;
    x: number;
    y: number;
    z: number;
    time: number;
    strength: number;
  }
  export interface WeatherSimState {
    time: number;
    clouds: number;
    speed: number;
    rain: number;
    front: number;
    fog: number;
    snow: number;
    storm: number;
    wind: number;
    windX: number;
    windZ: number;
    wetness: number;
    snowCover: number;
    charge: number;
    flash: LightningEvent;
    season: number;
    [key: string]: unknown;
  }
  export interface WeatherSim {
    readonly state: WeatherSimState;
    readonly preset: string;
    set(value: string | WeatherControls, opts?: { immediate?: boolean }): WeatherSimState;
    setDirection(degrees: number): void;
    update(dt: number, observer?: { x: number; z: number }): WeatherSimState;
  }
  export function createWeather(opts?: {
    preset?: string | WeatherControls;
    seed?: number;
    direction?: number;
    transition?: number;
    flashes?: boolean;
    onLightning?: (event: LightningEvent) => void;
    [key: string]: unknown;
  }): WeatherSim;
  export const presets: Readonly<Record<string, Readonly<Required<WeatherControls>>>>;
}

declare module 'allweatherjs/precipitation' {
  import type * as THREE from 'three';
  export interface PrecipitationStats {
    quality: string;
    budget: { rain: number; snow: number; impacts: number; radius: number; groundRadius: number };
    rain: number;
    snow: number;
    rings: number;
    splashes: number;
    powder: number;
    impacts: number;
    draws: number;
    [key: string]: unknown;
  }
  export interface Precipitation {
    group: THREE.Group;
    stats: PrecipitationStats;
    update(
      camera: THREE.Camera,
      weather: Record<string, unknown>,
      dt: number,
    ): PrecipitationStats;
    dispose(): void;
  }
  export function createPrecipitation(opts: {
    scene: THREE.Object3D;
    quality?: 'low' | 'medium' | 'high';
    seed?: number;
    groundAt?: (x: number, z: number) => number;
    roofAt?: (x: number, z: number) => number | null;
    ringAt?: (x: number, z: number, radius: number) => boolean;
    volume?: { radius: number; above: number; below: number };
    rainDensity?: number;
    snowDensity?: number;
  }): Precipitation;
}
