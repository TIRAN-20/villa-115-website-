// Villa layout data in metres. x: kitchen wall -> entry wall, y: up, z: back wall -> pool.
// Dimensions come from the photogrammetric solve in tools/ (scale: 43" TV and 72" beds).
export const H = 3.25;

export const ROOMS = [
  { id: 'hall', name: 'Living & dining', box: [0, 6.02, -4.32, 0], label: [4.4, -0.55] },
  { id: 'corr', name: 'Hallway', box: [-2.53, 0, -2.95, 0.2], label: [-1.3, -1.5] },
  { id: 'bedA', name: 'Bedroom 1', box: [-6.78, -2.68, -5.23, -1.13], label: [-4.7, -3.8] },
  { id: 'bA', name: 'Bath 1', box: [-2.53, -0.3, -5.23, -3.1], label: [-1.4, -4.1] },
  { id: 'bedB', name: 'Bedroom 2', box: [-6.28, -2.68, -0.98, 3.25], label: [-4.5, 0.6] },
  { id: 'bB', name: 'Bath 2', box: [-2.53, -0.15, 0.35, 2.25], label: [-1.33, 1.35] },
  { id: 'court', name: 'Pool court', box: [0, 6.02, 0.2, 4.28], label: [0.75, 2.4] },
];

// pos, yaw (deg, 0 = towards back wall, + = towards kitchen), pitch
export const SPOTS = [
  { id: 'arrive', name: 'Arrival', p: [15.6, -3.2, -2.6], yaw: 88, pitch: 9, t: 'Park at the foot of the stone wall. The steps on the right lead up to the villa.' },
  { id: 'entry', name: 'Front door', p: [7.3, -1.07, -4.3], yaw: 163, pitch: 7, t: 'The lower villa has its own entrance. The staircase above serves the separate upper unit.' },
  { id: 'living', name: 'Living room', p: [2.95, 0, -0.75], yaw: -42, pitch: -17, t: 'The sunken lounge sits four steps below the floor, with an L-shaped sofa and a 43-inch TV.' },
  { id: 'lounge', name: 'In the lounge', p: [5.58, -0.83, -3.05], yaw: 146, pitch: 4, t: 'From the sofa you look straight out to the pool court.' },
  { id: 'kitchen', name: 'Kitchen', p: [3.2, 0, -0.95], yaw: 62, pitch: -7, t: 'A four-seat island faces the kitchen, with an induction hob, microwave and fridge.' },
  { id: 'pool', name: 'Pool', p: [0.75, -0.185, 3.5], yaw: -52, pitch: -13, t: 'The private plunge pool runs the length of the living room, with steps at one end.' },
  { id: 'hallway', name: 'Hallway', p: [-0.45, 0, -0.55], yaw: 72, pitch: -5, fov: 72, t: 'The hallway leads to both bedrooms and the washing machine.' },
  { id: 'bed1', name: 'Bedroom 1', p: [-3.35, 0, -4.35], yaw: 142, pitch: -12, t: 'Bedroom one has a 72-inch king bed, a cane wardrobe and sliding doors to the garden.' },
  { id: 'bath1', name: 'Bath 1', p: [-1.12, 0, -4.7], yaw: 146, pitch: -13, fov: 76, t: 'Its ensuite bathroom has a rain shower and a floating vanity.' },
  { id: 'bed2', name: 'Bedroom 2', p: [-3.2, 0, -0.15], yaw: 152, pitch: -10, t: 'Bedroom two mirrors the first, also with a king bed and an ensuite.' },
  { id: 'bath2', name: 'Bath 2', p: [-0.75, 0, 1.4], yaw: 116, pitch: -13, fov: 76, t: 'The second bathroom, beside the pool court.' },
  { id: 'garden', name: 'Garden', p: [-7.5, -0.09, 3.4], yaw: 4, pitch: -10, t: 'A strip of lawn and ferns runs behind both bedrooms.' },
];

// Walkable areas: [x0,x1,z0,z1,height or fn(x,z)], later entries win.
const ramp = (a, b, ya, yb, ax) => (x, z) => { const t = Math.min(1, Math.max(0, ((ax === 'x' ? x : z) - a) / (b - a))); return ya + (yb - ya) * t; };
export const WALK = [
  [0.2, 5.82, -4.12, -0.12, 0], [-0.35, 0.3, -1.12, -0.1, 0], [-2.35, -0.2, -2.2, 0.08, 0],
  [1.98, 3.68, -0.2, 0.4, 0], [0.2, 5.82, 0.38, 1.08, -0.185], [0.2, 1.42, 0.38, 4.0, -0.185],
  [5.7, 6.5, -1.05, -0.42, 0], [6.35, 7.5, -1.65, 3.0, -0.02], [6.35, 7.45, -3.45, -1.62, ramp(-1.62, -3.45, -0.02, -1.07, 'z')],
  [6.35, 7.6, -6.05, -3.42, -1.07], [7.5, 7.95, -6.05, -4.95, -0.95], [7.9, 10.95, -6.05, -4.95, ramp(7.95, 10.9, -0.95, -1.95, 'x')],
  [10.9, 12.3, -6.05, -4.78, -1.99], [11.05, 12.25, -4.8, -2.95, ramp(-4.75, -2.95, -2.0, -3.2, 'z')], [11.05, 12.3, -3.0, 9, -3.2], [12.3, 18.5, -6.0, 9, -3.2],
  [-2.95, -2.3, -0.68, 0.02, 0], [-6.0, -2.86, -0.38, 3.1, 0], [-2.95, -2.3, 0.55, 1.08, 0], [-2.4, -0.95, 0.55, 1.62, 0], [-1.3, -0.35, 1.3, 2.05, 0],
  [-2.95, -2.3, -2.08, -1.54, 0], [-6.45, -2.86, -4.65, -1.3, 0], [-2.95, -2.3, -4.38, -3.92, 0], [-2.4, -1.05, -4.85, -3.75, 0],
  [4.4, 5.75, -3.3, -1.6, -0.83], [5.05, 5.75, -2.36, -1.3, ramp(-2.36, -1.5, -0.83, 0, 'z')],
  [-8.4, -7.0, -5.3, 4.0, -0.09],
];
export const BLOCK = [
  [1.4, 3.02, -4.32, -1.3], [0, 0.78, -4.32, -1.18], [3.24, 4.4, -4.32, -1.27], [4.3, 6.02, -4.32, -3.28], [4.4, 5.03, -1.62, -1.27], [5.76, 6.02, -4.32, -1.3],
  [4.55, 5.36, -3.28, -2.44], [0.2, 1.0, 1.35, 3.1], [-5.82, -3.72, 0.98, 3.3], [-6.3, -5.72, 2.3, 3.3], [-3.32, -2.6, 1.2, 2.45], [-5.95, -5.15, -0.5, 0.4],
  [-6.4, -4.3, -3.35, -1.1], [-4.32, -3.72, -1.65, -1.1], [-3.32, -2.6, -3.66, -2.38], [-6.45, -5.6, -4.8, -3.8],
];

// Listing photos with their solved cameras: [x, y, z, yaw, pitch, roll, focal]
export const SHOTS = [
  { id: 5, zone: 'hall', t: 'Kitchen and island', w: 1920, h: 1440, cam: [5.3733, 1.5021, -1.3194, 1.1645, -0.0824, -0.0044, 0.9618] },
  { id: 24, zone: 'hall', t: 'Island and lounge from the kitchen', w: 1920, h: 1440, cam: [0.4297, 1.3595, -0.6747, -1.0335, -0.1236, -0.0046, 0.9848] },
  { id: 6, zone: 'hall', t: 'Sunken lounge', w: 1920, h: 1440, cam: [3.174, 1.416, -1.343, -0.863, -0.65, -0.1079, 0.957] },
  { id: 19, zone: 'hall', t: 'Pool from the lounge', w: 1920, h: 1440, cam: [3.0647, 1.303, -3.8396, 3.1656, -0.1283, -0.0064, 0.9761] },
  { id: 16, zone: 'hall', t: 'Kitchen from the back wall', w: 1920, h: 1440, cam: [5.0311, 1.2378, -2.2733, 1.5246, 0.0803, 0.0239, 0.9707] },
  { id: 1, zone: 'hall', t: 'Dining and pool', w: 1920, h: 1440, cam: [0.9137, 1.432, -3.67, -2.4604, -0.0565, -0.0248, 0.9315] },
  { id: 22, zone: 'hall', t: 'Island, looking along the counter', w: 1920, h: 2560, cam: [1.1313, 1.4936, -0.6809, -0.3837, -0.1083, 0.0049, 0.9842] },
  { id: 10, zone: 'hall', t: 'Entry and pool court', w: 1920, h: 1440, cam: [-0.0828, 1.6013, -1.1933, -2.1442, -0.1722, 0.0088, 1.0446] },
  { id: 40, zone: 'court', t: 'Living room across the pool', w: 1920, h: 1440, cam: [2.9788, 0.8328, 3.7526, 0.0071, -0.0402, -0.0206, 0.9899] },
  { id: 12, zone: 'court', t: 'Pool and dining', w: 1920, h: 1440, cam: [4.0996, 0.9676, 3.7595, 0.2695, -0.1397, 0.0114, 0.9665] },
  { id: 0, zone: 'court', t: 'Pool steps', w: 1920, h: 1440, cam: [4.3168, 0.8127, 4.0417, 0.4983, -0.0507, -0.0161, 1.0289] },
  { id: 39, zone: 'court', t: 'Water level', w: 1920, h: 1440, cam: [1.4423, -0.1582, 3.1296, -0.7076, -0.0577, -0.0007, 1.0185] },
  { id: 4, zone: 'bedA', t: 'Bedroom 1', w: 1920, h: 2560, cam: [-3.3305, 1.4408, -4.4264, 2.4382, -0.1289, -0.0534, 0.9791] },
  { id: 31, zone: 'bedB', t: 'Bedroom 2', w: 1920, h: 2560, cam: [-3.3083, 1.4847, -0.3414, 2.6909, -0.151, 0.0027, 1.0226] },
  { id: 30, zone: 'bedB', t: 'Bedroom 2 wardrobe', w: 1920, h: 1440, cam: [-6.1175, 1.4528, 0.6386, 4.0214, -0.1227, -0.0147, 0.929] },
  { id: 35, zone: 'bedB', t: 'Bedroom 2 from the doorway', w: 1920, h: 2560, cam: [-2.4456, 1.2557, -0.7625, 2.4532, -0.1216, -0.025, 1.0065] },
  { id: 15, zone: 'front', t: 'Stone wall and steps', w: 1920, h: 1440, cam: [16.3117, -0.8587, -4.633, 1.8182, -0.11, -0.0534, 0.9793] },
  { id: 28, zone: 'front', t: 'Entrance steps', w: 1920, h: 1440, cam: [14.8115, -0.8711, -4.2072, 1.6828, 0.0144, -0.0283, 0.972] },
];
