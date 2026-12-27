export type Language = 'en' | 'uz';

export type GraphicsQuality = 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';

export type CharacterModelId =
  | 'male-a'
  | 'male-c'
  | 'female-a'
  | 'female-c'
  | 'robot';

export type HatId = 'none' | 'cap' | 'crown' | 'hardhat' | 'chef' | 'tophat' | 'beanie';
export type GlassesId = 'none' | 'shades' | 'nerd' | 'visor' | 'gold';
export type AccessoryId = 'none' | 'backpack' | 'scarf' | 'cape' | 'wings';
export type OutfitId = 'casual' | 'suit' | 'sport' | 'worker' | 'chef' | 'police' | 'clown' | 'gold';

export interface PlayerCustomization {
  model: CharacterModelId;
  shirtColor: string;
  pantsColor: string;
  skinTint: string;
  hairColor: string;
  shoeColor: string;
  outfit: OutfitId;
  hat: HatId;
  glasses: GlassesId;
  accessory: AccessoryId;
}

export type PlayerActionState =
  | 'idle'
  | 'walk'
  | 'sprint'
  | 'jump'
  | 'crouch'
  | 'fall'
  | 'ragdoll'
  | 'sit'
  | 'drive'
  | 'carry'
  | 'emote';

export type VehicleType =
  | 'sedan'
  | 'sports'
  | 'taxi'
  | 'police'
  | 'police_sedan'
  | 'police_suv'
  | 'police_van'
  | 'police_moto'
  | 'ambulance'
  | 'delivery'
  | 'van'
  | 'truck'
  | 'suv'
  | 'race'
  | 'firetruck';

export type JobId =
  | 'taxi'
  | 'food_delivery'
  | 'supermarket'
  | 'construction'
  | 'mechanic'
  | 'cleaner'
  | 'courier'
  | 'restaurant'
  | 'bus'
  | 'furniture_mover'
  | 'police_patrol'
  | 'police_accident'
  | 'police_lost'
  | 'police_investigate'
  | 'police_missing'
  | 'police_emergency'
  | 'police_parking'
  | 'police_traffic'
  | 'police_escort'
  | 'police_event';

export type ActivityType =
  | 'none'
  | 'race'
  | 'football'
  | 'basketball'
  | 'hide_seek'
  | 'dance_comp';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PlayerNetState {
  id: string;
  accountId: string;
  nickname: string;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vy: number;
  vz: number;
  state: PlayerActionState;
  emote: string;
  emoteAt: number;
  vehicleId: string | null;
  seatIndex: number;
  heldPropId: string | null;
  customization: PlayerCustomization;
  jobId: JobId | null;
  ready: boolean;
  connected: boolean;
  speaking: boolean;
  ragdollSpin: number;
}

export interface VehicleState {
  id: string;
  type: VehicleType;
  modelFile: string;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  steer: number;
  lightsOn: boolean;
  hornAt: number;
  doorOpen: boolean;
  driverId: string | null;
  passengers: string[];
  ownerId: string | null;
  plate: string;
  maxSpeed: number;
  accel: number;
  price: number;
  health?: number;
  wrecked?: boolean;
  sirenOn?: boolean;
}

export interface PropState {
  id: string;
  kind: 'box' | 'cone' | 'cart' | 'football' | 'basketball' | 'crate' | 'barrier' | 'pizza';
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  carrierId: string | null;
  ownerJobId: JobId | null;
  updatedAt: number;
}

export interface ActiveJob {
  id: string;
  jobId: JobId;
  ownerId: string;
  coopPartnerIds: string[];
  step: number;
  totalSteps: number;
  pickup: Vec3;
  dropoff: Vec3;
  labelKey: string;
  reward: number;
  startedAt: number;
  shared: boolean;
}

export interface ChatMessage {
  id: string;
  fromId: string;
  fromName: string;
  toId?: string; // DM if specified
  text: string;
  at: number;
  system?: boolean;
}

export interface BankEntry {
  id: string;
  amount: number;
  reason: string;
  at: number;
}

export interface PlayerProfile {
  accountId: string;
  token: string;
  nickname: string;
  money: number;
  xp: number;
  level: number;
  ownedVehicles: VehicleType[];
  ownedItems: string[];
  ownedFurniture: string[];
  apartmentRented: boolean;
  apartmentTier: number;
  customization: PlayerCustomization;
  friends: string[];
  jobStats: Partial<Record<JobId, number>>;
  bankHistory: BankEntry[];
  createdAt: number;
}

export interface RoomSummary {
  id: string;
  name: string;
  hostId: string;
  hostName: string;
  isPrivate: boolean;
  playerCount: number;
  maxPlayers: number;
  status: 'lobby' | 'playing';
  timeOfDay: number;
  weather: 'clear' | 'rain';
}

export interface RoomSnapshot {
  id: string;
  name: string;
  hostId: string;
  isPrivate: boolean;
  maxPlayers: number;
  status: 'lobby' | 'playing';
  timeOfDay: number;
  weather: 'clear' | 'rain';
  players: PlayerNetState[];
  vehicles: VehicleState[];
  props: PropState[];
  activeJobs: ActiveJob[];
  messages: ChatMessage[];
  scores: {
    footballRed: number;
    footballBlue: number;
    basketball: number;
  };
  activity: {
    type: ActivityType;
    endsAt: number;
    data: Record<string, unknown>;
  };
}

export interface ControlLayoutItem {
  id: string;
  x: number; // % from left/right edge
  y: number; // % from bottom edge
  scale: number; // 0.7 - 1.5
}

export interface GameSettings {
  language: Language;
  graphics: GraphicsQuality;
  sensitivity: number;
  gyroscope: boolean;
  soundEnabled: boolean;
  voiceEnabled: boolean;
  invertY: boolean;
  buttonOpacity: number;
  controlScale: number;
  customButtons: Record<string, { dx: number; dy: number; scale: number }>;
}

export interface CityLandmark {
  id: string;
  nameKey: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  color: string;
  interactLabelKey: string;
  jobId?: JobId;
  category: 'plaza' | 'home' | 'shop' | 'work' | 'fun' | 'service';
}

export interface EmoteDef {
  id: string;
  labelKey: string;
  clipHint: string; // Maps to GLB skeletal clip when available
  category: 'dance' | 'social' | 'funny' | 'action';
}

export interface JobDef {
  id: JobId;
  nameKey: string;
  descKey: string;
  basePay: number;
  xp: number;
  coopBonus: number;
  color: string;
  vehicleType?: VehicleType;
  startX: number;
  startZ: number;
  targets: Vec3[];
}

// Client -> Server WebSocket messages
export type ClientMessage =
  | { type: 'auth'; token?: string; nickname: string; customization?: PlayerCustomization }
  | { type: 'list_rooms' }
  | { type: 'create_room'; name: string; isPrivate: boolean; maxPlayers?: number }
  | { type: 'join_room'; roomId: string }
  | { type: 'leave_room' }
  | { type: 'toggle_ready'; ready: boolean }
  | { type: 'start_game' }
  | { type: 'player_update'; x: number; y: number; z: number; yaw: number; pitch: number; vx: number; vy: number; vz: number; state: PlayerActionState; emote: string; emoteAt: number; ragdollSpin: number }
  | { type: 'player_customize'; customization: PlayerCustomization; nickname?: string }
  | { type: 'vehicle_enter'; vehicleId: string; seatIndex?: number }
  | { type: 'vehicle_exit' }
  | { type: 'vehicle_update'; vehicleId: string; x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; steer: number; lightsOn: boolean; doorOpen: boolean; sirenOn?: boolean }
  | { type: 'vehicle_horn'; vehicleId: string }
  | { type: 'prop_pickup'; propId: string }
  | { type: 'prop_drop'; propId: string; x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number }
  | { type: 'prop_impulse'; propId: string; x: number; y: number; z: number; vx: number; vy: number; vz: number }
  | { type: 'job_start'; jobId: JobId; shared?: boolean }
  | { type: 'job_join'; activeJobId: string }
  | { type: 'job_progress'; activeJobId: string; x: number; z: number }
  | { type: 'job_cancel'; activeJobId: string }
  | { type: 'chat_send'; text: string; toId?: string }
  | { type: 'shop_buy'; itemType: 'vehicle' | 'item' | 'furniture' | 'apartment'; itemId: string }
  | { type: 'vehicle_spawn'; vehicleType: VehicleType }
  | { type: 'friend_add'; friendAccountId: string }
  | { type: 'weather_set'; weather: 'clear' | 'rain' }
  | { type: 'time_set'; timeOfDay: number }
  | { type: 'activity_start'; activity: ActivityType }
  | { type: 'activity_score'; kind: 'football_red' | 'football_blue' | 'basketball' | 'race_win' | 'dance_vote'; targetId?: string }
  | { type: 'rtc_signal'; targetId: string; signal: unknown }
  | { type: 'voice_status'; speaking: boolean }
  | { type: 'ping'; t: number };

// Server -> Client WebSocket messages
export type ServerMessage =
  | { type: 'auth_ok'; profile: PlayerProfile; playerId: string }
  | { type: 'rooms_list'; rooms: RoomSummary[] }
  | { type: 'room_joined'; room: RoomSnapshot; selfId: string }
  | { type: 'room_left' }
  | { type: 'room_error'; message: string }
  | { type: 'room_state'; room: Partial<RoomSnapshot> & { id: string } }
  | { type: 'player_joined'; player: PlayerNetState }
  | { type: 'player_left'; playerId: string }
  | { type: 'player_updated'; player: Partial<PlayerNetState> & { id: string } }
  | { type: 'vehicle_updated'; vehicle: Partial<VehicleState> & { id: string } }
  | { type: 'vehicle_added'; vehicle: VehicleState }
  | { type: 'prop_updated'; prop: PropState }
  | { type: 'job_updated'; activeJobs: ActiveJob[] }
  | { type: 'chat_message'; message: ChatMessage }
  | { type: 'profile_updated'; profile: PlayerProfile }
  | { type: 'toast'; text: string; tone?: 'info' | 'success' | 'warn' | 'error' }
  | { type: 'activity_updated'; activity: RoomSnapshot['activity']; scores: RoomSnapshot['scores'] }
  | { type: 'rtc_signal'; fromId: string; signal: unknown }
  | { type: 'pong'; t: number; serverTime: number };
