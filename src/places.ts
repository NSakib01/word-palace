import type { Pose } from './engine/camera';
/** Where the menu takes you. `word` is the concept the place is written with. */
export interface Place { id: string; name: string; word: string; line: string; pose: Pose }
export const PLACES: Place[] = [
  { id: 'village', name: 'Village', word: '', line: '', pose: { t: [0, 9.6, -12], yaw: 0.06, pitch: 0.15, dist: 60 } },
  { id: 'palace', name: 'Palace', word: 'word', line: 'The palace is built from “word”', pose: { t: [0, 12.5, -48], yaw: 0.16, pitch: 0.05, dist: 46 } },
  { id: 'rose', name: 'Rose garden', word: 'love', line: 'Every rose here is “love”', pose: { t: [34, 2.35, -8], yaw: 0.08, pitch: 0.2, dist: 10.5 } },
  { id: 'home', name: 'Home', word: 'home', line: 'Each house is “home”', pose: { t: [-15.1, 2.4, 1.6], yaw: 0, pitch: 0.12, dist: 10.5 } },
  { id: 'woman', name: 'Woman', word: 'woman', line: 'She is “woman”, holding roses', pose: { t: [5.1, 1.12, 11.6], yaw: -0.2, pitch: 0.08, dist: 3.7 } },
  { id: 'couple', name: 'Couple', word: 'we', line: 'Two people, one word: “we”', pose: { t: [32.1, 1.12, -5.5], yaw: -0.04, pitch: 0.07, dist: 3.9 } },
  { id: 'family', name: 'Family', word: 'family', line: 'A family made of “family”', pose: { t: [-11, 0.98, 6.1], yaw: 0.3, pitch: 0.09, dist: 4.5 } },
  { id: 'oak', name: 'Old oak', word: 'tree', line: 'Someone is reading under “tree”', pose: { t: [-33, 2.3, -4], yaw: 0.62, pitch: 0.08, dist: 10.5 } },
  { id: 'pasture', name: 'Animals', word: 'sheep', line: 'Each animal wears its own name', pose: { t: [-25, 0.9, 23.3], yaw: 0.35, pitch: 0.2, dist: 10.5 } },
  { id: 'river', name: 'River', word: 'water', line: 'The river runs on “water”', pose: { t: [1.5, 0.3, 34.5], yaw: 0.95, pitch: 0.17, dist: 14 } },
];
